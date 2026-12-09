window.PrinceSignatureModules = window.PrinceSignatureModules || {};

(function (ns) {
    ns.renderSignatureResults = function renderSignatureResults(data, container) {

        container.replaceChildren();

        if (!data.signaturesFound) {

            const message = document.createElement("div");

            message.className = "signature-card";
            message.textContent =
                "No embedded digital signatures were found in this PDF.";

            container.appendChild(message);

            return;
        }

        data.signatures.forEach((signature, index) => {

            const status = ns.getSignatureStatus(signature.status);

            const card = document.createElement("article");
            card.className = "signature-card";

            const heading = document.createElement("h3");
            heading.textContent =
                signature.fieldName || `Signature ${index + 1}`;

            const badge = document.createElement("span");
            badge.className = `status ${status.className}`;
            badge.textContent = status.label;

            const details = document.createElement("div");
            details.className = "details";

            ns.getCertificateDetails(signature).forEach(item => {

                const wrapper = document.createElement("div");
                wrapper.className = "detail";

                const label = document.createElement("small");
                label.textContent = item.label;

                const value = document.createElement("p");
                value.textContent = item.value;

                wrapper.append(label, value);
                details.appendChild(wrapper);
            });

            const message = document.createElement("div");
            message.className = "message";
            message.textContent = signature.message || "";

            card.append(heading, badge, details, message);

            container.appendChild(card);
        });
    };
})(window.PrinceSignatureModules);
