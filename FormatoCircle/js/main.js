/* Arranque y utilidades de integración de FormatoCircle (js/main.js) */
(function () {
  'use strict';

  var ultimoArchivoCompartible = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function setRingProgress(ratio, active) {
    var prog = byId('prog');
    var fg = byId('fg');
    if (prog) {
      prog.classList.toggle('working', Boolean(active) && !prefersReducedMotion());
    }
    if (!fg) return;
    var clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
    var circumference = 283;
    fg.style.strokeDashoffset = String(circumference * (1 - clamped));
  }

  function cargarArchivoExterno(file) {
    if (!file) return;
    ultimoArchivoCompartible = file;
    if (typeof window.setFiles === 'function') {
      window.setFiles([file]);
    }
    if (typeof window.openUniversal === 'function') {
      window.openUniversal([file]);
    }
  }

  window.fcSetRingProgress = setRingProgress;

  window.fcPrepararCompartir = function (blobOrFile, nombreArchivo, mimeType) {
    var shareBar = byId('shareBar');
    var btnNative = byId('btnShareNative');
    var btnWA = byId('btnShareWhatsApp');
    var btnGmail = byId('btnShareGmail');
    if (!shareBar || !blobOrFile) return;

    var nombre = nombreArchivo || (blobOrFile && blobOrFile.name) || 'archivo_convertido';
    var tipo = mimeType || (blobOrFile && blobOrFile.type) || 'application/octet-stream';
    var fileObj = blobOrFile instanceof File
      ? blobOrFile
      : new File([blobOrFile], nombre, { type: tipo });

    ultimoArchivoCompartible = fileObj;
    shareBar.hidden = false;

    var texto = encodeURIComponent('Te comparto "' + nombre + '" convertido con FormatoCircle.');
    var asunto = encodeURIComponent('Archivo convertido: ' + nombre);

    if (btnWA) {
      btnWA.href = 'https://api.whatsapp.com/send?text=' + texto;
    }
    if (btnGmail) {
      btnGmail.href = 'https://mail.google.com/mail/?view=cm&fs=1&su=' + asunto + '&body=' + texto;
    }
    if (btnNative) {
      btnNative.onclick = async function () {
        if (navigator.canShare && navigator.canShare({ files: [fileObj] })) {
          try {
            await navigator.share({
              title: nombre,
              text: 'Compartido desde FormatoCircle',
              files: [fileObj]
            });
            return;
          } catch (e) {
            if (e && e.name === 'AbortError') return;
          }
        }
        if (navigator.share) {
          try {
            await navigator.share({
              title: nombre,
              text: 'Archivo "' + nombre + '" generado en FormatoCircle.'
            });
            return;
          } catch (e2) {
            if (e2 && e2.name === 'AbortError') return;
          }
        }
        if (typeof window.dl === 'function') {
          window.dl(fileObj, nombre);
        }
      };
    }
  };

  function registrarAperturaArchivos() {
    if ('launchQueue' in window && typeof window.launchQueue.setConsumer === 'function') {
      window.launchQueue.setConsumer(async function (launchParams) {
        if (!launchParams || !launchParams.files || !launchParams.files.length) return;
        try {
          var filesArr = [];
          for (var i = 0; i < launchParams.files.length; i++) {
            filesArr.push(await launchParams.files[i].getFile());
          }
          cargarArchivoExterno(filesArr[0]);
        } catch (err) {
          console.warn('Error al leer archivo abierto desde el sistema:', err);
        }
      });
    }
  }

  async function leerArchivoCompartidoSW() {
    if (!location.search.includes('shared=1') || !('caches' in window)) return;
    try {
      var tempCache = await caches.open('fc-shared-temp');
      var res = await tempCache.match('/__shared_file__');
      if (!res) return;
      var blob = await res.blob();
      var rawName = res.headers.get('X-File-Name');
      var fileName = rawName ? decodeURIComponent(rawName) : 'archivo_compartido';
      var file = new File([blob], fileName, { type: blob.type || 'application/octet-stream' });
      await tempCache.delete('/__shared_file__');
      history.replaceState(null, '', location.pathname || './index.html');
      cargarArchivoExterno(file);
    } catch (err) {
      console.warn('No se pudo recuperar el archivo compartido:', err);
    }
  }

  function start() {
    if (typeof window.build === 'function') window.build();
    var actsEl = byId('acts');
    if (actsEl) actsEl.hidden = true;

    registrarAperturaArchivos();
    leerArchivoCompartidoSW();

    if (
      'serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
    ) {
      navigator.serviceWorker.register('./sw.js').catch(function (e) {
        console.warn('Service Worker:', e);
      });
    }

    var handlers = typeof window.H === 'object' && window.H ? window.H : {};
    console.info('FormatoCircle listo. Herramientas cargadas:', Object.keys(handlers).length);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();