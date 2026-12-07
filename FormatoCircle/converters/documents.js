/* Conversiones locales de Word, Excel, CSV, TXT, HTML y JSON (converters/documents.js) */
(function () {
  'use strict';

  window.H = window.H || {};
  var H = window.H;

  function ensureFiles(fs, msg) {
    var list = Array.isArray(fs) ? fs : Array.prototype.slice.call(fs || []);
    if (!list.length) throw new Error(msg || 'Selecciona al menos un archivo.');
    return list;
  }

  function stem(f) {
    return typeof window.base === 'function' ? window.base(f) : (f.name || 'documento').replace(/\.[^.]+$/, '');
  }

  function report(opts, pct, msg) {
    if (opts && typeof opts.onProgress === 'function') {
      opts.onProgress(Math.max(0, Math.min(100, Math.round(pct))), msg);
    }
  }

  async function extractWordText(file) {
    var ext = typeof window.fcGetExtension === 'function' ? window.fcGetExtension(file) : '';
    if (ext === 'txt' || ext === 'html' || ext === 'htm') {
      var raw = await file.text();
      return ext === 'txt' ? raw : raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    }
    if (ext === 'doc') {
      throw new Error('El formato antiguo .doc requiere el servidor backend; en local solo se admite .docx.');
    }
    if (!window.mammoth) {
      throw new Error('No se cargó la librería Mammoth para leer DOCX.');
    }
    var res = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return res.value || '';
  }

  H['Word a TXT'] = async function (fs, opts) {
    var files = ensureFiles(fs, 'Selecciona un archivo Word (.docx).');
    var out = [];
    for (var i = 0; i < files.length; i++) {
      report(opts, ((i + 1) / files.length) * 90, 'Extrayendo texto de ' + files[i].name + '…');
      var text = await extractWordText(files[i]);
      out.push({ b: new Blob([text], { type: 'text/plain;charset=utf-8' }), n: stem(files[i]) + '.txt' });
    }
    report(opts, 100, 'TXT generado.');
    return out;
  };

  H['Word a HTML'] = async function (fs, opts) {
    var files = ensureFiles(fs, 'Selecciona un archivo Word (.docx).');
    if (!window.mammoth) throw new Error('No se cargó la librería Mammoth.');
    var out = [];
    for (var i = 0; i < files.length; i++) {
      report(opts, ((i + 1) / files.length) * 90, 'Convirtiendo ' + files[i].name + ' a HTML…');
      var res = await window.mammoth.convertToHtml({ arrayBuffer: await files[i].arrayBuffer() });
      var html = '<!doctype html><html><head><meta charset="utf-8"><title>' + stem(files[i]) + '</title></head><body>' + res.value + '</body></html>';
      out.push({ b: new Blob([html], { type: 'text/html;charset=utf-8' }), n: stem(files[i]) + '.html' });
    }
    report(opts, 100, 'HTML generado.');
    return out;
  };

  H['Word a PDF'] = async function (fs, opts) {
    var files = ensureFiles(fs, 'Selecciona un archivo Word (.docx).');
    if (!window.jspdf || !window.jspdf.jsPDF) throw new Error('No se cargó la librería jsPDF.');
    var out = [];
    for (var i = 0; i < files.length; i++) {
      report(opts, ((i + 1) / files.length) * 90, 'Convirtiendo ' + files[i].name + ' a PDF…');
      var text = await extractWordText(files[i]);
      var doc = new window.jspdf.jsPDF();
      doc.setFontSize(11);
      var lines = doc.splitTextToSize(text || 'Documento sin texto extraíble.', 180);
      var y = 18;
      for (var l = 0; l < lines.length; l++) {
        if (y > 280) {
          doc.addPage();
          y = 18;
        }
        doc.text(lines[l], 14, y);
        y += 6;
      }
      out.push({ b: doc.output('blob'), n: stem(files[i]) + '.pdf' });
    }
    report(opts, 100, 'PDF generado.');
    return out;
  };

  H['TXT a Word'] = async function (fs, opts) {
    var files = ensureFiles(fs, 'Selecciona un archivo de texto.');
    if (!window.docx || !window.docx.Document) throw new Error('No se cargó la librería docx.');
    var out = [];
    for (var i = 0; i < files.length; i++) {
      var raw = await files[i].text();
      var clean = raw.replace(/<[^>]+>/g, ' ');
      var paras = clean.split(/\r?\n/).map(function (line) {
        return new window.docx.Paragraph(line);
      });
      var d = new window.docx.Document({ sections: [{ children: paras }] });
      out.push({ b: await window.docx.Packer.toBlob(d), n: stem(files[i]) + '.docx' });
    }
    report(opts, 100, 'Word generado.');
    return out;
  };

  H['HTML a Word'] = H['TXT a Word'];

  async function readWorkbook(file) {
    if (!window.XLSX) throw new Error('No se cargó la librería SheetJS.');
    var buf = await file.arrayBuffer();
    return window.XLSX.read(buf, { type: 'array' });
  }

  H['Excel a CSV'] = async function (fs, opts) {
    var files = ensureFiles(fs, 'Selecciona un archivo Excel.');
    var out = [];
    for (var i = 0; i < files.length; i++) {
      var wb = await readWorkbook(files[i]);
      var csv = window.XLSX.utils.sheet_to_csv(wb.Sheets[wb.SheetNames[0]]);
      out.push({ b: new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }), n: stem(files[i]) + '.csv' });
    }
    report(opts, 100, 'CSV generado.');
    return out;
  };

  H['Excel a TXT'] = async function (fs, opts) {
    var files = ensureFiles(fs, 'Selecciona un archivo Excel.');
    var out = [];
    for (var i = 0; i < files.length; i++) {
      var wb = await readWorkbook(files[i]);
      var txt = window.XLSX.utils.sheet_to_txt(wb.Sheets[wb.SheetNames[0]]);
      out.push({ b: new Blob([txt], { type: 'text/plain;charset=utf-8' }), n: stem(files[i]) + '.txt' });
    }
    report(opts, 100, 'TXT generado.');
    return out;
  };

  H['Excel a HTML'] = async function (fs, opts) {
    var files = ensureFiles(fs, 'Selecciona un archivo Excel.');
    var out = [];
    for (var i = 0; i < files.length; i++) {
      var wb = await readWorkbook(files[i]);
      var html = window.XLSX.utils.sheet_to_html(wb.Sheets[wb.SheetNames[0]]);
      out.push({ b: new Blob([html], { type: 'text/html;charset=utf-8' }), n: stem(files[i]) + '.html' });
    }
    report(opts, 100, 'HTML generado.');
    return out;
  };

  H['Excel a JSON'] = async function (fs, opts) {
    var files = ensureFiles(fs, 'Selecciona un archivo Excel.');
    var out = [];
    for (var i = 0; i < files.length; i++) {
      var wb = await readWorkbook(files[i]);
      var data = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
      out.push({ b: new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }), n: stem(files[i]) + '.json' });
    }
    report(opts, 100, 'JSON generado.');
    return out;
  };

  H['Excel a PDF'] = async function (fs, opts) {
    var files = ensureFiles(fs, 'Selecciona un archivo Excel o CSV.');
    if (!window.jspdf || !window.jspdf.jsPDF) throw new Error('No se cargó la librería jsPDF.');
    var out = [];
    for (var i = 0; i < files.length; i++) {
      var wb = await readWorkbook(files[i]);
      var rows = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
      var doc = new window.jspdf.jsPDF({ orientation: 'landscape' });
      doc.setFontSize(11);
      doc.text(files[i].name, 14, 14);
      if (typeof doc.autoTable === 'function' && rows.length) {
        doc.autoTable({
          head: [rows[0].map(String)],
          body: rows.slice(1).map(function (r) { return r.map(String); }),
          startY: 20,
          styles: { fontSize: 8 }
        });
      }
      out.push({ b: doc.output('blob'), n: stem(files[i]) + '.pdf' });
    }
    report(opts, 100, 'PDF generado.');
    return out;
  };

  H['CSV a PDF'] = H['Excel a PDF'];

  H['CSV a Excel'] = async function (fs, opts) {
    var files = ensureFiles(fs, 'Selecciona un archivo CSV.');
    var out = [];
    for (var i = 0; i < files.length; i++) {
      var wb = await readWorkbook(files[i]);
      var arr = window.XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      out.push({
        b: new Blob([arr], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        n: stem(files[i]) + '.xlsx'
      });
    }
    report(opts, 100, 'Excel generado.');
    return out;
  };

  H['JSON a Excel'] = async function (fs, opts) {
    var files = ensureFiles(fs, 'Selecciona un archivo JSON.');
    if (!window.XLSX) throw new Error('No se cargó la librería SheetJS.');
    var out = [];
    for (var i = 0; i < files.length; i++) {
      var parsed = JSON.parse(await files[i].text());
      var rows = Array.isArray(parsed) ? parsed : [parsed];
      var wb = window.XLSX.utils.book_new();
      var ws = window.XLSX.utils.json_to_sheet(rows);
      window.XLSX.utils.book_append_sheet(wb, ws, 'Datos');
      var arr = window.XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      out.push({
        b: new Blob([arr], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        n: stem(files[i]) + '.xlsx'
      });
    }
    report(opts, 100, 'Excel generado.');
    return out;
  };

  H['TXT a JSON'] = async function (fs, opts) {
    var files = ensureFiles(fs, 'Selecciona un archivo TXT.');
    var out = [];
    for (var i = 0; i < files.length; i++) {
      var lines = (await files[i].text()).split(/\r?\n/);
      var payload = JSON.stringify({ archivo: files[i].name, lineas: lines }, null, 2);
      out.push({ b: new Blob([payload], { type: 'application/json;charset=utf-8' }), n: stem(files[i]) + '.json' });
    }
    report(opts, 100, 'JSON generado.');
    return out;
  };

  H['JSON a TXT'] = async function (fs, opts) {
    var files = ensureFiles(fs, 'Selecciona un archivo JSON.');
    var out = [];
    for (var i = 0; i < files.length; i++) {
      var parsed = JSON.parse(await files[i].text());
      out.push({ b: new Blob([JSON.stringify(parsed, null, 2)], { type: 'text/plain;charset=utf-8' }), n: stem(files[i]) + '.txt' });
    }
    report(opts, 100, 'TXT generado.');
    return out;
  };
})();