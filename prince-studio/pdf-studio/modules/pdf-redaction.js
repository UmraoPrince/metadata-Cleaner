window.PrincePDFModules = window.PrincePDFModules || {};

window.PrincePDFModules.createRedactionTools = function createRedactionTools({
  layer,
  canvas = null,
  getCurrentPage,
  onChange = () => {},
  onTextClick = () => {},
  onTextBoxSelect = () => {}
}) {
  const marks = {};
  let selectedTool = "text";

  let drawing = false;
  let start = null;
  let activeBox = null;

  function setTool(tool) {
    if (tool === null) {
      selectedTool = null;
      layer.style.cursor = "default";
      layer.style.pointerEvents = "none";
      layer.style.touchAction = "auto";
      return;
    }

    const allowed = ["redact", "whiteout", "signature", "highlight", "text"];

    if (!allowed.includes(tool)) {
      throw new Error("Invalid redaction tool.");
    }

    selectedTool = tool;
    layer.style.cursor = tool === "text" ? "text" : "crosshair";
    layer.style.pointerEvents = "auto";
    layer.style.touchAction = "none";
  }

  function sampleSurroundingColor(mark) {
    if (!canvas || !canvas.width || !canvas.height) return "#ffffff";
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const x = Math.max(0, Math.floor(mark.x * canvas.width));
    const y = Math.max(0, Math.floor(mark.y * canvas.height));
    const w = Math.max(1, Math.floor(mark.width * canvas.width));
    const h = Math.max(1, Math.floor(mark.height * canvas.height));

    const points = [
      [Math.max(0, x - 2), Math.max(0, y - 2)],
      [Math.min(canvas.width - 1, x + w + 2), Math.max(0, y - 2)],
      [Math.max(0, x - 2), Math.min(canvas.height - 1, y + h + 2)],
      [Math.min(canvas.width - 1, x + w + 2), Math.min(canvas.height - 1, y + h + 2)]
    ];

    let r = 0, g = 0, b = 0;
    for (const [px, py] of points) {
      const d = ctx.getImageData(px, py, 1, 1).data;
      r += d[0];
      g += d[1];
      b += d[2];
    }
    return `rgb(${Math.round(r / 4)}, ${Math.round(g / 4)}, ${Math.round(b / 4)})`;
  }

  function sampleForegroundColor(mark, bgRgbStr) {
    if (!canvas || !canvas.width || !canvas.height) return null;
    const m = (bgRgbStr || "").match(/\d+/g);
    const br = m ? Number(m[0]) : 255;
    const bg = m ? Number(m[1]) : 255;
    const bb = m ? Number(m[2]) : 255;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const x = Math.max(0, Math.floor(mark.x * canvas.width));
    const y = Math.max(0, Math.floor(mark.y * canvas.height));
    const w = Math.max(1, Math.min(canvas.width - x, Math.floor(mark.width * canvas.width)));
    const h = Math.max(1, Math.min(canvas.height - y, Math.floor(mark.height * canvas.height)));

    const data = ctx.getImageData(x, y, w, h).data;
    let sumR = 0, sumG = 0, sumB = 0, count = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const dist = Math.abs(r - br) + Math.abs(g - bg) + Math.abs(b - bb);
      if (dist > 60) {
        sumR += r;
        sumG += g;
        sumB += b;
        count++;
      }
    }

    if (count === 0) return null;
    const toHex = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
    return "#" + toHex(sumR / count) + toHex(sumG / count) + toHex(sumB / count);
  }

  function addMark(mark, page = getCurrentPage()) {
    if ((mark.tool === "whiteout" || mark.tool === "signature") && !mark.fillColor) {
      mark = { ...mark, fillColor: sampleSurroundingColor(mark) };
    }
    marks[page] ||= [];
    marks[page].push(mark);
    redraw();
    onChange(getMarks(page));
  }

  function getMarks(page = getCurrentPage()) {
    return marks[page] || [];
  }

  function getPosition(event) {
    const rect = layer.getBoundingClientRect();

    return {
      x: Math.max(0, Math.min(1,
        (event.clientX - rect.left) / rect.width
      )),
      y: Math.max(0, Math.min(1,
        (event.clientY - rect.top) / rect.height
      ))
    };
  }

  function createBox(tool, isPreview = false) {
    const box = document.createElement("div");

    box.className = `selection-box ${tool}` + (isPreview ? " preview-drag" : "");

    layer.appendChild(box);

    return box;
  }

  function updateBox(box, x, y, width, height) {
    box.style.left = `${x * 100}%`;
    box.style.top = `${y * 100}%`;
    box.style.width = `${width * 100}%`;
    box.style.height = `${height * 100}%`;
  }

  function redraw() {
    layer.innerHTML = "";

    getMarks().forEach(mark => {
      if (mark.tool === "text") {
        const el = document.createElement("div");
        el.className = "pdf-text-mark";
        el.textContent = mark.text;
        el.style.left = `${mark.x * 100}%`;
        el.style.top = `${mark.y * 100}%`;
        el.style.color = mark.color || "#111111";
        el.style.fontFamily = mark.fontFamily || "Arial, sans-serif";
        el.style.fontWeight = mark.bold ? "bold" : "normal";
        el.style.fontStyle = mark.italic ? "italic" : "normal";
        const scale = layer.clientWidth ? layer.clientWidth / 900 : 1;
        el.style.fontSize = `${Math.max(6, (mark.size || 20) * scale)}px`;
        layer.appendChild(el);
        return;
      }

      const box = createBox(mark.tool, false);
      if (mark.fillColor && (mark.tool === "whiteout" || mark.tool === "signature")) {
        box.style.background = mark.fillColor;
      }

      updateBox(
        box,
        mark.x,
        mark.y,
        mark.width,
        mark.height
      );
    });
  }

  layer.addEventListener("pointerdown", event => {
    if (drawing || !selectedTool) return;

    event.preventDefault();
    const pos = getPosition(event);

    drawing = true;
    start = pos;

    activeBox = createBox(selectedTool === "text" ? "whiteout" : selectedTool, true);

    layer.setPointerCapture(event.pointerId);

    updateBox(activeBox, start.x, start.y, 0, 0);
  });

  layer.addEventListener("pointermove", event => {
    if (!drawing || !activeBox) return;

    const point = getPosition(event);

    const x = Math.min(start.x, point.x);
    const y = Math.min(start.y, point.y);

    updateBox(
      activeBox,
      x,
      y,
      Math.abs(point.x - start.x),
      Math.abs(point.y - start.y)
    );
  });

  layer.addEventListener("pointerup", event => {
    if (!drawing || !activeBox) return;

    const point = getPosition(event);

    const x = Math.min(start.x, point.x);
    const y = Math.min(start.y, point.y);

    const width = Math.abs(point.x - start.x);
    const height = Math.abs(point.y - start.y);

    activeBox.remove();
    activeBox = null;
    drawing = false;

    if (selectedTool === "text") {
      if (width < 0.008 && height < 0.008) {
        onTextClick(point);
      } else {
        onTextBoxSelect({ x, y, width, height });
      }
      return;
    }

    if (width < 0.005 || height < 0.005) return;

    const page = getCurrentPage();

    addMark({
      tool: selectedTool,
      x,
      y,
      width,
      height
    }, page);
  });

  layer.addEventListener("pointercancel", () => {
    drawing = false;

    if (activeBox) activeBox.remove();

    activeBox = null;
  });

  function undo() {
    const page = getCurrentPage();

    if (!marks[page]?.length) return;

    marks[page].pop();

    redraw();
    onChange(getMarks());
  }

  function clearPage() {
    delete marks[getCurrentPage()];

    redraw();
    onChange([]);
  }

  function clearAll() {
    Object.keys(marks).forEach(key => delete marks[key]);

    redraw();
    onChange([]);
  }

  function getAllMarks() {
    return structuredClone(marks);
  }

  function renderPage() {
    redraw();
  }

  return {
    setTool,
    addMark,
    sampleSurroundingColor,
    sampleForegroundColor,
    getMarks,
    getAllMarks,
    undo,
    clearPage,
    clearAll,
    renderPage
  };
};
