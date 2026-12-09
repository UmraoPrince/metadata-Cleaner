const {
  createPDFViewer,
  mergePDFs,
  splitPDF,
  deletePDFPages,
  reorderPDFPages,
  rotatePDFPage,
  createRedactionTools,
  createSignatureTools,
  createAnnotationTools,
  createPDFTextTools,
  exportEditedPDF
} = window.PrincePDFModules;

const $ = id => document.getElementById(id);

const canvas = $("pdfCanvas");
const layer = $("selectionLayer");

let originalFile = null;
let pdfZoom = 1;

function applyPdfZoom() {
  const container = $("pageContainer");
  const scrollWrap = document.querySelector(".viewer-scroll");
  $("pdfZoomResetBtn").textContent = `${Math.round(pdfZoom * 100)}%`;

  if (!canvas.width || !canvas.height || container.style.display === "none") {
    container.classList.remove("zoomed");
    if (scrollWrap) scrollWrap.classList.remove("zoomed");
    return;
  }

  const availW = Math.max(200, (scrollWrap ? scrollWrap.clientWidth : 800) - 28);
  const fitScale = Math.min(1, availW / canvas.width);
  const targetW = Math.max(120, Math.round(canvas.width * fitScale * pdfZoom));

  container.style.width = `${targetW}px`;
  container.classList.toggle("zoomed", pdfZoom > 1);
  if (scrollWrap) {
    scrollWrap.classList.toggle("zoomed", targetW > availW);
  }
  redactionTools.renderPage();
}

$("pdfZoomInBtn").addEventListener("click", () => {
  pdfZoom = Math.min(3, Math.round((pdfZoom + 0.25) * 100) / 100);
  applyPdfZoom();
});

$("pdfZoomOutBtn").addEventListener("click", () => {
  pdfZoom = Math.max(0.5, Math.round((pdfZoom - 0.25) * 100) / 100);
  applyPdfZoom();
});

$("pdfZoomResetBtn").addEventListener("click", () => {
  pdfZoom = 1;
  applyPdfZoom();
});

window.addEventListener("resize", () => {
  if (viewer.getDocument()) {
    applyPdfZoom();
  }
});

const viewer = createPDFViewer({
  canvas,
  onStatus: message => {
    $("status").textContent = message;
  }
});

const redactionTools = createRedactionTools({
  layer,
  canvas,
  getCurrentPage: () => viewer.getCurrentPage(),
  onTextClick: handleInlineTextClick,
  onTextBoxSelect: handleInlineTextBox
});

const signatureTools = createSignatureTools(redactionTools);
redactionTools.setTool("text");

const annotationTools = createAnnotationTools({
  getCurrentPage: () => viewer.getCurrentPage()
});

const textTools = createPDFTextTools(viewer);

// Upload & Dropzone
async function handlePdfUpload(file) {
  if (!file) return;

  showProcessing("Loading PDF...");

  try {
    originalFile = file;

    await viewer.load(file);

    $("emptyState").style.display = "none";
    $("pageContainer").style.display = "block";
    pdfZoom = 1;
    applyPdfZoom();

    $("rotateBtn").disabled = false;
    $("previousBtn").disabled = false;
    $("nextBtn").disabled = false;
    $("undoBtn").disabled = false;
    $("clearBtn").disabled = false;
    $("exportBtn").disabled = false;

    updatePageInfo();
  } catch (error) {
    originalFile = null;
    alert(error.message);
  } finally {
    hideProcessing();
  }
}

$("pdfInput").addEventListener("change", async event => {
  const file = event.target.files[0];
  event.target.value = "";
  await handlePdfUpload(file);
});

const viewerScroll = document.querySelector(".viewer-scroll");
if (viewerScroll) {
  viewerScroll.addEventListener("dragover", event => {
    event.preventDefault();
    viewerScroll.classList.add("drag-over");
  });
  viewerScroll.addEventListener("dragleave", () => {
    viewerScroll.classList.remove("drag-over");
  });
  viewerScroll.addEventListener("drop", async event => {
    event.preventDefault();
    viewerScroll.classList.remove("drag-over");
    const file = event.dataTransfer?.files?.[0];
    if (file) await handlePdfUpload(file);
  });
}

