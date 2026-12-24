package com.sis.entity;

import jakarta.persistence.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "admission_entry_policies")
public class AdmissionEntryPolicy {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "qualification_level", nullable = false, length = 20)
    private String qualificationLevel;

    @Column(name = "award_type", nullable = false, length = 20)
    private String awardType;

    @Column(name = "minimum_passed_subjects")
    private Integer minimumPassedSubjects;

    @Column(name = "minimum_principal_passes")
    private Integer minimumPrincipalPasses;

    @Column(name = "policy_version", nullable = false, length = 40)
    private String policyVersion;

    @Column(nullable = false)
    private Boolean active = true;

    @Column(name = "approved_by", length = 200)
    private String approvedBy;

    @Column(name = "approval_reference", length = 200)
    private String approvalReference;

    @Column(name = "effective_academic_year_id")
    private Long effectiveAcademicYearId;

    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    public Integer getMinimumPassedSubjects() { return minimumPassedSubjects; }
    public void setMinimumPassedSubjects(Integer minimumPassedSubjects) { this.minimumPassedSubjects = minimumPassedSubjects; }
    public Integer getMinimumPrincipalPasses() { return minimumPrincipalPasses; }
    public void setMinimumPrincipalPasses(Integer minimumPrincipalPasses) { this.minimumPrincipalPasses = minimumPrincipalPasses; }
    public String getPolicyVersion() { return policyVersion; }
    public void setPolicyVersion(String policyVersion) { this.policyVersion = policyVersion; }
    public Boolean getActive() { return active; }
    public String getApprovedBy() { return approvedBy; }
    public void setApprovedBy(String approvedBy) { this.approvedBy = approvedBy; }
    public String getApprovalReference() { return approvalReference; }
    public void setApprovalReference(String approvalReference) { this.approvalReference = approvalReference; }
}
