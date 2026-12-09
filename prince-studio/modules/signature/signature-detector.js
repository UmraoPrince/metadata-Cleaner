window.PrinceSignatureModules = window.PrinceSignatureModules || {};

window.PrinceSignatureModules.detectPDF = async function detectPDF(file) {

    if (!file) {
        throw new Error("Please select a PDF.");
    }

    if (!file.name.toLowerCase().endsWith(".pdf")) {
        throw new Error("Only PDF files are supported.");
    }

    if (file.size > 25 * 1024 * 1024) {
        throw new Error("Maximum file size is 25 MB.");
    }

    const buffer = await file.slice(0, 1024).arrayBuffer();

    const header = new TextDecoder().decode(buffer);

    if (!header.includes("%PDF-")) {
        throw new Error("Invalid PDF file.");
    }

    return true;
};
