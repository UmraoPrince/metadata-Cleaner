const {
  templates,
  createDesignCanvas,
  enableElementMovement,
  createDesignLayers,
  createDesignHistory,
  exportDesign
} = window.PrinceDesignModules;

const $ = id => document.getElementById(id);

const canvas = $("designCanvas");

const design = createDesignCanvas(canvas);

const layers = createDesignLayers(
  design,
  $("layersList")
);

const history = createDesignHistory(design, updateUI);

enableElementMovement(canvas, design);

// -------------------------
// Templates Gallery
// -------------------------

function renderTemplates() {
  const gallery = $("templateGallery");

  templates.forEach(template => {
    const card = document.createElement("button");

    card.className = "template-card";

    const preview = document.createElement("div");
    preview.className = "template-preview";
    preview.style.background = template.background;
    preview.style.color = template.elements[0]?.color || "#ffffff";
    preview.textContent = template.name;

    const title = document.createElement("span");
    title.textContent = template.name;

    card.append(preview, title);

    card.addEventListener("click", () => {
      design.setBackground(template.background);
      design.setElements(template.elements);

      $("designStatus").textContent =
        template.name;

      history.save();
      updateUI();
    });

    gallery.appendChild(card);
  });
}

renderTemplates();

// -------------------------
// Add Elements
// -------------------------

function addElement(data) {
  design.add(data);
  history.save();
  updateUI();
}

$("addHeading").addEventListener("click", () => {
  addElement({
    type: "text",
    text: "Your Heading",
    width: 500,
    height: 80,
    fontSize: 48,
    color: "#243b64",
    bold: true
  });
});

$("addText").addEventListener("click", () => {
  addElement({
    type: "text",
    text: "Write your content here",
    width: 400,
    height: 90,
    fontSize: 25,
    color: "#333333"
  });
});

$("addRectangle").addEventListener("click", () => {
  addElement({
    type: "shape",
    shape: "rectangle",
    width: 250,
    height: 120,
    background: "#657cff",
    color: "#657cff"
  });
});

$("addCircle").addEventListener("click", () => {
  addElement({
    type: "shape",
    shape: "circle",
    width: 130,
    height: 130,
    background: "#ff9b73",
    color: "#ff9b73"
  });
});

$("addLine").addEventListener("click", () => {
  addElement({
    type: "shape",
    shape: "line",
    width: 300,
    height: 4,
    background: "#243b64",
    color: "#243b64"
  });
});

$("addStar").addEventListener("click", () => {
  addElement({
    type: "text",
    text: "★",
    width: 100,
    height: 100,
    fontSize: 75,
    color: "#f6b93b"
  });
});

$("addHeart").addEventListener("click", () => {
  addElement({
    type: "text",
    text: "♥",
    width: 100,
    height: 100,
    fontSize: 75,
    color: "#e84a70"
  });
});

$("addSparkle").addEventListener("click", () => {
  addElement({
    type: "text",
    text: "✦",
    width: 100,
    height: 100,
    fontSize: 75,
    color: "#8c75ff"
  });
});

// -------------------------
// Upload Image
// -------------------------

$("imageInput").addEventListener("change", event => {
  const file = event.target.files[0];

  if (!file) return;

  if (file.size > 20 * 1024 * 1024) {
    alert("Image must be smaller than 20 MB.");
    event.target.value = "";
    return;
  }

  const validTypes = [
    "image/png",
    "image/jpeg",
    "image/webp"
  ];

  if (!validTypes.includes(file.type)) {
    alert("Choose PNG, JPG or WebP.");
    event.target.value = "";
    return;
  }

  const url = URL.createObjectURL(file);

  const image = new Image();

  image.onload = () => {
    addElement({
      type: "image",
      imageUrl: url,
      width: Math.min(image.width, 400),
      height: Math.min(image.height, 300)
    });

    event.target.value = "";
  };

  image.onerror = () => {
    URL.revokeObjectURL(url);
    alert("Could not load this image.");
  };

  image.src = url;
});

// -------------------------
// Delete Selected Element
// -------------------------

$("deleteBtn").addEventListener("click", () => {
  if (!design.getSelected()) {
    alert("Select an element first.");
    return;
  }

  design.remove();
  history.save();
  updateUI();
});

// -------------------------
// Property Editor
// -------------------------

function loadProperties() {
  const item = design.getSelected();

  if (!item) return;

  $("elementText").value = item.text || "";
  $("fontSize").value = item.fontSize || 30;
  $("elementColor").value = item.color || "#243b64";

  $("elementBackground").value =
    /^#[0-9a-f]{6}$/i.test(item.background)
      ? item.background
      : "#ffffff";

  $("elementWidth").value = item.width;
  $("elementHeight").value = item.height;
}

$("applyProperties").addEventListener("click", () => {
  const item = design.getSelected();

  if (!item) {
    alert("Select an element first.");
    return;
  }

  const width = Number($("elementWidth").value);
  const height = Number($("elementHeight").value);
  const fontSize = Number($("fontSize").value);

  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(fontSize) ||
    width < 10 || width > 900 ||
    height < 10 || height > 600 ||
    fontSize < 8 || fontSize > 160
  ) {
    alert("Enter valid element dimensions and font size.");
    return;
  }

  const changes = {
    text: $("elementText").value,
    fontSize,
    color: $("elementColor").value,
    background:
      item.type === "shape"
        ? $("elementBackground").value
        : item.background,
    width,
    height
  };

  design.update(item.id, changes);

  history.save();
  updateUI();
});

// -------------------------
// Layers
// -------------------------

$("forwardBtn").addEventListener("click", () => {
  layers.forward();
  history.save();
  updateUI();
});

$("backwardBtn").addEventListener("click", () => {
  layers.backward();
  history.save();
  updateUI();
});

// -------------------------
// Undo / Redo
// -------------------------

$("undoBtn").addEventListener("click", () => {
  history.undo();
});

$("redoBtn").addEventListener("click", () => {
  history.redo();
});

// Save a history state after each completed drag/resize.
window.addEventListener("pointerup", () => {
  if (design.getSelected()) {
    history.save();
    updateUI();
  }
});

// -------------------------
// Export
// -------------------------

async function download(format) {
  const selected = design.getSelected();

  try {
    design.select(null);

    await exportDesign(canvas, format);

  } catch (error) {
    console.error(error);
    alert("Export failed: " + error.message);
  } finally {
    if (selected) design.select(selected.id);
    updateUI();
  }
}

$("exportPng").addEventListener("click", () => download("png"));
$("exportJpg").addEventListener("click", () => download("jpg"));
$("exportPdf").addEventListener("click", () => download("pdf"));

// -------------------------
// UI Update
// -------------------------

function updateUI() {
  layers.render();

  $("undoBtn").disabled = !history.canUndo();
  $("redoBtn").disabled = !history.canRedo();

  loadProperties();
}

// Initial blank design
design.setBackground("#ffffff");
history.save();
updateUI();
