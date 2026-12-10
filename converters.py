import os
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path
from urllib.parse import urlparse

import markdown as md_lib
import openpyxl
import pandas as pd
import requests
from bs4 import BeautifulSoup
from docx import Document
from fpdf import FPDF
from PIL import Image
from pypdf import PdfReader, PdfWriter

try:
    from pdf2docx import Converter as Pdf2DocxConverter
    HAS_PDF2DOCX = True
except Exception:
    HAS_PDF2DOCX = False

try:
    from playwright.sync_api import sync_playwright
    HAS_PLAYWRIGHT = True
except Exception:
    HAS_PLAYWRIGHT = False

try:
    import yt_dlp
    HAS_YTDLP = True
except Exception:
    HAS_YTDLP = False


IMAGE_EXTS = {"jpg", "jpeg", "png", "webp", "bmp", "gif", "ico", "tiff", "tif"}
AUDIO_EXTS = {"mp3", "wav", "ogg", "aac", "flac", "m4a"}
VIDEO_EXTS = {"mp4", "webm", "mkv", "avi", "mov"}
OFFICE_EXTS = {"doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp", "rtf"}
TEXT_EXTS = {"txt", "md", "html", "htm", "csv", "json", "xml", "log"}


def find_libreoffice() -> str | None:
    for cmd in ("soffice", "libreoffice"):
        found = shutil.which(cmd)
        if found:
            return found
    win_paths = [
        r"C:\Program Files\LibreOffice\program\soffice.exe",
        r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
    ]
    for p in win_paths:
        if os.path.exists(p):
            return p
    return None


def find_ffmpeg() -> str | None:
    found = shutil.which("ffmpeg")
    if found:
        return found
    win_paths = [
        r"C:\ffmpeg\bin\ffmpeg.exe",
        r"C:\Program Files\ffmpeg\bin\ffmpeg.exe",
    ]
    for p in win_paths:
        if os.path.exists(p):
            return p
    return None


def get_system_capabilities() -> dict:
    return {
        "libreoffice": bool(find_libreoffice()),
        "ffmpeg": bool(find_ffmpeg()),
        "playwright": HAS_PLAYWRIGHT,
        "yt_dlp": HAS_YTDLP,
        "pdf2docx": HAS_PDF2DOCX,
    }


def _text_to_pdf(text: str, output_path: Path, title: str = "FormatoCircle PRO") -> Path:
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()
    pdf.set_font("Helvetica", size=11)
    safe_text = text.encode("latin-1", "replace").decode("latin-1")
    for line in safe_text.splitlines():
        if not line.strip():
            pdf.ln(5)
        else:
            pdf.multi_cell(0, 6, line)
    pdf.output(str(output_path))
    return output_path


def _extract_pdf_text(pdf_path: Path) -> str:
    reader = PdfReader(str(pdf_path))
    chunks = []
    for idx, page in enumerate(reader.pages, start=1):
        txt = page.extract_text() or ""
        chunks.append(f"--- Página {idx} ---\n{txt}")
    return "\n\n".join(chunks).strip()