// Page navigation
async function navigate(page) {
  const result = await viewer.render(page);

  applyPdfZoom();

  $("pageInfo").textContent =
    `Page ${result.pageNumber} / ${result.pageCount}`;

  $("previousBtn").disabled = result.pageNumber <= 1;
  $("nextBtn").disabled = result.pageNumber >= result.pageCount;
}

function updatePageInfo() {
  const total = viewer.getPageCount();

  $("pageInfo").textContent =
    `Page ${viewer.getCurrentPage()} / ${total}`;

  $("previousBtn").disabled = viewer.getCurrentPage() <= 1;
  $("nextBtn").disabled = viewer.getCurrentPage() >= total;
}

$("previousBtn").addEventListener("click", async () => {
  await navigate(viewer.getCurrentPage() - 1);
});

$("nextBtn").addEventListener("click", async () => {
  await navigate(viewer.getCurrentPage() + 1);
});

// Rotate current page
$("rotateBtn").addEventListener("click", async () => {
  await viewer.rotateCurrentPage(90);
  applyPdfZoom();
  $("status").textContent = "Page rotated";
});

const TOOL_HINTS = {
  redact: "Drag a box over any text to hide it with black.",
  whiteout: "Drag a box over anything to erase it with white.",
  signature: "Drag a box over a signature to erase it.",
  highlight: "Drag a box over text to highlight it yellow.",
  text: "Click PDF text to edit, or drag a box over text inside a logo/image."
};

// -----------------------------
// Inline Click-to-Edit Text
// -----------------------------
let inlineEditState = null;

function applyInlineInputStyles() {
  const input = $("inlineTextInput");
  const size = Number($("inlineFontSize").value) || 20;
  const scale = layer.clientWidth ? layer.clientWidth / 900 : 1;
  input.style.fontFamily = $("inlineFontFamily").value;
  input.style.fontSize = `${Math.max(11, size * scale)}px`;
  input.style.fontWeight = $("inlineBoldBtn").classList.contains("active") ? "bold" : "normal";
  input.style.fontStyle = $("inlineItalicBtn").classList.contains("active") ? "italic" : "normal";
  input.style.color = $("inlineFontColor").value;
}

function closeInlineEditor() {
  inlineEditState = null;
  $("inlineTextEditor").classList.add("hidden");
}

async function handleInlineTextClick(pos) {
  if (!viewer.getDocument()) return;

  const items = await viewer.getPageTextItems();
  const pad = 0.008;
  const hit = items.find(
    it =>
      pos.x >= it.x - pad &&
      pos.x <= it.x + it.width + pad &&
      pos.y >= it.y - pad &&
      pos.y <= it.y + it.height + pad
  );

  const editor = $("inlineTextEditor");
  const input = $("inlineTextInput");

  if (hit) {
    inlineEditState = {
      x: hit.centerX,
      y: hit.centerY,
      whiteout: {
        tool: "whiteout",
        x: Math.max(0, hit.x - 0.003),
        y: Math.max(0, hit.y - 0.002),
        width: hit.width + 0.006,
        height: hit.height + 0.006
      }
    };
    input.value = hit.text;
    $("inlineFontFamily").value = hit.fontFamily;
    $("inlineFontSize").value = hit.fontSize;
    $("inlineBoldBtn").classList.toggle("active", hit.bold);
    $("inlineItalicBtn").classList.toggle("active", hit.italic);
    $("inlineFontColor").value = "#111111";
    $("status").textContent = "Editing existing text — change text or format, then click ✓";
  } else {
    inlineEditState = {
      x: pos.x,
      y: pos.y,
      whiteout: null
    };
    input.value = "";
    $("inlineFontFamily").value = "Arial, sans-serif";
    $("inlineFontSize").value = 20;
    $("inlineBoldBtn").classList.remove("active");
    $("inlineItalicBtn").classList.remove("active");
    $("inlineFontColor").value = "#111111";
    $("status").textContent = "Type your text and click ✓ (or press Enter)";
  }

  editor.style.left = `${Math.max(15, Math.min(85, inlineEditState.x * 100))}%`;
  editor.style.top = `${Math.max(10, Math.min(90, inlineEditState.y * 100))}%`;
  editor.classList.remove("hidden");

  applyInlineInputStyles();
  input.focus();
  input.select();
}

