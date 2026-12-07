from __future__ import annotations
import os, re, shutil, subprocess, tempfile, time, uuid, zipfile
from pathlib import Path
from typing import Annotated
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask
from PIL import Image, ImageOps
from pypdf import PdfReader

ROOT = Path('/tmp/formatocircle')
ROOT.mkdir(parents=True, exist_ok=True)
MAX_BYTES = int(os.getenv('MAX_UPLOAD_MB', '100')) * 1024 * 1024

app = FastAPI(title='FormatoCircle API', version='1.0.0', description='Motor real de conversión de archivos')
raw_origins = [x.strip() for x in os.getenv('CORS_ORIGINS', '*').split(',') if x.strip()]
allow_all = '*' in raw_origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=['*'] if allow_all else raw_origins,
    allow_credentials=False,
    allow_methods=['GET', 'POST', 'DELETE'],
    allow_headers=['*'],
    expose_headers=['Content-Disposition'],
)

OFFICE_INPUT = {'.doc', '.docx', '.odt', '.rtf', '.txt', '.html', '.htm', '.xls', '.xlsx', '.ods', '.csv', '.ppt', '.pptx', '.odp'}
OFFICE_OUTPUT = {'.pdf', '.docx', '.odt', '.rtf', '.txt', '.html', '.xlsx', '.xls', '.ods', '.csv', '.pptx', '.ppt', '.odp'}
IMAGE_OUTPUT = {'.png', '.jpg', '.jpeg', '.webp', '.tiff', '.bmp'}
VIDEO_OUTPUT = {'.mp4', '.webm', '.mov', '.mkv', '.avi', '.mp3', '.wav', '.ogg', '.m4a'}


@app.get('/api/health')
def health():
    return {
        'ok': True,
        'service': 'FormatoCircle API',
        'version': '1.0.0',
        'engines': {
            'libreoffice': bool(shutil.which('libreoffice')),
            'ffmpeg': bool(shutil.which('ffmpeg')),
            'tesseract': bool(shutil.which('tesseract')),
            'poppler': bool(shutil.which('pdftoppm')),
            '7zip': bool(shutil.which('7z')),
        },
    }


def run(cmd: list[str], timeout: int = 240):
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        raise HTTPException(408, 'La conversión superó el tiempo permitido.')
    if p.returncode != 0:
        detail = (p.stderr or p.stdout or 'Error del motor de conversión')[-1200:]
        raise HTTPException(422, detail)


def safe_stem(name: str) -> str:
    stem = Path(name).stem
    stem = re.sub(r'[^\w.-]+', '_', stem, flags=re.UNICODE).strip('._')
    return (stem or 'archivo')[:100]


def output_file(path: Path, work: Path):
    if not path.exists() or not path.is_file() or path.stat().st_size == 0:
        raise HTTPException(422, 'El motor no generó un archivo válido para este formato.')
    return FileResponse(
        path,
        filename=path.name,
        media_type='application/octet-stream',
        background=BackgroundTask(shutil.rmtree, work, ignore_errors=True),
    )


