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

  const urlDownloadForm = document.getElementById("urlDownloadForm");
  const downloadUrlInput = document.getElementById("downloadUrlInput");
  const downloadTargetFormat = document.getElementById("downloadTargetFormat");

  const webPdfForm = document.getElementById("webPdfForm");
  const webPdfUrlInput = document.getElementById("webPdfUrlInput");
  const fullPageCheck = document.getElementById("fullPageCheck");

  const toolForms = document.querySelectorAll(".tool-form");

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
  let smoothTimer = null;
  let currentPreviewUrl = null;
  let audioCtx = null;

  const CIRCUMFERENCE = 2 * Math.PI * 64;
  if (ringCircle) {
    ringCircle.style.strokeDasharray = `${CIRCUMFERENCE} ${CIRCUMFERENCE}`;
    ringCircle.style.strokeDashoffset = CIRCUMFERENCE;
  }

  function clearTimers() {
    if (activePoll) {
      clearInterval(activePoll);
      activePoll = null;
    }
    if (smoothTimer) {
      clearInterval(smoothTimer);
      smoothTimer = null;
    }
  }

  function playTone(freq = 520, duration = 0.08) {
    if (!soundEnabled) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.frequency.value = freq;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_) {}
  }

  soundToggle?.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundToggle.textContent = soundEnabled ? "🔊" : "🔇";
    soundToggle.setAttribute("aria-pressed", String(soundEnabled));
  });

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
      if (centerTitle) centerTitle.textContent = cfg.label;
      if (targetFormat && targetFormat.querySelector(`option[value="${cfg.defaultFormat}"]`)) {
        targetFormat.value = cfg.defaultFormat;
      }
      playTone(620, 0.06);
    });
  });

  browseBtn?.addEventListener("click", () => fileInput?.click());
  centerDropBtn?.addEventListener("click", () => fileInput?.click());
  changeFileBtn?.addEventListener("click", () => fileInput?.click());

  fileInput?.addEventListener("change", (e) => {
    if (e.target.files?.length) {
      openSetupModalForFile(e.target.files[0]);
    }
  });

  if (dropzone) {
    ["dragenter", "dragover"].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.add("dragging");
        if (centerHint) centerHint.innerHTML = "¡Suelta aquí para<br>abrir el conversor!";
      });
    });

    ["dragleave", "drop"].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.remove("dragging");
        if (centerHint) centerHint.innerHTML = "Arrastra tu archivo aquí<br>o haz clic para subir";
      });
    });

    dropzone.addEventListener("drop", (e) => {
      if (e.dataTransfer?.files?.length) {
        openSetupModalForFile(e.dataTransfer.files[0]);
      }
    });
  }

  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => {
    e.preventDefault();
    if (e.dataTransfer?.files?.length && processScreen?.hidden) {
      openSetupModalForFile(e.dataTransfer.files[0]);
    }
  });

  function suggestFormatByExtension(filename) {
    if (!targetFormat) return;
    const ext = (filename.split(".").pop() || "").toLowerCase();
    let candidate = null;
    if (["jpg", "jpeg", "png", "webp", "bmp", "gif", "tiff"].includes(ext)) {
      candidate = ext === "png" ? "jpg" : "png";
    } else if (["doc", "docx", "odt", "rtf"].includes(ext)) {
      candidate = "pdf";
    } else if (["xls", "xlsx", "csv", "ods"].includes(ext)) {
      candidate = ext === "csv" ? "xlsx" : "pdf";
    } else if (ext === "pdf") {
      candidate = "docx";
    }
    if (candidate && targetFormat.querySelector(`option[value="${candidate}"]`)) {
      targetFormat.value = candidate;
    }
  }

  function openSetupModalForFile(file) {
    clearTimers();
    selectedFile = file;
    const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
    const ext = (file.name.split(".").pop() || "ARCHIVO").toUpperCase();

    if (modalFileName) modalFileName.textContent = file.name;
    if (modalFileMeta) modalFileMeta.textContent = `${sizeMB} MB · Formato detectado: ${ext}`;
    suggestFormatByExtension(file.name);

    if (processTag) processTag.textContent = "CONFIGURAR Y CONVERTIR ARCHIVO";
    if (setupStep) setupStep.hidden = false;
    if (progressStep) progressStep.hidden = true;
    if (processError) {
      processError.hidden = true;
      processError.textContent = "";
    }
    if (processScreen) processScreen.hidden = false;
    playTone(580, 0.08);
  }

  function setProgressVisual(pct, message, subText = "Convirtiendo") {
    const safePct = Math.max(0, Math.min(100, Number(pct) || 0));
    if (percentNumber) percentNumber.textContent = `${safePct}%`;
    if (ringSub) ringSub.textContent = safePct >= 100 ? "Completado" : subText;
    if (linearBar) linearBar.style.width = `${safePct}%`;
    if (ringCircle) {
      ringCircle.style.strokeDashoffset = CIRCUMFERENCE - (safePct / 100) * CIRCUMFERENCE;
    }
    if (message && processMessage) processMessage.textContent = message;
  }

  function startSmoothCrawl(startPct = 20, capPct = 88) {
    if (smoothTimer) clearInterval(smoothTimer);
    let current = startPct;
    setProgressVisual(current, "Procesando archivo en el servidor...", "Procesando");
    smoothTimer = setInterval(() => {
      if (current < capPct) {
        current = Math.min(capPct, current + 4);
        setProgressVisual(current, "Procesando archivo en el servidor...", "Procesando");
      }
    }, 350);
  }

  function showError(msg) {
    clearTimers();
    if (processTitle) processTitle.textContent = "No se pudo completar";
    if (processError) {
      processError.textContent = msg || "Ocurrió un error inesperado.";
      processError.hidden = false;
    }
    playTone(220, 0.2);
  }

  function completeResult(data) {
    clearTimers();
    const filename = data.filename || "archivo_convertido";
    setProgressVisual(100, data.message || "¡Listo para descargar!", "Listo");
    if (processTitle) processTitle.textContent = "¡Listo para descargar!";

    if (finalDownloadBtn) {
      finalDownloadBtn.href = data.download_url || "#";
      finalDownloadBtn.setAttribute("download", filename);
      finalDownloadBtn.textContent = `⬇ Descargar ${filename}`;
    }

    currentPreviewUrl = data.preview_url || null;
    if (previewBox) previewBox.hidden = true;
    if (previewFrame) previewFrame.src = "";
    if (togglePreviewBtn) {
      const ext = (filename.split(".").pop() || "").toLowerCase();
      const canPreview = Boolean(currentPreviewUrl) &&
        ["pdf", "png", "jpg", "jpeg", "webp", "html", "txt", "csv", "json"].includes(ext);
      togglePreviewBtn.hidden = !canPreview;
      togglePreviewBtn.textContent = "👁 Ver contenido generado";
    }

    if (processActions) processActions.hidden = false;
    playTone(780, 0.14);
  }

  function switchToProgressMode(titleText) {
    clearTimers();
    if (processTag) processTag.textContent = "PROCESANDO EN SERVIDOR";
    if (setupStep) setupStep.hidden = true;
    if (progressStep) progressStep.hidden = false;
    if (processTitle) processTitle.textContent = titleText;
    if (processActions) processActions.hidden = true;
    if (processError) {
      processError.hidden = true;
      processError.textContent = "";
    }
    if (previewBox) previewBox.hidden = true;
    if (previewFrame) previewFrame.src = "";
    currentPreviewUrl = null;
    if (processScreen) processScreen.hidden = false;
    startSmoothCrawl(15, 88);
  }

  function closeProcessScreen() {
    clearTimers();
    if (processScreen) processScreen.hidden = true;
    if (fileInput) fileInput.value = "";
  }

  closeProcessBtn?.addEventListener("click", closeProcessScreen);
  newTaskBtn?.addEventListener("click", closeProcessScreen);

  togglePreviewBtn?.addEventListener("click", () => {
    if (!currentPreviewUrl || !previewBox || !previewFrame) return;
    if (previewBox.hidden) {
      previewFrame.src = currentPreviewUrl;
      previewBox.hidden = false;
      if (togglePreviewBtn) togglePreviewBtn.textContent = "🙈 Ocultar vista previa";
    } else {
      previewBox.hidden = true;
      if (togglePreviewBtn) togglePreviewBtn.textContent = "👁 Ver contenido generado";
    }
  });

  function trackJob(jobId) {
    if (smoothTimer) {
      clearInterval(smoothTimer);
      smoothTimer = null;
    }
    let visualPct = 20;
    activePoll = setInterval(async () => {
      try {
        const res = await fetch(`/api/job/${encodeURIComponent(jobId)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error consultando estado");

        const serverPct = Number(data.progress) || visualPct;
        visualPct = Math.max(visualPct, serverPct);
        if (data.status === "running" && visualPct < 92) {
          visualPct = Math.min(92, visualPct + 4);
        }
        setProgressVisual(visualPct, data.message, "Procesando");

        if (data.status === "done") {
          completeResult(data);
        } else if (data.status === "error") {
          showError(data.error || "Error durante la conversión.");
        }
      } catch (err) {
        showError(err.message);
      }
    }, 650);
  }

  async function handleTaskResponse(res) {
    const contentType = res.headers.get("content-type") || "";
    const rawText = await res.text();
    let data = {};
    if (contentType.includes("application/json")) {
      try {
        data = JSON.parse(rawText);
      } catch (_) {
        throw new Error("El servidor devolvió un JSON inválido.");
      }
    } else {
      data = { error: rawText };
    }

    if (!res.ok) {
      throw new Error(data.error || `Error del servidor (${res.status})`);
    }
    if (data.status === "done" || data.download_url) {
      completeResult(data);
    } else if (data.job_id) {
      trackJob(data.job_id);
    } else {
      throw new Error("Respuesta inesperada del servidor.");
    }
  }

  startConvertBtn?.addEventListener("click", async () => {
    if (!selectedFile || !targetFormat) return;
    const fmt = targetFormat.value;
    switchToProgressMode(`Convirtiendo ${selectedFile.name} → .${fmt.toUpperCase()}`);

    const fd = new FormData();
    fd.append("file", selectedFile);
    fd.append("target_format", fmt);

    try {
      const res = await fetch("/api/convert", { method: "POST", body: fd });
      await handleTaskResponse(res);
    } catch (err) {
      showError(err.message);
    }
  });

  urlDownloadForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = (downloadUrlInput?.value || "").trim();
    if (!url) return;
    switchToProgressMode("Descargando y procesando enlace...");
    try {
      const res = await fetch("/api/url-download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          target_format: downloadTargetFormat?.value || "auto",
        }),
      });
      await handleTaskResponse(res);
    } catch (err) {
      showError(err.message);
    }
  });

  webPdfForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = (webPdfUrlInput?.value || "").trim();
    if (!url) return;
    switchToProgressMode("Transformando página web a PDF...");
    try {
      const res = await fetch("/api/web-to-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          full_page: Boolean(fullPageCheck?.checked),
        }),
      });
      await handleTaskResponse(res);
    } catch (err) {
      showError(err.message);
    }
  });

  toolForms.forEach((form) => {
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const toolName = form.dataset.tool || "";
      const titleText = form.dataset.title || "Procesando herramienta...";
      switchToProgressMode(titleText);

      const fd = new FormData(form);
      fd.append("tool", toolName);

      try {
        const res = await fetch("/api/tool", { method: "POST", body: fd });
        await handleTaskResponse(res);
      } catch (err) {
        showError(err.message);
      }
    });
  });
});