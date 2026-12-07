/* Cliente de la API FormatoCircle. Configura FC_API_URL con la URL HTTPS del VPS. */
(function () {
  'use strict';
  var config = window.FC_CONFIG || {};
  var baseUrl = String(config.apiUrl || '').replace(/\/$/, '');
  window.fcBackendAvailable = async function () {
    if (!baseUrl) return false;
    try {
      var r = await fetch(baseUrl + '/api/health', { method: 'GET', cache: 'no-store' });
      return r.ok && (await r.json()).ok === true;
    } catch (_) { return false; }
  };
  window.fcConvertirEnServidor = async function (file, target, options) {
    if (!baseUrl) throw new Error('El servidor de conversiones todavía no está configurado.');
    if (!(file instanceof File)) throw new Error('Selecciona un archivo válido.');
    var form = new FormData();
    form.append('file', file, file.name);
    form.append('target', String(target || '').replace(/^\./, '').toLowerCase());
    form.append('quality', String((options && options.quality) || 90));
    if (options && typeof options.onProgress === 'function') options.onProgress(5, 'Enviando archivo al servidor…');
    var response = await fetch(baseUrl + '/api/convert', { method: 'POST', body: form });
    if (!response.ok) {
      var detail = 'Error del servidor (' + response.status + ')';
      try { var body = await response.json(); detail = body.detail || detail; } catch (_) {}
      throw new Error(detail);
    }
    var blob = await response.blob();
    if (!blob || !blob.size) throw new Error('El servidor devolvió un archivo vacío.');
    var disposition = response.headers.get('Content-Disposition') || '';
    var match = disposition.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i);
    var name = match ? decodeURIComponent(match[1] || match[2]) : (file.name.replace(/\.[^.]+$/, '') + '.' + form.get('target'));
    if (options && typeof options.onProgress === 'function') options.onProgress(100, 'Conversión completada.');
    return { blob: blob, fileName: name };
  };
})();