@app.post('/api/convert')
async def convert(
    file: Annotated[UploadFile, File()],
    target: Annotated[str, Form()],
    quality: Annotated[int, Form()] = 90,
):
    src_name = Path(file.filename or 'archivo').name
    src_ext = Path(src_name).suffix.lower()
    dst_ext = '.' + target.lower().lstrip('.')
    if not src_ext or not dst_ext or len(dst_ext) > 12:
        raise HTTPException(400, 'Formato de entrada o salida no válido.')

    work = Path(tempfile.mkdtemp(prefix=f'job-{uuid.uuid4().hex[:8]}-', dir=ROOT))
    try:
        src = work / ('source' + src_ext)
        size = 0
        with src.open('wb') as out:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_BYTES:
                    raise HTTPException(413, f'El archivo supera el límite de {MAX_BYTES // 1048576} MB.')
                out.write(chunk)
        if size == 0:
            raise HTTPException(400, 'El archivo está vacío.')

        stem = safe_stem(src_name)
        dest = work / (stem + dst_ext)

        if src_ext in OFFICE_INPUT and dst_ext in OFFICE_OUTPUT:
            profile = work / 'lo-profile'
            fmt = dst_ext.lstrip('.')
            run(
                [
                    'libreoffice',
                    '-env:UserInstallation=file://' + str(profile),
                    '--headless',
                    '--convert-to',
                    fmt,
                    '--outdir',
                    str(work),
                    str(src),
                ],
                240,
            )
            generated = work / (src.stem + dst_ext)
            if generated.exists():
                generated.rename(dest)

        elif src_ext == '.pdf':
            if dst_ext == '.txt':
                reader = PdfReader(str(src))
                extracted = '\n\n'.join(p.extract_text() or '' for p in reader.pages).strip()
                if not extracted:
                    prefix = work / 'ocr-page'
                    run(['pdftoppm', '-r', '200', '-png', str(src), str(prefix)], 240)
                    texts = []
                    for page_img in sorted(work.glob('ocr-page-*.png')):
                        base_p = page_img.with_suffix('')
                        run(['tesseract', str(page_img), str(base_p), '-l', 'spa+eng'], 120)
                        txt = base_p.with_suffix('.txt')
                        if txt.exists():
                            texts.append(txt.read_text(encoding='utf-8', errors='replace'))
                    extracted = '\n\n'.join(texts).strip()
                if not extracted:
                    raise HTTPException(422, 'No se pudo extraer texto ni reconocer texto OCR en este PDF.')
                dest.write_text(extracted, encoding='utf-8')
            elif dst_ext == '.docx':
                from pdf2docx import Converter

                cv = Converter(str(src))
                cv.convert(str(dest))
                cv.close()
            elif dst_ext == '.pdf':
                run(
                    [
                        'gs',
                        '-sDEVICE=pdfwrite',
                        '-dCompatibilityLevel=1.5',
                        '-dPDFSETTINGS=/ebook',
                        '-dNOPAUSE',
                        '-dBATCH',
                        '-dSAFER',
                        '-sOutputFile=' + str(dest),
                        str(src),
                    ],
                    240,
                )
            elif dst_ext in {'.png', '.jpg', '.jpeg'}:
                prefix = work / 'page'
                run(
                    [
                        'pdftoppm',
                        '-r',
                        '160',
                        '-' + ('png' if dst_ext == '.png' else 'jpeg'),
                        str(src),
                        str(prefix),
                    ],
                    240,
                )
                pages = sorted(work.glob('page-*.' + dst_ext.lstrip('.')))
                if len(pages) == 1:
                    pages[0].rename(dest)
                elif pages:
                    dest = work / (stem + '-paginas.zip')
                    with zipfile.ZipFile(dest, 'w', zipfile.ZIP_DEFLATED) as z:
                        for p in pages:
                            z.write(p, p.name)
            else:
                raise HTTPException(422, 'Destino PDF no implementado para este archivo.')

        elif src_ext in {'.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif', '.tif', '.tiff', '.heic', '.heif'} and dst_ext in IMAGE_OUTPUT:
            with Image.open(src) as im:
                im.seek(0)
                im = ImageOps.exif_transpose(im)
                if dst_ext in {'.jpg', '.jpeg'} and im.mode not in ('RGB', 'L'):
                    im = im.convert('RGB')
                fmt = {
                    '.jpg': 'JPEG',
                    '.jpeg': 'JPEG',
                    '.png': 'PNG',
                    '.webp': 'WEBP',
                    '.bmp': 'BMP',
                    '.tiff': 'TIFF',
                    '.tif': 'TIFF',
                }[dst_ext]
                save_args = {'quality': max(10, min(100, quality))} if fmt in {'JPEG', 'WEBP'} else {}
                im.save(dest, format=fmt, **save_args)

        elif src_ext in {'.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.mp4', '.webm', '.mov', '.mkv', '.avi'} and dst_ext in VIDEO_OUTPUT:
            codec = ['-c:a', 'libmp3lame'] if dst_ext == '.mp3' else (['-c:a', 'libopus'] if dst_ext == '.ogg' else [])
            run(['ffmpeg', '-nostdin', '-y', '-i', str(src), *codec, str(dest)], 300)

        elif src_ext in {'.zip', '.7z', '.tar', '.gz'} and dst_ext == '.zip':
            if src_ext == '.zip':
                with zipfile.ZipFile(src) as zin:
                    bad = zin.testzip()
                    if bad:
                        raise HTTPException(422, 'El ZIP contiene un archivo dañado: ' + bad)
                    with zipfile.ZipFile(dest, 'w', zipfile.ZIP_DEFLATED) as zout:
                        for item in zin.infolist():
                            if not item.is_dir():
                                zout.writestr(item, zin.read(item.filename))
            else:
                raise HTTPException(422, 'Para crear un ZIP, selecciona archivos desde la opción de empaquetado.')
        else:
            raise HTTPException(415, f'Conversión no disponible: {src_ext} a {dst_ext}. No se generará un archivo falso.')

        return output_file(dest, work)
    except Exception:
        shutil.rmtree(work, ignore_errors=True)
        raise
    finally:
        await file.close()


@app.delete('/api/jobs/cleanup')
def cleanup_jobs():
    ttl = int(os.getenv('TEMP_TTL_MINUTES', '30')) * 60
    now = time.time()
    removed = 0
    for p in ROOT.glob('job-*'):
        try:
            if now - p.stat().st_mtime > ttl:
                shutil.rmtree(p, ignore_errors=True)
                removed += 1
        except OSError:
            pass
    return {'removed': removed}