const API_BASE =
  window.location.hostname.includes("localhost") || window.location.hostname === "127.0.0.1"
    ? "http://127.0.0.1:8000"
    : "";

const state = {
  side: "anverso",
  activeProfileId: "imagenes",
  selectedFormat: "JPG",
  selectedFile: null,
  searchQuery: "",
  profiles: [
    {
      id: "imagenes",
      name: "Imágenes",
      extensions: [".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tiff", ".ico"],
      anverso: ["PNG", "JPG", "WEBP", "GIF", "PDF", "ICO", "BMP", "TIFF"],
      reverso: ["JPG", "WEBP", "PNG", "PDF", "ZIP"],
    },
    {
      id: "texto",
      name: "Texto y Datos",
      extensions: [".txt", ".md", ".csv", ".tsv", ".json", ".html", ".xml", ".yaml"],
      anverso: ["TXT", "MD", "CSV", "JSON", "HTML", "XML", "YAML", "TSV"],
      reverso: ["JSON", "CSV", "HTML", "TXT", "ZIP"],
    },
    {
      id: "documentos",
      name: "Documentos",
      extensions: [".pdf", ".docx", ".doc", ".rtf", ".odt"],
      anverso: ["PDF", "DOCX", "TXT", "HTML", "RTF", "ZIP"],
      reverso: ["TXT", "PDF", "HTML", "ZIP"],
    },
    {
      id: "hojas",
      name: "Hojas de cálculo",
      extensions: [".xlsx", ".xls", ".csv", ".ods"],
      anverso: ["XLSX", "CSV", "PDF", "JSON", "ODS", "ZIP"],
      reverso: ["CSV", "JSON", "XLSX", "ZIP"],
    },
    {
      id: "presentaciones",
      name: "Presentaciones",
      extensions: [".pptx", ".ppt", ".odp", ".pdf"],
      anverso: ["PDF", "PPTX", "PNG", "JPG", "ZIP"],
      reverso: ["PNG", "PDF", "ZIP"],
    },
    {
      id: "ebooks",
      name: "Libros electrónicos",
      extensions: [".epub", ".mobi", ".azw3", ".fb2", ".pdf"],
      anverso: ["EPUB", "PDF", "MOBI", "TXT", "ZIP"],
      reverso: ["TXT", "EPUB", "ZIP"],
    },
    {
      id: "video",
      name: "Vídeo",
      extensions: [".mp4", ".mkv", ".avi", ".mov", ".webm", ".wmv"],
      anverso: ["MP4", "WEBM", "MKV", "MOV", "GIF", "MP3"],
      reverso: ["MP3", "GIF", "MP4", "ZIP"],
    },
    {
      id: "audio",
      name: "Audio",
      extensions: [".mp3", ".wav", ".ogg", ".flac", ".aac", ".m4a"],
      anverso: ["MP3", "WAV", "OGG", "FLAC", "AAC", "M4A"],
      reverso: ["WAV", "MP3", "OGG", "ZIP"],
    },
    {
      id: "subtitulos",
      name: "Subtítulos",
      extensions: [".srt", ".vtt", ".ass", ".sub"],
      anverso: ["SRT", "VTT", "TXT", "ASS", "ZIP"],
      reverso: ["VTT", "SRT", "TXT"],
    },
    {
      id: "vectores",
      name: "Gráficos vectoriales",
      extensions: [".svg", ".eps", ".ai", ".pdf"],
      anverso: ["SVG", "PNG", "JPG", "PDF", "WEBP", "ZIP"],
      reverso: ["PNG", "SVG", "PDF", "ZIP"],
    },
    {
      id: "comprimidos",
      name: "Archivos comprimidos",
      extensions: [".zip", ".rar", ".7z", ".tar", ".gz"],
      anverso: ["ZIP", "7Z", "TAR", "GZ", "RAR"],
      reverso: ["ZIP", "TAR"],
    },
    {
      id: "cad",
      name: "Planos CAD y 3D",
      extensions: [".dxf", ".dwg", ".stl", ".obj", ".gltf"],
      anverso: ["DXF", "STL", "OBJ", "PDF", "PNG", "ZIP"],
      reverso: ["OBJ", "STL", "ZIP"],
    },
    {
      id: "codigo",
      name: "Código y Web",
      extensions: [".py", ".js", ".ts", ".css", ".html", ".sql", ".json"],
      anverso: ["JSON", "HTML", "TXT", "MD", "ZIP"],
      reverso: ["TXT", "HTML", "ZIP"],
    },
  ],
};

