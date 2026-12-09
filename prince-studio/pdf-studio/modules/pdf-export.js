window.PrincePDFModules = window.PrincePDFModules || {};

function smartInpaintRect(context, rx, ry, rw, rh, canvasW, canvasH) {
  const x = Math.max(0, Math.round(rx));
  const y = Math.max(0, Math.round(ry));
  const w = Math.min(canvasW - x, Math.max(1, Math.round(rw)));
  const h = Math.min(canvasH - y, Math.max(1, Math.round(rh)));

  const pad = 3;
  const bx = Math.max(0, x - pad);
  const by = Math.max(0, y - pad);
  const bw = Math.min(canvasW - bx, w + (x - bx) + pad);
  const bh = Math.min(canvasH - by, h + (y - by) + pad);

  const imgData = context.getImageData(bx, by, bw, bh);
  const data = imgData.data;

  const hasTop = y > 0;
  const hasBottom = y + h < canvasH;
  const hasLeft = x > 0;
  const hasRight = x + w < canvasW;

  const ox = x - bx;
  const oy = y - by;

  for (let py = 0; py < h; py++) {
    const ly = oy + py;
    for (let px = 0; px < w; px++) {
      const lx = ox + px;
      let r = 0, g = 0, b = 0, a = 0, wSum = 0;

      if (hasTop) {
        const weight = 1 / (py + 1);
        const idx = lx * 4;
        r += data[idx] * weight;
        g += data[idx + 1] * weight;
        b += data[idx + 2] * weight;
        a += data[idx + 3] * weight;
        wSum += weight;
      }
      if (hasBottom) {
        const weight = 1 / (h - py);
        const idx = ((bh - 1) * bw + lx) * 4;
        r += data[idx] * weight;
        g += data[idx + 1] * weight;
        b += data[idx + 2] * weight;
        a += data[idx + 3] * weight;
        wSum += weight;
      }
      if (hasLeft) {
        const weight = 1 / (px + 1);
        const idx = (ly * bw) * 4;
        r += data[idx] * weight;
        g += data[idx + 1] * weight;
        b += data[idx + 2] * weight;
        a += data[idx + 3] * weight;
        wSum += weight;
      }
      if (hasRight) {
        const weight = 1 / (w - px);
        const idx = (ly * bw + (bw - 1)) * 4;
        r += data[idx] * weight;
        g += data[idx + 1] * weight;
        b += data[idx + 2] * weight;
        a += data[idx + 3] * weight;
        wSum += weight;
      }

      if (wSum === 0) {
        r = 255; g = 255; b = 255; a = 255; wSum = 1;
      }

      const outIdx = (ly * bw + lx) * 4;
      data[outIdx] = Math.round(r / wSum);
      data[outIdx + 1] = Math.round(g / wSum);
      data[outIdx + 2] = Math.round(b / wSum);
      data[outIdx + 3] = Math.round(a / wSum);
    }
  }

  context.putImageData(imgData, bx, by);
}

window.PrincePDFModules.exportEditedPDF = async function exportEditedPDF({
  viewer,
  redactionTools,
  annotationTools,
  filename = "prince-studio-edited.pdf"
}) {
  if (!viewer.getDocument()) {
    throw new Error("Upload a PDF first.");
  }

  const { PDFDocument } = PDFLib;

  const source = viewer.getDocument();
  const output = await PDFDocument.create();

  const marksByPage = redactionTools.getAllMarks();
  const annotationsByPage = annotationTools.getAllAnnotations();

  for (let pageNumber = 1; pageNumber <= source.numPages; pageNumber++) {
    const imageCanvas = await viewer.renderPageCanvas(
      pageNumber,
      2
    );

    const context = imageCanvas.getContext("2d");

    const marks = marksByPage[pageNumber] || [];
    const annotations = annotationsByPage[pageNumber] || [];

    for (const mark of marks) {
      const x = mark.x * imageCanvas.width;
      const y = mark.y * imageCanvas.height;

      if (mark.tool === "text") {
        const fontSize = Math.max(6, Math.round(((mark.size || 20) * imageCanvas.width) / 900));
        const weight = mark.bold ? "bold " : "";
        const style = mark.italic ? "italic " : "";
        const family = mark.fontFamily || "Arial, sans-serif";
        context.save();
        context.font = `${style}${weight}${fontSize}px ${family}`;
        context.fillStyle = mark.color || "#111111";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(mark.text || "", x, y);
        context.restore();
        continue;
      }

      const width = mark.width * imageCanvas.width;
      const height = mark.height * imageCanvas.height;

      if (mark.tool === "redact") {
        context.fillStyle = "#111111";
        context.fillRect(x, y, width, height);
      }

      if (["signature", "whiteout"].includes(mark.tool)) {
        smartInpaintRect(context, x, y, width, height, imageCanvas.width, imageCanvas.height);
      }

      if (mark.tool === "highlight") {
        context.fillStyle = "rgba(255, 235, 59, 0.45)";
        context.fillRect(x, y, width, height);
      }
    }

    for (const annotation of annotations) {
      const x = annotation.x * imageCanvas.width;
      const y = annotation.y * imageCanvas.height;

      if (annotation.type === "highlight") {
        context.fillStyle = annotation.color || "#ffeb3b";
        context.globalAlpha = 0.4;

        context.fillRect(
          x,
          y,
          annotation.width * imageCanvas.width,
          annotation.height * imageCanvas.height
        );

        context.globalAlpha = 1;
      }

      if (annotation.type === "note") {
        context.font = "20px Arial";
        context.fillStyle = annotation.color || "#243b64";

        context.fillText(
          annotation.text,
          x,
          y + 20,
          imageCanvas.width - x
        );
      }
    }

    const pngBlob = await new Promise((resolve, reject) => {
      imageCanvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error("Could not create page image."));
      }, "image/png");
    });

    const pngBytes = new Uint8Array(
      await pngBlob.arrayBuffer()
    );

    const embedded = await output.embedPng(pngBytes);

    // Keep original page dimensions in PDF points (respecting rotation).
    const originalPage = await source.getPage(pageNumber);
    const originalViewport = originalPage.getViewport({
      scale: 1,
      rotation: viewer.getPageRotation(pageNumber)
    });

    const pageWidth = originalViewport.width;
    const pageHeight = originalViewport.height;

    const newPage = output.addPage([
      pageWidth,
      pageHeight
    ]);

    newPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: pageWidth,
      height: pageHeight
    });

    imageCanvas.width = 0;
    imageCanvas.height = 0;
  }

  const bytes = await output.save();

  const blob = new Blob([bytes], {
    type: "application/pdf"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return {
    pageCount: source.numPages,
    size: blob.size
  };
};
