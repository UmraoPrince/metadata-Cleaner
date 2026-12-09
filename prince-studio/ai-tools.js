const imageInput = document.getElementById("imageInput");
const canvas = document.getElementById("previewCanvas");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

const emptyState = document.getElementById("emptyState");
const statusText = document.getElementById("status");

const sampleBtn = document.getElementById("sampleBtn");
const removeBtn = document.getElementById("removeBtn");
const resetBtn = document.getElementById("resetBtn");
const downloadBtn = document.getElementById("downloadBtn");

const toleranceInput = document.getElementById("tolerance");
const toleranceValue = document.getElementById("toleranceValue");

const selectedColour = document.getElementById("selectedColour");
const colourCode = document.getElementById("colourCode");

const overlay = document.getElementById("processingOverlay");

let originalImageData = null;
let selectedRGB = null;
let pickingColour = false;

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_PIXELS = 40000000;

// Upload image
function loadImageFromFile(file) {
  if (!file) return;

  if (file.size > MAX_FILE_SIZE) {
    alert("Image must be smaller than 20 MB.");
    return;
  }

  const imageURL = URL.createObjectURL(file);
  const image = new Image();

  image.onload = function () {
    if (image.width * image.height > MAX_PIXELS) {
      alert("This image is too large to process safely.");
      URL.revokeObjectURL(imageURL);
      return;
    }

    canvas.width = image.width;
    canvas.height = image.height;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0);

    originalImageData = ctx.getImageData(
      0, 0, canvas.width, canvas.height
    );

    selectedRGB = null;
    pickingColour = false;

    canvas.style.display = "block";
    emptyState.style.display = "none";

    sampleBtn.disabled = false;
    removeBtn.disabled = true;
    resetBtn.disabled = false;
    downloadBtn.disabled = false;
    toleranceInput.disabled = true;

    selectedColour.style.background = "transparent";
    colourCode.textContent = "Not selected";

    statusText.textContent = "Image loaded";

    URL.revokeObjectURL(imageURL);
  };

  image.onerror = function () {
    alert("Could not load this image.");
    URL.revokeObjectURL(imageURL);
  };

  image.src = imageURL;
}

imageInput.addEventListener("change", function () {
  const file = this.files[0];
  this.value = "";
  loadImageFromFile(file);
});

const canvasArea = document.getElementById("canvasArea");
if (canvasArea) {
  canvasArea.addEventListener("dragover", function (event) {
    event.preventDefault();
    canvasArea.classList.add("drag-over");
  });
  canvasArea.addEventListener("dragleave", function () {
    canvasArea.classList.remove("drag-over");
  });
  canvasArea.addEventListener("drop", function (event) {
    event.preventDefault();
    canvasArea.classList.remove("drag-over");
    const file = event.dataTransfer?.files?.[0];
    if (file) loadImageFromFile(file);
  });
}

// Pick a colour from the image
sampleBtn.addEventListener("click", function () {
  if (!originalImageData) return;

  pickingColour = true;
  statusText.textContent = "Click the background colour in the image";
});

canvas.addEventListener("click", function (event) {
  if (!pickingColour) return;

  const rect = canvas.getBoundingClientRect();

  const x = Math.floor(
    (event.clientX - rect.left) * canvas.width / rect.width
  );

  const y = Math.floor(
    (event.clientY - rect.top) * canvas.height / rect.height
  );

  if (
    x < 0 || y < 0 ||
    x >= canvas.width || y >= canvas.height
  ) return;

  const pixel = ctx.getImageData(x, y, 1, 1).data;

  selectedRGB = [pixel[0], pixel[1], pixel[2]];

  const hex = "#" + selectedRGB
    .map(value => value.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

  selectedColour.style.background = hex;
  colourCode.textContent = hex;

  pickingColour = false;
  removeBtn.disabled = false;
  toleranceInput.disabled = false;

  statusText.textContent = "Background colour selected";
});

// Tolerance display
toleranceInput.addEventListener("input", function () {
  toleranceValue.textContent = this.value;
});

// Remove selected colour
removeBtn.addEventListener("click", function () {
  if (!originalImageData || !selectedRGB) return;

  showProcessing("Removing selected background colour...");

  requestAnimationFrame(() => {
    const imageData = new ImageData(
      new Uint8ClampedArray(originalImageData.data),
      originalImageData.width,
      originalImageData.height
    );

    const pixels = imageData.data;
    const tolerance = Number(toleranceInput.value);
    const [red, green, blue] = selectedRGB;

    for (let i = 0; i < pixels.length; i += 4) {
      const dr = pixels[i] - red;
      const dg = pixels[i + 1] - green;
      const db = pixels[i + 2] - blue;

      const distance = Math.sqrt(
        dr * dr + dg * dg + db * db
      );

      if (distance <= tolerance) {
        pixels[i + 3] = 0;
      }
    }

    ctx.putImageData(imageData, 0, 0);

    hideProcessing();
    statusText.textContent = "Background colour removed";
  });
});

// Reset to original
resetBtn.addEventListener("click", function () {
  if (!originalImageData) return;

  ctx.putImageData(originalImageData, 0, 0);
  statusText.textContent = "Original image restored";
});

// Download transparent PNG
downloadBtn.addEventListener("click", function () {
  if (!canvas.width) return;

  canvas.toBlob(function (blob) {
    if (!blob) {
      alert("Could not export this image.");
      return;
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "prince-studio-background-removed.png";
    link.click();

    URL.revokeObjectURL(url);
  }, "image/png");
});

// AI provider integration point
// Add your actual backend endpoint only after selecting an AI provider.
async function callAIService(action) {
  const prompt = document.getElementById("aiPrompt").value.trim();

  if (!prompt && action === "magic-edit") {
    alert("Please describe what you want to edit.");
    return;
  }

  alert(
    action + " needs an AI provider and a connected Spring Boot API. " +
    "This feature is not connected yet."
  );
}

document.getElementById("magicEditBtn").addEventListener("click", () => {
  callAIService("magic-edit");
});

document.getElementById("magicExpandBtn").addEventListener("click", () => {
  callAIService("magic-expand");
});

// Prince Studio processing indicator
function showProcessing(message) {
  document.getElementById("processingMessage").textContent = message;
  overlay.classList.add("show");
}

function hideProcessing() {
  overlay.classList.remove("show");
}
