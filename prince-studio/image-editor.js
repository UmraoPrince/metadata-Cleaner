"use strict";

const $ = id => document.getElementById(id);

const canvas = $("editorCanvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

let originalImage = null;
let currentFileName = "prince-image";

// PDF state
let pdfDoc = null;
let pdfPageNum = 1;
let pdfLibPromise = null;

// Undo / Redo history
const MAX_HISTORY = 20;
let history = [];
let redoHistory = [];

// Tool states
let eraserMode = null; // null | "smart" | "ultra"
let isErasing = false;
let lastPoint = null;
let brushFillColor = "#ffffff";

let cropMode = false;
let isDraggingCrop = false;
let cropStart = null;
let cropRect = { x: 0, y: 0, w: 0, h: 0 };

let magicSelectMode = false;
let isDraggingMagic = false;
let magicStart = null;
let magicRect = { x: 0, y: 0, w: 0, h: 0 };

// Draggable text preview state (normalized 0..1 relative to canvas)
let textPos = { x: 0.5, y: 0.82 };
let isDraggingText = false;
let textDragOffset = { x: 0, y: 0 };

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_PIXELS = 40000000;

let viewZoom = 1;

function applyCanvasZoom() {
  const stage = $("canvasStage");
  if (!hasDocumentLoaded() || viewZoom === 1) {
    viewZoom = 1;
    stage.classList.remove("zoomed");
    canvas.classList.remove("zoomed-canvas");
    canvas.style.width = "";
    canvas.style.height = "";
    $("zoomResetBtn").textContent = "100%";
  } else {
    const areaW = Math.max(220, $("canvasArea").clientWidth - 28);
    const fitScale = Math.min(1, areaW / canvas.width);
    const targetW = Math.round(canvas.width * fitScale * viewZoom);
    const targetH = Math.round(canvas.height * fitScale * viewZoom);
    stage.classList.add("zoomed");
    canvas.classList.add("zoomed-canvas");
    canvas.style.width = targetW + "px";
    canvas.style.height = targetH + "px";
    $("zoomResetBtn").textContent = Math.round(viewZoom * 100) + "%";
  }
  updateTextPreview();
}

$("zoomInBtn").addEventListener("click", () => {
  if (!requireImage()) return;
  viewZoom = Math.min(3, +(viewZoom + 0.25).toFixed(2));
  applyCanvasZoom();
});

$("zoomOutBtn").addEventListener("click", () => {
  if (!requireImage()) return;
  viewZoom = Math.max(0.5, +(viewZoom - 0.25).toFixed(2));
  applyCanvasZoom();
});

$("zoomResetBtn").addEventListener("click", () => {
  if (!requireImage()) return;
  viewZoom = 1;
  applyCanvasZoom();
});

function setStatus(message) {
  $("status").textContent = message;
}

function hasDocumentLoaded() {
  return Boolean(originalImage || pdfDoc);
}

function requireImage() {
  if (!hasDocumentLoaded()) {
    setStatus("Please upload an image or PDF first.");
    alert("Please upload an image or PDF first.");
    return false;
  }
  return true;
}

function updateDimensionsUI() {
  $("imageDimensions").textContent = canvas.width + " × " + canvas.height + " px";
  $("resizeW").value = canvas.width;
  $("resizeH").value = canvas.height;
  $("cropX").value = 0;
  $("cropY").value = 0;
  $("cropW").value = canvas.width;
  $("cropH").value = canvas.height;
}

function updateUndoButtons() {
  $("undoAction").disabled = history.length === 0;
  $("redoAction").disabled = redoHistory.length === 0;
  $("undoErase").disabled = !hasDocumentLoaded();
}

function makeSnapshot() {
  const snapshot = document.createElement("canvas");
  snapshot.width = canvas.width;
  snapshot.height = canvas.height;
  snapshot.getContext("2d").drawImage(canvas, 0, 0);
  return snapshot;
}

function saveHistory() {
  if (!hasDocumentLoaded()) return;
  history.push(makeSnapshot());
  if (history.length > MAX_HISTORY) history.shift();
  redoHistory = [];
  updateUndoButtons();
}

function restoreFromSnapshot(snapshot) {
  canvas.width = snapshot.width;
  canvas.height = snapshot.height;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(snapshot, 0, 0);
  updateDimensionsUI();
  updateTextPreview();
}

function updatePreviewFilters() {
  canvas.style.filter =
    `brightness(${$("brightness").value}%) ` +
    `contrast(${$("contrast").value}%) ` +
    `saturate(${$("saturation").value}%)`;

  $("brightnessValue").textContent = $("brightness").value + "%";
  $("contrastValue").textContent = $("contrast").value + "%";
  $("saturationValue").textContent = $("saturation").value + "%";
}

function resetFilters() {
  $("brightness").value = 100;
  $("contrast").value = 100;
  $("saturation").value = 100;
  updatePreviewFilters();
}

function drawOriginal() {
  if (!originalImage) return;

  canvas.width = originalImage.naturalWidth;
  canvas.height = originalImage.naturalHeight;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(originalImage, 0, 0);

  history = [];
  redoHistory = [];
  viewZoom = 1;
  applyCanvasZoom();
  exitCropMode();
  exitMagicSelectMode();
  setEraser(false);
  resetFilters();
  $("overlayText").value = "";
  textPos = { x: 0.5, y: 0.82 };
  updateTextPreview();
  updateDimensionsUI();
  updateUndoButtons();
  setStatus("Original image ready.");
  $("canvasHint").textContent = "Use any tool on the right. Click Undo anytime to go back.";
}

// Lazy-load PDF.js only when a PDF is uploaded
function ensurePdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (pdfLibPromise) return pdfLibPromise;

  pdfLibPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
    script.onload = () => {
      if (!window.pdfjsLib) {
        reject(new Error("Could not initialize PDF reader."));
        return;
      }
      window.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
      resolve(window.pdfjsLib);
    };
    script.onerror = () => reject(new Error("Failed to load PDF reader. Check internet connection."));
    document.head.appendChild(script);
  });

  return pdfLibPromise;
}

