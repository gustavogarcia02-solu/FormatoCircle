# FormatoCircle PRO

Convertidor universal de archivos, descargador de enlaces y conversor completo de páginas/sistemas web a PDF.

## Instalación en Windows / Linux

```bash
python -m venv venv
# Windows:
venv\Scripts\activate
# Linux/Mac:
source venv/bin/activate

pip install -r requirements.txt
playwright install chromium
```

### Herramientas recomendadas en el sistema
- **LibreOffice**: necesario para conversiones fieles entre `.doc`, `.docx`, `.xls`, `.xlsx`, `.ppt`, `.pptx` y `.pdf`.
- **FFmpeg**: necesario para convertir audio y video (`MP3`, `WAV`, `OGG`, `AAC`, `FLAC`, `MP4`, `WEBM`, `MKV`, `AVI`, `MOV`).

## Ejecución

```bash
python app.py
```

Abre en el navegador: `http://127.0.0.1:5000`
