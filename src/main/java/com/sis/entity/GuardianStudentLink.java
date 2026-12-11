package com.sis.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.LocalDateTime;

@Entity
@Table(name = "guardian_student_links", uniqueConstraints = @UniqueConstraint(
        name = "uk_guardian_student_link", columnNames = {"guardian_id", "student_id"}))
public class GuardianStudentLink {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "guardian_id", nullable = false)
    private GuardianProfile guardian;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    private Student student;

    @Column(name = "relationship_type", nullable = false, length = 40)
    private String relationshipType;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private GuardianLinkStatus status = GuardianLinkStatus.PENDING;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "reviewed_at")
    private LocalDateTime reviewedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reviewed_by")
    private User reviewedBy;

    @Column(name = "review_note", length = 500)
    private String reviewNote;

    protected GuardianStudentLink() {
    }

    public GuardianStudentLink(GuardianProfile guardian, Student student, String relationshipType) {
        this.guardian = guardian;
        this.student = student;
        this.relationshipType = relationshipType;
    }

    public void review(GuardianLinkStatus decision, User reviewer, String note) {
        if (status != GuardianLinkStatus.PENDING) {
            throw new IllegalStateException("Only a pending guardian relationship can be reviewed");
        }
        if (decision != GuardianLinkStatus.APPROVED && decision != GuardianLinkStatus.REJECTED) {
            throw new IllegalArgumentException("Guardian relationship decision must be APPROVED or REJECTED");
        }
        status = decision;
        reviewedBy = reviewer;
        reviewedAt = LocalDateTime.now();
        reviewNote = note == null || note.isBlank() ? null : note.trim();
    }

    public void revoke() {
        if (status != GuardianLinkStatus.APPROVED) {
            throw new IllegalStateException("Only an approved guardian relationship can be revoked");
        }
        status = GuardianLinkStatus.REVOKED;
    }

    public Long getId() { return id; }
    public GuardianProfile getGuardian() { return guardian; }
    public Student getStudent() { return student; }
    public String getRelationshipType() { return relationshipType; }
    public GuardianLinkStatus getStatus() { return status; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getReviewedAt() { return reviewedAt; }
    public User getReviewedBy() { return reviewedBy; }
    public String getReviewNote() { return reviewNote; }
}
