package com.princestudio.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.FileInputStream;
import java.security.KeyStore;
import java.security.cert.*;
import java.util.*;

@Service
public class CertificateValidationService {

    @Value("${signature.truststore.path:}")
    private String trustStorePath;

    @Value("${signature.truststore.password:}")
    private String trustStorePassword;

    @Value("${signature.truststore.type:PKCS12}")
    private String trustStoreType;

    public String validate(
        X509Certificate signerCertificate,
        Collection<X509Certificate> certificates
    ) {

        if (trustStorePath == null || trustStorePath.isBlank()) {
            return "UNKNOWN";
        }

        try (FileInputStream input =
                 new FileInputStream(trustStorePath)) {

            KeyStore trustStore =
                KeyStore.getInstance(trustStoreType);

            trustStore.load(
                input,
                trustStorePassword.toCharArray()
            );

            Set<TrustAnchor> anchors = new HashSet<>();

            Enumeration<String> aliases =
                trustStore.aliases();

            while (aliases.hasMoreElements()) {

                String alias = aliases.nextElement();

                java.security.cert.Certificate certificate =
                    trustStore.getCertificate(alias);

                if (certificate instanceof X509Certificate x509) {
                    anchors.add(new TrustAnchor(x509, null));
                }
            }

            if (anchors.isEmpty()) {
                return "UNKNOWN";
            }

            X509CertSelector selector =
                new X509CertSelector();

            selector.setCertificate(signerCertificate);

            PKIXBuilderParameters parameters =
                new PKIXBuilderParameters(anchors, selector);

            parameters.setRevocationEnabled(false);

            CertStore certStore = CertStore.getInstance(
                "Collection",
                new CollectionCertStoreParameters(certificates)
            );

            parameters.addCertStore(certStore);

            CertPathBuilder builder =
                CertPathBuilder.getInstance("PKIX");

            builder.build(parameters);

            return "TRUSTED";

        } catch (CertPathBuilderException e) {
            return "UNTRUSTED";

        } catch (Exception e) {
            return "UNKNOWN";
        }
    }
}