function getLuminanceFromRgbString(rgbStr) {
  const m = rgbStr.match(/\d+/g);
  if (!m || m.length < 3) return 255;
  return 0.299 * Number(m[0]) + 0.587 * Number(m[1]) + 0.114 * Number(m[2]);
}

function handleInlineTextBox(rect) {
  if (!viewer.getDocument()) return;

  const bgRgb = redactionTools.sampleSurroundingColor(rect);
  const lum = getLuminanceFromRgbString(bgRgb);
  const fgHex = redactionTools.sampleForegroundColor(rect, bgRgb);
  const fontSize = Math.max(6, Math.min(72, Math.round((rect.height * canvas.height * 900 * 0.68) / canvas.width)));

  inlineEditState = {
    x: rect.x + rect.width / 2,
    y: rect.y + rect.height / 2,
    whiteout: {
      tool: "whiteout",
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height
    }
  };

  const editor = $("inlineTextEditor");
  const input = $("inlineTextInput");
  input.value = "";
  input.style.background = bgRgb;
  $("inlineFontFamily").value = "Arial, sans-serif";
  $("inlineFontSize").value = fontSize;
  $("inlineBoldBtn").classList.toggle("active", Boolean(fgHex));
  $("inlineItalicBtn").classList.remove("active");
  $("inlineFontColor").value = fgHex || (lum > 130 ? "#111111" : "#ffffff");

  editor.style.left = `${Math.max(15, Math.min(85, inlineEditState.x * 100))}%`;
  editor.style.top = `${Math.max(10, Math.min(90, inlineEditState.y * 100))}%`;
  editor.classList.remove("hidden");

  $("status").textContent = "Matched logo color & size — type your new text and click ✓";
  applyInlineInputStyles();
  input.focus();
}

function commitInlineText() {
  if (!inlineEditState) return;
  const text = $("inlineTextInput").value.trim();

  if (inlineEditState.whiteout) {
    redactionTools.addMark(inlineEditState.whiteout);
  }

  if (text) {
    redactionTools.addMark({
      tool: "text",
      x: inlineEditState.x,
      y: inlineEditState.y,
      text,
      size: Number($("inlineFontSize").value) || 20,
      fontFamily: $("inlineFontFamily").value,
      bold: $("inlineBoldBtn").classList.contains("active"),
      italic: $("inlineItalicBtn").classList.contains("active"),
      color: $("inlineFontColor").value
    });
  }

  closeInlineEditor();
  $("status").textContent = "Text updated! Click Undo anytime if needed.";
}

$("inlineFontFamily").addEventListener("change", applyInlineInputStyles);
$("inlineFontSize").addEventListener("input", applyInlineInputStyles);
$("inlineFontColor").addEventListener("input", applyInlineInputStyles);
$("inlineBoldBtn").addEventListener("click", () => {
  $("inlineBoldBtn").classList.toggle("active");
  applyInlineInputStyles();
});
$("inlineItalicBtn").addEventListener("click", () => {
  $("inlineItalicBtn").classList.toggle("active");
  applyInlineInputStyles();
});
$("inlineSaveTextBtn").addEventListener("click", commitInlineText);
$("inlineCancelTextBtn").addEventListener("click", closeInlineEditor);
$("inlineTextInput").addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    commitInlineText();
  } else if (event.key === "Escape") {
    closeInlineEditor();
  }
});

// Tool selection (click active tool again to unselect)
document.querySelectorAll(".tool-card").forEach(card => {
  card.addEventListener("click", () => {
    const wasActive = card.classList.contains("active");

    document.querySelectorAll(".tool-card").forEach(item => {
      item.classList.remove("active");
    });

    closeInlineEditor();

    if (wasActive) {
      redactionTools.setTool(null);
      $("status").textContent = "Tool unselected — tap a tool to edit, or scroll the PDF.";
      return;
    }

    card.classList.add("active");

    const tool = card.dataset.tool;

    if (tool === "signature") {
      signatureTools.activate();
    } else {
      redactionTools.setTool(tool);
    }

    $("status").textContent = TOOL_HINTS[tool] || ("Selected tool: " + tool);
  });
});