const profileListEl = document.getElementById("profileList");
const profileSearchEl = document.getElementById("profileSearch");
const activeProfileTitleEl = document.getElementById("activeProfileTitle");
const profileNameInputEl = document.getElementById("profileNameInput");
const extensionsChipsEl = document.getElementById("extensionsChips");
const wheelContainerEl = document.getElementById("wheelContainer");
const quickPresetsEl = document.getElementById("quickPresets");
const btnAnversoEl = document.getElementById("btnAnverso");
const btnReversoEl = document.getElementById("btnReverso");
const dropZoneEl = document.getElementById("dropZone");
const fileInputEl = document.getElementById("fileInput");
const selectedTargetLabelEl = document.getElementById("selectedTargetLabel");
const selectedFileLabelEl = document.getElementById("selectedFileLabel");
const convertBtnEl = document.getElementById("convertBtn");
const statusMsgEl = document.getElementById("statusMsg");
const qualityRangeEl = document.getElementById("qualityRange");
const qualityValueEl = document.getElementById("qualityValue");
const maxWidthInputEl = document.getElementById("maxWidthInput");

function getActiveProfile() {
  return state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];
}

function getCurrentSlices() {
  const profile = getActiveProfile();
  return profile[state.side] || [];
}

function renderProfiles() {
  const q = state.searchQuery.trim().toLowerCase();
  const filtered = state.profiles.filter((p) => p.name.toLowerCase().includes(q));

  profileListEl.innerHTML = "";
  filtered.forEach((profile) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `profile-item ${profile.id === state.activeProfileId ? "active" : ""}`;
    btn.innerHTML = `<span>${profile.name}</span><small>${profile.anverso.length}·${profile.reverso.length}</small>`;
    btn.onclick = () => {
      state.activeProfileId = profile.id;
      const slices = getCurrentSlices();
      if (slices.length && !slices.includes(state.selectedFormat)) {
        state.selectedFormat = slices[0];
      }
      renderAll();
    };
    profileListEl.appendChild(btn);
  });
}

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180.0;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSlice(cx, cy, innerR, outerR, startAngle, endAngle) {
  const p1 = polarToCartesian(cx, cy, outerR, startAngle);
  const p2 = polarToCartesian(cx, cy, outerR, endAngle);
  const p3 = polarToCartesian(cx, cy, innerR, endAngle);
  const p4 = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;

  return [
    `M ${p1.x} ${p1.y}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
    `L ${p3.x} ${p3.y}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x} ${p4.y}`,
    "Z",
  ].join(" ");
}

function renderWheel() {
  const profile = getActiveProfile();
  const slices = getCurrentSlices();
  const cx = 170;
  const cy = 170;
  const innerR = 46;
  const outerR = 158;
  const step = 360 / Math.max(slices.length, 1);

  let pathsHtml = "";
  slices.forEach((fmt, idx) => {
    const startAngle = idx * step;
    const endAngle = (idx + 1) * step;
    const midAngle = startAngle + step / 2;
    const labelPos = polarToCartesian(cx, cy, (innerR + outerR) / 2, midAngle);
    const isSelected = fmt === state.selectedFormat;
    const d = describeSlice(cx, cy, innerR, outerR, startAngle, endAngle);

    pathsHtml += `
      <path class="slice-path ${isSelected ? "selected" : ""}" d="${d}" data-fmt="${fmt}"></path>
      <text class="slice-label ${isSelected ? "selected" : ""}" x="${labelPos.x}" y="${labelPos.y}" text-anchor="middle" dominant-baseline="middle">${fmt}</text>
    `;
  });

  wheelContainerEl.innerHTML = `
    <svg viewBox="0 0 340 340">
      ${pathsHtml}
      <circle cx="${cx}" cy="${cy}" r="${innerR - 3}" fill="#ffffff" stroke="#dce3ec" stroke-width="2" />
      <text x="${cx}" y="${cy - 5}" text-anchor="middle" font-size="10" font-weight="700" fill="#18202c">${state.side.toUpperCase()}</text>
      <text x="${cx}" y="${cy + 9}" text-anchor="middle" font-size="9" fill="#5c687a">${profile.name}</text>
    </svg>
  `;

  wheelContainerEl.querySelectorAll(".slice-path").forEach((el) => {
    el.onclick = () => {
      state.selectedFormat = el.dataset.fmt;
      renderWheel();
      renderQuickPresets();
      updateTargetLabel();
    };
  });
}

function renderQuickPresets() {
  const slices = getCurrentSlices();
  quickPresetsEl.innerHTML = "";
  slices.forEach((fmt) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `preset-chip-btn ${fmt === state.selectedFormat ? "active" : ""}`;
    btn.textContent = `→ ${fmt}`;
    btn.onclick = () => {
      state.selectedFormat = fmt;
      renderWheel();
      renderQuickPresets();
      updateTargetLabel();
    };
    quickPresetsEl.appendChild(btn);
  });
}

function renderProfileDetails() {
  const profile = getActiveProfile();
  activeProfileTitleEl.textContent = profile.name;
  profileNameInputEl.value = profile.name;

  extensionsChipsEl.innerHTML = "";
  profile.extensions.forEach((ext) => {
    const span = document.createElement("span");
    span.className = "chip";
    span.textContent = ext;
    extensionsChipsEl.appendChild(span);
  });
}

function updateTargetLabel() {
  selectedTargetLabelEl.innerHTML = `Destino seleccionado: <strong>${state.selectedFormat}</strong> (${state.side})`;
}

function setFile(file) {
  if (!file) return;
  state.selectedFile = file;
  selectedFileLabelEl.textContent = `Archivo: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
  convertBtnEl.disabled = false;
  statusMsgEl.textContent = "";

  const lower = file.name.toLowerCase();
  const matchedProfile = state.profiles.find((p) =>
    p.extensions.some((ext) => lower.endsWith(ext))
  );
  if (matchedProfile && matchedProfile.id !== state.activeProfileId) {
    state.activeProfileId = matchedProfile.id;
    const slices = getCurrentSlices();
    if (slices.length) state.selectedFormat = slices[0];
    renderAll();
  }
}

