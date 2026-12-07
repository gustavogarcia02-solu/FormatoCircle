/* ==========================================================
   FORMATO CIRCLE - CONVERSOR DE IMÁGENES
   JPG | JPEG | PNG | WEBP | BMP | GIF
   Reducción de tamaño, resolución y marca de agua
   Requiere: converters/utils.js
   ========================================================== */

(function () {
  'use strict';

  window.H = window.H || {};
  var H = window.H;

  var FORMATOS_ADMITIDOS = ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif', 'jfif'];

  function obtenerArchivos(fs) {
    var archivos = Array.from(fs || []);
    if (!archivos.length) {
      throw new Error('Selecciona al menos una imagen.');
    }
    return archivos;
  }

  function obtenerExtension(nombre) {
    var partes = String(nombre || '').toLowerCase().split('.');
    return partes.length > 1 ? partes.pop() : '';
  }

  function validarImagen(file) {
    if (!file || typeof file.arrayBuffer !== 'function') {
      throw new Error('Se encontró un archivo no válido.');
    }
    var extension = obtenerExtension(file.name);
    var tipo = String(file.type || '').toLowerCase();

    if (
      FORMATOS_ADMITIDOS.indexOf(extension) === -1 &&
      tipo.indexOf('image/') !== 0
    ) {
      throw new Error('Formato de imagen no compatible en navegador: ' + (file.name || 'archivo'));
    }
  }

  function comprobarDependencias() {
    if (typeof window.raster !== 'function' || typeof window.base !== 'function') {
      throw new Error('Falta converters/utils.js.');
    }
  }

  function informar(opts, porcentaje, mensaje) {
    if (opts && typeof opts.onProgress === 'function') {
      opts.onProgress(Math.max(0, Math.min(100, Math.round(porcentaje))), mensaje);
    }
  }

  function comprobarBlob(blob, nombre, mimeEsperado) {
    if (!blob || blob.size === 0) {
      throw new Error('No se pudo generar el archivo: ' + nombre);
    }
    if (mimeEsperado && blob.type && blob.type.toLowerCase() !== mimeEsperado.toLowerCase()) {
      throw new Error('El navegador no pudo generar el formato solicitado para ' + nombre);
    }
    return blob;
  }

  function imageConv(type, extension, quality, max, suffix) {
    return async function (fs, opts) {
      comprobarDependencias();
      var archivos = obtenerArchivos(fs);
      var resultados = [];

      for (var i = 0; i < archivos.length; i++) {
        var archivo = archivos[i];
        validarImagen(archivo);
        informar(opts, (i / archivos.length) * 90, 'Convirtiendo imagen ' + (i + 1) + ' de ' + archivos.length + '…');

        var resultado = await window.raster(archivo, type, quality, max || 0);
        var blob = resultado && resultado.blob ? resultado.blob : resultado;
        var nombre = window.base(archivo) + (suffix || '') + '.' + extension;
        comprobarBlob(blob, nombre, type);
        resultados.push({ b: blob, n: nombre });
      }

      informar(opts, 100, 'Conversión terminada.');
      return resultados;
    };
  }

  H['JPG a PNG'] = imageConv('image/png', 'png', 1);
  H['JPEG a PNG'] = imageConv('image/png', 'png', 1);
  H['PNG a JPG'] = imageConv('image/jpeg', 'jpg', 0.92);
  H['WEBP a JPG'] = imageConv('image/jpeg', 'jpg', 0.92);
  H['BMP a JPG'] = imageConv('image/jpeg', 'jpg', 0.92);
  H['JPG a WEBP'] = imageConv('image/webp', 'webp', 0.92);
  H['PNG a WEBP'] = imageConv('image/webp', 'webp', 0.92);
  H['WEBP a PNG'] = imageConv('image/png', 'png', 1);
  H['GIF a PNG'] = imageConv('image/png', 'png', 1);

  H['Reducir tamaño'] = async function (fs, opts) {
    comprobarDependencias();
    var archivos = obtenerArchivos(fs);
    var resultados = [];

    for (var i = 0; i < archivos.length; i++) {
      var archivo = archivos[i];
      validarImagen(archivo);
      informar(opts, (i / archivos.length) * 90, 'Comprimiendo ' + archivo.name + '…');
      var resultado = await window.raster(archivo, 'image/jpeg', 0.65, 1600);
      var blob = resultado && resultado.blob ? resultado.blob : resultado;
      var nombre = window.base(archivo) + '-comprimido.jpg';
      comprobarBlob(blob, nombre, 'image/jpeg');
      resultados.push({ b: blob, n: nombre });
    }

    informar(opts, 100, 'Compresión finalizada.');
    return resultados;
  };

  H['Redimensionar imagen'] = async function (fs, opts) {
    comprobarDependencias();
    var archivos = obtenerArchivos(fs);
    var rawMax = window.prompt('Lado máximo en píxeles (ej. 1280, 1080, 800):', '1280');
    var maxPx = parseInt(rawMax, 10);
    if (!maxPx || maxPx < 32) {
      throw new Error('Operación cancelada o tamaño no válido.');
    }
    var resultados = [];
    for (var i = 0; i < archivos.length; i++) {
      var archivo = archivos[i];
      validarImagen(archivo);
      informar(opts, (i / archivos.length) * 90, 'Redimensionando ' + archivo.name + '…');
      var resultado = await window.raster(archivo, 'image/jpeg', 0.9, maxPx);
      var blob = resultado && resultado.blob ? resultado.blob : resultado;
      var nombre = window.base(archivo) + '-' + maxPx + 'px.jpg';
      comprobarBlob(blob, nombre, 'image/jpeg');
      resultados.push({ b: blob, n: nombre });
    }
    informar(opts, 100, 'Imágenes redimensionadas.');
    return resultados;
  };

  H['Cambiar resolución'] = H['Redimensionar imagen'];

  H['Agregar marca de agua'] = async function (fs, opts) {
    comprobarDependencias();
    var archivos = obtenerArchivos(fs);
    var texto = opts && opts.watermarkText ? String(opts.watermarkText).trim() : '';
    if (!texto) {
      texto = window.prompt('Escribe el texto de la marca de agua:', 'COPIA');
    }
    if (texto === null || !String(texto).trim()) {
      throw new Error('Operación cancelada: no se indicó la marca de agua.');
    }
    texto = String(texto).trim();
    var resultados = [];

    for (var i = 0; i < archivos.length; i++) {
      var archivo = archivos[i];
      validarImagen(archivo);
      informar(opts, (i / archivos.length) * 90, 'Aplicando marca de agua a ' + archivo.name + '…');
      var resultado = await window.raster(archivo, 'image/jpeg', 0.90, 0, texto);
      var blob = resultado && resultado.blob ? resultado.blob : resultado;
      var nombre = window.base(archivo) + '-marca.jpg';
      comprobarBlob(blob, nombre, 'image/jpeg');
      resultados.push({ b: blob, n: nombre });
    }

    informar(opts, 100, 'Marca de agua aplicada.');
    return resultados;
  };
})();