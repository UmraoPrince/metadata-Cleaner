window.PrincePDFModules = window.PrincePDFModules || {};

window.PrincePDFModules.createAnnotationTools = function createAnnotationTools({
  getCurrentPage,
  onChange = () => {}
}) {
  const annotations = {};

  function addHighlight(x, y, width, height, color = "#ffeb3b") {
    const page = getCurrentPage();

    annotations[page] ||= [];

    annotations[page].push({
      type: "highlight",
      x, y, width, height,
      color
    });

    onChange(getAnnotations(page));
  }

  function addNote(x, y, text, color = "#243b64") {
    if (!text || !text.trim()) {
      throw new Error("Note text cannot be empty.");
    }

    const page = getCurrentPage();

    annotations[page] ||= [];

    annotations[page].push({
      type: "note",
      x,
      y,
      text: text.trim(),
      color
    });

    onChange(getAnnotations(page));
  }

  function getAnnotations(page = getCurrentPage()) {
    return structuredClone(annotations[page] || []);
  }

  function getAllAnnotations() {
    return structuredClone(annotations);
  }

  function undo() {
    const page = getCurrentPage();

    if (!annotations[page]?.length) return;

    annotations[page].pop();

    onChange(getAnnotations(page));
  }

  function clearPage() {
    delete annotations[getCurrentPage()];

    onChange([]);
  }

  function clearAll() {
    Object.keys(annotations).forEach(key => {
      delete annotations[key];
    });

    onChange([]);
  }

  return {
    addHighlight,
    addNote,
    getAnnotations,
    getAllAnnotations,
    undo,
    clearPage,
    clearAll
  };
};