async function renderPdfPage(num) {
  if (!pdfDoc) return;
  showProcessing(`Loading PDF page ${num} of ${pdfDoc.numPages}...`);
  try {
    const page = await pdfDoc.getPage(num);
    const viewport = page.getViewport({ scale: 2 });
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport }).promise;

    pdfPageNum = num;
    $("pageInfo").textContent = `Page ${num} / ${pdfDoc.numPages}`;
    $("prevPage").disabled = num <= 1;
    $("nextPage").disabled = num >= pdfDoc.numPages;

    history = [];
    redoHistory = [];
    viewZoom = 1;
    applyCanvasZoom();
    exitCropMode();
    exitMagicSelectMode();
    setEraser(false);
    resetFilters();
    $("overlayText").value = "";
    textPos = { x: 0.5, y: 0.82 };
    updateTextPreview();
    updateDimensionsUI();
    updateUndoButtons();

    hideProcessing();
    setStatus(`PDF Page ${num} ready! Use 'Select Area to Remove Text' to edit any text.`);
    $("canvasHint").textContent = "Tip: Click 'Select Area to Remove Text' and drag over any text to erase & replace it.";
  } catch (err) {
    hideProcessing();
    alert("Could not render PDF page: " + err.message);
  }
}

async function loadPdfFile(file) {
  try {
    showProcessing("Opening PDF...");
    const lib = await ensurePdfJs();
    const buffer = await file.arrayBuffer();
    pdfDoc = await lib.getDocument({ data: buffer }).promise;
    originalImage = null;
    currentFileName = file.name.replace(/\.[^.]+$/, "");

    $("emptyState").classList.add("hidden");
    $("canvasStage").classList.remove("hidden");
    $("pdfPager").classList.toggle("hidden", pdfDoc.numPages <= 1);

    await renderPdfPage(1);
  } catch (err) {
    hideProcessing();
    alert(err.message);
  }
}

$("prevPage").addEventListener("click", () => {
  if (pdfDoc && pdfPageNum > 1) renderPdfPage(pdfPageNum - 1);
});

$("nextPage").addEventListener("click", () => {
  if (pdfDoc && pdfPageNum < pdfDoc.numPages) renderPdfPage(pdfPageNum + 1);
});

function loadImageFile(file) {
  if (!file) return;

  if (file.size > MAX_FILE_SIZE) {
    alert("Maximum supported file size is 20 MB.");
    return;
  }

  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    loadPdfFile(file);
    return;
  }

  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    alert("Please select a JPG, PNG, WebP image or a PDF file.");
    return;
  }

  const url = URL.createObjectURL(file);
  const img = new Image();

  img.onload = () => {
    URL.revokeObjectURL(url);

    if (img.naturalWidth * img.naturalHeight > MAX_PIXELS) {
      alert("This image is too large (over 40 megapixels).");
      return;
    }

    pdfDoc = null;
    $("pdfPager").classList.add("hidden");
    originalImage = img;
    currentFileName = file.name.replace(/\.[^.]+$/, "");

    $("emptyState").classList.add("hidden");
    $("canvasStage").classList.remove("hidden");

    drawOriginal();
    setStatus("Image loaded! Pick any tool to start editing.");
  };

  img.onerror = () => {
    URL.revokeObjectURL(url);
    alert("Could not read this image.");
  };

  img.src = url;
}

$("imageInput").addEventListener("change", event => {
  loadImageFile(event.target.files[0]);
  event.target.value = "";
});