// Undo
$("undoBtn").addEventListener("click", () => {
  redactionTools.undo();
});

// Clear marks
$("clearBtn").addEventListener("click", () => {
  if (!confirm("Clear redaction and signature selections on this page?")) {
    return;
  }

  redactionTools.clearPage();
});

// Export
$("exportBtn").addEventListener("click", async () => {
  showProcessing("Creating edited PDF...");

  try {
    const result = await exportEditedPDF({
      viewer,
      redactionTools,
      annotationTools
    });

    $("status").textContent =
      `Export complete · ${result.pageCount} pages`;
  } catch (error) {
    console.error(error);
    alert(error.message);
  } finally {
    hideProcessing();
  }
});

// Text search API
async function searchText(query) {
  return textTools.searchText(query);
}

// Page operations API (uses original uploaded PDF)
async function mergeSelectedPDFs(files) {
  return mergePDFs(files);
}

async function splitCurrentPDF(pageNumbers) {
  return splitPDF(originalFile, pageNumbers);
}

async function deleteCurrentPDFPages(pageNumbers) {
  return deletePDFPages(originalFile, pageNumbers);
}

async function reorderCurrentPDF(order) {
  return reorderPDFPages(originalFile, order);
}

async function rotateOriginalPage(pageNumber, angle = 90) {
  return rotatePDFPage(originalFile, pageNumber, angle);
}

// Expose for browser-console testing.
window.PrincePDF = {
  searchText,
  mergeSelectedPDFs,
  splitCurrentPDF,
  deleteCurrentPDFPages,
  reorderCurrentPDF,
  rotateOriginalPage,
  addHighlight: annotationTools.addHighlight,
  addNote: annotationTools.addNote
};

// Processing indicator
function showProcessing(message) {
  $("processingMessage").textContent = message;
  $("processingOverlay").classList.add("show");
}

function hideProcessing() {
  $("processingOverlay").classList.remove("show");
}

// -----------------------------
// PDF Pages Manager UI
// -----------------------------
const pmModal = $("pagesManagerModal");
const pagesGrid = $("pagesGrid");
let pageOrder = [];
let selectedPages = new Set();
let orderChanged = false;
let draggedIndex = null;

