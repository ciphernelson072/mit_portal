package com.sis.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "mfa_recovery_requests", indexes = {
        @Index(name = "idx_mfa_recovery_request_status_time", columnList = "status,proposed_at"),
        @Index(name = "idx_mfa_recovery_request_target_status", columnList = "target_user_id,status")
})
public class MfaRecoveryRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "target_user_id", nullable = false)
    private User targetUser;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "proposed_by", nullable = false)
    private User proposedBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reviewed_by")
    private User reviewedBy;

    @Column(name = "ticket_reference", nullable = false, length = 100)
    private String ticketReference;

    @Column(nullable = false, length = 1000)
    private String reason;

    @Column(name = "review_note", length = 1000)
    private String reviewNote;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private MfaRecoveryRequestStatus status = MfaRecoveryRequestStatus.PENDING;

    @Column(name = "proposed_at", nullable = false)
    private LocalDateTime proposedAt = LocalDateTime.now();

    @Column(name = "resolved_at")
    private LocalDateTime resolvedAt;

    protected MfaRecoveryRequest() {
    }

    public MfaRecoveryRequest(User targetUser, User proposedBy, String ticketReference, String reason) {
        this.targetUser = targetUser;
        this.proposedBy = proposedBy;
        this.ticketReference = ticketReference;
        this.reason = reason;
    }

    public Long getId() {
        return id;
    }

    public User getTargetUser() {
        return targetUser;
    }

    public User getProposedBy() {
        return proposedBy;
    }

    public User getReviewedBy() {
        return reviewedBy;
    }

    public String getTicketReference() {
        return ticketReference;
    }

    public String getReason() {
        return reason;
    }

    public String getReviewNote() {
        return reviewNote;
    }

    public MfaRecoveryRequestStatus getStatus() {
        return status;
    }

    public LocalDateTime getProposedAt() {
        return proposedAt;
    }

    public LocalDateTime getResolvedAt() {
        return resolvedAt;
    }

    public void resolve(MfaRecoveryRequestStatus result, User reviewer, String reviewNote,
                        LocalDateTime resolvedAt) {
        if (status != MfaRecoveryRequestStatus.PENDING) {
            throw new IllegalStateException("Only pending MFA recovery requests can be resolved");
        }
        if (result == null || result == MfaRecoveryRequestStatus.PENDING) {
            throw new IllegalArgumentException("A recovery request must be resolved as approved or rejected");
        }
        status = result;
        reviewedBy = reviewer;
        this.reviewNote = reviewNote;
        this.resolvedAt = resolvedAt;
    }
}
