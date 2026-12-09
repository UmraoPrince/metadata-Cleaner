(function () {
  "use strict";

  const dropzone   = document.getElementById("dropzone");
  const fileInput  = document.getElementById("fileInput");
  const errorBox   = document.getElementById("errorBox");
  const results    = document.getElementById("results");
  const origImg    = document.getElementById("origImg");
  const newImg     = document.getElementById("newImg");
  const origStats  = document.getElementById("origStats");
  const newStats   = document.getElementById("newStats");
  const origBadge  = document.getElementById("origBadge");
  const metaTable  = document.getElementById("metaTable");
  const dl         = document.getElementById("downloadLink");

  /* ---------- helpers ---------- */

  const MAX_DECODE_DIM = 8192; // guard against canvas memory limits

  function formatBytes(n) {
    if (n >= 1048576) return (n / 1048576).toFixed(2) + " MB";
    if (n >= 1024)    return (n / 1024).toFixed(1) + " KB";
    return n + " B";
  }

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.remove("hidden");
  }

  function clearError() {
    errorBox.textContent = "";
    errorBox.classList.add("hidden");
  }

  /**
   * Search a byte array for an ASCII needle WITHOUT building a giant JS string.
   * Avoids both the String.fromCharCode.apply stack limit and huge string allocs.
   */
  function bytesContain(bytes, needle) {
    outer:
    for (let i = 0; i <= bytes.length - needle.length; i++) {
      for (let j = 0; j < needle.length; j++) {
        if (bytes[i + j] !== needle.charCodeAt(j)) continue outer;
      }
      return true;
    }
    return false;
  }

  /**
   * Scan the ENTIRE file (metadata such as C2PA/JUMBF and trailing XMP
   * is frequently appended at the end of JPEGs, not the start).
   */
  function detectMetadataMarkers(buffer) {
    const bytes = new Uint8Array(buffer);
    // Decode in 1 MB chunks with overlap so a marker split across a
    // chunk boundary is still found.
    const CHUNK = 1 << 20, OVERLAP = 1024;
    let haystack = "";
    const found = new Set();

    const needles = {
      "EXIF":         "Exif\u0000\u0000",
      "XMP":          "http://ns.adobe.com/xap/1.0/",
      "IPTC":         "Photoshop 3.0\u0000",
      "ICC profile":  "ICC_PROFILE",
      "JUMBF (C2PA)": "jumb",
      "GPS data":     "GPS"
    };
    const keys = Object.keys(needles);

    for (let off = 0; off < bytes.length; off += CHUNK - OVERLAP) {
      const end = Math.min(bytes.length, off + CHUNK);
      // Decode chunk to a string (1 MB is safe for fromCharCode.apply,
      // but we chunk manually anyway to be engine-proof).
      let part = "";
      const SUB = 65536;
      for (let i = off; i < end; i += SUB) {
        part += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(end, i + SUB)));
      }
      haystack = haystack.slice(-OVERLAP) + part; // carry overlap forward
      for (const k of keys) {
        if (!found.has(k) && haystack.includes(needles[k])) found.add(k);
      }
      if (found.size === keys.length) break;
    }

    const result = {};
    for (const k of keys) result[k] = found.has(k);
    return result;
  }

  function renderMetaTable(markers) {
    metaTable.innerHTML = "<tr><th>Segment</th><th>Status</th></tr>" +
      Object.entries(markers).map(([k, v]) =>
        `<tr><td>${k}</td><td>${v ? "✔ present" : "—"}</td></tr>`
      ).join("");
    const any = Object.values(markers).some(Boolean);
    origBadge.textContent = any ? "metadata found" : "no metadata detected";
    origBadge.className = "badge " + (any ? "found" : "clean");
  }

  /* ---------- object URL lifecycle ---------- */

  let currentUrls = [];
  function trackUrl(url) { currentUrls.push(url); return url; }
  function releaseUrls() {
    currentUrls.forEach(u => URL.revokeObjectURL(u));
    currentUrls = [];
  }

  /* ---------- main pipeline ---------- */

  async function processFile(file) {
    clearError();
    releaseUrls(); // free previous uploads' blobs before starting

    if (!file || !file.type.startsWith("image/")) {
      showError("Please select a valid image file.");
      return;
    }

    results.classList.add("visible");
    origBadge.textContent = "checking…";
    origBadge.className = "badge clean";
    metaTable.innerHTML = "";
    origStats.innerHTML = "";
    newStats.innerHTML = "";
    dl.removeAttribute("href");
    dl.setAttribute("aria-disabled", "true");

    try {
      // --- Original: raw-byte marker scan (full file) ---
      const origBuf = await file.arrayBuffer();
      origImg.src = trackUrl(URL.createObjectURL(file));
      const markers = detectMetadataMarkers(origBuf);
      renderMetaTable(markers);
      origStats.innerHTML = `<b>Size:</b> ${formatBytes(file.size)}<br><b>Type:</b> ${file.type || "unknown"}`;

      // --- Decode ---
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload  = () => resolve(i);
        i.onerror = () => reject(new Error("Could not decode this image (format unsupported or file corrupt)."));
        i.src = origImg.src;
      });

      let w = img.naturalWidth, h = img.naturalHeight;
      if (!w || !h) throw new Error("Image has no drawable dimensions.");
      if (w > MAX_DECODE_DIM || h > MAX_DECODE_DIM) {
        const scale = MAX_DECODE_DIM / Math.max(w, h);
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }

      // --- Re-encode: this is what strips every metadata segment ---
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);

      const isPng = file.type === "image/png";
      const mime  = isPng ? "image/png" : "image/jpeg";
      const blob  = await new Promise(res => canvas.toBlob(res, mime, 0.92));
      if (!blob) throw new Error("Re-encoding failed.");
      canvas.width = canvas.height = 0; // free canvas memory

      // --- Stripped output ---
      const newUrl = trackUrl(URL.createObjectURL(blob));
      newImg.src = newUrl;
      const delta = Math.round((1 - blob.size / file.size) * 100);
      const deltaTxt = delta > 0 ? `${delta}% smaller`
                     : delta < 0 ? `${-delta}% larger (PNG re-encode can grow)`
                     : "same size";
      newStats.innerHTML =
        `<b>Size:</b> ${formatBytes(blob.size)}<br>` +
        `<b>Type:</b> ${mime}<br>` +
        `<b>Change:</b> ${deltaTxt}`;

      const baseName = (file.name || "image").replace(/\.[^.]+$/, "");
      dl.href = newUrl;
      dl.download = `${baseName}-stripped.${isPng ? "png" : "jpg"}`;
      dl.removeAttribute("aria-disabled");

    } catch (err) {
      showError(err.message || "Something went wrong while processing the image.");
      releaseUrls();
      results.classList.remove("visible");
    }
  }

  /* ---------- events ---------- */

  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); }
  });

  dropzone.addEventListener("dragover", e => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));

  dropzone.addEventListener("drop", e => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) processFile(f);
  });

  fileInput.addEventListener("change", () => {
    if (fileInput.files && fileInput.files[0]) processFile(fileInput.files[0]);
    fileInput.value = ""; // allow re-selecting the same file
  });
})();
