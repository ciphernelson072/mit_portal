package com.sis.service;

import com.sis.entity.DocumentIssuance;
import com.sis.entity.DocumentIssuanceStatus;
import com.sis.repository.DocumentIssuanceRepository;
import com.sis.repository.FeeRepository;
import com.sis.repository.PaymentTransactionRepository;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.util.Base64;
import java.util.Locale;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DocumentIssuanceService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final DocumentIssuanceRepository issuances;
    private final HumanIdentifierService identifiers;
    private final FeeRepository fees;
    private final PaymentTransactionRepository transactions;

    public DocumentIssuanceService(DocumentIssuanceRepository issuances,
                                   HumanIdentifierService identifiers,
                                   FeeRepository fees,
                                   PaymentTransactionRepository transactions) {
        this.issuances = issuances;
        this.identifiers = identifiers;
        this.fees = fees;
        this.transactions = transactions;
    }

    @Transactional
    public DocumentIssuance ensureIssued(String type, String sourceType, Long sourceId, int year) {
        String normalizedType = type.trim().toUpperCase(Locale.ROOT);
        String normalizedSource = sourceType.trim().toUpperCase(Locale.ROOT);
        lockSource(normalizedSource, sourceId);
        return issuances.findByDocumentTypeAndSourceTypeAndSourceId(
                        normalizedType, normalizedSource, sourceId)
                .orElseGet(() -> issuances.save(new DocumentIssuance(
                        normalizedType,
                        identifiers.nextDocumentNumber(normalizedType, year),
                        normalizedSource,
                        sourceId,
                        newVerificationToken())));
    }

    @Transactional
    public String nextDocumentNumber(String type, int year) {
        return identifiers.nextDocumentNumber(type, year);
    }

    @Transactional
    public DocumentIssuance issueReserved(String type, String sourceType, Long sourceId,
                                         String documentNumber) {
        String normalizedType = type.trim().toUpperCase(Locale.ROOT);
        String normalizedSource = sourceType.trim().toUpperCase(Locale.ROOT);
        lockSource(normalizedSource, sourceId);
        return issuances.findByDocumentTypeAndSourceTypeAndSourceId(
                        normalizedType, normalizedSource, sourceId)
                .orElseGet(() -> issuances.save(new DocumentIssuance(
                        normalizedType, documentNumber, normalizedSource, sourceId, newVerificationToken())));
    }

    @Transactional
    public DocumentIssuance voidDocument(Long issuanceId, String actor, String reason,
                                         DocumentIssuanceStatus status) {
        DocumentIssuance issuance = issuances.findById(issuanceId)
                .orElseThrow(() -> new IllegalArgumentException("Issued document not found"));
        issuance.voidDocument(actor, reason, status);
        return issuances.save(issuance);
    }

    @Transactional(readOnly = true)
    public java.util.Optional<DocumentIssuance> verify(String token) {
        if (token == null || !token.matches("[A-Za-z0-9_-]{40,64}")) {
            return java.util.Optional.empty();
        }
        return issuances.findByVerificationToken(token);
    }

    private String newVerificationToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private void lockSource(String sourceType, Long sourceId) {
        switch (sourceType) {
            case "FEE" -> fees.findByIdForUpdate(sourceId)
                    .orElseThrow(() -> new IllegalArgumentException("Invoice source fee was not found"));
            case "PAYMENT" -> transactions.findByIdForUpdate(sourceId)
                    .orElseThrow(() -> new IllegalArgumentException("Receipt source payment was not found"));
            default -> throw new IllegalArgumentException("Unsupported official document source type");
        }
    }
}
