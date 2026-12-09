const {
    detectPDF,
    validatePDF,
    renderSignatureResults
} = window.PrinceSignatureModules;


const pdfInput = document.getElementById("pdfInput");
const validateBtn = document.getElementById("validateBtn");

const selectedFile = document.getElementById("selectedFile");

const processing = document.getElementById("processing");
const resultSection = document.getElementById("resultSection");

const signatureResults =
    document.getElementById("signatureResults");

const signatureCount =
    document.getElementById("signatureCount");

const errorMessage =
    document.getElementById("errorMessage");

let currentFile = null;


pdfInput.addEventListener("change", async () => {

    currentFile = pdfInput.files[0] || null;

    errorMessage.classList.add("hidden");
    resultSection.classList.add("hidden");

    if (!currentFile) {
        selectedFile.textContent = "";
        validateBtn.disabled = true;
        return;
    }

    try {

        await detectPDF(currentFile);

        selectedFile.textContent =
            `Selected: ${currentFile.name}`;

        validateBtn.disabled = false;

    } catch (error) {

        currentFile = null;
        selectedFile.textContent = "";
        validateBtn.disabled = true;

        showError(error.message);
    }
});


validateBtn.addEventListener("click", async () => {

    if (!currentFile) {
        showError("Please select a PDF first.");
        return;
    }

    processing.classList.remove("hidden");
    resultSection.classList.add("hidden");

    errorMessage.classList.add("hidden");
    validateBtn.disabled = true;

    try {

        const result = await validatePDF(currentFile);

        signatureCount.textContent =
            `${result.signatureCount} signature(s)`;

        renderSignatureResults(
            result,
            signatureResults
        );

        resultSection.classList.remove("hidden");

    } catch (error) {

        showError(error.message);

    } finally {

        processing.classList.add("hidden");
        validateBtn.disabled = false;
    }
});


function showError(message) {

    errorMessage.textContent = message;
    errorMessage.classList.remove("hidden");
}
