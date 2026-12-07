# FormatCircle

Conversor universal de extensiones con menú circular interactivo (**Anverso / Reverso**), perfiles por tipo de archivo y backend en **Python / FastAPI**.

## Ejecución en local

1. Instala las dependencias:
   ```bash
   pip install -r backend/requirements.txt
   ```
2. Inicia la API de FastAPI:
   ```bash
   uvicorn backend.main:app --reload --port 8000
   ```
3. Abre `frontend/index.html` con un servidor local (por ejemplo Live Server o `python -m http.server 3000 -d frontend`).