// Drag & Drop support on canvas area
const canvasArea = $("canvasArea");
canvasArea.addEventListener("dragover", event => {
  event.preventDefault();
  canvasArea.classList.add("drag-over");
});
canvasArea.addEventListener("dragleave", () => {
  canvasArea.classList.remove("drag-over");
});
canvasArea.addEventListener("drop", event => {
  event.preventDefault();
  canvasArea.classList.remove("drag-over");
  const file = event.dataTransfer.files[0];
  if (file) loadImageFile(file);
});

// Undo, Redo & Reset
$("undoAction").addEventListener("click", () => {
  if (!history.length) return;
  redoHistory.push(makeSnapshot());
  if (redoHistory.length > MAX_HISTORY) redoHistory.shift();
  const previous = history.pop();
  restoreFromSnapshot(previous);
  updateUndoButtons();
  setStatus("Undid last change.");
});

$("redoAction").addEventListener("click", () => {
  if (!redoHistory.length) return;
  history.push(makeSnapshot());
  if (history.length > MAX_HISTORY) history.shift();
  const next = redoHistory.pop();
  restoreFromSnapshot(next);
  updateUndoButtons();
  setStatus("Redid change.");
});

$("undoErase").addEventListener("click", () => {
  if (!requireImage()) return;
  if (pdfDoc) renderPdfPage(pdfPageNum);
  else drawOriginal();
  setStatus("Everything reset to original.");
});

// 1. Live Rotate & Flip
function transformCanvas(rotateDeg, scaleX, scaleY, label) {
  if (!requireImage()) return;
  exitCropMode();
  exitMagicSelectMode();
  saveHistory();

  const temp = document.createElement("canvas");
  temp.width = canvas.width;
  temp.height = canvas.height;
  temp.getContext("2d").drawImage(canvas, 0, 0);

  const swapped = rotateDeg % 180 !== 0;
  canvas.width = swapped ? temp.height : temp.width;
  canvas.height = swapped ? temp.width : temp.height;

  ctx.save();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotateDeg * Math.PI) / 180);
  ctx.scale(scaleX, scaleY);
  ctx.drawImage(temp, -temp.width / 2, -temp.height / 2);
  ctx.restore();

  updateDimensionsUI();
  updateTextPreview();
  setStatus(label);
}

$("rotateLeft").addEventListener("click", () => transformCanvas(-90, 1, 1, "Rotated left."));
$("rotateRight").addEventListener("click", () => transformCanvas(90, 1, 1, "Rotated right."));
$("flipH").addEventListener("click", () => transformCanvas(0, -1, 1, "Flipped left-right."));
$("flipV").addEventListener("click", () => transformCanvas(0, 1, -1, "Flipped up-down."));

// 2. Easy Visual Crop
function renderCropBox() {
  const box = $("cropBox");
  box.style.left = (cropRect.x / canvas.width) * 100 + "%";
  box.style.top = (cropRect.y / canvas.height) * 100 + "%";
  box.style.width = (cropRect.w / canvas.width) * 100 + "%";
  box.style.height = (cropRect.h / canvas.height) * 100 + "%";

  $("cropX").value = Math.round(cropRect.x);
  $("cropY").value = Math.round(cropRect.y);
  $("cropW").value = Math.max(1, Math.round(cropRect.w));
  $("cropH").value = Math.max(1, Math.round(cropRect.h));
}

function enterCropMode() {
  if (!requireImage()) return;
  setEraser(false);
  exitMagicSelectMode();
  cropMode = true;
  $("cropToggle").classList.add("active-tool");
  $("cropToggle").textContent = "✂️ Drag on Photo to Crop";
  $("cropOverlay").classList.remove("hidden");
  $("cropActions").classList.remove("hidden");

  cropRect = {
    x: Math.round(canvas.width * 0.1),
    y: Math.round(canvas.height * 0.1),
    w: Math.round(canvas.width * 0.8),
    h: Math.round(canvas.height * 0.8)
  };
  renderCropBox();
  $("canvasHint").textContent = "Drag inside the photo to select the area you want to keep, then click Apply Crop.";
  setStatus("Crop mode active — drag a box on the photo.");
}

function exitCropMode() {
  cropMode = false;
  isDraggingCrop = false;
  $("cropToggle").classList.remove("active-tool");
  $("cropToggle").textContent = "✂️ Select Area on Photo";
  $("cropOverlay").classList.add("hidden");
  $("cropActions").classList.add("hidden");
}

$("cropToggle").addEventListener("click", () => {
  if (cropMode) exitCropMode();
  else enterCropMode();
});

$("cancelCrop").addEventListener("click", () => {
  exitCropMode();
  $("canvasHint").textContent = "Crop cancelled.";
  setStatus("Crop cancelled.");
});

function getCanvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(canvas.width, ((event.clientX - rect.left) * canvas.width) / rect.width)),
    y: Math.max(0, Math.min(canvas.height, ((event.clientY - rect.top) * canvas.height) / rect.height))
  };
}

const cropOverlay = $("cropOverlay");
cropOverlay.addEventListener("pointerdown", event => {
  if (!cropMode) return;
  event.preventDefault();
  cropOverlay.setPointerCapture(event.pointerId);
  isDraggingCrop = true;
  cropStart = getCanvasPoint(event);
  cropRect = { x: cropStart.x, y: cropStart.y, w: 1, h: 1 };
  renderCropBox();
});

cropOverlay.addEventListener("pointermove", event => {
  if (!isDraggingCrop || !cropMode) return;
  const pt = getCanvasPoint(event);
  cropRect = {
    x: Math.min(cropStart.x, pt.x),
    y: Math.min(cropStart.y, pt.y),
    w: Math.max(1, Math.abs(pt.x - cropStart.x)),
    h: Math.max(1, Math.abs(pt.y - cropStart.y))
  };
  renderCropBox();
});

cropOverlay.addEventListener("pointerup", () => {
  isDraggingCrop = false;
});

document.querySelectorAll("[data-crop-ratio]").forEach(btn => {
  btn.addEventListener("click", () => {
    if (!requireImage()) return;
    if (!cropMode) enterCropMode();

    const ratio = Number(btn.dataset.cropRatio);
    let w = canvas.width;
    let h = w / ratio;
    if (h > canvas.height) {
      h = canvas.height;
      w = h * ratio;
    }
    cropRect = {
      x: (canvas.width - w) / 2,
      y: (canvas.height - h) / 2,
      w,
      h
    };
    renderCropBox();
    setStatus("Crop preset selected. Click Apply Crop to cut.");
  });
});

["cropX", "cropY", "cropW", "cropH"].forEach(id => {
  $(id).addEventListener("input", () => {
    if (!hasDocumentLoaded()) return;
    if (!cropMode) enterCropMode();
    cropRect = {
      x: Math.max(0, Math.min(canvas.width - 1, Number($("cropX").value) || 0)),
      y: Math.max(0, Math.min(canvas.height - 1, Number($("cropY").value) || 0)),
      w: Math.max(1, Number($("cropW").value) || 1),
      h: Math.max(1, Number($("cropH").value) || 1)
    };
    if (cropRect.x + cropRect.w > canvas.width) cropRect.w = canvas.width - cropRect.x;
    if (cropRect.y + cropRect.h > canvas.height) cropRect.h = canvas.height - cropRect.y;
    renderCropBox();
  });
});

$("applyCrop").addEventListener("click", () => {
  if (!requireImage()) return;
  const x = Math.round(cropRect.x);
  const y = Math.round(cropRect.y);
  const w = Math.max(1, Math.round(cropRect.w));
  const h = Math.max(1, Math.round(cropRect.h));

  if (x + w > canvas.width || y + h > canvas.height) {
    alert("Crop area is outside the image.");
    return;
  }

  saveHistory();
  const temp = document.createElement("canvas");
  temp.width = w;
  temp.height = h;
  temp.getContext("2d").drawImage(canvas, x, y, w, h, 0, 0, w, h);

  canvas.width = w;
  canvas.height = h;
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(temp, 0, 0);

  exitCropMode();
  updateDimensionsUI();
  updateTextPreview();
  $("canvasHint").textContent = "Cropped! Click Undo if you want to go back.";
  setStatus(`Cropped to ${w} × ${h} px.`);
});

// 3. Filters & Colors
["brightness", "contrast", "saturation"].forEach(id => {
  $(id).addEventListener("input", updatePreviewFilters);
});

const FILTER_PRESETS = {
  normal: { b: 100, c: 100, s: 100 },
  bright: { b: 125, c: 108, s: 110 },
  vivid: { b: 105, c: 120, s: 150 },
  bw: { b: 105, c: 120, s: 0 }
};

document.querySelectorAll("[data-filter]").forEach(btn => {
  btn.addEventListener("click", () => {
    if (!requireImage()) return;
    const preset = FILTER_PRESETS[btn.dataset.filter];
    $("brightness").value = preset.b;
    $("contrast").value = preset.c;
    $("saturation").value = preset.s;
    updatePreviewFilters();
    setStatus("Filter applied: " + btn.textContent.trim());
  });
});

