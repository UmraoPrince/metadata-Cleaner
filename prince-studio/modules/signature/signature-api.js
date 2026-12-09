window.PrinceSignatureModules = window.PrinceSignatureModules || {};

(function (ns) {
    const API_URL = "http://localhost:8080/api/signatures/validate";

    ns.validatePDF = async function validatePDF(file) {

        const formData = new FormData();
        formData.append("file", file);

        const response = await fetch(API_URL, {
            method: "POST",
            body: formData
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(error || "Verification failed.");
        }

        return await response.json();
    };
})(window.PrinceSignatureModules);
