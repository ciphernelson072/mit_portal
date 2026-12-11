package com.sis.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.LocalDateTime;

@Entity
@Table(name = "document_issuances",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_document_number", columnNames = "document_number"),
                @UniqueConstraint(name = "uk_document_source", columnNames = {"document_type", "source_type", "source_id"}),
                @UniqueConstraint(name = "uk_document_verification_token", columnNames = "verification_token")
        },
        indexes = @Index(name = "idx_document_issue_date", columnList = "document_type,issued_at"))
public class DocumentIssuance {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "document_type", nullable = false, length = 20)
    private String documentType;

    @Column(name = "document_number", nullable = false, length = 80)
    private String documentNumber;

    @Column(name = "source_type", nullable = false, length = 40)
    private String sourceType;

    @Column(name = "source_id", nullable = false)
    private Long sourceId;

    @Column(name = "verification_token", nullable = false, length = 64)
    private String verificationToken;

    @Column(name = "issued_at", nullable = false)
    private LocalDateTime issuedAt = LocalDateTime.now();

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private DocumentIssuanceStatus status = DocumentIssuanceStatus.ISSUED;

    @Column(name = "voided_at")
    private LocalDateTime voidedAt;

    @Column(name = "voided_by", length = 255)
    private String voidedBy;

    @Column(name = "void_reason", length = 500)
    private String voidReason;

    protected DocumentIssuance() {
    }

    public DocumentIssuance(String documentType, String documentNumber, String sourceType,
                            Long sourceId, String verificationToken) {
        this.documentType = documentType;
        this.documentNumber = documentNumber;
        this.sourceType = sourceType;
        this.sourceId = sourceId;
        this.verificationToken = verificationToken;
    }

    public void voidDocument(String actor, String reason, DocumentIssuanceStatus finalStatus) {
        if (status != DocumentIssuanceStatus.ISSUED) {
            throw new IllegalStateException("Only an issued document can be voided or cancelled");
        }
        if (reason == null || reason.isBlank() || reason.trim().length() > 500) {
            throw new IllegalArgumentException("A void or cancellation reason of at most 500 characters is required");
        }
        if (finalStatus != DocumentIssuanceStatus.VOIDED
                && finalStatus != DocumentIssuanceStatus.CANCELLED) {
            throw new IllegalArgumentException("A document can only be voided or cancelled");
        }
        status = finalStatus;
        voidedAt = LocalDateTime.now();
        voidedBy = actor;
        voidReason = reason.trim();
    }

    public Long getId() { return id; }
    public String getDocumentType() { return documentType; }
    public String getDocumentNumber() { return documentNumber; }
    public String getSourceType() { return sourceType; }
    public Long getSourceId() { return sourceId; }
    public String getVerificationToken() { return verificationToken; }
    public LocalDateTime getIssuedAt() { return issuedAt; }
    public DocumentIssuanceStatus getStatus() { return status; }
    public LocalDateTime getVoidedAt() { return voidedAt; }
    public String getVoidedBy() { return voidedBy; }
    public String getVoidReason() { return voidReason; }
}
