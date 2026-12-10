import base64
import sys
import uuid
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from flask import Flask, Response, jsonify, render_template, request
from werkzeug.utils import secure_filename

from converters_vercel import (
    build_dni_sheet_bytes,
    convert_bytes,
    crop_image_bytes,
    cut_pdf_bytes,
    fetch_url_bytes,
    merge_pdfs_bytes,
    remove_background_bytes,
    remove_watermark_bytes,
)

app = Flask(
    __name__,
    template_folder=str(BASE_DIR / "templates"),
    static_folder=str(BASE_DIR / "static"),
)
app.config["MAX_CONTENT_LENGTH"] = 25 * 1024 * 1024

RESULTS_CACHE: dict[str, dict] = {}


def _store_result(data_bytes: bytes, filename: str, mime: str = "application/octet-stream") -> dict:
    token = uuid.uuid4().hex
    RESULTS_CACHE[token] = {
        "bytes": data_bytes,
        "filename": filename,
        "mime": mime,
    }
    if len(RESULTS_CACHE) > 30:
        oldest = next(iter(RESULTS_CACHE))
        RESULTS_CACHE.pop(oldest, None)

    b64 = base64.b64encode(data_bytes).decode("ascii")
    return {
        "status": "done",
        "progress": 100,
        "message": "¡Listo para descargar!",
        "filename": filename,
        "download_url": f"/api/download/{token}",
        "preview_url": f"/api/preview/{token}",
        "viewer_url": f"/ver/{token}?name={filename}",
        "data_uri": f"data:{mime};base64,{b64}",
    }


@app.route("/")
def index():
    caps = {
        "libreoffice": False,
        "ffmpeg": False,
        "playwright": False,
        "yt_dlp": False,
        "pdf2docx": False,
        "rembg": False,
        "vercel": True,
    }
    return render_template("index.html", capabilities=caps)


@app.route("/ver/<token>")
def mobile_viewer(token: str):
    item = RESULTS_CACHE.get(token)
    display_name = request.args.get("name") or (item["filename"] if item else "archivo")
    ext = Path(display_name).suffix.lstrip(".").lower()
    preview_url = f"/api/preview/{token}" if item else ""
    download_url = f"/api/download/{token}" if item else ""
    return render_template(
        "viewer.html",
        filename=token,
        display_name=display_name,
        ext=ext,
        preview_url=preview_url,
        download_url=download_url,
    )