function downloadPdfBytes(bytes, filename) {
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function loadUpdatedPdfBytes(bytes, filename) {
  const updatedFile = new File([bytes], filename, { type: "application/pdf" });
  originalFile = updatedFile;
  await viewer.load(updatedFile);

  $("emptyState").style.display = "none";
  $("pageContainer").style.display = "block";
  pdfZoom = 1;
  applyPdfZoom();
  $("rotateBtn").disabled = false;
  $("previousBtn").disabled = false;
  $("nextBtn").disabled = false;
  $("undoBtn").disabled = false;
  $("clearBtn").disabled = false;
  $("exportBtn").disabled = false;
  redactionTools.clearAll();
  updatePageInfo();
}

function updatePagesManagerButtons() {
  const hasDoc = Boolean(viewer.getDocument() && originalFile);
  const selCount = selectedPages.size;
  $("pmSelectAllBtn").disabled = !hasDoc;
  $("pmSplitBtn").disabled = !hasDoc || selCount === 0;
  $("pmRotateSelectedBtn").disabled = !hasDoc || selCount === 0;
  $("pmDeleteBtn").disabled = !hasDoc || selCount === 0 || selCount >= pageOrder.length;
  $("pmApplyOrderBtn").disabled = !hasDoc || !orderChanged;
  $("pmDownloadBtn").disabled = !hasDoc;
}

async function renderPagesManagerGrid() {
  const doc = viewer.getDocument();
  if (!doc) {
    pagesGrid.innerHTML =
      '<div class="pm-empty">Upload a PDF first to manage its pages, or click <strong>Merge PDFs</strong> above to combine multiple PDFs.</div>';
    $("pmSubtitle").textContent = "Drag pages to reorder, select pages to split/delete, or merge PDFs.";
    updatePagesManagerButtons();
    return;
  }

  $("pmSubtitle").textContent = `${doc.numPages} pages · Drag thumbnails to reorder, or select pages for Split / Delete / Rotate.`;
  pagesGrid.innerHTML = "";

  for (let idx = 0; idx < pageOrder.length; idx++) {
    const pageNum = pageOrder[idx];
    const card = document.createElement("div");
    card.className = "page-thumb-card" + (selectedPages.has(pageNum) ? " selected" : "");
    card.draggable = true;
    card.dataset.index = idx;

    const top = document.createElement("div");
    top.className = "page-thumb-top";

    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = selectedPages.has(pageNum);
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) selectedPages.add(pageNum);
      else selectedPages.delete(pageNum);
      card.classList.toggle("selected", checkbox.checked);
      updatePagesManagerButtons();
    });
    const span = document.createElement("span");
    span.textContent = `Page ${pageNum}`;
    label.append(checkbox, span);

    const quickRot = document.createElement("button");
    quickRot.type = "button";
    quickRot.textContent = "↻";
    quickRot.title = "Rotate this page 90°";
    quickRot.addEventListener("click", async () => {
      showProcessing(`Rotating page ${pageNum}...`);
      try {
        const bytes = await rotatePDFPage(originalFile, pageNum, 90);
        await loadUpdatedPdfBytes(bytes, originalFile.name);
        await openPagesManager();
      } catch (err) {
        alert(err.message);
      } finally {
        hideProcessing();
      }
    });

    top.append(label, quickRot);

    const thumbCanvas = await viewer.renderPageCanvas(pageNum, 0.35, 0);
    const img = document.createElement("img");
    img.className = "page-thumb-img";
    img.src = thumbCanvas.toDataURL("image/jpeg", 0.8);
    thumbCanvas.width = 0;
    thumbCanvas.height = 0;

    const moveRow = document.createElement("div");
    moveRow.className = "page-thumb-move";
    const leftBtn = document.createElement("button");
    leftBtn.type = "button";
    leftBtn.textContent = "◀";
    leftBtn.disabled = idx === 0;
    leftBtn.addEventListener("click", () => movePageInOrder(idx, idx - 1));

    const rightBtn = document.createElement("button");
    rightBtn.type = "button";
    rightBtn.textContent = "▶";
    rightBtn.disabled = idx === pageOrder.length - 1;
    rightBtn.addEventListener("click", () => movePageInOrder(idx, idx + 1));

    moveRow.append(leftBtn, rightBtn);
    card.append(top, img, moveRow);

    card.addEventListener("dragstart", () => {
      draggedIndex = idx;
      card.classList.add("dragging");
    });

    card.addEventListener("dragend", () => {
      draggedIndex = null;
      card.classList.remove("dragging");
      document.querySelectorAll(".page-thumb-card.drag-over").forEach(el => el.classList.remove("drag-over"));
    });

    card.addEventListener("dragover", event => {
      event.preventDefault();
      if (draggedIndex !== null && draggedIndex !== idx) {
        card.classList.add("drag-over");
      }
    });

    card.addEventListener("dragleave", () => {
      card.classList.remove("drag-over");
    });

    card.addEventListener("drop", event => {
      event.preventDefault();
      card.classList.remove("drag-over");
      if (draggedIndex !== null && draggedIndex !== idx) {
        movePageInOrder(draggedIndex, idx);
      }
    });

    pagesGrid.appendChild(card);
  }

  updatePagesManagerButtons();
}

function movePageInOrder(fromIdx, toIdx) {
  if (fromIdx < 0 || toIdx < 0 || fromIdx >= pageOrder.length || toIdx >= pageOrder.length) return;
  const [moved] = pageOrder.splice(fromIdx, 1);
  pageOrder.splice(toIdx, 0, moved);
  orderChanged = true;
  renderPagesManagerGrid();
}

