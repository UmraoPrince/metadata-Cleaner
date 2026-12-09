window.PrincePDFModules = window.PrincePDFModules || {};

window.PrincePDFModules.createSignatureTools = function createSignatureTools(redactionTools) {
  function activate() {
    redactionTools.setTool("signature");
  }

  function removeLastSignatureArea() {
    // Removes the most recent mark on the current page.
    // Use Undo for this operation.
    redactionTools.undo();
  }

  return {
    activate,
    removeLastSignatureArea
  };
};
