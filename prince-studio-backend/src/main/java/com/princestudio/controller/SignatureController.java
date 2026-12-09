package com.princestudio.controller;

import com.princestudio.model.SignatureVerificationResponse;
import com.princestudio.service.SignatureVerificationService;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/signatures")
public class SignatureController {

    private final SignatureVerificationService service;

    public SignatureController(
        SignatureVerificationService service
    ) {
        this.service = service;
    }

    @PostMapping(
        value = "/validate",
        consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ResponseEntity<?> validate(
        @RequestParam("file") MultipartFile file
    ) throws Exception {

        if (file.isEmpty()) {
            return ResponseEntity.badRequest()
                .body("Please upload a PDF file.");
        }

        if (file.getSize() > 25 * 1024 * 1024) {
            return ResponseEntity.badRequest()
                .body("Maximum PDF size is 25 MB.");
        }

        String fileName = file.getOriginalFilename();

        if (fileName == null ||
            !fileName.toLowerCase().endsWith(".pdf")) {

            return ResponseEntity.badRequest()
                .body("Only PDF files are supported.");
        }

        byte[] bytes = file.getBytes();

        if (!isPdf(bytes)) {
            return ResponseEntity.badRequest()
                .body("The uploaded file is not a valid PDF.");
        }

        SignatureVerificationResponse response =
            service.verify(fileName, bytes);

        return ResponseEntity.ok(response);
    }

    private boolean isPdf(byte[] bytes) {

        if (bytes == null || bytes.length < 5) {
            return false;
        }

        String header = new String(
            bytes,
            0,
            Math.min(bytes.length, 1024),
            java.nio.charset.StandardCharsets.ISO_8859_1
        );

        return header.contains("%PDF-");
    }
}
