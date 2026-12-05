/* Interfaz principal: rueda dinámica, acciones, archivos, sonido y tema (js/ui.js) */
(function () {
  'use strict';

  var cur = null;
  var files = [];
  var recents = [];
  var audioCtx = null;
  var lastTickAt = 0;

  var $ = function (id) {
    return document.getElementById(id);
  };

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function writeStorage(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (e) {}
  }

  function isSoundOn() {
    var saved = readStorage('fc_sound_enabled');
    return saved === null ? true : saved === '1';
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function centerElement(el) {
    if (!el || typeof el.scrollIntoView !== 'function') return;
    try {
      el.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        block: 'center'
      });
    } catch (e) {}
  }

  function playTone(baseFreq, durationMs, type, volume) {
    if (!isSoundOn()) return;
    try {
      var nowMs = Date.now();
      if (nowMs - lastTickAt < 55) return;
      lastTickAt = nowMs;

      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;

      if (!audioCtx) {
        audioCtx = new Ctx();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(function () {});
      }

      var now = audioCtx.currentTime;
      var dur = (durationMs || 55) / 1000;
      var freq = baseFreq || 523.25;
      var peak = Math.min(Math.max(volume || 0.05, 0.005), 0.1);

      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();

      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.15, now + dur * 0.45);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.92, now + dur);

      gain.gain.setValueAtTime(0.0008, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0006, now + dur);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(now);
      osc.stop(now + dur + 0.015);
    } catch (e) {}
  }

  function applyDynamicColor(hexColor) {
    var color = hexColor || '#2f6fde';
    try {
      document.documentElement.style.setProperty('--primary', color);
      var metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute('content', color);
    } catch (e) {}
  }

  function arc(index, total) {
    var count = Math.max(Number(total) || 1, 1);
    var step = 360 / count;
    var pad = count > 6 ? 1.1 : 1.5;
    var a0 = (-90 + index * step + pad) * Math.PI / 180;
    var a1 = (-90 + (index + 1) * step - pad) * Math.PI / 180;
    var R = 174;
    var r = 88;
    var cx = 180;
    var cy = 180;
    var p = function (rad, a) {
      return (cx + rad * Math.cos(a)).toFixed(1) + ' ' + (cy + rad * Math.sin(a)).toFixed(1);
    };
    return 'M' + p(R, a0) + ' A' + R + ' ' + R + ' 0 0 1 ' + p(R, a1) +
      ' L' + p(r, a1) + ' A' + r + ' ' + r + ' 0 0 0 ' + p(r, a0) + 'Z';
  }

  function escapeXml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function syncThemeLabel() {
    var btn = $('theme');
    if (!btn) return;
    var isDark = document.documentElement.dataset.theme === 'dark' ||
      (!document.documentElement.dataset.theme &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    btn.textContent = isDark ? '☀️ Claro' : '🌙 Oscuro';
    btn.setAttribute('aria-label', isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
  }

  function showToolFeedback(toolName, detailText, isError) {
    var st = $('st');
    var panel = $('actionsPanel');
    if (!st) return;

    var hasFiles = Array.isArray(files) && files.length > 0;
    var catLabel = cur && cur.n ? cur.n : 'General';

    st.className = 'status show' + (isError ? ' error' : '');
    st.innerHTML = '';

    var heading = document.createElement('strong');
    heading.textContent = toolName + ' · ' + catLabel;
    st.appendChild(heading);

    var p = document.createElement('p');
    p.style.margin = '6px 0 10px';
    if (detailText) {
      p.textContent = detailText;
    } else if (hasFiles) {
      var names = files.map(function (f) { return f.name; }).join(', ');
      p.textContent = 'Archivo seleccionado (' + names + '). Abre el Convertidor para ejecutar o cambiar formato.';
    } else {
      p.textContent = 'Selecciona un archivo para usar "' + toolName + '" o abre el Convertidor universal.';
    }
    st.appendChild(p);

    var btns = document.createElement('div');
    btns.className = 'result-actions';

    var pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.className = 'pill';
    pickBtn.textContent = hasFiles ? 'Cambiar archivo' : 'Elegir archivo';
    pickBtn.addEventListener('click', function () {
      if ($('file')) $('file').click();
    });

    var convBtn = document.createElement('button');
    convBtn.type = 'button';
    convBtn.className = 'primary';
    convBtn.textContent = 'Abrir Convertidor';
    convBtn.addEventListener('click', function () {
      if (typeof window.openUniversal === 'function') {
        window.openUniversal(files);
      }
    });

    btns.appendChild(pickBtn);
    btns.appendChild(convBtn);
    st.appendChild(btns);

    centerElement(panel);
  }

  function build() {
    var ring = $('ring');
    if (!ring || !Array.isArray(window.CATS) || !window.CATS.length) return;

    var total = window.CATS.length;
    var step = 360 / total;
    var scale = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77];

    var h = '';
    window.CATS.forEach(function (c, i) {
      var m = (-90 + i * step + step / 2) * Math.PI / 180;
      var labelR = 131;
      var x = 180 + labelR * Math.cos(m);
      var y = 180 + labelR * Math.sin(m);
      var label = String(c.n || '');
      var fontSize = label.length > 10 ? 10 : 11.5;
      var freq = scale[i % scale.length];

      h += '<g class="sec" id="s-' + escapeXml(c.id) + '" tabindex="0" role="button" aria-pressed="false" aria-label="' +
        escapeXml(c.n) + '" data-i="' + i + '" data-freq="' + freq + '">' +
        '<path d="' + arc(i, total) + '" fill="' + escapeXml(c.c || '#2f6fde') + '"/>' +
        '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-weight="800" pointer-events="none">' +
        '<tspan x="' + x.toFixed(1) + '" dy="-0.55em" font-size="15">' + escapeXml(c.e || '') + '</tspan>' +
        '<tspan x="' + x.toFixed(1) + '" dy="1.25em" font-size="' + fontSize + '">' + escapeXml(label) + '</tspan>' +
        '</text>' +
        '</g>';
    });
    ring.innerHTML = h;

    ring.querySelectorAll('.sec').forEach(function (g) {
      var freq = parseFloat(g.dataset.freq) || 587.33;
      var go = function (ev) {
        var cat = window.CATS[+g.dataset.i];
        if (cat) {
          playTone(freq * 1.12, 70, 'triangle', 0.06);
          pick(cat.id);
          if (ev && ev.type === 'keydown' && typeof g.blur === 'function') {
            g.blur();
          }
        }
      };
      g.addEventListener('click', go);
      g.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          go(e);
        }
      });
    });

    if (cur) {
      var activeEl = $('s-' + cur.id);
      if (activeEl) {
        activeEl.classList.add('on');
        activeEl.setAttribute('aria-pressed', 'true');
      }
    }
  }

  function closeActions() {
    cur = null;
    applyDynamicColor('#2f6fde');
    if ($('acts')) {
      $('acts').hidden = true;
      $('acts').innerHTML = '';
    }
    document.querySelectorAll('.sec').forEach(function (g) {
      g.classList.remove('on');
      g.setAttribute('aria-pressed', 'false');
    });
    if ($('pt')) $('pt').textContent = 'Elige una categoría';
    if ($('pd')) $('pd').textContent = 'Toca un sector del círculo o suelta un archivo para ver las herramientas.';
    if ($('st')) {
      $('st').className = 'status';
      $('st').textContent = '';
    }
  }

  function pick(id, forceOpen) {
    if (!Array.isArray(window.CATS)) return;
    var next = window.CATS.find(function (c) { return c.id === id; });
    if (!next) return;
    if (cur && cur.id === id && !forceOpen) {
      playTone(440, 50, 'sine', 0.04);
      closeActions();
      return;
    }
    cur = next;
    applyDynamicColor(cur.c || '#2f6fde');

    document.querySelectorAll('.sec').forEach(function (g) {
      var active = g.id === 's-' + id;
      g.classList.toggle('on', active);
      g.setAttribute('aria-pressed', String(active));
    });

    if ($('pt')) $('pt').textContent = cur.n;
    if ($('pd')) $('pd').textContent = cur.d;
    if ($('st')) {
      $('st').className = 'status';
      $('st').textContent = '';
    }

    var acts = $('acts');
    if (acts) {
      var handlers = typeof window.H === 'object' && window.H ? window.H : {};
      acts.innerHTML = cur.a.map(function (name, i) {
        var ready = typeof handlers[name] === 'function';
        return '<button type="button" class="act" style="background:' + escapeXml(cur.c || '#2f6fde') +
          '" data-i="' + i + '" title="' + (ready ? 'Disponible' : 'Abre el Convertidor para revisar opciones') + '">' +
          escapeXml(name) + '</button>';
      }).join('');
      acts.hidden = false;
      acts.querySelectorAll('.act').forEach(function (b) {
        b.addEventListener('click', function () {
          playTone(783.99, 60, 'triangle', 0.05);
          run(cur.a[+b.dataset.i]);
        });
      });
    }

    centerElement($('actionsPanel'));
  }

  function setFiles(list) {
    files = Array.from(list || []);
    if (!files.length) return;
    playTone(698.46, 75, 'sine', 0.05);

    if (typeof window.fcSyncUniversalFiles === 'function') {
      window.fcSyncUniversalFiles(files);
    }

    var f = files[0];
    var ext = typeof window.fcGetExtension === 'function'
      ? window.fcGetExtension(f)
      : (f.name.indexOf('.') > -1 ? f.name.split('.').pop().toLowerCase() : '');
    var extMap = typeof window.EXT === 'object' && window.EXT ? window.EXT : {};
    var id = extMap[ext];

    if ($('dropT')) {
      $('dropT').textContent = files.length > 1
        ? files.length + ' archivos'
        : (f.name.length > 22 ? f.name.slice(0, 19) + '…' : f.name);
    }
    if ($('dropS')) $('dropS').textContent = 'Listo para convertir';

    if (id) {
      pick(id, true);
      if ($('pd')) $('pd').textContent = 'Archivo detectado: .' + ext + '. Elige una herramienta o abre el Convertidor.';
    } else {
      if ($('pt')) $('pt').textContent = 'Archivo seleccionado';
      if ($('pd')) {
        $('pd').textContent = ext
          ? 'Formato .' + ext + ' detectado. Abre el Convertidor para ver acciones disponibles.'
          : 'Archivo sin extensión detectada.';
      }
      showToolFeedback(f.name, 'Formato .' + (ext || 'desconocido') + ' detectado. Usa "Abrir Convertidor" para continuar.');
    }
  }

  function addRecent(name) {
    recents.unshift({ t: name, c: cur ? cur.c : '#5b6b7a' });
    recents = recents.slice(0, 6);
    var r = $('rec');
    if (!r) return;
    r.hidden = false;
    r.innerHTML = '<span>Recientes:</span>' + recents.map(function (x) {
      return '<span class="chip" title="' + escapeXml(x.t) + '" style="background:' + escapeXml(x.c) + '">' +
        escapeXml(x.t) + '</span>';
    }).join('');
  }

  function run(name) {
    addRecent(name);
    if (typeof window.openConverter === 'function') {
      window.openConverter(name, files);
      return;
    }
    showToolFeedback(name, 'El convertidor no se cargó correctamente.', true);
  }

  function bindEvents() {
    var drop = $('drop');
    var fileInput = $('file');
    if (drop && fileInput && !drop.dataset.uiBound) {
      drop.dataset.uiBound = '1';
      drop.addEventListener('click', function () {
        fileInput.click();
      });
      drop.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          fileInput.click();
        }
      });
      ['dragenter', 'dragover'].forEach(function (ev) {
        drop.addEventListener(ev, function (e) {
          e.preventDefault();
          drop.classList.add('over');
        });
      });
      ['dragleave', 'drop'].forEach(function (ev) {
        drop.addEventListener(ev, function (e) {
          e.preventDefault();
          drop.classList.remove('over');
        });
      });
      drop.addEventListener('drop', function (e) {
        if (e.dataTransfer && e.dataTransfer.files) setFiles(e.dataTransfer.files);
      });
      fileInput.addEventListener('change', function (e) {
        setFiles(e.target.files);
        e.target.value = '';
      });
    }

    var savedTheme = readStorage('fc-theme');
    if (savedTheme) {
      document.documentElement.dataset.theme = savedTheme;
    }
    syncThemeLabel();

    var themeBtn = $('theme');
    if (themeBtn && !themeBtn.dataset.uiBound) {
      themeBtn.dataset.uiBound = '1';
      themeBtn.addEventListener('click', function () {
        playTone(659.25, 50, 'sine', 0.045);
        var root = document.documentElement;
        var dark = root.dataset.theme
          ? root.dataset.theme === 'dark'
          : window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        root.dataset.theme = dark ? 'light' : 'dark';
        writeStorage('fc-theme', root.dataset.theme);
        syncThemeLabel();
      });
    }

    var universalBtn = $('universalBtn');
    if (universalBtn && !universalBtn.dataset.uiBound) {
      universalBtn.dataset.uiBound = '1';
      universalBtn.addEventListener('click', function () {
        playTone(587.33, 50, 'triangle', 0.045);
        if (typeof window.openUniversal === 'function') {
          window.openUniversal(files);
        }
      });
    }

    var deferredPrompt = null;
    var installBtn = $('install');
    if (!window.__fcInstallBound) {
      window.__fcInstallBound = true;
      window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault();
        deferredPrompt = e;
        if (installBtn) installBtn.hidden = false;
      });
    }
    if (installBtn && !installBtn.dataset.uiBound) {
      installBtn.dataset.uiBound = '1';
      installBtn.addEventListener('click', async function () {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        deferredPrompt = null;
        installBtn.hidden = true;
      });
    }
  }

  window.build = build;
  window.closeActions = closeActions;
  window.pick = pick;
  window.setFiles = setFiles;
  window.addRecent = addRecent;
  window.run = run;
  window.fcPlayTone = playTone;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      build();
      bindEvents();
    });
  } else {
    build();
    bindEvents();
  }
})();