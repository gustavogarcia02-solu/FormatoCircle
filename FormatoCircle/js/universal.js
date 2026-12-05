/* Ventana de trabajo independiente para seleccionar, convertir, descargar e imprimir (js/universal.js) */
(function () {
  'use strict';

  var modal = null;
  var activeAction = '';
  var chosen = [];

  var universalMap = {
    pdf: ['PDF a TXT', 'PDF a JPG', 'PDF a PNG', 'PDF a Word', 'PDF a Excel', 'Comprimir PDF', 'Unir PDF', 'Dividir PDF', 'Rotar PDF', 'Extraer páginas', 'Eliminar páginas'],
    docx: ['Word a PDF', 'Word a TXT', 'Word a HTML'],
    doc: ['Word a PDF'],
    odt: ['Word a PDF', 'Word a TXT'],
    rtf: ['Word a PDF', 'Word a TXT'],
    txt: ['TXT a Word', 'TXT a JSON'],
    html: ['HTML a Word'],
    htm: ['HTML a Word'],
    json: ['JSON a Excel', 'JSON a TXT'],
    xlsx: ['Excel a PDF', 'Excel a CSV', 'Excel a TXT', 'Excel a JSON', 'Excel a HTML'],
    xls: ['Excel a PDF', 'Excel a CSV', 'Excel a TXT', 'Excel a JSON', 'Excel a HTML'],
    ods: ['Excel a PDF', 'Excel a CSV', 'Excel a JSON', 'Excel a HTML'],
    csv: ['CSV a Excel', 'CSV a PDF'],
    jpg: ['JPG a PNG', 'JPG a WEBP', 'Imagen a PDF', 'Reducir tamaño', 'Redimensionar imagen', 'Agregar marca de agua', 'Crear ZIP'],
    jpeg: ['JPEG a PNG', 'JPG a WEBP', 'Imagen a PDF', 'Reducir tamaño', 'Redimensionar imagen', 'Agregar marca de agua', 'Crear ZIP'],
    png: ['PNG a JPG', 'PNG a WEBP', 'Imagen a PDF', 'Reducir tamaño', 'Redimensionar imagen', 'Agregar marca de agua', 'Crear ZIP'],
    webp: ['WEBP a JPG', 'WEBP a PNG', 'Imagen a PDF', 'Reducir tamaño', 'Redimensionar imagen', 'Agregar marca de agua', 'Crear ZIP'],
    bmp: ['BMP a JPG', 'Imagen a PDF', 'Reducir tamaño', 'Redimensionar imagen', 'Agregar marca de agua', 'Crear ZIP'],
    gif: ['GIF a PNG', 'Imagen a PDF', 'Reducir tamaño', 'Redimensionar imagen', 'Agregar marca de agua', 'Crear ZIP'],
    jfif: ['JPG a PNG', 'Imagen a PDF', 'Reducir tamaño', 'Agregar marca de agua']
  };

  var outputTypes = {
    'PDF a TXT': 'TXT',
    'PDF a JPG': 'JPG',
    'PDF a PNG': 'PNG',
    'PDF a imágenes': 'PNG',
    'PDF a Word': 'DOCX',
    'PDF a Excel': 'XLSX',
    'Comprimir PDF': 'PDF optimizado',
    'Unir PDF': 'PDF unido',
    'Dividir PDF': 'PDF por página',
    'Rotar PDF': 'PDF rotado',
    'Extraer páginas': 'PDF extraído',
    'Eliminar páginas': 'PDF editado',
    'Word a PDF': 'PDF',
    'Word a TXT': 'TXT',
    'Word a HTML': 'HTML',
    'TXT a Word': 'DOCX',
    'HTML a Word': 'DOCX',
    'Excel a PDF': 'PDF',
    'Excel a CSV': 'CSV',
    'Excel a TXT': 'TXT',
    'Excel a JSON': 'JSON',
    'Excel a HTML': 'HTML',
    'CSV a Excel': 'XLSX',
    'CSV a PDF': 'PDF',
    'JSON a Excel': 'XLSX',
    'JSON a TXT': 'TXT',
    'TXT a JSON': 'JSON',
    'JPG a PNG': 'PNG',
    'JPEG a PNG': 'PNG',
    'JPG a WEBP': 'WEBP',
    'PNG a JPG': 'JPG',
    'PNG a WEBP': 'WEBP',
    'WEBP a JPG': 'JPG',
    'WEBP a PNG': 'PNG',
    'BMP a JPG': 'JPG',
    'GIF a PNG': 'PNG',
    'Imagen a PDF': 'PDF',
    'Reducir tamaño': 'JPG comprimido',
    'Redimensionar imagen': 'JPG redimensionado',
    'Cambiar resolución': 'JPG redimensionado',
    'Agregar marca de agua': 'JPG con marca',
    'Crear ZIP': 'ZIP'
  };

  var serverActionTargets = {
    'PDF a TXT': { pdf: 'txt' },
    'PDF a Word': { pdf: 'docx' },
    'PDF a JPG': { pdf: 'jpg' },
    'PDF a PNG': { pdf: 'png' },
    'Comprimir PDF': { pdf: 'pdf' },
    'Word a PDF': { doc: 'pdf', docx: 'pdf', odt: 'pdf', rtf: 'pdf' },
    'Word a TXT': { docx: 'txt', odt: 'txt', rtf: 'txt' },
    'Excel a PDF': { xls: 'pdf', xlsx: 'pdf', ods: 'pdf', csv: 'pdf' },
    'Excel a CSV': { xls: 'csv', xlsx: 'csv', ods: 'csv' },
    'Excel a HTML': { xls: 'html', xlsx: 'html', ods: 'html' },
    'CSV a Excel': { csv: 'xlsx' },
    'JPG a PNG': { jpg: 'png', jpeg: 'png' },
    'JPEG a PNG': { jpeg: 'png', jpg: 'png' },
    'PNG a JPG': { png: 'jpg' },
    'WEBP a JPG': { webp: 'jpg' },
    'BMP a JPG': { bmp: 'jpg' },
    'Imagen a PDF': { jpg: 'pdf', jpeg: 'pdf', png: 'pdf', webp: 'pdf', bmp: 'pdf' }
  };

  function getHandlers() {
    return typeof window.H === 'object' && window.H ? window.H : {};
  }

  function getExt(file) {
    if (!file || !file.name) return '';
    if (typeof window.fcGetExtension === 'function') {
      return String(window.fcGetExtension(file) || '').toLowerCase();
    }
    var parts = file.name.split('.');
    return parts.length > 1 ? parts.pop().toLowerCase() : '';
  }

  function serverTarget(action, file) {
    var ext = getExt(file);
    var rule = serverActionTargets[action];
    return rule && rule[ext] ? rule[ext] : '';
  }

  function isActionAvailableForFiles(action, fileList) {
    var handlers = getHandlers();
    if (!action || !Array.isArray(fileList) || !fileList.length) return false;
    if (typeof handlers[action] === 'function') return true;
    return fileList.every(function (f) {
      return Boolean(serverTarget(action, f));
    });
  }

  function getGenericOptionsForFiles(fileList) {
    var list = Array.isArray(fileList) ? fileList : [];
    if (!list.length) return [];
    if (list.length > 1) {
      var handlers = getHandlers();
      var multi = [];
      if (typeof handlers['Crear ZIP'] === 'function') multi.push('Crear ZIP');
      if (typeof handlers['Unir PDF'] === 'function' && list.every(function (f) { return getExt(f) === 'pdf'; })) {
        multi.push('Unir PDF');
      }
      if (typeof handlers['Imagen a PDF'] === 'function' && list.every(function (f) {
        return ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif', 'jfif'].indexOf(getExt(f)) > -1;
      })) {
        multi.push('Imagen a PDF');
      }
      return multi;
    }
    var ext = getExt(list[0]);
    var mapped = universalMap[ext] || [];
    var filtered = mapped.filter(function (act) {
      return isActionAvailableForFiles(act, list);
    });
    if (!filtered.length && typeof getHandlers()['Crear ZIP'] === 'function') {
      filtered.push('Crear ZIP');
    }
    return filtered;
  }

  function ensure() {
    if (modal) return;
    modal = document.createElement('section');
    modal.id = 'converterModal';
    modal.className = 'converter-modal';
    modal.hidden = true;
    modal.innerHTML =
      '<div class="converter-window" role="dialog" aria-modal="true" aria-labelledby="converterTitle">' +
        '<div class="converter-top">' +
          '<div>' +
            '<small>FORMATO CIRCLE · ÁREA DE TRABAJO</small>' +
            '<h2 id="converterTitle">Convertidor</h2>' +
            '<p id="converterDesc">Selecciona un archivo para comenzar.</p>' +
          '</div>' +
          '<button type="button" class="pill" id="modalClose">Cerrar ✕</button>' +
        '</div>' +
        '<div class="converter-grid">' +
          '<div class="converter-source">' +
            '<div class="step">01 · ARCHIVO DE ORIGEN</div>' +
            '<label class="upload-zone" id="modalDropZone" for="modalFiles">' +
              '<span class="upload-icon">＋</span>' +
              '<b>Agregar archivo(s)</b>' +
              '<small>Selecciona desde tu dispositivo o arrástralos aquí</small>' +
              '<input id="modalFiles" type="file" multiple>' +
            '</label>' +
            '<div id="fileSummary" class="file-summary">Todavía no has agregado archivos.</div>' +
            '<div class="step">02 · FORMATO O ACCIÓN</div>' +
            '<select id="modalFormat" class="format-select"></select>' +
            '<p class="format-note" id="formatNote">Elige una conversión compatible.</p>' +
            '<button type="button" class="primary" id="modalConvert" disabled>Convertir ahora</button>' +
          '</div>' +
          '<div class="converter-output">' +
            '<div class="step">03 · RESULTADOS</div>' +
            '<div id="modalStatus" class="modal-status">Tus archivos convertidos aparecerán aquí.</div>' +
            '<div id="modalResults" class="modal-results"></div>' +
          '</div>' +
        '</div>' +
        '<div class="converter-foot">Procesamiento local en el navegador cuando es compatible; respaldo en servidor si está configurado.</div>' +
      '</div>';

    document.body.appendChild(modal);

    var dropZone = modal.querySelector('#modalDropZone');
    modal.querySelector('#modalClose').addEventListener('click', close);
    modal.addEventListener('click', function (e) {
      if (e.target === modal) close();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal && !modal.hidden) {
        close();
      }
    });

    modal.querySelector('#modalFiles').addEventListener('change', function (e) {
      chosen = Array.from(e.target.files || []);
      renderFiles();
    });

    if (dropZone) {
      ['dragenter', 'dragover'].forEach(function (ev) {
        dropZone.addEventListener(ev, function (e) {
          e.preventDefault();
          dropZone.classList.add('over');
        });
      });
      ['dragleave', 'drop'].forEach(function (ev) {
        dropZone.addEventListener(ev, function (e) {
          e.preventDefault();
          dropZone.classList.remove('over');
        });
      });
      dropZone.addEventListener('drop', function (e) {
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
          chosen = Array.from(e.dataTransfer.files);
          renderFiles();
        }
      });
    }

    modal.querySelector('#modalFormat').addEventListener('change', updateReady);
    modal.querySelector('#modalConvert').addEventListener('click', convert);
  }

  function open(action, files, universal) {
    ensure();
    activeAction = action || '';
    chosen = Array.from(files || []);
    modal.hidden = false;
    document.body.classList.add('modal-open');

    modal.querySelector('#converterTitle').textContent = universal
      ? 'Convertidor universal'
      : (action || 'Convertidor');
    modal.querySelector('#converterDesc').textContent = universal
      ? 'Elige un archivo y FormatoCircle mostrará los formatos y herramientas compatibles.'
      : 'Agrega el archivo que deseas procesar y revisa la salida.';

    modal.querySelector('#modalFiles').value = '';
    modal.querySelector('#modalResults').innerHTML = '';
    modal.querySelector('#modalStatus').textContent = 'Tus archivos convertidos aparecerán aquí.';
    modal.dataset.universal = universal ? '1' : '0';

    fillFormats();
    renderFiles();
    modal.querySelector('#modalFormat').focus();
  }

  function close() {
    if (!modal) return;
    modal.hidden = true;
    document.body.classList.remove('modal-open');
  }

  function fillFormats() {
    var sel = modal.querySelector('#modalFormat');
    sel.innerHTML = '';
    var options = [];

    if (modal.dataset.universal === '1') {
      options = getGenericOptionsForFiles(chosen);
    } else if (activeAction && chosen.length && isActionAvailableForFiles(activeAction, chosen)) {
      options = [activeAction];
    }

    sel.add(new Option(options.length ? 'Selecciona formato o acción' : 'Agrega un archivo compatible', ''));
    options.forEach(function (n) {
      sel.add(new Option((outputTypes[n] ? outputTypes[n] + ' · ' : '') + n, n));
    });
    if (!options.length && chosen.length) {
      sel.add(new Option('Sin conversión directa para este archivo', ''));
    }

    modal.querySelector('#formatNote').textContent = options.length
      ? 'Listo para convertir.'
      : 'Prueba con PDF, DOCX, TXT, HTML, JSON, XLSX, XLS, CSV, JPG, PNG, WEBP, BMP o GIF.';
    updateReady();
  }

  function renderFiles() {
    var summary = modal.querySelector('#fileSummary');
    summary.innerHTML = '';
    if (!chosen.length) {
      summary.textContent = 'Todavía no has agregado archivos.';
      fillFormats();
      return;
    }
    chosen.forEach(function (f) {
      var d = document.createElement('div');
      d.className = 'file-chip';
      d.textContent = '📎 ' + f.name + ' · ' + (f.size / 1024 / 1024).toFixed(2) + ' MB';
      summary.appendChild(d);
    });
    fillFormats();
  }

  function updateReady() {
    modal.querySelector('#modalConvert').disabled =
      !chosen.length || !modal.querySelector('#modalFormat').value;
  }

  function fallbackDownload(blob, filename) {
    if (typeof window.dl === 'function') {
      window.dl(blob, filename);
      return;
    }
    if (typeof window.fcDescargarBlob === 'function') {
      window.fcDescargarBlob(blob, filename);
      return;
    }
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  async function convert() {
    var action = modal.querySelector('#modalFormat').value;
    var handlers = getHandlers();
    if (!action || !chosen.length) return;

    var btn = modal.querySelector('#modalConvert');
    var status = modal.querySelector('#modalStatus');
    var results = modal.querySelector('#modalResults');

    btn.disabled = true;
    results.innerHTML = '';
    status.textContent = 'Procesando ' + chosen.length + ' archivo(s)…';

    try {
      var outputs = [];
      var progress = function (pct, msg) {
        status.textContent = msg || ('Procesando… ' + (pct || 0) + '%');
      };

      if (typeof handlers[action] === 'function') {
        outputs = await handlers[action](chosen, { onProgress: progress });
      } else if (typeof window.fcConvertirEnServidor === 'function') {
        for (var i = 0; i < chosen.length; i++) {
          var target = serverTarget(action, chosen[i]);
          if (!target) {
            throw new Error('La combinación "' + action + '" no está disponible para ' + chosen[i].name + '.');
          }
          var result = await window.fcConvertirEnServidor(chosen[i], target, { onProgress: progress });
          outputs.push({ b: result.blob, n: result.fileName });
        }
      } else {
        throw new Error('No hay motor local ni servidor configurado para esta conversión.');
      }

      if (!Array.isArray(outputs) || !outputs.length) {
        throw new Error('No se generaron archivos.');
      }

      status.textContent = 'Conversión terminada. Revisa tus archivos:';

      outputs.forEach(function (o) {
        var card = document.createElement('div');
        card.className = 'output-card';

        var name = document.createElement('b');
        name.textContent = '✓ ' + o.n;

        var meta = document.createElement('small');
        meta.textContent = ((o.b && o.b.size ? o.b.size : 0) / 1024).toFixed(1) +
          ' KB · ' + ((o.b && o.b.type) || 'archivo');

        var actions = document.createElement('div');
        actions.className = 'output-buttons';

        var down = document.createElement('button');
        down.type = 'button';
        down.className = 'primary';
        down.textContent = 'Descargar';
        down.addEventListener('click', function () {
          try {
            fallbackDownload(o.b, o.n);
          } catch (e) {
            status.textContent = 'No se pudo descargar: ' + (e && e.message ? e.message : e);
          }
        });

        var print = document.createElement('button');
        print.type = 'button';
        print.className = 'pill';
        print.textContent = 'Imprimir';
        print.addEventListener('click', function () {
          try {
            if (typeof window.printBlob === 'function') {
              window.printBlob(o.b, o.n);
            } else {
              fallbackDownload(o.b, o.n);
            }
          } catch (e) {
            status.textContent = e && e.message ? e.message : 'No se pudo imprimir.';
          }
        });

        var share = document.createElement('button');
        share.type = 'button';
        share.className = 'pill';
        share.textContent = 'Compartir';
        share.addEventListener('click', async function () {
          var mime = (o.b && o.b.type) || 'application/octet-stream';
          if (typeof window.fcPrepararCompartir === 'function') {
            window.fcPrepararCompartir(o.b, o.n, mime);
          }
          var fileObj = new File([o.b], o.n, { type: mime });
          if (navigator.canShare && navigator.canShare({ files: [fileObj] })) {
            try {
              await navigator.share({
                title: o.n,
                text: 'Compartido desde FormatoCircle',
                files: [fileObj]
              });
              return;
            } catch (err) {
              if (err && err.name === 'AbortError') return;
            }
          }
          fallbackDownload(o.b, o.n);
        });

        actions.append(down, print, share);
        card.append(name, meta, actions);
        results.appendChild(card);
      });
    } catch (e) {
      status.textContent = 'No se pudo convertir: ' + (e && e.message ? e.message : e);
    } finally {
      updateReady();
    }
  }

  window.openUniversal = function (initialFiles) {
    var list = Array.isArray(initialFiles) && initialFiles.length ? initialFiles : chosen;
    open('', list, true);
  };

  window.openConverter = function (action, fileList) {
    var list = Array.isArray(fileList) && fileList.length ? fileList : chosen;
    open(action, list, false);
  };

  window.fcSyncUniversalFiles = function (fileList) {
    chosen = Array.from(fileList || []);
    if (modal && !modal.hidden) {
      renderFiles();
    }
  };
})();