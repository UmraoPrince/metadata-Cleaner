package com.princestudio.service;

import com.princestudio.model.SignatureResult;
import com.princestudio.model.SignatureVerificationResponse;

import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class SignatureVerificationService {

    private final PdfSignatureService pdfSignatureService;

    public SignatureVerificationService(
        PdfSignatureService pdfSignatureService
    ) {
        this.pdfSignatureService = pdfSignatureService;
    }

    public SignatureVerificationResponse verify(
        String fileName,
        byte[] fileBytes
    ) throws Exception {

        List<SignatureResult> signatures =
            pdfSignatureService.verify(fileBytes);

        return new SignatureVerificationResponse(
            fileName,
            signatures
        );
    }
}
