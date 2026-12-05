/* Creador ZIP STORE sin compresión (converters/zip.js) */
(function () {
  'use strict';

  window.H = window.H || {};
  var H = window.H;

  function crc32(data) {
    var table = crc32.table;
    if (!table) {
      table = crc32.table = [];
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) {
          c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        table[n] = c >>> 0;
      }
    }
    var crc = -1;
    for (var i = 0; i < data.length; i++) {
      crc = table[(crc ^ data[i]) & 255] ^ (crc >>> 8);
    }
    return (crc ^ -1) >>> 0;
  }

  function uniqueEntryName(rawName, usedNames) {
    var baseName = String(rawName || 'archivo').replace(/^[/\\]+/, '') || 'archivo';
    if (!usedNames[baseName]) {
      usedNames[baseName] = 1;
      return baseName;
    }
    var count = usedNames[baseName]++;
    var dotIdx = baseName.lastIndexOf('.');
    if (dotIdx > 0) {
      return baseName.slice(0, dotIdx) + ' (' + count + ')' + baseName.slice(dotIdx);
    }
    return baseName + ' (' + count + ')';
  }

  async function makeZip(files, onProgress) {
    var list = Array.isArray(files) ? files : Array.prototype.slice.call(files || []);
    if (!list.length) throw new Error('Selecciona al menos un archivo.');
    if (list.length > 65535) throw new Error('Demasiados archivos para ZIP clásico.');

    var enc = new TextEncoder();
    var local = [];
    var central = [];
    var offset = 0;
    var centralSize = 0;
    var usedNames = Object.create(null);

    var dt = new Date();
    var tm = (dt.getHours() << 11) | (dt.getMinutes() << 5) | Math.floor(dt.getSeconds() / 2);
    var da = ((Math.max(1980, dt.getFullYear()) - 1980) << 9) | ((dt.getMonth() + 1) << 5) | dt.getDate();

    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (!f || typeof f.arrayBuffer !== 'function') {
        throw new Error('Uno de los elementos seleccionados no es un archivo válido.');
      }
      if (typeof onProgress === 'function') {
        onProgress(
          Math.round((i / list.length) * 90),
          'Empaquetando archivo ' + (i + 1) + ' de ' + list.length + ' (' + (f.name || 'archivo') + ')…'
        );
      }

      var safeName = uniqueEntryName(f.name, usedNames);
      var nameBytes = enc.encode(safeName);
      var bytes = new Uint8Array(await f.arrayBuffer());
      var crc = crc32(bytes);

      if (nameBytes.length > 65535 || bytes.length > 0xffffffff) {
        throw new Error('Archivo demasiado grande o con nombre muy largo para ZIP clásico: ' + safeName);
      }

      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true);
      h.setUint16(4, 20, true);
      h.setUint16(6, 0x800, true);
      h.setUint16(8, 0, true);
      h.setUint16(10, tm, true);
      h.setUint16(12, da, true);
      h.setUint32(14, crc, true);
      h.setUint32(18, bytes.length, true);
      h.setUint32(22, bytes.length, true);
      h.setUint16(26, nameBytes.length, true);
      local.push(h.buffer, nameBytes, bytes);

      var e = new DataView(new ArrayBuffer(46));
      e.setUint32(0, 0x02014b50, true);
      e.setUint16(4, 20, true);
      e.setUint16(6, 20, true);
      e.setUint16(8, 0x800, true);
      e.setUint16(10, 0, true);
      e.setUint16(12, tm, true);
      e.setUint16(14, da, true);
      e.setUint32(16, crc, true);
      e.setUint32(20, bytes.length, true);
      e.setUint32(24, bytes.length, true);
      e.setUint16(28, nameBytes.length, true);
      e.setUint32(42, offset, true);
      central.push(e.buffer, nameBytes);

      offset += 30 + nameBytes.length + bytes.length;
      centralSize += 46 + nameBytes.length;
    }

    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, list.length, true);
    end.setUint16(10, list.length, true);
    end.setUint32(12, centralSize, true);
    end.setUint32(16, offset, true);

    if (typeof onProgress === 'function') {
      onProgress(100, 'Archivo ZIP listo.');
    }

    return new Blob(local.concat(central, [end.buffer]), { type: 'application/zip' });
  }

  H['Crear ZIP'] = async function (fs, opts) {
    var cb = opts && typeof opts.onProgress === 'function' ? opts.onProgress : null;
    var zipBlob = await makeZip(fs, cb);
    return [{ b: zipBlob, n: 'archivos.zip' }];
  };

  window.makeZip = makeZip;
})();