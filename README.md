# FormatoCircle

Aplicación web de conversión de archivos. El proyecto se divide en:

- `FormatoCircle/`: frontend web publicable en GitHub Pages.
- `FormatoCircle/backend/`: API Docker para conversiones avanzadas con LibreOffice, FFmpeg, Poppler, pypdf, Pillow y Tesseract.
- `DEPLOYMENT.md`: guía para desplegar el backend en un VPS.

## Estado de la integración
El frontend incluye el cliente de API (`js/backend.js`) y la ventana de conversión puede usar el servidor para las combinaciones habilitadas. Para activar conversiones del VPS, configura `apiUrl` en `FormatoCircle/js/config.js` después de desplegar la API.

No se requiere base de datos para convertir archivos. Las conversiones que no estén implementadas devuelven un error explícito; la aplicación no debe cambiar la extensión para simular una conversión.

Consulta `FormatoCircle/backend/README.md` y `DEPLOYMENT.md` antes de producción.