// 4. Smart Magic Eraser & Text Replacer
// Smoothly fills a selected rectangle by interpolating from its surrounding border pixels.
function smartInpaintRect(rx, ry, rw, rh) {
  const x = Math.max(0, Math.round(rx));
  const y = Math.max(0, Math.round(ry));
  const w = Math.min(canvas.width - x, Math.max(1, Math.round(rw)));
  const h = Math.min(canvas.height - y, Math.max(1, Math.round(rh)));

  const pad = 3;
  const bx = Math.max(0, x - pad);
  const by = Math.max(0, y - pad);
  const bw = Math.min(canvas.width - bx, w + (x - bx) + pad);
  const bh = Math.min(canvas.height - by, h + (y - by) + pad);

  const imgData = ctx.getImageData(bx, by, bw, bh);
  const data = imgData.data;

  const hasTop = y > 0;
  const hasBottom = y + h < canvas.height;
  const hasLeft = x > 0;
  const hasRight = x + w < canvas.width;

  const topY = 0;
  const botY = bh - 1;
  const leftX = 0;
  const rightX = bw - 1;
  const ox = x - bx;
  const oy = y - by;

  let lumSum = 0;
  const totalPixels = w * h;

  for (let py = 0; py < h; py++) {
    const ly = oy + py;
    for (let px = 0; px < w; px++) {
      const lx = ox + px;
      let r = 0, g = 0, b = 0, a = 0, wSum = 0;

      if (hasTop) {
        const weight = 1 / (py + 1);
        const idx = (topY * bw + lx) * 4;
        r += data[idx] * weight;
        g += data[idx + 1] * weight;
        b += data[idx + 2] * weight;
        a += data[idx + 3] * weight;
        wSum += weight;
      }
      if (hasBottom) {
        const weight = 1 / (h - py);
        const idx = (botY * bw + lx) * 4;
        r += data[idx] * weight;
        g += data[idx + 1] * weight;
        b += data[idx + 2] * weight;
        a += data[idx + 3] * weight;
        wSum += weight;
      }
      if (hasLeft) {
        const weight = 1 / (px + 1);
        const idx = (ly * bw + leftX) * 4;
        r += data[idx] * weight;
        g += data[idx + 1] * weight;
        b += data[idx + 2] * weight;
        a += data[idx + 3] * weight;
        wSum += weight;
      }
      if (hasRight) {
        const weight = 1 / (w - px);
        const idx = (ly * bw + rightX) * 4;
        r += data[idx] * weight;
        g += data[idx + 1] * weight;
        b += data[idx + 2] * weight;
        a += data[idx + 3] * weight;
        wSum += weight;
      }

      if (wSum === 0) {
        r = 255; g = 255; b = 255; a = 255; wSum = 1;
      }

      const outR = Math.round(r / wSum);
      const outG = Math.round(g / wSum);
      const outB = Math.round(b / wSum);
      const outA = Math.round(a / wSum);

      const outIdx = (ly * bw + lx) * 4;
      data[outIdx] = outR;
      data[outIdx + 1] = outG;
      data[outIdx + 2] = outB;
      data[outIdx + 3] = outA;

      lumSum += 0.299 * outR + 0.587 * outG + 0.114 * outB;
    }
  }

  ctx.putImageData(imgData, bx, by);
  return lumSum / Math.max(1, totalPixels);
}

function enterMagicSelectMode() {
  if (!requireImage()) return;
  exitCropMode();
  setEraser(false);
  magicSelectMode = true;
  $("magicSelectToggle").classList.add("active-tool");
  $("magicSelectToggle").textContent = "✨ Drag Over Text to Remove";
  $("magicOverlay").classList.remove("hidden");
  $("magicBox").classList.add("hidden");
  $("canvasHint").textContent = "Drag a box over the text you want to remove. Then type your new text!";
  setStatus("Select any text area on the image or PDF.");
}

function exitMagicSelectMode() {
  magicSelectMode = false;
  isDraggingMagic = false;
  $("magicSelectToggle").classList.remove("active-tool");
  $("magicSelectToggle").textContent = "✨ Select Area to Remove Text";
  $("magicOverlay").classList.add("hidden");
  $("magicBox").classList.add("hidden");
}

$("magicSelectToggle").addEventListener("click", () => {
  if (magicSelectMode) exitMagicSelectMode();
  else enterMagicSelectMode();
});

function renderMagicBox() {
  const box = $("magicBox");
  box.classList.remove("hidden");
  box.style.left = (magicRect.x / canvas.width) * 100 + "%";
  box.style.top = (magicRect.y / canvas.height) * 100 + "%";
  box.style.width = (magicRect.w / canvas.width) * 100 + "%";
  box.style.height = (magicRect.h / canvas.height) * 100 + "%";
}

const magicOverlay = $("magicOverlay");
magicOverlay.addEventListener("pointerdown", event => {
  if (!magicSelectMode) return;
  event.preventDefault();
  magicOverlay.setPointerCapture(event.pointerId);
  isDraggingMagic = true;
  magicStart = getCanvasPoint(event);
  magicRect = { x: magicStart.x, y: magicStart.y, w: 1, h: 1 };
  renderMagicBox();
});

