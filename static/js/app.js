document.addEventListener("DOMContentLoaded", () => {
  const wheelItems = document.querySelectorAll(".wheel-item");
  const centerTitle = document.getElementById("centerTitle");
  const centerHint = document.getElementById("centerHint");
  const centerDropBtn = document.getElementById("centerDropBtn");
  const dropzone = document.getElementById("dropzone");
  const fileInput = document.getElementById("fileInput");
  const browseBtn = document.getElementById("browseBtn");
  const targetFormat = document.getElementById("targetFormat");
  const themeToggle = document.getElementById("themeToggle");
  const soundToggle = document.getElementById("soundToggle");

  // Formularios URL
  const urlDownloadForm = document.getElementById("urlDownloadForm");
  const downloadUrlInput = document.getElementById("downloadUrlInput");
  const downloadTargetFormat = document.getElementById("downloadTargetFormat");

  const webPdfForm = document.getElementById("webPdfForm");
  const webPdfUrlInput = document.getElementById("webPdfUrlInput");
  const fullPageCheck = document.getElementById("fullPageCheck");

  // Segunda pantalla (Configuración + Progreso)
  const processScreen = document.getElementById("processScreen");
  const processTag = document.getElementById("processTag");
  const closeProcessBtn = document.getElementById("closeProcessBtn");

  const setupStep = document.getElementById("setupStep");
  const modalFileName = document.getElementById("modalFileName");
  const modalFileMeta = document.getElementById("modalFileMeta");
  const changeFileBtn = document.getElementById("changeFileBtn");
  const startConvertBtn = document.getElementById("startConvertBtn");

  const progressStep = document.getElementById("progressStep");
  const percentNumber = document.getElementById("percentNumber");
  const ringSub = document.getElementById("ringSub");
  const ringCircle = document.getElementById("ringCircle");
  const linearBar = document.getElementById("linearBar");
  const processTitle = document.getElementById("processTitle");
  const processMessage = document.getElementById("processMessage");
  const processActions = document.getElementById("processActions");
  const finalDownloadBtn = document.getElementById("finalDownloadBtn");
  const togglePreviewBtn = document.getElementById("togglePreviewBtn");
  const previewBox = document.getElementById("previewBox");
  const previewFrame = document.getElementById("previewFrame");
  const newTaskBtn = document.getElementById("newTaskBtn");
  const processError = document.getElementById("processError");

  let selectedFile = null;
  let soundEnabled = true;
  let activePoll = null;
  let currentPreviewUrl = null;

  const CIRCUMFERENCE = 2 * Math.PI * 64;
  ringCircle.style.strokeDasharray = `${CIRCUMFERENCE} ${CIRCUMFERENCE}`;
  ringCircle.style.strokeDashoffset = CIRCUMFERENCE;

  function playTone(freq = 520, duration = 0.08) {
    if (!soundEnabled) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.value = 0.05;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    } catch (_) {}
  }

  soundToggle?.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundToggle.textContent = soundEnabled ? "🔊" : "🔇";
    soundToggle.setAttribute("aria-pressed", String(soundEnabled));
  });

  // Fondo blanco por defecto; botón alterna a modo oscuro si lo desean
  themeToggle?.addEventListener("click", () => {
    document.body.classList.toggle("dark-theme");
    themeToggle.textContent = document.body.classList.contains("dark-theme") ? "☀️" : "🌙";
  });

  const categoryConfig = {
    pdf: { label: "PDF", defaultFormat: "docx" },
    word: { label: "WORD", defaultFormat: "pdf" },
    excel: { label: "EXCEL", defaultFormat: "pdf" },
    images: { label: "IMÁGENES", defaultFormat: "jpg" },
    media: { label: "MEDIA", defaultFormat: "mp3" },
    other: { label: "OTROS", defaultFormat: "zip" },
  };

  wheelItems.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      wheelItems.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const cat = btn.dataset.cat;
      const cfg = categoryConfig[cat] || categoryConfig.pdf;
      centerTitle.textContent = cfg.label;
      targetFormat.value = cfg.defaultFormat;
      playTone(620, 0.06);
    });
  });

  // Abrir selector de archivos al hacer clic en el centro del círculo o en el botón
  browseBtn.addEventListener("click", () => fileInput.click());
  centerDropBtn.addEventListener("click", () => fileInput.click());
  changeFileBtn.addEventListener("click", () => fileInput.click());

  fileInput.addEventListener("change", (e) => {
    if (e.target.files?.length) {
      openSetupModalForFile(e.target.files[0]);
    }
  });

  // Arrastrar archivo directamente sobre el círculo central o toda la pantalla
  ["dragenter", "dragover"].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.add("dragging");
      centerHint.innerHTML = "¡Suelta aquí para<br>abrir el conversor!";
    });
  });

  ["dragleave", "drop"].forEach((evt) => {
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragging");
      centerHint.innerHTML = "Arrastra tu archivo aquí<br>o haz clic para subir";
    });
  });

  dropzone.addEventListener("drop", (e) => {
    if (e.dataTransfer.files?.length) {
      openSetupModalForFile(e.dataTransfer.files[0]);
    }
  });

  // También permitir soltar en cualquier parte de la ventana
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => {
    e.preventDefault();
    if (e.dataTransfer.files?.length && processScreen.hidden) {
      openSetupModalForFile(e.dataTransfer.files[0]);
    }
  });

  function suggestFormatByExtension(filename) {
    const ext = filename.split(".").pop().toLowerCase();
    if (["jpg", "jpeg", "png", "webp", "bmp", "gif", "tiff"].includes(ext)) {
      targetFormat.value = ext === "png" ? "jpg" : "png";
    } else if (["doc", "docx", "odt", "rtf"].includes(ext)) {
      targetFormat.value = "pdf";
    } else if (["xls", "xlsx", "csv", "ods"].includes(ext)) {
      targetFormat.value = ext === "csv" ? "xlsx" : "pdf";
    } else if (["mp4", "mov", "avi", "mkv", "webm"].includes(ext)) {
      targetFormat.value = "mp3";
    } else if (["mp3", "wav", "ogg", "m4a", "flac"].includes(ext)) {
      targetFormat.value = "mp3";
    } else if (ext === "pdf") {
      targetFormat.value = "docx";
    }
  }

  // Abre la SEGUNDA PANTALLA inmediatamente cuando arrastran o seleccionan un archivo
  function openSetupModalForFile(file) {
    if (activePoll) clearInterval(activePoll);
    selectedFile = file;
    const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
    const ext = (file.name.split(".").pop() || "ARCHIVO").toUpperCase();

    modalFileName.textContent = file.name;
    modalFileMeta.textContent = `${sizeMB} MB · Formato detectado: ${ext}`;
    suggestFormatByExtension(file.name);

    processTag.textContent = "SEGUNDA PANTALLA · CONFIGURAR CONVERSIÓN";
    setupStep.hidden = false;
    progressStep.hidden = true;
    processError.hidden = true;
    processScreen.hidden = false;
    playTone(580, 0.08);
  }

  function setProgressVisual(pct, message, subText = "Convirtiendo") {
    const safePct = Math.max(0, Math.min(100, Number(pct) || 0));
    percentNumber.textContent = `${safePct}%`;
    ringSub.textContent = safePct >= 100 ? "Completado" : subText;
    linearBar.style.width = `${safePct}%`;
    const offset = CIRCUMFERENCE - (safePct / 100) * CIRCUMFERENCE;
    ringCircle.style.strokeDashoffset = offset;
    if (message) processMessage.textContent = message;
  }

  function switchToProgressMode(titleText) {
    if (activePoll) clearInterval(activePoll);
    processTag.textContent = "PROCESANDO EN SERVIDOR";
    setupStep.hidden = true;
    progressStep.hidden = false;
    processTitle.textContent = titleText;
    processActions.hidden = true;
    processError.hidden = true;
    previewBox.hidden = true;
    previewFrame.src = "";
    currentPreviewUrl = null;
    setProgressVisual(5, "Iniciando proceso en el servidor...", "Iniciando");
    processScreen.hidden = false;
  }

  function closeProcessScreen() {
    if (activePoll) clearInterval(activePoll);
    processScreen.hidden = true;
    fileInput.value = "";
  }

  closeProcessBtn.addEventListener("click", closeProcessScreen);
  newTaskBtn.addEventListener("click", closeProcessScreen);

  togglePreviewBtn.addEventListener("click", () => {
    if (!currentPreviewUrl) return;
    if (previewBox.hidden) {
      previewFrame.src = currentPreviewUrl;
      previewBox.hidden = false;
      togglePreviewBtn.textContent = "🙈 Ocultar vista previa";
    } else {
      previewBox.hidden = true;
      togglePreviewBtn.textContent = "👁 Ver contenido generado";
    }
  });

  function trackJob(jobId) {
    let visualPct = 8;
    activePoll = setInterval(async () => {
      try {
        const res = await fetch(`/api/job/${jobId}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error consultando estado");

        const serverPct = data.progress || visualPct;
        visualPct = Math.max(visualPct, serverPct);
        if (data.status === "running" && visualPct < 92) {
          visualPct = Math.min(92, visualPct + 3);
        }

        setProgressVisual(visualPct, data.message, "Procesando");

        if (data.status === "done") {
          clearInterval(activePoll);
          setProgressVisual(100, data.message || "¡Conversión terminada al 100%!", "Listo");
          processTitle.textContent = "¡Listo para descargar!";
          finalDownloadBtn.href = data.download_url;
          finalDownloadBtn.setAttribute("download", data.filename || "archivo");
          finalDownloadBtn.textContent = `⬇ Descargar ${data.filename || "archivo"}`;
          currentPreviewUrl = data.preview_url;

          const ext = (data.filename || "").split(".").pop().toLowerCase();
          const canPreview = ["pdf", "png", "jpg", "jpeg", "webp", "html", "txt"].includes(ext);
          togglePreviewBtn.hidden = !canPreview;

          processActions.hidden = false;
          playTone(780, 0.14);
        } else if (data.status === "error") {
          clearInterval(activePoll);
          processTitle.textContent = "No se pudo completar";
          processError.textContent = data.error || "Ocurrió un error inesperado.";
          processError.hidden = false;
          playTone(220, 0.2);
        }
      } catch (err) {
        clearInterval(activePoll);
        processError.textContent = err.message;
        processError.hidden = false;
      }
    }, 650);
  }

  // Botón dentro de la segunda pantalla para iniciar la conversión
  startConvertBtn.addEventListener("click", async () => {
    if (!selectedFile) return;
    const fmt = targetFormat.value;
    switchToProgressMode(`Convirtiendo ${selectedFile.name} → .${fmt.toUpperCase()}`);

    const fd = new FormData();
    fd.append("file", selectedFile);
    fd.append("target_format", fmt);

    try {
      const res = await fetch("/api/convert", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al subir archivo");
      trackJob(data.job_id);
    } catch (err) {
      processError.textContent = err.message;
      processError.hidden = false;
    }
  });

  // Descargar / convertir desde link
  urlDownloadForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = downloadUrlInput.value.trim();
    if (!url) return;
    switchToProgressMode("Descargando y procesando enlace...");
    try {
      const res = await fetch("/api/url-download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          target_format: downloadTargetFormat.value,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al procesar enlace");
      trackJob(data.job_id);
    } catch (err) {
      processError.textContent = err.message;
      processError.hidden = false;
    }
  });

  // Sistema web / página web completa a PDF
  webPdfForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = webPdfUrlInput.value.trim();
    if (!url) return;
    switchToProgressMode("Transformando Sistema Web a PDF completo...");
    try {
      const res = await fetch("/api/web-to-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          full_page: fullPageCheck.checked,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error al convertir web a PDF");
      trackJob(data.job_id);
    } catch (err) {
      processError.textContent = err.message;
      processError.hidden = false;
    }
  });
});