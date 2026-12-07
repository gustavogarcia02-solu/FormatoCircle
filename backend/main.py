import io
import json
import os
import zipfile
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from PIL import Image

app = FastAPI(title="FormatCircle API", version="1.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tiff", ".ico", ".ppm", ".tga"}
TEXT_LIKE_EXTS = {
    ".txt", ".md", ".markdown", ".csv", ".tsv", ".json", ".jsonl",
    ".log", ".html", ".htm", ".xml", ".yaml", ".yml", ".ini", ".cfg",
    ".srt", ".vtt", ".svg", ".py", ".js", ".ts", ".css", ".sql", ".c", ".cpp", ".java"
}

FORMAT_MIME = {
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "webp": "image/webp",
    "gif": "image/gif",
    "bmp": "image/bmp",
    "tiff": "image/tiff",
    "ico": "image/x-icon",
    "pdf": "application/pdf",
    "txt": "text/plain; charset=utf-8",
    "md": "text/markdown; charset=utf-8",
    "csv": "text/csv; charset=utf-8",
    "tsv": "text/tab-separated-values; charset=utf-8",
    "json": "application/json; charset=utf-8",
    "html": "text/html; charset=utf-8",
    "xml": "application/xml; charset=utf-8",
    "yaml": "text/yaml; charset=utf-8",
    "srt": "text/plain; charset=utf-8",
    "vtt": "text/vtt; charset=utf-8",
    "svg": "image/svg+xml; charset=utf-8",
    "zip": "application/zip",
}


@app.get("/api/health")
def health():
    return {"status": "ok", "app": "FormatCircle"}


@app.post("/api/convert")
async def convert_file(
    file: UploadFile = File(...),
    target_format: str = Form(...),
    quality: int = Form(85),
    max_width: int = Form(0),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Nombre de archivo invalido.")

    target = target_format.lower().lstrip(".").strip()
    if not target:
        raise HTTPException(status_code=400, detail="Formato destino no especificado.")

    base_name, orig_ext = os.path.splitext(file.filename)
    orig_ext = orig_ext.lower()
    raw_bytes = await file.read()

    if not raw_bytes:
        raise HTTPException(status_code=400, detail="El archivo esta vacio.")

    quality = max(10, min(100, quality))

    # 1. Empaquetar cualquier archivo en ZIP si el destino es ZIP
    if target == "zip":
        mem_zip = io.BytesIO()
        with zipfile.ZipFile(mem_zip, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.writestr(file.filename, raw_bytes)
        mem_zip.seek(0)
        return StreamingResponse(
            mem_zip,
            media_type=FORMAT_MIME["zip"],
            headers={"Content-Disposition": f'attachment; filename="{base_name}_convertido.zip"'},
        )

    # 2. Conversión de imágenes y exportación a PDF
    pil_targets = {"png", "jpg", "jpeg", "webp", "gif", "bmp", "tiff", "ico", "pdf"}
    if orig_ext in IMAGE_EXTS and target in pil_targets:
        try:
            img = Image.open(io.BytesIO(raw_bytes))

            if max_width and max_width > 0 and img.width > max_width:
                ratio = max_width / float(img.width)
                new_height = max(1, int(img.height * ratio))
                img = img.resize((max_width, new_height), Image.Resampling.LANCZOS)

            if target == "ico" and max(img.size) > 256:
                img.thumbnail((256, 256), Image.Resampling.LANCZOS)

            output = io.BytesIO()
            pil_format = "JPEG" if target in {"jpg", "jpeg"} else target.upper()

            if pil_format in {"JPEG", "PDF"}:
                if img.mode in ("RGBA", "LA", "P"):
                    bg = Image.new("RGB", img.size, (255, 255, 255))
                    if img.mode == "P":
                        img = img.convert("RGBA")
                    mask = img.split()[-1] if "A" in img.mode else None
                    bg.paste(img, mask=mask)
                    img = bg
                else:
                    img = img.convert("RGB")

            save_kwargs = {}
            if pil_format in {"JPEG", "WEBP"}:
                save_kwargs["quality"] = quality
            if pil_format == "WEBP":
                save_kwargs["method"] = 4

            img.save(output, format=pil_format, **save_kwargs)
            output.seek(0)

            out_ext = "jpg" if target == "jpeg" else target
            out_filename = f"{base_name}_convertido.{out_ext}"
            media_type = FORMAT_MIME.get(out_ext, "application/octet-stream")

            return StreamingResponse(
                output,
                media_type=media_type,
                headers={"Content-Disposition": f'attachment; filename="{out_filename}"'},
            )
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Error al convertir imagen: {exc}")

    # 3. Conversión de texto, datos, subtítulos, código y marcado
    text_targets = {"txt", "md", "csv", "tsv", "json", "html", "xml", "yaml", "srt", "vtt", "svg"}
    if orig_ext in TEXT_LIKE_EXTS and target in text_targets:
        text_content = raw_bytes.decode("utf-8", errors="replace")

        if target == "html" and orig_ext not in {".html", ".htm"}:
            escaped = (
                text_content.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
            )
            transformed = (
                "<!DOCTYPE html><html><head><meta charset='utf-8'></head>"
                f"<body><pre>{escaped}</pre></body></html>"
            )
        elif target == "json" and orig_ext != ".json":
            if orig_ext == ".csv":
                import csv
                reader = csv.DictReader(io.StringIO(text_content))
                rows = list(reader)
                transformed = json.dumps(rows, ensure_ascii=False, indent=2)
            else:
                lines = [line for line in text_content.splitlines() if line.strip()]
                transformed = json.dumps(
                    {"source": file.filename, "lines": lines},
                    ensure_ascii=False,
                    indent=2,
                )
        elif target == "csv" and orig_ext == ".json":
            import csv
            data = json.loads(text_content)
            out_csv = io.StringIO()
            if isinstance(data, list) and data and isinstance(data[0], dict):
                fieldnames = list(data[0].keys())
                writer = csv.DictWriter(out_csv, fieldnames=fieldnames)
                writer.writeheader()
                writer.writerows(data)
            else:
                writer = csv.writer(out_csv)
                writer.writerow(["contenido"])
                lines = data if isinstance(data, list) else [json.dumps(data, ensure_ascii=False)]
                for item in lines:
                    writer.writerow([item if isinstance(item, str) else json.dumps(item, ensure_ascii=False)])
            transformed = out_csv.getvalue()
        elif target == "vtt" and orig_ext == ".srt":
            vtt_body = text_content.replace(",", ".")
            transformed = f"WEBVTT\n\n{vtt_body}"
        elif target == "srt" and orig_ext == ".vtt":
            lines = [ln for ln in text_content.splitlines() if not ln.strip().startswith("WEBVTT")]
            transformed = "\n".join(lines).replace(".", ",")
        else:
            transformed = text_content

        out_buf = io.BytesIO(transformed.encode("utf-8"))
        out_filename = f"{base_name}_convertido.{target}"
        return StreamingResponse(
            out_buf,
            media_type=FORMAT_MIME.get(target, "text/plain; charset=utf-8"),
            headers={"Content-Disposition": f'attachment; filename="{out_filename}"'},
        )

    raise HTTPException(
        status_code=400,
        detail=(
            f"Conversion directa de '{orig_ext or 'archivo'}' a '.{target}' aun no esta habilitada "
            "en este motor base (para video/audio/CAD/Office se requiere FFmpeg o LibreOffice)."
        ),
    )