magicOverlay.addEventListener("pointermove", event => {
  if (!isDraggingMagic || !magicSelectMode) return;
  const pt = getCanvasPoint(event);
  magicRect = {
    x: Math.min(magicStart.x, pt.x),
    y: Math.min(magicStart.y, pt.y),
    w: Math.max(1, Math.abs(pt.x - magicStart.x)),
    h: Math.max(1, Math.abs(pt.y - magicStart.y))
  };
  renderMagicBox();
});

magicOverlay.addEventListener("pointerup", () => {
  if (!isDraggingMagic || !magicSelectMode) return;
  isDraggingMagic = false;

  if (magicRect.w < 4 || magicRect.h < 4) {
    $("magicBox").classList.add("hidden");
    return;
  }

  saveHistory();
  const avgLum = smartInpaintRect(magicRect.x, magicRect.y, magicRect.w, magicRect.h);

  // Position text replacement right inside the erased box
  textPos = {
    x: (magicRect.x + magicRect.w / 2) / canvas.width,
    y: (magicRect.y + magicRect.h / 2) / canvas.height
  };

  const suggestedSize = Math.max(10, Math.min(120, Math.round(magicRect.h * 0.72)));
  $("textSize").value = suggestedSize;
  $("textSizeValue").textContent = suggestedSize + " px";
  $("textColor").value = avgLum > 130 ? "#111111" : "#ffffff";

  exitMagicSelectMode();
  updateTextPreview();
  $("overlayText").focus();
  $("canvasHint").textContent = "Text removed! Type your new text in 'Add / Replace Text' and click Stamp Text.";
  setStatus("Area erased! Now type your replacement text.");
});

// Sample surrounding color at a point for smart freehand brush
function sampleBackgroundColor(cx, cy, radius) {
  const sx = Math.max(0, Math.min(canvas.width - 1, Math.round(cx)));
  const sy = Math.max(0, Math.min(canvas.height - 1, Math.round(cy - radius - 2)));
  const pixel = ctx.getImageData(sx, sy, 1, 1).data;
  return `rgb(${pixel[0]}, ${pixel[1]}, ${pixel[2]})`;
}

function setEraser(mode) {
  eraserMode = mode || null;
  const isSmart = eraserMode === "smart";
  const isUltra = eraserMode === "ultra";

  $("eraserToggle").classList.toggle("active-tool", isSmart);
  $("eraserToggle").textContent = isSmart
    ? "🧽 Smart Brush: ON (Click to Off)"
    : "🧽 Smart Brush Eraser";

  $("ultraRemoverToggle").classList.toggle("active-tool", isUltra);
  $("ultraRemoverToggle").textContent = isUltra
    ? "⚡ Ultra Remover: ON (Click to Off)"
    : "⚡ Ultra Remover (Transparent)";

  canvas.style.cursor = eraserMode ? "crosshair" : "default";
}

$("eraserToggle").addEventListener("click", () => {
  if (!requireImage()) return;
  exitCropMode();
  exitMagicSelectMode();
  setEraser(eraserMode === "smart" ? null : "smart");
  $("canvasHint").textContent = eraserMode === "smart"
    ? "Draw over areas to erase them matching the background."
    : "Smart Brush turned off.";
  setStatus(eraserMode === "smart" ? "Smart Brush ON — draw on the photo." : "Smart Brush OFF.");
});

$("ultraRemoverToggle").addEventListener("click", () => {
  if (!requireImage()) return;
  exitCropMode();
  exitMagicSelectMode();
  setEraser(eraserMode === "ultra" ? null : "ultra");
  $("canvasHint").textContent = eraserMode === "ultra"
    ? "Ultra Remover ON — draw over areas to make them transparent."
    : "Ultra Remover turned off.";
  setStatus(eraserMode === "ultra" ? "Ultra Remover ON — erasing to transparent." : "Ultra Remover OFF.");
});

$("brushSize").addEventListener("input", () => {
  $("brushValue").textContent = $("brushSize").value + " px";
});

