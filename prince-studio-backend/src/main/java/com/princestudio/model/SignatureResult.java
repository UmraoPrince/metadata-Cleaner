package com.princestudio.model;

public class SignatureResult {

    private String fieldName;
    private String status;
    private String signer;
    private String issuer;

    private String validFrom;
    private String validUntil;

    private boolean cryptographicValid;
    private boolean certificateTrusted;
    private boolean modifiedAfterSigning;

    private String message;

    public String getFieldName() {
        return fieldName;
    }

    public void setFieldName(String value) {
        this.fieldName = value;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String value) {
        this.status = value;
    }

    public String getSigner() {
        return signer;
    }

    public void setSigner(String value) {
        this.signer = value;
    }

    public String getIssuer() {
        return issuer;
    }

    public void setIssuer(String value) {
        this.issuer = value;
    }

    public String getValidFrom() {
        return validFrom;
    }

    public void setValidFrom(String value) {
        this.validFrom = value;
    }

    public String getValidUntil() {
        return validUntil;
    }

    public void setValidUntil(String value) {
        this.validUntil = value;
    }

    public boolean isCryptographicValid() {
        return cryptographicValid;
    }

    public void setCryptographicValid(boolean value) {
        this.cryptographicValid = value;
    }

    public boolean isCertificateTrusted() {
        return certificateTrusted;
    }

    public void setCertificateTrusted(boolean value) {
        this.certificateTrusted = value;
    }

    public boolean isModifiedAfterSigning() {
        return modifiedAfterSigning;
    }

    public void setModifiedAfterSigning(boolean value) {
        this.modifiedAfterSigning = value;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String value) {
        this.message = value;
    }
}
