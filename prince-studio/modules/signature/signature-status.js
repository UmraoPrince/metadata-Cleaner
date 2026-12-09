window.PrinceSignatureModules = window.PrinceSignatureModules || {};

(function (ns) {
    const statusMap = {

        VALID: {
            label: "Valid",
            className: "success"
        },

        VALID_BUT_MODIFIED_AFTER_SIGNING: {
            label: "Valid signed revision · Later changes found",
            className: "warning"
        },

        INVALID: {
            label: "Invalid Signature",
            className: "danger"
        },

        UNTRUSTED_SIGNER: {
            label: "Untrusted Signer",
            className: "warning"
        },

        TRUST_UNKNOWN: {
            label: "Trust Unknown",
            className: "warning"
        }
    };

    ns.getSignatureStatus = function getSignatureStatus(status) {

        return statusMap[status] || {
            label: "Verification Inconclusive",
            className: "warning"
        };
    };
})(window.PrinceSignatureModules);