function drawBrushStroke(from, to) {
  const smart = eraserMode === "smart";
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = Number($("brushSize").value);
  if (smart) {
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = brushFillColor;
    ctx.fillStyle = brushFillColor;
  } else {
    ctx.globalCompositeOperation = "destination-out";
  }

  ctx.beginPath();
  if (!to) {
    ctx.arc(from.x, from.y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }
  ctx.restore();
}

canvas.addEventListener("pointerdown", event => {
  if (!eraserMode) return;
  event.preventDefault();
  canvas.setPointerCapture(event.pointerId);

  saveHistory();
  isErasing = true;
  lastPoint = getCanvasPoint(event);
  if (eraserMode === "smart") {
    brushFillColor = sampleBackgroundColor(lastPoint.x, lastPoint.y, Number($("brushSize").value) / 2);
  }
  drawBrushStroke(lastPoint, null);
});

canvas.addEventListener("pointermove", event => {
  if (!isErasing || !eraserMode) return;
  const point = getCanvasPoint(event);
  drawBrushStroke(lastPoint, point);
  lastPoint = point;
});

function stopErasing() {
  isErasing = false;
  lastPoint = null;
}

canvas.addEventListener("pointerup", stopErasing);
canvas.addEventListener("pointercancel", stopErasing);
canvas.addEventListener("lostpointercapture", stopErasing);

// 5. Live Draggable Text
function updateTextPreview() {
  const preview = $("textPreview");
  const text = $("overlayText").value.trim();

  if (!hasDocumentLoaded() || !text) {
    preview.classList.add("hidden");
    return;
  }

  preview.classList.remove("hidden");
  preview.textContent = text;
  preview.style.color = $("textColor").value;

  const rect = canvas.getBoundingClientRect();
  const scale = rect.width ? rect.width / canvas.width : 1;
  preview.style.fontSize = Math.max(10, Number($("textSize").value) * scale) + "px";
  preview.style.left = textPos.x * 100 + "%";
  preview.style.top = textPos.y * 100 + "%";
}

$("overlayText").addEventListener("input", updateTextPreview);
$("textColor").addEventListener("input", updateTextPreview);
$("textSize").addEventListener("input", () => {
  $("textSizeValue").textContent = $("textSize").value + " px";
  updateTextPreview();
});

window.addEventListener("resize", updateTextPreview);

const textPreview = $("textPreview");
textPreview.addEventListener("pointerdown", event => {
  event.preventDefault();
  textPreview.setPointerCapture(event.pointerId);
  isDraggingText = true;
  const rect = canvas.getBoundingClientRect();
  const curX = rect.left + textPos.x * rect.width;
  const curY = rect.top + textPos.y * rect.height;
  textDragOffset = { x: event.clientX - curX, y: event.clientY - curY };
});

textPreview.addEventListener("pointermove", event => {
  if (!isDraggingText) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  textPos.x = Math.max(0.05, Math.min(0.95, (event.clientX - textDragOffset.x - rect.left) / rect.width));
  textPos.y = Math.max(0.05, Math.min(0.95, (event.clientY - textDragOffset.y - rect.top) / rect.height));
  updateTextPreview();
});

textPreview.addEventListener("pointerup", () => {
  isDraggingText = false;
});

function stampActiveText(targetCtx, w, h) {
  const text = $("overlayText").value.trim();
  if (!text) return false;

  const size = Number($("textSize").value);
  targetCtx.save();
  targetCtx.filter = "none";
  targetCtx.font = `bold ${size}px Arial`;
  targetCtx.fillStyle = $("textColor").value;
  targetCtx.textAlign = "center";
  targetCtx.textBaseline = "middle";
  targetCtx.fillText(text, textPos.x * w, textPos.y * h);
  targetCtx.restore();
  return true;
}

$("addText").addEventListener("click", () => {
  if (!requireImage()) return;
  const value = $("overlayText").value.trim();
  if (!value) {
    alert("Type some text first.");
    return;
  }

  saveHistory();
  stampActiveText(ctx, canvas.width, canvas.height);
  $("overlayText").value = "";
  updateTextPreview();
  setStatus("Text stamped! Click Undo if you want to change it.");
});

// 6. Resize with Aspect Ratio Lock & Presets
$("resizeW").addEventListener("input", () => {
  if (!hasDocumentLoaded() || !$("lockAspect").checked) return;
  const w = Number($("resizeW").value);
  if (w > 0 && canvas.width > 0) {
    $("resizeH").value = Math.max(1, Math.round((w * canvas.height) / canvas.width));
  }
});

$("resizeH").addEventListener("input", () => {
  if (!hasDocumentLoaded() || !$("lockAspect").checked) return;
  const h = Number($("resizeH").value);
  if (h > 0 && canvas.height > 0) {
    $("resizeW").value = Math.max(1, Math.round((h * canvas.width) / canvas.height));
  }
});

document.querySelectorAll("[data-resize]").forEach(btn => {
  btn.addEventListener("click", () => {
    if (!requireImage()) return;
    const val = Number(btn.dataset.resize);
    let newW, newH;
    if (val <= 1) {
      newW = Math.max(1, Math.round(canvas.width * val));
      newH = Math.max(1, Math.round(canvas.height * val));
    } else {
      newW = Math.min(val, canvas.width);
      newH = Math.max(1, Math.round((newW * canvas.height) / canvas.width));
    }
    $("resizeW").value = newW;
    $("resizeH").value = newH;
    setStatus(`Ready to resize to ${newW} × ${newH} px. Click Apply New Size.`);
  });
});

$("applyResize").addEventListener("click", () => {
  if (!requireImage()) return;

  const width = Number($("resizeW").value);
  const height = Number($("resizeH").value);

  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 || height < 1 ||
    width * height > MAX_PIXELS
  ) {
    alert("Enter valid dimensions within the 40-megapixel limit.");
    return;
  }

  saveHistory();
  const temp = document.createElement("canvas");
  temp.width = width;
  temp.height = height;
  temp.getContext("2d").drawImage(canvas, 0, 0, width, height);

  canvas.width = width;
  canvas.height = height;
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(temp, 0, 0);

  updateDimensionsUI();
  updateTextPreview();
  setStatus(`Resized photo to ${width} × ${height} px.`);
});

