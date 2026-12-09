package com.princestudio.model;

import java.util.List;

public class SignatureVerificationResponse {

    private String fileName;
    private boolean signaturesFound;
    private int signatureCount;
    private List<SignatureResult> signatures;

    public SignatureVerificationResponse(
        String fileName,
        List<SignatureResult> signatures
    ) {
        this.fileName = fileName;
        this.signatures = signatures;
        this.signatureCount = signatures.size();
        this.signaturesFound = !signatures.isEmpty();
    }

    public String getFileName() {
        return fileName;
    }

    public boolean isSignaturesFound() {
        return signaturesFound;
    }

    public int getSignatureCount() {
        return signatureCount;
    }

    public List<SignatureResult> getSignatures() {
        return signatures;
    }
}