@app.route("/api/convert", methods=["POST"])
def api_convert():
    file = request.files.get("file")
    target_format = (request.form.get("target_format") or "").strip().lower()
    if not file or not file.filename:
        return jsonify({"error": "Selecciona un archivo válido."}), 400
    if not target_format:
        return jsonify({"error": "Selecciona el formato de salida."}), 400

    try:
        out_bytes, out_name = convert_bytes(file.read(), secure_filename(file.filename), target_format)
        return jsonify(_store_result(out_bytes, out_name))
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/url-download", methods=["POST"])
def api_url_download():
    data = request.get_json(silent=True) or request.form
    url = (data.get("url") or "").strip()
    target_format = (data.get("target_format") or "auto").strip().lower()
    if not url:
        return jsonify({"error": "Ingresa una URL válida."}), 400
    try:
        raw_bytes, fname = fetch_url_bytes(url)
        if target_format and target_format != "auto":
            out_bytes, out_name = convert_bytes(raw_bytes, fname, target_format)
        else:
            out_bytes, out_name = raw_bytes, fname
        return jsonify(_store_result(out_bytes, out_name))
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/web-to-pdf", methods=["POST"])
def api_web_to_pdf():
    data = request.get_json(silent=True) or request.form
    url = (data.get("url") or "").strip()
    if not url:
        return jsonify({"error": "Ingresa una URL válida."}), 400
    try:
        raw_bytes, fname = fetch_url_bytes(url)
        out_bytes, out_name = convert_bytes(raw_bytes, fname if fname.endswith((".html", ".htm")) else "pagina.html", "pdf")
        return jsonify(_store_result(out_bytes, out_name, "application/pdf"))
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/tool", methods=["POST"])
def api_tool():
    tool = (request.form.get("tool") or "").strip().lower()
    try:
        if tool == "remove_watermark":
            f = request.files.get("file")
            if not f or not f.filename:
                return jsonify({"error": "Sube una imagen."}), 400
            strength = int(request.form.get("strength") or 24)
            out_b, out_n = remove_watermark_bytes(f.read(), secure_filename(f.filename), strength)
            return jsonify(_store_result(out_b, out_n))

        if tool == "remove_bg":
            f = request.files.get("file")
            if not f or not f.filename:
                return jsonify({"error": "Sube una imagen."}), 400
            bg_color = (request.form.get("bg_color") or "transparent").strip().lower()
            out_b, out_n = remove_background_bytes(f.read(), secure_filename(f.filename), bg_color)
            return jsonify(_store_result(out_b, out_n))

        if tool == "merge_pdf":
            files = request.files.getlist("files")
            pdf_list = [f.read() for f in files if f and f.filename]
            if len(pdf_list) < 2:
                return jsonify({"error": "Selecciona al menos 2 archivos PDF."}), 400
            out_b, out_n = merge_pdfs_bytes(pdf_list)
            return jsonify(_store_result(out_b, out_n, "application/pdf"))

        if tool == "cut_pdf":
            f = request.files.get("file")
            if not f or not f.filename:
                return jsonify({"error": "Sube un archivo PDF."}), 400
            pages = (request.form.get("pages") or "1").strip()
            out_b, out_n = cut_pdf_bytes(f.read(), secure_filename(f.filename), pages)
            return jsonify(_store_result(out_b, out_n, "application/pdf"))

        if tool == "crop_image":
            f = request.files.get("file")
            if not f or not f.filename:
                return jsonify({"error": "Sube una imagen."}), 400
            out_b, out_n = crop_image_bytes(
                f.read(),
                secure_filename(f.filename),
                float(request.form.get("left_pct") or 5),
                float(request.form.get("top_pct") or 5),
                float(request.form.get("right_pct") or 95),
                float(request.form.get("bottom_pct") or 95),
            )
            return jsonify(_store_result(out_b, out_n))

        if tool == "dni_builder":
            front = request.files.get("dni_front")
            if not front or not front.filename:
                return jsonify({"error": "Sube el frente del DNI."}), 400
            back = request.files.get("dni_back")
            back_b = back.read() if back and back.filename else None
            out_b, out_n = build_dni_sheet_bytes(
                front.read(),
                back_b,
                (request.form.get("dni_layout") or "standard").strip(),
                (request.form.get("dni_name") or "").strip(),
                (request.form.get("dni_number") or "").strip(),
            )
            return jsonify(_store_result(out_b, out_n, "application/pdf"))

        return jsonify({"error": "Herramienta no reconocida."}), 400
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/download/<token>")
def api_download(token: str):
    item = RESULTS_CACHE.get(token)
    if not item:
        return "El archivo expiró o la instancia se reinició. Vuelve a generar el archivo.", 404
    return Response(
        item["bytes"],
        headers={
            "Content-Type": item["mime"],
            "Content-Disposition": f'attachment; filename="{item["filename"]}"',
        },
    )


@app.route("/api/preview/<token>")
def api_preview(token: str):
    item = RESULTS_CACHE.get(token)
    if not item:
        return "Vista previa no disponible", 404
    ext = Path(item["filename"]).suffix.lstrip(".").lower()
    mime_map = {
        "pdf": "application/pdf",
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "webp": "image/webp",
        "html": "text/html; charset=utf-8",
        "txt": "text/plain; charset=utf-8",
        "json": "application/json; charset=utf-8",
        "csv": "text/csv; charset=utf-8",
    }
    return Response(item["bytes"], headers={"Content-Type": mime_map.get(ext, item["mime"])})