// Processing overlay
let progressTimer;

function showProcessing(message) {
  $("processingMessage").textContent = message;
  $("progressBar").style.width = "0%";
  $("processing").classList.remove("hidden");

  let value = 0;
  clearInterval(progressTimer);
  progressTimer = setInterval(() => {
    value = Math.min(value + 8, 90);
    $("progressBar").style.width = value + "%";
    if (value >= 90) clearInterval(progressTimer);
  }, 100);
}

function hideProcessing() {
  clearInterval(progressTimer);
  $("progressBar").style.width = "100%";

  setTimeout(() => {
    $("processing").classList.add("hidden");
    $("progressBar").style.width = "0%";
  }, 250);
}

// Export final image
function createEditedBlob() {
  return new Promise((resolve, reject) => {
    if (!requireImage()) {
      reject(new Error("No file loaded"));
      return;
    }

    const outCanvas = document.createElement("canvas");
    outCanvas.width = canvas.width;
    outCanvas.height = canvas.height;
    const out = outCanvas.getContext("2d");

    out.save();
    out.filter =
      `brightness(${$("brightness").value}%) ` +
      `contrast(${$("contrast").value}%) ` +
      `saturate(${$("saturation").value}%)`;
    out.drawImage(canvas, 0, 0);
    out.restore();

    stampActiveText(out, outCanvas.width, outCanvas.height);

    const format = $("exportFormat").value;
    const quality = Number($("exportQuality").value);

    if (format === "image/jpeg") {
      out.save();
      out.globalCompositeOperation = "destination-over";
      out.fillStyle = "#ffffff";
      out.fillRect(0, 0, outCanvas.width, outCanvas.height);
      out.restore();
    }

    outCanvas.toBlob(blob => {
      if (!blob) {
        reject(new Error("Image export failed."));
        return;
      }
      resolve(blob);
    }, format, quality);
  });
}

function getExtension(mime) {
  return mime === "image/jpeg" ? "jpg" :
    mime === "image/webp" ? "webp" : "png";
}

function getOutputName(blob) {
  const pageTag = pdfDoc ? `-page${pdfPageNum}` : "";
  return currentFileName + pageTag + "-edited." + getExtension(blob.type);
}

async function downloadEditedImage() {
  try {
    showProcessing("Prince is preparing your image...");

    const blob = await createEditedBlob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = getOutputName(blob);
    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 1500);

    hideProcessing();
    setStatus("Downloaded! (" + (blob.size / 1024).toFixed(1) + " KB)");
  } catch (error) {
    hideProcessing();
    alert(error.message);
  }
}

$("downloadImage").addEventListener("click", downloadEditedImage);

async function saveToPrinceStorage(blob) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("PrinceStudioDB", 1);

    request.onupgradeneeded = event => {
      const database = event.target.result;
      if (!database.objectStoreNames.contains("projects")) {
        database.createObjectStore("projects", {
          keyPath: "id",
          autoIncrement: true
        });
      }
    };

    request.onsuccess = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains("projects")) {
        database.close();
        reject(new Error("Prince Storage database is unavailable."));
        return;
      }

      const transaction = database.transaction("projects", "readwrite");
      const store = transaction.objectStore("projects");

      store.add({
        name: getOutputName(blob),
        type: blob.type,
        size: blob.size,
        file: blob,
        createdAt: new Date().toISOString()
      });

      transaction.oncomplete = () => {
        database.close();
        resolve();
      };

      transaction.onerror = () => {
        database.close();
        reject(transaction.error);
      };
    };

    request.onerror = () => reject(request.error);
  });
}

$("saveImage").addEventListener("click", async () => {
  try {
    showProcessing("Prince is saving your project...");
    const blob = await createEditedBlob();
    await saveToPrinceStorage(blob);
    hideProcessing();
    setStatus("Saved successfully in Prince Storage!");
  } catch (error) {
    hideProcessing();
    alert(error.message);
  }
});
