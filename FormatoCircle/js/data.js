
/* ==========================================================
   FORMATO CIRCLE
   DATOS PRINCIPALES: CATEGORÍAS, ACCIONES Y EXTENSIONES
   ========================================================== */

/* ---------- CATEGORÍAS ---------- */

var CATS = [

    {
        id: 'pdf',
        n: 'PDF',
        e: '📄',
        c: '#d64545',
        d: 'Convierte, organiza, edita y optimiza documentos PDF.',
        a: [
            'Imagen a PDF',
            'PDF a Word',
            'PDF a Excel',
            'PDF a PowerPoint',
            'PDF a JPG',
            'PDF a PNG',
            'PDF a TXT',
            'Unir PDF',
            'Dividir PDF',
            'Comprimir PDF',
            'Rotar PDF',
            'Eliminar páginas',
            'Extraer páginas',
            'Poner contraseña',
            'Quitar contraseña',
            'Leer texto (OCR)'
        ]
    },

    {
        id: 'word',
        n: 'Word',
        e: '📝',
        c: '#2f6fde',
        d: 'Convierte y organiza documentos de texto.',
        a: [
            'Word a PDF',
            'Word a TXT',
            'Word a HTML',
            'Word a RTF',
            'Word a ODT',
            'TXT a Word',
            'HTML a Word'
        ]
    },

    {
        id: 'excel',
        n: 'Excel',
        e: '📊',
        c: '#1e9e62',
        d: 'Convierte hojas de cálculo, tablas y archivos de datos.',
        a: [
            'Excel a PDF',
            'Excel a CSV',
            'Excel a TXT',
            'Excel a HTML',
            'Excel a JSON',
            'CSV a Excel',
            'CSV a PDF',
            'JSON a Excel',
            'ODS a Excel'
        ]
    },

    {
        id: 'img',
        n: 'Imágenes',
        e: '🖼️',
        c: '#e08a1e',
        d: 'Convierte, comprime, redimensiona y edita imágenes.',
        a: [
            'JPG a PNG',
            'PNG a JPG',
            'WEBP a JPG',
            'JPG a WEBP',
            'PNG a WEBP',
            'WEBP a PNG',
            'HEIC a JPG',
            'BMP a JPG',
            'GIF a PNG',
            'TIFF a JPG',
            'Imagen a PDF',
            'Reducir tamaño',
            'Cambiar resolución',
            'Redimensionar imagen',
            'Agregar marca de agua',
            'Quitar fondo'
        ]
    },

    {
        id: 'dni',
        n: 'DNI',
        e: '🪪',
        c: '#7a4fd6',
        d: 'Prepara documentos de identidad para imprimir o enviar.',
        a: [
            'Escanear con cámara',
            'Frente y reverso en A4',
            'Agregar marca de agua',
            'Recortar y enderezar',
            'Mejorar calidad',
            'Convertir a PDF',
            'Ajustar tamaño',
            'Preparar para imprimir'
        ]
    },

    {
        id: 'otros',
        n: 'Otros',
        e: '📦',
        c: '#5b6b7a',
        d: 'Herramientas para audio, vídeo, archivos comprimidos y datos.',
        a: [
            'Audio a MP3',
            'Audio a WAV',
            'Audio a OGG',
            'Video a MP4',
            'Video a WEBM',
            'Video a MP3',
            'Extraer audio',
            'Crear ZIP',
            'Extraer ZIP',
            'Abrir RAR / 7Z',
            'TXT a JSON',
            'JSON a TXT'
        ]
    }

];


/* ---------- EXTENSIONES Y CATEGORÍAS ---------- */

var EXT = {

    /* PDF */
    pdf: 'pdf',

    /* WORD Y DOCUMENTOS */
    doc: 'word',
    docx: 'word',
    docm: 'word',
    dot: 'word',
    dotx: 'word',
    rtf: 'word',
    txt: 'word',
    odt: 'word',
    wps: 'word',

    /* EXCEL Y HOJAS DE CÁLCULO */
    xls: 'excel',
    xlsx: 'excel',
    xlsm: 'excel',
    xlsb: 'excel',
    xltx: 'excel',
    xlt: 'excel',
    csv: 'excel',
    ods: 'excel',
    tsv: 'excel',

    /* POWERPOINT */
    ppt: 'otros',
    pptx: 'otros',
    pptm: 'otros',
    pps: 'otros',
    ppsx: 'otros',
    odp: 'otros',

    /* IMÁGENES */
    jpg: 'img',
    jpeg: 'img',
    png: 'img',
    webp: 'img',
    heic: 'img',
    heif: 'img',
    bmp: 'img',
    gif: 'img',
    tif: 'img',
    tiff: 'img',
    svg: 'img',
    ico: 'img',
    avif: 'img',
    jfif: 'img',

    /* ARCHIVOS COMPRIMIDOS */
    zip: 'otros',
    rar: 'otros',
    '7z': 'otros',
    tar: 'otros',
    gz: 'otros',
    bz2: 'otros',
    xz: 'otros',

    /* AUDIO */
    mp3: 'otros',
    wav: 'otros',
    ogg: 'otros',
    flac: 'otros',
    aac: 'otros',
    m4a: 'otros',
    wma: 'otros',
    opus: 'otros',

    /* VIDEO */
    mp4: 'otros',
    mkv: 'otros',
    avi: 'otros',
    mov: 'otros',
    wmv: 'otros',
    webm: 'otros',
    m4v: 'otros',
    mpg: 'otros',
    mpeg: 'otros',
    '3gp': 'otros',

    /* TEXTO, DATOS Y CÓDIGO */
    json: 'otros',
    xml: 'otros',
    html: 'otros',
    htm: 'otros',
    css: 'otros',
    js: 'otros',
    py: 'otros',
    sql: 'otros',
    md: 'otros',
    log: 'otros',
    yaml: 'otros',
    yml: 'otros'
};


/* ---------- FUNCIONES AUXILIARES ---------- */

/*
   Obtiene la extensión de un archivo.
   Ejemplo: documento.final.pdf -> pdf
*/

function obtenerExtension(nombre) {

    if (!nombre || typeof nombre !== 'string') {
        return '';
    }

    var limpio = nombre.split(/[\\/]/).pop();
    var posicion = limpio.lastIndexOf('.');

    if (posicion <= 0 || posicion === limpio.length - 1) {
        return '';
    }

    return limpio.substring(posicion + 1).toLowerCase();
}


/*
   Identifica la categoría de un archivo.
*/

function obtenerCategoria(nombre) {

    var extension = obtenerExtension(nombre);

    return EXT[extension] || 'otros';
}


/*
   Obtiene los datos de una categoría.
*/

function obtenerDatosCategoria(id) {

    return CATS.find(function (categoria) {
        return categoria.id === id;
    }) || null;
}
