import os
import threading
import time
import uuid
from pathlib import Path

from flask import Flask, jsonify, render_template, request, send_file
from werkzeug.utils import secure_filename

from converters import (
    convert_file,
    download_from_url,
    get_system_capabilities,
    web_to_pdf,
)

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
OUTPUT_DIR = BASE_DIR / "outputs"
UPLOAD_DIR.mkdir(exist_ok=True)
OUTPUT_DIR.mkdir(exist_ok=True)

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 250 * 1024 * 1024  # 250 MB

JOBS: dict[str, dict] = {}
JOBS_LOCK = threading.Lock()


def update_job(job_id: str, **kwargs):
    with JOBS_LOCK:
        if job_id in JOBS:
            JOBS[job_id].update(kwargs)


def create_job(kind: str, label: str) -> str:
    job_id = uuid.uuid4().hex
    with JOBS_LOCK:
        JOBS[job_id] = {
            "id": job_id,
            "kind": kind,
            "label": label,
            "status": "running",
            "progress": 5,
            "message": "Iniciando tarea...",
            "download_url": None,
            "preview_url": None,
            "filename": None,
            "error": None,
            "created_at": time.time(),
        }
    return job_id


@app.route("/")
def index():
    return render_template("index.html", capabilities=get_system_capabilities())


@app.route("/api/capabilities")
def capabilities():
    return jsonify(get_system_capabilities())


@app.route("/api/convert", methods=["POST"])
def api_convert():
    if "file" not in request.files:
        return jsonify({"error": "No se recibió ningún archivo."}), 400

    file = request.files["file"]
    target_format = (request.form.get("target_format") or "").strip().lower()
    if not file or not file.filename:
        return jsonify({"error": "Selecciona un archivo válido."}), 400
    if not target_format:
        return jsonify({"error": "Selecciona el formato de salida."}), 400

    original_name = secure_filename(file.filename) or "archivo"
    job_id = create_job("file", f"{original_name} → .{target_format.upper()}")
    saved_path = UPLOAD_DIR / f"{job_id}_{original_name}"
    file.save(saved_path)

    out_stem = Path(original_name).stem or "convertido"
    download_name = f"{out_stem}.{target_format}"

    def worker():
        try:
            def on_progress(pct: int, msg: str):
                update_job(job_id, progress=pct, message=msg)

            out_path = convert_file(saved_path, target_format, OUTPUT_DIR, job_id, progress_cb=on_progress)
            update_job(
                job_id,
                status="done",
                progress=100,
                message="¡Conversión completada al 100%!",
                filename=download_name,
                download_url=f"/download/{out_path.name}?name={download_name}",
                preview_url=f"/preview/{out_path.name}",
            )
        except Exception as exc:
            update_job(job_id, status="error", error=str(exc), message="Error en la conversión")
        finally:
            saved_path.unlink(missing_ok=True)

    threading.Thread(target=worker, daemon=True).start()
    return jsonify({"job_id": job_id})


@app.route("/api/url-download", methods=["POST"])
def api_url_download():
    data = request.get_json(silent=True) or request.form
    url = (data.get("url") or "").strip()
    target_format = (data.get("target_format") or "auto").strip().lower()

    if not url:
        return jsonify({"error": "Ingresa un enlace URL válido."}), 400

    job_id = create_job("url_download", f"Enlace → {target_format.upper()}")

    def worker():
        try:
            def on_progress(pct: int, msg: str):
                update_job(job_id, progress=pct, message=msg)

            out_path, final_name = download_from_url(url, target_format, OUTPUT_DIR, job_id, progress_cb=on_progress)
            update_job(
                job_id,
                status="done",
                progress=100,
                message="¡Descarga y conversión completadas al 100%!",
                filename=final_name,
                download_url=f"/download/{out_path.name}?name={final_name}",
                preview_url=f"/preview/{out_path.name}",
            )
        except Exception as exc:
            update_job(job_id, status="error", error=str(exc), message="No se pudo procesar el enlace")

    threading.Thread(target=worker, daemon=True).start()
    return jsonify({"job_id": job_id})


@app.route("/api/web-to-pdf", methods=["POST"])
def api_web_to_pdf():
    data = request.get_json(silent=True) or request.form
    url = (data.get("url") or "").strip()
    full_page = bool(data.get("full_page", True))

    if not url:
        return jsonify({"error": "Ingresa la URL del sistema web o página."}), 400

    job_id = create_job("web_pdf", f"Sistema Web → PDF ({url})")

    def worker():
        try:
            def on_progress(pct: int, msg: str):
                update_job(job_id, progress=pct, message=msg)

            out_path, final_name = web_to_pdf(url, OUTPUT_DIR, job_id, full_page=full_page, progress_cb=on_progress)
            update_job(
                job_id,
                status="done",
                progress=100,
                message="¡Sistema web transformado a PDF al 100%!",
                filename=final_name,
                download_url=f"/download/{out_path.name}?name={final_name}",
                preview_url=f"/preview/{out_path.name}",
            )
        except Exception as exc:
            update_job(job_id, status="error", error=str(exc), message="Error al convertir la web a PDF")

    threading.Thread(target=worker, daemon=True).start()
    return jsonify({"job_id": job_id})


@app.route("/api/job/<job_id>")
def api_job_status(job_id: str):
    with JOBS_LOCK:
        job = JOBS.get(job_id)
    if not job:
        return jsonify({"error": "Tarea no encontrada."}), 404
    return jsonify(job)


@app.route("/download/<path:filename>")
def download_file(filename: str):
    safe_name = Path(filename).name
    file_path = OUTPUT_DIR / safe_name
    if not file_path.exists():
        return "Archivo no encontrado", 404
    download_name = request.args.get("name") or safe_name
    return send_file(file_path, as_attachment=True, download_name=download_name)


@app.route("/preview/<path:filename>")
def preview_file(filename: str):
    safe_name = Path(filename).name
    file_path = OUTPUT_DIR / safe_name
    if not file_path.exists():
        return "Archivo no encontrado", 404
    return send_file(file_path, as_attachment=False)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
