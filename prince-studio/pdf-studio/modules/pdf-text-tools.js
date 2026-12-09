window.PrincePDFModules = window.PrincePDFModules || {};

window.PrincePDFModules.createPDFTextTools = function createPDFTextTools(viewer) {
  async function searchText(query) {
    const document = viewer.getDocument();

    if (!document) {
      throw new Error("Upload a PDF first.");
    }

    const term = query.trim().toLowerCase();

    if (!term) {
      throw new Error("Enter text to search.");
    }

    const results = [];

    for (
      let pageNumber = 1;
      pageNumber <= document.numPages;
      pageNumber++
    ) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();

      const pageText = content.items
        .map(item => item.str || "")
        .join(" ");

      let position = pageText.toLowerCase().indexOf(term);

      while (position !== -1) {
        results.push({
          page: pageNumber,
          text: pageText.substring(
            position,
            position + term.length
          ),
          index: position
        });

        position = pageText.toLowerCase().indexOf(
          term,
          position + term.length
        );
      }
    }

    return results;
  }

  async function getPageText(pageNumber) {
    const document = viewer.getDocument();

    if (!document) {
      throw new Error("Upload a PDF first.");
    }

    if (
      !Number.isInteger(pageNumber) ||
      pageNumber < 1 ||
      pageNumber > document.numPages
    ) {
      throw new Error("Invalid page number.");
    }

    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();

    return content.items
      .map(item => item.str || "")
      .join(" ");
  }

  return {
    searchText,
    getPageText
  };
};
