/* Utilidades compartidas (converters/utils.js) */
(function () {
  'use strict';

  window.H = window.H || {};
  var H = window.H;

  function fcGetExtension(fileOrName) {
    var name = fileOrName && typeof fileOrName === 'object'
      ? (fileOrName.name || '')
      : String(fileOrName || '');
    var clean = name.split(/[\\/]/).pop();
    var idx = clean.lastIndexOf('.');
    if (idx <= 0 || idx === clean.length - 1) return '';
    return clean.slice(idx + 1).trim().toLowerCase();
  }

  function dl(blob, name) {
    if (!blob) throw new Error('No hay ningún archivo para descargar.');
    var finalName = name || 'descarga';
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = finalName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 2000);

    if (typeof window.fcPrepararCompartir === 'function') {
      try {
        window.fcPrepararCompartir(blob, finalName, blob.type || 'application/octet-stream');
      } catch (e) {
        console.warn('No se pudo preparar la barra de compartir:', e);
      }
    }
  }

  function base(f) {
    var rawName = f && typeof f === 'object' ? (f.name || 'archivo') : String(f || 'archivo');
    return rawName.replace(/\.[^.]+$/, '') || 'archivo';
  }

  function cv(canvas, type, q) {
    return new Promise(function (resolve, reject) {
      if (!canvas || typeof canvas.toBlob !== 'function') {
        reject(new Error('No se pudo inicializar el lienzo de imagen.'));
        return;
      }
      canvas.toBlob(function (b) {
        b ? resolve(b) : reject(new Error('No se pudo generar la imagen.'));
      }, type, q);
    });
  }

  function loadImageFallback(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        resolve({
          source: img,
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
          cleanup: null
        });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('No se pudo abrir la imagen ' + (file && file.name ? file.name : 'seleccionada') + '.'));
      };
      img.src = url;
    });
  }

  async function loadDrawable(file) {
    if (typeof createImageBitmap === 'function') {
      try {
        var bmp = await createImageBitmap(file);
        return {
          source: bmp,
          width: bmp.width,
          height: bmp.height,
          cleanup: function () {
            if (typeof bmp.close === 'function') bmp.close();
          }
        };
      } catch (e) {}
    }
    return loadImageFallback(file);
  }

  async function raster(file, type, quality, max, watermark) {
    if (!file) {
      throw new Error('No se recibió un archivo de imagen válido.');
    }

    var drawable;
    try {
      drawable = await loadDrawable(file);
    } catch (e) {
      throw new Error(
        'No se pudo abrir la imagen ' + (file.name || 'archivo') + '. Formato no compatible con este navegador.'
      );
    }

    try {
      var srcW = drawable.width || 1;
      var srcH = drawable.height || 1;
      var scale = max && Math.max(srcW, srcH) > max ? max / Math.max(srcW, srcH) : 1;

      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(srcW * scale));
      c.height = Math.max(1, Math.round(srcH * scale));
      var ctx = c.getContext('2d');
      if (!ctx) {
        throw new Error('No se pudo obtener el contexto 2D del navegador.');
      }

      if (type === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
      }
      ctx.drawImage(drawable.source, 0, 0, c.width, c.height);

      if (watermark) {
        var text = String(watermark);
        var size = Math.max(18, c.width / 18);
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = '#111111';
        ctx.font = 'bold ' + size + 'px sans-serif';
        ctx.translate(c.width / 2, c.height / 2);
        ctx.rotate(-Math.PI / 5);
        ctx.textAlign = 'center';
        var stepX = Math.max(180, ctx.measureText(text).width + 80);
        var stepY = size * 3;
        for (var y = -c.height; y < c.height; y += stepY) {
          for (var x = -c.width; x < c.width; x += stepX) {
            ctx.fillText(text, x, y);
          }
        }
        ctx.restore();
      }

      var outBlob = await cv(c, type, quality || 0.92);
      return { blob: outBlob, w: c.width, h: c.height };
    } finally {
      if (typeof drawable.cleanup === 'function') {
        drawable.cleanup();
      }
    }
  }

  function requireLib(name, ok) {
    if (!ok) {
      throw new Error('No se cargó ' + name + '. Comprueba tu conexión a Internet y recarga la página.');
    }
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"]/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch];
    });
  }

  function printBlob(blob, name) {
    if (!blob) throw new Error('No hay un archivo para imprimir.');
    var url = URL.createObjectURL(blob);
    var w = window.open('', '_blank');
    if (!w || !w.document) {
      URL.revokeObjectURL(url);
      throw new Error('El navegador bloqueó la ventana de impresión. Permite las ventanas emergentes.');
    }

    var scheduleRevoke = function () {
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 15000);
    };

    var type = (blob.type || '').toLowerCase();
    var title = escapeHtml(String(name || 'Documento').replace(/[<>]/g, ''));

    if (type.indexOf('text/') === 0 || /json|csv|xml/.test(type)) {
      w.document.open();
      w.document.write(
        '<!doctype html><html><head><meta charset="utf-8"><title>' + title + '</title>' +
        '<style>body{font:12pt Arial;padding:20mm}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style>' +
        '</head><body>Preparando impresión…</body></html>'
      );
      w.document.close();

      blob.text().then(function (text) {
        if (w.closed || !w.document.body) {
          URL.revokeObjectURL(url);
          return;
        }
        w.document.body.innerHTML = '<pre>' + escapeHtml(text) + '</pre>';
        w.document.title = title;
        w.focus();
        setTimeout(function () {
          try { w.print(); } catch (e) {}
          scheduleRevoke();
        }, 350);
      }).catch(function () {
        URL.revokeObjectURL(url);
      });
      return;
    }

    var body = '';
    if (type.indexOf('image/') === 0) {
      body = '<img src="' + url + '" alt="' + title + '">';
    } else if (type === 'application/pdf' || /\.pdf$/i.test(title)) {
      body = '<iframe src="' + url + '" title="' + title + '"></iframe>';
    } else {
      w.close();
      URL.revokeObjectURL(url);
      throw new Error('Este tipo de archivo no tiene vista de impresión. Convierte primero a PDF.');
    }

    w.document.open();
    w.document.write(
      '<!doctype html><html><head><meta charset="utf-8"><title>' + title + '</title>' +
      '<style>@page{margin:10mm}html,body{margin:0;width:100%;height:100%;font-family:Arial}' +
      'img{display:block;max-width:100%;max-height:96vh;margin:auto;object-fit:contain}' +
      'iframe{border:0;width:100%;height:100vh}</style></head><body>' + body + '</body></html>'
    );
    w.document.close();
    w.focus();

    if (type.indexOf('image/') === 0) {
      var img = w.document.querySelector('img');
      if (img) {
        img.onload = function () {
          setTimeout(function () {
            try { w.print(); } catch (e) {}
            scheduleRevoke();
          }, 300);
        };
      }
    } else {
      setTimeout(function () {
        try { w.print(); } catch (e) {}
        scheduleRevoke();
      }, 900);
    }
  }

  window.H = H;
  window.fcGetExtension = fcGetExtension;
  window.dl = dl;
  window.base = base;
  window.cv = cv;
  window.raster = raster;
  window.requireLib = requireLib;
  window.printBlob = printBlob;
})();