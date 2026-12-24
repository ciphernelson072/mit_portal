package com.sis.entity;

import jakarta.persistence.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "admission_qualifications")
public class AdmissionQualification {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "application_id", nullable = false)
    private AdmissionApplication application;

    @Column(name = "qualification_level", nullable = false, length = 20)
    private String qualificationLevel;

    @Column(name = "index_number", length = 30)
    private String indexNumber;

    @Column(name = "examination_year")
    private Integer examinationYear;

    @Column(name = "passed_subject_count")
    private Integer passedSubjectCount;

    @Column(name = "principal_pass_count")
    private Integer principalPassCount;

    @Column(name = "subject_results", columnDefinition = "TEXT")
    private String subjectResults;

    @Column(name = "evidence_document_id")
    private Long evidenceDocumentId;

    @Column(name = "evidence_status", nullable = false, length = 20)
    private String evidenceStatus = "PENDING";

    @Column(name = "recommended_route", nullable = false, length = 20)
    private String recommendedRoute = "MANUAL_REVIEW";

    @Column(name = "eligible", nullable = false)
    private Boolean eligible = false;

    @Column(name = "policy_version", nullable = false, length = 40)
    private String policyVersion = "UG_ENTRY_V1";

    @Column(name = "rule_outcome", columnDefinition = "TEXT")
    private String ruleOutcome;

    @Column(name = "review_status", nullable = false, length = 20)
    private String reviewStatus = "PENDING";

    @Column(name = "reviewed_by")
    private String reviewedBy;

    @Column(name = "reviewed_at")
    private LocalDateTime reviewedAt;

    @Column(name = "review_note", columnDefinition = "TEXT")
    private String reviewNote;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public Long getId() { return id; }
    public AdmissionApplication getApplication() { return application; }
    public void setApplication(AdmissionApplication application) { this.application = application; }
    public String getQualificationLevel() { return qualificationLevel; }
    public void setQualificationLevel(String qualificationLevel) { this.qualificationLevel = qualificationLevel; }
    public String getIndexNumber() { return indexNumber; }
    public void setIndexNumber(String indexNumber) { this.indexNumber = indexNumber; }
    public Integer getExaminationYear() { return examinationYear; }
    public void setExaminationYear(Integer examinationYear) { this.examinationYear = examinationYear; }
    public Integer getPassedSubjectCount() { return passedSubjectCount; }
    public void setPassedSubjectCount(Integer passedSubjectCount) { this.passedSubjectCount = passedSubjectCount; }
    public Integer getPrincipalPassCount() { return principalPassCount; }
    public void setPrincipalPassCount(Integer principalPassCount) { this.principalPassCount = principalPassCount; }
    public String getSubjectResults() { return subjectResults; }
    public void setSubjectResults(String subjectResults) { this.subjectResults = subjectResults; }
    public Long getEvidenceDocumentId() { return evidenceDocumentId; }
    public void setEvidenceDocumentId(Long evidenceDocumentId) { this.evidenceDocumentId = evidenceDocumentId; }
    public String getEvidenceStatus() { return evidenceStatus; }
    public void setEvidenceStatus(String evidenceStatus) { this.evidenceStatus = evidenceStatus; }
    public String getRecommendedRoute() { return recommendedRoute; }
    public void setRecommendedRoute(String recommendedRoute) { this.recommendedRoute = recommendedRoute; }
    public Boolean getEligible() { return eligible; }
    public void setEligible(Boolean eligible) { this.eligible = eligible; }
    public String getPolicyVersion() { return policyVersion; }
    public void setPolicyVersion(String policyVersion) { this.policyVersion = policyVersion; }
    public String getRuleOutcome() { return ruleOutcome; }
    public void setRuleOutcome(String ruleOutcome) { this.ruleOutcome = ruleOutcome; }
    public String getReviewStatus() { return reviewStatus; }
    public void setReviewStatus(String reviewStatus) { this.reviewStatus = reviewStatus; }
    public String getReviewedBy() { return reviewedBy; }
    public void setReviewedBy(String reviewedBy) { this.reviewedBy = reviewedBy; }
    public LocalDateTime getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(LocalDateTime reviewedAt) { this.reviewedAt = reviewedAt; }
    public String getReviewNote() { return reviewNote; }
    public void setReviewNote(String reviewNote) { this.reviewNote = reviewNote; }
}
