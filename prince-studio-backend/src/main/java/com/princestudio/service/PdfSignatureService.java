package com.princestudio.service;

import com.princestudio.model.SignatureResult;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.interactive.digitalsignature.PDSignature;

import org.bouncycastle.cms.*;
import org.bouncycastle.cert.X509CertificateHolder;
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.bouncycastle.cms.jcajce.JcaSimpleSignerInfoVerifierBuilder;

import org.springframework.stereotype.Service;

import java.security.Security;
import java.security.cert.X509Certificate;
import java.util.*;

@Service
public class PdfSignatureService {

    private final CertificateValidationService certificateService;

    public PdfSignatureService(
        CertificateValidationService certificateService
    ) {
        this.certificateService = certificateService;

        if (Security.getProvider("BC") == null) {
            Security.addProvider(new BouncyCastleProvider());
        }
    }

    public List<SignatureResult> verify(byte[] pdfBytes)
        throws Exception {

        List<SignatureResult> results = new ArrayList<>();

        try (PDDocument document = Loader.loadPDF(pdfBytes)) {

            List<PDSignature> signatures =
                document.getSignatureDictionaries();

            for (PDSignature signature : signatures) {

                SignatureResult result =
                    verifySingleSignature(signature, pdfBytes);

                results.add(result);
            }
        }

        return results;
    }

    private SignatureResult verifySingleSignature(
        PDSignature signature,
        byte[] pdfBytes
    ) {

        SignatureResult result = new SignatureResult();

        result.setFieldName(
            signature.getName() == null
                ? "Unknown"
                : signature.getName()
        );

        try {

            int[] byteRange = signature.getByteRange();

            if (!isValidByteRange(byteRange, pdfBytes.length)) {
                result.setStatus("INVALID");
                result.setMessage("Invalid PDF signature byte range.");
                return result;
            }

            byte[] signedContent =
                signature.getSignedContent(pdfBytes);

            byte[] signatureContents =
                signature.getContents(pdfBytes);

            CMSSignedData cms = new CMSSignedData(
                new CMSProcessableByteArray(signedContent),
                signatureContents
            );

            Collection<SignerInformation> signers =
                cms.getSignerInfos().getSigners();

            if (signers.isEmpty()) {
                result.setStatus("INVALID");
                result.setMessage("No CMS signer information found.");
                return result;
            }

            Collection<X509CertificateHolder> holders =
                cms.getCertificates().getMatches(null);

            JcaX509CertificateConverter converter =
                new JcaX509CertificateConverter()
                    .setProvider("BC");

            List<X509Certificate> certificates =
                new ArrayList<>();

            for (X509CertificateHolder holder : holders) {
                certificates.add(converter.getCertificate(holder));
            }

            boolean allSignersValid = true;
            X509Certificate firstSignerCertificate = null;

            for (SignerInformation signer : signers) {

                X509Certificate signerCertificate = null;

                for (X509Certificate certificate : certificates) {

                    X509CertificateHolder holder =
                        new X509CertificateHolder(
                            certificate.getEncoded()
                        );

                    if (signer.getSID().match(holder)) {
                        signerCertificate = certificate;
                        break;
                    }
                }

                if (signerCertificate == null) {
                    allSignersValid = false;
                    continue;
                }

                if (firstSignerCertificate == null) {
                    firstSignerCertificate = signerCertificate;
                }

                boolean verified = signer.verify(
                    new JcaSimpleSignerInfoVerifierBuilder()
                        .setProvider("BC")
                        .build(signerCertificate)
                );

                if (!verified) {
                    allSignersValid = false;
                }
            }

            result.setCryptographicValid(allSignersValid);

            if (firstSignerCertificate == null) {
                result.setStatus("INVALID");
                result.setMessage(
                    "Signer certificate could not be found."
                );
                return result;
            }

            result.setSigner(
                firstSignerCertificate.getSubjectX500Principal()
                    .getName()
            );

            result.setIssuer(
                firstSignerCertificate.getIssuerX500Principal()
                    .getName()
            );

            result.setValidFrom(
                firstSignerCertificate.getNotBefore().toString()
            );

            result.setValidUntil(
                firstSignerCertificate.getNotAfter().toString()
            );

            String trustStatus = certificateService.validate(
                firstSignerCertificate,
                certificates
            );

            boolean modified =
                byteRange[0] != 0 ||
                (long) byteRange[2] + byteRange[3] < pdfBytes.length;

            result.setModifiedAfterSigning(modified);

            result.setCertificateTrusted(
                "TRUSTED".equals(trustStatus)
            );

            if (!allSignersValid) {
                result.setStatus("INVALID");
                result.setMessage(
                    "Cryptographic signature verification failed."
                );

            } else if ("UNTRUSTED".equals(trustStatus)) {
                result.setStatus("UNTRUSTED_SIGNER");
                result.setMessage(
                    "Signature is cryptographically valid, " +
                    "but the certificate chain is not trusted."
                );

            } else if ("UNKNOWN".equals(trustStatus)) {
                result.setStatus("TRUST_UNKNOWN");
                result.setMessage(
                    "Cryptographic signature is valid, " +
                    "but certificate trust could not be established."
                );

            } else if (modified) {
                result.setStatus("VALID_BUT_MODIFIED_AFTER_SIGNING");
                result.setMessage(
                    "The signed revision verifies, but additional " +
                    "bytes exist after the signed revision."
                );

            } else {
                result.setStatus("VALID");
                result.setMessage(
                    "Cryptographic signature and configured " +
                    "certificate trust checks passed."
                );
            }

        } catch (Exception e) {

            result.setStatus("INVALID");
            result.setMessage(
                "Signature verification could not be completed: " +
                e.getClass().getSimpleName()
            );
        }

        return result;
    }

    private boolean isValidByteRange(
        int[] range,
        int fileLength
    ) {

        if (range == null || range.length != 4) {
            return false;
        }

        if (range[0] != 0) {
            return false;
        }

        if (range[1] < 0 || range[2] < 0 || range[3] < 0) {
            return false;
        }

        long firstEnd = (long) range[0] + range[1];
        long secondEnd = (long) range[2] + range[3];

        return range[2] >= firstEnd &&
               secondEnd <= fileLength;
    }
}