function toggleSide(nextSide) {
  state.side = nextSide || (state.side === "anverso" ? "reverso" : "anverso");
  btnAnversoEl.classList.toggle("active", state.side === "anverso");
  btnReversoEl.classList.toggle("active", state.side === "reverso");
  const slices = getCurrentSlices();
  if (slices.length && !slices.includes(state.selectedFormat)) {
    state.selectedFormat = slices[0];
  }
  renderWheel();
  renderQuickPresets();
  updateTargetLabel();
}

async function handleConvert() {
  if (!state.selectedFile) return;

  convertBtnEl.disabled = true;
  statusMsgEl.textContent = "Convirtiendo archivo...";

  try {
    const formData = new FormData();
    formData.append("file", state.selectedFile);
    formData.append("target_format", state.selectedFormat.toLowerCase());
    formData.append("quality", qualityRangeEl.value);
    formData.append("max_width", maxWidthInputEl.value || "0");

    const res = await fetch(`${API_BASE}/api/convert`, {
      method: "POST",
      body: formData,
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.detail || `Error HTTP ${res.status}`);
    }

    const blob = await res.blob();
    const disposition = res.headers.get("Content-Disposition") || "";
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const base = state.selectedFile.name.replace(/\.[^.]+$/, "");
    const downloadName = match ? match[1] : `${base}_convertido.${state.selectedFormat.toLowerCase()}`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = downloadName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    statusMsgEl.textContent = `Listo: se descargó ${downloadName}`;
  } catch (err) {
    statusMsgEl.textContent = `Error: ${err.message}`;
  } finally {
    convertBtnEl.disabled = false;
  }
}

function renderAll() {
  renderProfiles();
  renderProfileDetails();
  renderWheel();
  renderQuickPresets();
  updateTargetLabel();
}

profileSearchEl.addEventListener("input", (e) => {
  state.searchQuery = e.target.value;
  renderProfiles();
});

profileNameInputEl.addEventListener("input", (e) => {
  const profile = getActiveProfile();
  profile.name = e.target.value.trim() || "Sin nombre";
  renderProfiles();
  renderProfileDetails();
  renderWheel();
});

btnAnversoEl.onclick = () => toggleSide("anverso");
btnReversoEl.onclick = () => toggleSide("reverso");

wheelContainerEl.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    toggleSide();
  },
  { passive: false }
);

document.addEventListener("keydown", (e) => {
  if (e.key === "Tab" && document.activeElement.tagName !== "INPUT") {
    e.preventDefault();
    toggleSide();
  }
});

qualityRangeEl.addEventListener("input", () => {
  qualityValueEl.textContent = qualityRangeEl.value;
});

dropZoneEl.addEventListener("click", (e) => {
  if (e.target !== convertBtnEl) fileInputEl.click();
});

fileInputEl.addEventListener("change", (e) => {
  if (e.target.files[0]) setFile(e.target.files[0]);
});

dropZoneEl.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZoneEl.classList.add("dragover");
});

dropZoneEl.addEventListener("dragleave", () => {
  dropZoneEl.classList.remove("dragover");
});

dropZoneEl.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZoneEl.classList.remove("dragover");
  if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
});

convertBtnEl.addEventListener("click", handleConvert);

renderAll();