# FormatoCircle API

Backend de conversiones para desplegar en un VPS mediante Docker. No requiere base de datos.

## Motores incluidos
- LibreOffice: conversiones habituales de Word, Excel y PowerPoint.
- Poppler + pypdf + pdf2docx: texto, páginas rasterizadas, reescritura de PDF y PDF a DOCX (la reconstrucción de diseño puede variar).
- Pillow: formatos de imagen que el codec instalado pueda leer/escribir.
- FFmpeg: audio y vídeo.
- Tesseract en español: motor instalado; falta conectar una operación OCR desde la interfaz.
- 7-Zip: instalado para ampliar operaciones de archivos comprimidos; RAR depende de compatibilidad/licencia del extractor.

## Ejecutar localmente
```bash
docker compose up --build -d
curl http://localhost:8000/api/health
```

## API
`POST /api/convert` multipart/form-data:
- `file`: archivo de origen
- `target`: extensión de destino sin punto (ej. `pdf`, `docx`, `mp3`, `webp`)
- `quality`: calidad opcional 10-100 para JPEG/WEBP

`GET /api/health` informa el estado del servicio y motores.

## Seguridad y despliegue
- Límite inicial de subida: 100 MB (`MAX_UPLOAD_MB`).
- Archivos temporales en volumen Docker; limpiar con `DELETE /api/jobs/cleanup` y programar cron.
- Antes de producción: restringir `CORS_ORIGINS` al dominio real, HTTPS con proxy inverso, autenticación/rate-limit y límites por IP.
- No almacenar documentos personales de usuarios. Los temporales deben borrarse tras la descarga; esta primera base implementa TTL, no borrado inmediato post-descarga.

## Compatibilidad honesta
La API responde con error cuando una combinación no está implementada; no cambia solo la extensión ni entrega un archivo de otro formato. La conversión no garantiza conservar fielmente diseños complejos, macros, fuentes no instaladas, fórmulas o animaciones.
