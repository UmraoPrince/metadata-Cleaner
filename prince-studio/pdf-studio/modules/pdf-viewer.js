window.PrincePDFModules = window.PrincePDFModules || {};

pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

window.PrincePDFModules.createPDFViewer = function createPDFViewer({ canvas, onStatus = () => {} }) {
  const ctx = canvas.getContext("2d");

  let documentRef = null;
  let currentPage = 1;
  const pageRotations = {};

  async function load(file) {
    if (!file || (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name))) {
      throw new Error("Please select a valid PDF.");
    }

    if (file.size > 50 * 1024 * 1024) {
      throw new Error("PDF must be smaller than 50 MB.");
    }

    const bytes = new Uint8Array(await file.arrayBuffer());

    const task = pdfjsLib.getDocument({ data: bytes });
    const loaded = await task.promise;

    if (loaded.numPages > 100) {
      await loaded.destroy();
      throw new Error("Maximum 100 pages supported.");
    }

    documentRef = loaded;
    currentPage = 1;
    Object.keys(pageRotations).forEach(k => delete pageRotations[k]);

    await render();

    onStatus("PDF loaded successfully");

    return {
      pageCount: documentRef.numPages
    };
  }

  async function render(pageNumber = currentPage, scale = 1.5, rotation = null) {
    if (!documentRef) {
      throw new Error("Upload a PDF first.");
    }

    currentPage = Math.max(
      1,
      Math.min(pageNumber, documentRef.numPages)
    );

    const rot = rotation !== null ? rotation : (pageRotations[currentPage] || 0);
    const page = await documentRef.getPage(currentPage);

    const viewport = page.getViewport({
      scale,
      rotation: rot
    });

    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);

    await page.render({
      canvasContext: ctx,
      viewport
    }).promise;

    return {
      pageNumber: currentPage,
      pageCount: documentRef.numPages,
      width: canvas.width,
      height: canvas.height
    };
  }

  function getPageRotation(pageNumber = currentPage) {
    return pageRotations[pageNumber] || 0;
  }

  async function rotateCurrentPage(angle = 90) {
    if (!documentRef) return;
    pageRotations[currentPage] = (getPageRotation(currentPage) + angle + 360) % 360;
    return render(currentPage);
  }

  async function renderPageCanvas(pageNumber, scale = 2, rotation = null) {
    if (!documentRef) {
      throw new Error("No PDF loaded.");
    }

    const rot = rotation !== null ? rotation : getPageRotation(pageNumber);
    const page = await documentRef.getPage(pageNumber);

    const viewport = page.getViewport({
      scale,
      rotation: rot
    });

    const output = document.createElement("canvas");

    output.width = Math.ceil(viewport.width);
    output.height = Math.ceil(viewport.height);

    const context = output.getContext("2d", {
      alpha: false
    });

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, output.width, output.height);

    await page.render({
      canvasContext: context,
      viewport
    }).promise;

    return output;
  }

  function getDocument() {
    return documentRef;
  }

  function getCurrentPage() {
    return currentPage;
  }

  function getPageCount() {
    return documentRef?.numPages || 0;
  }

  async function getPageTextItems(pageNumber = currentPage, scale = 1.5) {
    if (!documentRef) return [];
    const rot = getPageRotation(pageNumber);
    const page = await documentRef.getPage(pageNumber);
    const viewport = page.getViewport({ scale, rotation: rot });
    const content = await page.getTextContent();
    const w = Math.ceil(viewport.width);
    const h = Math.ceil(viewport.height);

    const items = [];
    for (const item of content.items) {
      if (!item.str || !item.str.trim()) continue;
      const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
      const fontPx = Math.max(8, Math.hypot(tx[2], tx[3]));
      const itemW = Math.max(10, (item.width || 0) * viewport.scale);
      const vx = tx[4];
      const vy = tx[5];

      const style = content.styles?.[item.fontName] || {};
      const ff = (style.fontFamily || "").toLowerCase();
      let fontFamily = "Arial, sans-serif";
      if (ff.includes("serif") && !ff.includes("sans")) fontFamily = "Georgia, serif";
      else if (ff.includes("mono") || ff.includes("courier")) fontFamily = "'Courier New', monospace";

      items.push({
        text: item.str,
        x: vx / w,
        y: (vy - fontPx * 0.85) / h,
        width: itemW / w,
        height: fontPx / h,
        centerX: (vx + itemW / 2) / w,
        centerY: (vy - fontPx * 0.35) / h,
        fontSize: Math.max(10, Math.min(72, Math.round((fontPx * 900) / w))),
        fontFamily,
        bold: /bold|black|heavy/i.test(item.fontName || ""),
        italic: /italic|oblique/i.test(item.fontName || "")
      });
    }
    return items;
  }

  return {
    load,
    render,
    rotateCurrentPage,
    getPageRotation,
    renderPageCanvas,
    getPageTextItems,
    getDocument,
    getCurrentPage,
    getPageCount
  };
};
