window.PrinceSignatureModules = window.PrinceSignatureModules || {};

window.PrinceSignatureModules.getCertificateDetails = function getCertificateDetails(signature) {

    return [
        {
            label: "Signer",
            value: signature.signer || "Not available"
        },
        {
            label: "Certificate Issuer",
            value: signature.issuer || "Not available"
        },
        {
            label: "Valid From",
            value: signature.validFrom || "Not available"
        },
        {
            label: "Valid Until",
            value: signature.validUntil || "Not available"
        },
        {
            label: "Cryptographic Verification",
            value: signature.cryptographicValid
                ? "Passed"
                : "Failed"
        },
        {
            label: "Certificate Trust",
            value: signature.certificateTrusted
                ? "Trusted by configured truststore"
                : "Not established"
        },
        {
            label: "Changes After Signing",
            value: signature.modifiedAfterSigning
                ? "Detected"
                : "Not detected"
        }
    ];
};
