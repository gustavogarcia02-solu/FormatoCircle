# Despliegue real de FormatoCircle

## Arquitectura
- Frontend estático: GitHub Pages (se conserva el repositorio actual).
- API: VPS Ubuntu con Docker y Docker Compose.
- Sin base de datos en esta etapa: los archivos se procesan en carpetas temporales.

## VPS recomendado para comenzar
- Ubuntu 24.04 LTS x64.
- 4 vCPU, 8 GB RAM, 80 GB SSD (mínimo práctico para Office + FFmpeg; más memoria si habrá vídeos grandes o varios usuarios simultáneos).
- Dominio o subdominio para API, por ejemplo `api.tudominio.com`.

## Pasos de puesta en marcha
1. Crear VPS e instalar Docker Engine + Docker Compose Plugin.
2. Copiar la carpeta `FormatoCircle/backend` al VPS.
3. Ajustar `backend/.env.example`: `CORS_ORIGINS` debe contener el dominio real del frontend, sin `*` en producción.
4. Ejecutar `docker compose up --build -d` dentro de `backend/`.
5. Configurar proxy inverso HTTPS (Caddy o Nginx + Let's Encrypt) hacia `127.0.0.1:8000`.
6. Probar `https://api.tudominio.com/api/health`.
7. Editar `FormatoCircle/js/config.js` y asignar `apiUrl: 'https://api.tudominio.com'`.
8. Publicar los archivos del frontend en GitHub Pages.

## Limpieza temporal
La API borra los archivos de trabajo al finalizar la descarga. Como respaldo, programar una llamada periódica a `DELETE /api/jobs/cleanup` para eliminar trabajos antiguos.

## Antes de abrir al público
Agregar autenticación o límites de uso, rate limiting, límite de concurrencia, protección contra archivos maliciosos, monitoreo, copias de seguridad de configuración y pruebas de carga. No guardar archivos personales de forma permanente.