async function openPagesManager() {
  const doc = viewer.getDocument();
  pageOrder = doc ? Array.from({ length: doc.numPages }, (_, i) => i + 1) : [];
  selectedPages.clear();
  orderChanged = false;
  pmModal.classList.remove("hidden");
  await renderPagesManagerGrid();
}

$("pagesManagerBtn").addEventListener("click", openPagesManager);
$("closePagesManager").addEventListener("click", () => pmModal.classList.add("hidden"));

$("pmSelectAllBtn").addEventListener("click", () => {
  if (selectedPages.size === pageOrder.length) selectedPages.clear();
  else pageOrder.forEach(p => selectedPages.add(p));
  renderPagesManagerGrid();
});

$("mergePdfInput").addEventListener("change", async event => {
  const files = Array.from(event.target.files || []);
  event.target.value = "";
  if (files.length < 2) {
    alert("Please select at least 2 PDF files to merge.");
    return;
  }

  showProcessing("Merging PDF files...");
  try {
    const mergedBytes = await mergePDFs(files);
    await loadUpdatedPdfBytes(mergedBytes, "prince-studio-merged.pdf");
    await openPagesManager();
    $("status").textContent = "PDFs merged and loaded!";
  } catch (err) {
    alert("Merge failed: " + err.message);
  } finally {
    hideProcessing();
  }
});

$("pmSplitBtn").addEventListener("click", async () => {
  if (!originalFile || selectedPages.size === 0) return;
  const pagesToExtract = pageOrder.filter(p => selectedPages.has(p));

  showProcessing("Extracting selected pages...");
  try {
    const bytes = await splitPDF(originalFile, pagesToExtract);
    downloadPdfBytes(bytes, "prince-studio-split.pdf");
    $("status").textContent = `Extracted ${pagesToExtract.length} page(s)!`;
  } catch (err) {
    alert("Split failed: " + err.message);
  } finally {
    hideProcessing();
  }
});

$("pmRotateSelectedBtn").addEventListener("click", async () => {
  if (!originalFile || selectedPages.size === 0) return;
  showProcessing("Rotating selected pages...");
  try {
    let currentFile = originalFile;
    for (const pageNum of selectedPages) {
      const bytes = await rotatePDFPage(currentFile, pageNum, 90);
      currentFile = new File([bytes], originalFile.name, { type: "application/pdf" });
    }
    const finalBytes = new Uint8Array(await currentFile.arrayBuffer());
    await loadUpdatedPdfBytes(finalBytes, originalFile.name);
    await openPagesManager();
    $("status").textContent = "Selected pages rotated!";
  } catch (err) {
    alert("Rotate failed: " + err.message);
  } finally {
    hideProcessing();
  }
});

$("pmDeleteBtn").addEventListener("click", async () => {
  if (!originalFile || selectedPages.size === 0) return;
  if (!confirm(`Delete ${selectedPages.size} selected page(s)?`)) return;

  showProcessing("Deleting selected pages...");
  try {
    const bytes = await deletePDFPages(originalFile, Array.from(selectedPages));
    await loadUpdatedPdfBytes(bytes, originalFile.name);
    await openPagesManager();
    $("status").textContent = "Selected pages deleted!";
  } catch (err) {
    alert("Delete failed: " + err.message);
  } finally {
    hideProcessing();
  }
});

$("pmApplyOrderBtn").addEventListener("click", async () => {
  if (!originalFile || !orderChanged) return;
  showProcessing("Saving new page order...");
  try {
    const bytes = await reorderPDFPages(originalFile, pageOrder);
    await loadUpdatedPdfBytes(bytes, originalFile.name);
    await openPagesManager();
    $("status").textContent = "Page order updated!";
  } catch (err) {
    alert("Reorder failed: " + err.message);
  } finally {
    hideProcessing();
  }
});

$("pmDownloadBtn").addEventListener("click", async () => {
  if (!originalFile) return;
  const bytes = new Uint8Array(await originalFile.arrayBuffer());
  downloadPdfBytes(bytes, originalFile.name || "prince-studio-pages.pdf");
});