def _convert_with_libreoffice(input_path: Path, target_ext: str, output_path: Path) -> Path:
    soffice = find_libreoffice()
    if not soffice:
        raise RuntimeError(
            "Para esta conversión exacta se requiere LibreOffice instalado en el servidor/PC."
        )
    with tempfile.TemporaryDirectory() as tmpdir:
        cmd = [
            soffice,
            "--headless",
            "--convert-to",
            target_ext,
            "--outdir",
            tmpdir,
            str(input_path),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
        if proc.returncode != 0:
            raise RuntimeError(f"Error en LibreOffice: {proc.stderr or proc.stdout}")
        generated = list(Path(tmpdir).glob(f"*.{target_ext}"))
        if not generated:
            generated = [p for p in Path(tmpdir).iterdir() if p.is_file()]
        if not generated:
            raise RuntimeError("LibreOffice no generó ningún archivo de salida.")
        shutil.move(str(generated[0]), str(output_path))
    return output_path


def _convert_image(input_path: Path, target_ext: str, output_path: Path) -> Path:
    if target_ext == "pdf":
        with Image.open(input_path) as img:
            rgb = img.convert("RGB")
            rgb.save(output_path, "PDF", resolution=150.0)
        return output_path

    fmt_map = {
        "jpg": "JPEG",
        "jpeg": "JPEG",
        "png": "PNG",
        "webp": "WEBP",
        "bmp": "BMP",
        "gif": "GIF",
        "ico": "ICO",
        "tiff": "TIFF",
    }
    pil_fmt = fmt_map.get(target_ext)
    if not pil_fmt:
        raise ValueError(f"Formato de imagen no soportado: {target_ext}")

    with Image.open(input_path) as img:
        if pil_fmt in {"JPEG", "BMP"} and img.mode in {"RGBA", "LA", "P"}:
            bg = Image.new("RGB", img.size, (255, 255, 255))
            if img.mode == "P":
                img = img.convert("RGBA")
            bg.paste(img, mask=img.split()[-1] if "A" in img.mode else None)
            img = bg
        elif pil_fmt != "PNG" and img.mode == "P":
            img = img.convert("RGB")

        if pil_fmt == "ICO":
            img.save(output_path, format="ICO", sizes=[(256, 256), (128, 128), (64, 64), (32, 32)])
        elif pil_fmt == "JPEG":
            img.save(output_path, format="JPEG", quality=92, optimize=True)
        else:
            img.save(output_path, format=pil_fmt)
    return output_path


def _convert_media(input_path: Path, target_ext: str, output_path: Path) -> Path:
    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        raise RuntimeError(
            "Para convertir audio/video se requiere FFmpeg instalado y agregado al PATH."
        )
    cmd = [ffmpeg, "-y", "-i", str(input_path)]
    if target_ext == "mp3":
        cmd += ["-vn", "-acodec", "libmp3lame", "-q:a", "2"]
    elif target_ext == "wav":
        cmd += ["-vn", "-acodec", "pcm_s16le"]
    elif target_ext == "ogg":
        cmd += ["-vn", "-acodec", "libvorbis", "-q:a", "4"]
    elif target_ext == "aac":
        cmd += ["-vn", "-acodec", "aac", "-b:a", "192k"]
    elif target_ext == "flac":
        cmd += ["-vn", "-acodec", "flac"]
    elif target_ext == "mp4":
        cmd += ["-c:v", "libx264", "-preset", "fast", "-crf", "23", "-c:a", "aac", "-b:a", "128k"]
    elif target_ext == "webm":
        cmd += ["-c:v", "libvpx-vp9", "-crf", "32", "-b:v", "0", "-c:a", "libopus"]
    elif target_ext in {"mkv", "avi", "mov"}:
        cmd += ["-c:v", "libx264", "-c:a", "aac"]
    cmd.append(str(output_path))

    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    if proc.returncode != 0 or not output_path.exists():
        raise RuntimeError(f"Error en conversión multimedia: {proc.stderr[-400:]}")
    return output_path


def convert_file(input_path: Path, target_format: str, output_dir: Path, job_id: str, progress_cb=None) -> Path:
    src_ext = input_path.suffix.lstrip(".").lower()
    dst_ext = target_format.lstrip(".").lower()
    output_path = output_dir / f"{job_id}.{dst_ext}"

    if progress_cb:
        progress_cb(15, f"Analizando archivo .{src_ext}...")

    if dst_ext == "zip":
        if progress_cb:
            progress_cb(60, "Empaquetando archivo en ZIP...")
        with zipfile.ZipFile(output_path, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.write(input_path, arcname=input_path.name)
        if progress_cb:
            progress_cb(100, "Archivo comprimido listo.")
        return output_path

    if src_ext == dst_ext:
        shutil.copy2(input_path, output_path)
        if progress_cb:
            progress_cb(100, "Archivo listo.")
        return output_path

    if progress_cb:
        progress_cb(40, f"Convirtiendo de .{src_ext} a .{dst_ext}...")

    # 1. Imágenes
    if src_ext in IMAGE_EXTS and (dst_ext in IMAGE_EXTS or dst_ext == "pdf"):
        res = _convert_image(input_path, dst_ext, output_path)
        if progress_cb:
            progress_cb(100, "Imagen convertida correctamente.")
        return res

    # 2. Audio / Video
    if (src_ext in AUDIO_EXTS or src_ext in VIDEO_EXTS) and (dst_ext in AUDIO_EXTS or dst_ext in VIDEO_EXTS):
        res = _convert_media(input_path, dst_ext, output_path)
        if progress_cb:
            progress_cb(100, "Archivo multimedia convertido.")
        return res

    # 3. PDF -> otros
    if src_ext == "pdf":
        if dst_ext == "docx":
            if HAS_PDF2DOCX:
                cv = Pdf2DocxConverter(str(input_path))
                cv.convert(str(output_path))
                cv.close()
            else:
                text = _extract_pdf_text(input_path)
                doc = Document()
                for line in text.splitlines():
                    doc.add_paragraph(line)
                doc.save(str(output_path))
        elif dst_ext == "txt":
            output_path.write_text(_extract_pdf_text(input_path), encoding="utf-8")
        elif dst_ext == "html":
            text = _extract_pdf_text(input_path)
            escaped = "\n".join(f"<p>{line}</p>" for line in text.splitlines() if line.strip())
            html = f"<!doctype html><html><head><meta charset='utf-8'><title>PDF Convertido</title></head><body>{escaped}</body></html>"
            output_path.write_text(html, encoding="utf-8")
        elif dst_ext in {"xlsx", "csv"}:
            text = _extract_pdf_text(input_path)
            rows = [[line] for line in text.splitlines() if line.strip()]
            df = pd.DataFrame(rows, columns=["Contenido"])
            if dst_ext == "csv":
                df.to_csv(output_path, index=False, encoding="utf-8-sig")
            else:
                df.to_excel(output_path, index=False)
        elif dst_ext in {"jpg", "png", "webp"}:
            if find_libreoffice():
                _convert_with_libreoffice(input_path, dst_ext, output_path)
            else:
                raise RuntimeError("Para exportar páginas de PDF a imagen instala LibreOffice o pdf2image/poppler.")
        else:
            _convert_with_libreoffice(input_path, dst_ext, output_path)

        if progress_cb:
            progress_cb(100, "Conversión desde PDF completada.")
        return output_path

    # 4. Word / Documentos -> otros
    if src_ext in {"docx", "doc", "rtf", "odt"}:
        if dst_ext == "pdf":
            if find_libreoffice():
                _convert_with_libreoffice(input_path, "pdf", output_path)
            elif src_ext == "docx":
                doc = Document(str(input_path))
                full_text = "\n".join(p.text for p in doc.paragraphs)
                _text_to_pdf(full_text, output_path)
            else:
                raise RuntimeError("Instala LibreOffice para convertir archivos .doc/.rtf/.odt a PDF.")
        elif dst_ext == "txt" and src_ext == "docx":
            doc = Document(str(input_path))
            output_path.write_text("\n".join(p.text for p in doc.paragraphs), encoding="utf-8")
        elif dst_ext == "html" and src_ext == "docx":
            doc = Document(str(input_path))
            body = "\n".join(f"<p>{p.text}</p>" for p in doc.paragraphs if p.text.strip())
            output_path.write_text(f"<!doctype html><html><meta charset='utf-8'><body>{body}</body></html>", encoding="utf-8")
        else:
            _convert_with_libreoffice(input_path, dst_ext, output_path)

        if progress_cb:
            progress_cb(100, "Documento convertido.")
        return output_path

    # 5. Excel / CSV -> otros
    if src_ext in {"xlsx", "xls", "csv", "ods"}:
        df = pd.read_csv(input_path) if src_ext == "csv" else pd.read_excel(input_path)
        if dst_ext == "csv":
            df.to_csv(output_path, index=False, encoding="utf-8-sig")
        elif dst_ext == "xlsx":
            df.to_excel(output_path, index=False)
        elif dst_ext == "html":
            html_table = df.to_html(index=False, border=1)
            output_path.write_text(f"<!doctype html><html><meta charset='utf-8'><body>{html_table}</body></html>", encoding="utf-8")
        elif dst_ext == "txt":
            output_path.write_text(df.to_string(index=False), encoding="utf-8")
        elif dst_ext == "json":
            output_path.write_text(df.to_json(orient="records", force_ascii=False, indent=2), encoding="utf-8")
        elif dst_ext == "pdf":
            if find_libreoffice():
                _convert_with_libreoffice(input_path, "pdf", output_path)
            else:
                _text_to_pdf(df.to_string(index=False), output_path)
        else:
            _convert_with_libreoffice(input_path, dst_ext, output_path)

        if progress_cb:
            progress_cb(100, "Hoja de cálculo convertida.")
        return output_path

    # 6. Texto / Markdown / HTML -> otros
    if src_ext in TEXT_EXTS:
        raw_text = input_path.read_text(encoding="utf-8", errors="replace")
        if dst_ext == "txt":
            if src_ext in {"html", "htm"}:
                soup = BeautifulSoup(raw_text, "html.parser")
                output_path.write_text(soup.get_text("\n"), encoding="utf-8")
            else:
                output_path.write_text(raw_text, encoding="utf-8")
        elif dst_ext == "html":
            if src_ext == "md":
                rendered = md_lib.markdown(raw_text, extensions=["tables", "fenced_code"])
                output_path.write_text(f"<!doctype html><html><meta charset='utf-8'><body>{rendered}</body></html>", encoding="utf-8")
            else:
                output_path.write_text(f"<!doctype html><html><meta charset='utf-8'><body><pre>{raw_text}</pre></body></html>", encoding="utf-8")
        elif dst_ext == "docx":
            doc = Document()
            clean = BeautifulSoup(raw_text, "html.parser").get_text("\n") if src_ext in {"html", "htm"} else raw_text
            for line in clean.splitlines():
                doc.add_paragraph(line)
            doc.save(str(output_path))
        elif dst_ext == "pdf":
            if src_ext in {"html", "htm"} and HAS_PLAYWRIGHT:
                with sync_playwright() as p:
                    browser = p.chromium.launch()
                    page = browser.new_page()
                    page.set_content(raw_text, wait_until="networkidle")
                    page.pdf(path=str(output_path), format="A4", print_background=True)
                    browser.close()
            else:
                clean = BeautifulSoup(raw_text, "html.parser").get_text("\n") if src_ext in {"html", "htm"} else raw_text
                _text_to_pdf(clean, output_path)
        else:
            _convert_with_libreoffice(input_path, dst_ext, output_path)

        if progress_cb:
            progress_cb(100, "Archivo de texto convertido.")
        return output_path

    # Respaldo general vía LibreOffice
    _convert_with_libreoffice(input_path, dst_ext, output_path)
    if progress_cb:
        progress_cb(100, "Conversión finalizada.")
    return output_path


def download_from_url(url: str, target_format: str, output_dir: Path, job_id: str, progress_cb=None) -> tuple[Path, str]:
    dst_ext = target_format.lstrip(".").lower()
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError("Ingresa una URL válida que empiece con http:// o https://")

    if progress_cb:
        progress_cb(15, "Conectando con el enlace proporcionado...")

    # Si piden audio/video o es una plataforma multimedia y yt-dlp está disponible
    is_media_target = dst_ext in {"mp4", "mp3", "wav", "webm", "m4a"}
    is_known_media_host = any(
        h in (parsed.netloc or "").lower()
        for h in ("youtube.com", "youtu.be", "vimeo.com", "tiktok.com", "soundcloud.com", "facebook.com", "instagram.com", "x.com", "twitter.com")
    )

    if (is_media_target or is_known_media_host) and HAS_YTDLP:
        if progress_cb:
            progress_cb(35, "Analizando flujo multimedia desde la plataforma...")
        out_tmpl = str(output_dir / f"{job_id}_raw.%(ext)s")
        ydl_opts = {
            "outtmpl": out_tmpl,
            "quiet": True,
            "no_warnings": True,
            "noplaylist": True,
        }
        if dst_ext in {"mp3", "wav", "m4a"}:
            ydl_opts["format"] = "bestaudio/best"
        else:
            ydl_opts["format"] = "best[ext=mp4]/best"

        try:
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(url, download=True)
                downloaded_file = Path(ydl.prepare_filename(info))
                title = re.sub(r"[^\w\s-]", "", info.get("title", "descarga")).strip() or "descarga"
                if progress_cb:
                    progress_cb(75, "Procesando formato final...")
                final_path = output_dir / f"{job_id}.{dst_ext}"
                if downloaded_file.suffix.lstrip(".").lower() == dst_ext:
                    shutil.move(str(downloaded_file), str(final_path))
                else:
                    _convert_media(downloaded_file, dst_ext, final_path)
                    downloaded_file.unlink(missing_ok=True)
                if progress_cb:
                    progress_cb(100, "Descarga multimedia completada.")
                return final_path, f"{title}.{dst_ext}"
        except Exception as e:
            if is_known_media_host:
                raise RuntimeError(f"No se pudo descargar desde esa plataforma (puede requerir sesión o estar protegida): {e}")

    # Descarga directa de archivo o captura web
    if progress_cb:
        progress_cb(45, "Descargando recurso desde la URL...")

    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) FormatoCirclePRO/2.0"}
    resp = requests.get(url, headers=headers, timeout=45, stream=True)
    resp.raise_for_status()

    content_type = (resp.headers.get("Content-Type") or "").lower()
    url_name = Path(parsed.path).name or "archivo_web"

    if "text/html" in content_type and dst_ext == "pdf":
        return web_to_pdf(url, output_dir, job_id, progress_cb=progress_cb)

    raw_ext = Path(url_name).suffix.lstrip(".").lower()
    if not raw_ext:
        if "pdf" in content_type:
            raw_ext = "pdf"
        elif "json" in content_type:
            raw_ext = "json"
        elif "html" in content_type:
            raw_ext = "html"
        elif "image/png" in content_type:
            raw_ext = "png"
        elif "image/jpeg" in content_type:
            raw_ext = "jpg"
        else:
            raw_ext = "bin"

    temp_download = output_dir / f"{job_id}_src.{raw_ext}"
    with open(temp_download, "wb") as f:
        for chunk in resp.iter_content(chunk_size=65536):
            if chunk:
                f.write(chunk)

    if progress_cb:
        progress_cb(75, f"Transformando recurso a .{dst_ext}...")

    if dst_ext == "auto" or raw_ext == dst_ext:
        final_ext = raw_ext if dst_ext == "auto" else dst_ext
        final_path = output_dir / f"{job_id}.{final_ext}"
        shutil.move(str(temp_download), str(final_path))
        if progress_cb:
            progress_cb(100, "Recurso descargado.")
        return final_path, f"{Path(url_name).stem or 'recurso'}.{final_ext}"

    converted = convert_file(temp_download, dst_ext, output_dir, job_id, progress_cb=progress_cb)
    temp_download.unlink(missing_ok=True)
    return converted, f"{Path(url_name).stem or 'recurso'}.{dst_ext}"


def web_to_pdf(url: str, output_dir: Path, job_id: str, full_page: bool = True, progress_cb=None) -> tuple[Path, str]:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError("Ingresa una URL válida que empiece con http:// o https://")

    output_path = output_dir / f"{job_id}.pdf"
    domain_slug = re.sub(r"[^a-zA-Z0-9_-]", "_", parsed.netloc or "pagina_web")

    if progress_cb:
        progress_cb(15, "Abriendo navegador virtual y conectando con el sistema web...")

    if HAS_PLAYWRIGHT:
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                context = browser.new_context(
                    viewport={"width": 1366, "height": 900},
                    user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
                )
                page = context.new_page()
                page.goto(url, wait_until="networkidle", timeout=60000)

                if progress_cb:
                    progress_cb(45, "Renderizando interfaz, estilos y contenido dinámico...")

                if full_page:
                    # Scroll progresivo para activar lazy-loading de sistemas web y páginas largas
                    page.evaluate(
                        """async () => {
                            await new Promise((resolve) => {
                                let totalHeight = 0;
                                const distance = 400;
                                const timer = setInterval(() => {
                                    const scrollHeight = document.body.scrollHeight;
                                    window.scrollBy(0, distance);
                                    totalHeight += distance;
                                    if (totalHeight >= scrollHeight) {
                                        clearInterval(timer);
                                        window.scrollTo(0, 0);
                                        resolve();
                                    }
                                }, 120);
                            });
                        }"""
                    )
                    page.wait_for_timeout(800)

                title = page.title() or domain_slug
                safe_title = re.sub(r"[^\w\s-]", "", title).strip()[:60] or domain_slug

                if progress_cb:
                    progress_cb(80, "Generando documento PDF completo...")

                page.emulate_media(media="screen")
                page.pdf(
                    path=str(output_path),
                    format="A4",
                    print_background=True,
                    margin={"top": "12mm", "right": "10mm", "bottom": "12mm", "left": "10mm"},
                )
                browser.close()

            if progress_cb:
                progress_cb(100, "PDF del sistema web generado al 100%.")
            return output_path, f"{safe_title}.pdf"
        except Exception as e:
            if progress_cb:
                progress_cb(65, f"Playwright no disponible ({e}), usando respaldo de extracción...")

    # Respaldo si Playwright / Chromium aún no está instalado
    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}
    resp = requests.get(url, headers=headers, timeout=30)
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "html.parser")
    for tag in soup(["script", "style", "noscript"]):
        tag.decompose()
    title = soup.title.string.strip() if soup.title and soup.title.string else domain_slug
    safe_title = re.sub(r"[^\w\s-]", "", title).strip()[:60] or domain_slug
    text = f"URL: {url}\nTítulo: {title}\n{'=' * 50}\n\n" + soup.get_text("\n", strip=True)

    if progress_cb:
        progress_cb(85, "Construyendo PDF desde contenido extraído...")
    _text_to_pdf(text, output_path, title=safe_title)
    if progress_cb:
        progress_cb(100, "PDF generado correctamente.")
    return output_path, f"{safe_title}.pdf"
