window.PrincePDFModules = window.PrincePDFModules || {};

(function (ns) {
const { PDFDocument, degrees } = PDFLib;

function validatePageNumber(pageNumber, total) {
  if (
    !Number.isInteger(pageNumber) ||
    pageNumber < 1 ||
    pageNumber > total
  ) {
    throw new Error(`Invalid page number: ${pageNumber}`);
  }
}

async function mergePDFs(files) {
  if (!files || files.length < 2) {
    throw new Error("Select at least two PDF files.");
  }

  const output = await PDFDocument.create();

  for (const file of files) {
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
      throw new Error("All selected files must be PDFs.");
    }

    const source = await PDFDocument.load(
      await file.arrayBuffer()
    );

    const pages = await output.copyPages(
      source,
      source.getPageIndices()
    );

    pages.forEach(page => output.addPage(page));
  }

  return output.save();
}

async function splitPDF(file, pageNumbers) {
  const source = await PDFDocument.load(
    await file.arrayBuffer()
  );

  const total = source.getPageCount();

  if (!pageNumbers.length) {
    throw new Error("Select pages to extract.");
  }

  const output = await PDFDocument.create();

  const indices = pageNumbers.map(number => {
    validatePageNumber(number, total);
    return number - 1;
  });

  const copied = await output.copyPages(source, indices);

  copied.forEach(page => output.addPage(page));

  return output.save();
}

async function deletePDFPages(file, pageNumbers) {
  const source = await PDFDocument.load(
    await file.arrayBuffer()
  );

  const total = source.getPageCount();

  const remove = new Set(
    pageNumbers.map(number => {
      validatePageNumber(number, total);
      return number - 1;
    })
  );

    if (remove.size >= total) {
      throw new Error("You cannot delete every page.");
    }

  for (let i = total - 1; i >= 0; i--) {
    if (remove.has(i)) {
      source.removePage(i);
    }
  }

  return source.save();
}

async function reorderPDFPages(file, newOrder) {
  const source = await PDFDocument.load(
    await file.arrayBuffer()
  );

  const total = source.getPageCount();

  if (
    newOrder.length !== total ||
    new Set(newOrder).size !== total
  ) {
    throw new Error("Provide every page exactly once.");
  }

  const indices = newOrder.map(number => {
    validatePageNumber(number, total);
    return number - 1;
  });

  const output = await PDFDocument.create();

  const copied = await output.copyPages(source, indices);

  copied.forEach(page => output.addPage(page));

  return output.save();
}

async function rotatePDFPage(file, pageNumber, angle = 90) {
  const source = await PDFDocument.load(
    await file.arrayBuffer()
  );

  validatePageNumber(pageNumber, source.getPageCount());

  if (![90, 180, 270, -90].includes(angle)) {
    throw new Error("Rotation must be 90, 180, 270 or -90.");
  }

  const page = source.getPage(pageNumber - 1);

  const current = page.getRotation().angle;

  page.setRotation(degrees((current + angle + 360) % 360));

  return source.save();
}

ns.mergePDFs = mergePDFs;
ns.splitPDF = splitPDF;
ns.deletePDFPages = deletePDFPages;
ns.reorderPDFPages = reorderPDFPages;
ns.rotatePDFPage = rotatePDFPage;
})(window.PrincePDFModules);
