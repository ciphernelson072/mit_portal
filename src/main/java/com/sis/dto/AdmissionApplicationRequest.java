package com.sis.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public class AdmissionApplicationRequest {
    @NotBlank private String applicantName;
    @Email @NotBlank @Size(max = 254) private String email;
    private String phone;
    @NotNull private Long programId;
    @NotNull private Long academicYearId;
    @Size(max = 30)
    private String qualificationLevel;
    @Size(max = 30)
    private String qualificationIndexNumber;
    private Integer qualificationYear;
    private Integer passedSubjectCount;
    private Integer principalPassCount;
    @Size(max = 4000)
    private String qualificationResults;
    @Size(max = 2048)
    private String turnstileToken;

    public String getApplicantName() { return applicantName; }
    public void setApplicantName(String applicantName) { this.applicantName = applicantName; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public Long getProgramId() { return programId; }
    public void setProgramId(Long programId) { this.programId = programId; }
    public Long getAcademicYearId() { return academicYearId; }
    public void setAcademicYearId(Long academicYearId) { this.academicYearId = academicYearId; }
    public String getQualificationLevel() { return qualificationLevel; }
    public void setQualificationLevel(String qualificationLevel) { this.qualificationLevel = qualificationLevel; }
    public String getQualificationIndexNumber() { return qualificationIndexNumber; }
    public void setQualificationIndexNumber(String qualificationIndexNumber) { this.qualificationIndexNumber = qualificationIndexNumber; }
    public Integer getQualificationYear() { return qualificationYear; }
    public void setQualificationYear(Integer qualificationYear) { this.qualificationYear = qualificationYear; }
    public Integer getPassedSubjectCount() { return passedSubjectCount; }
    public void setPassedSubjectCount(Integer passedSubjectCount) { this.passedSubjectCount = passedSubjectCount; }
    public Integer getPrincipalPassCount() { return principalPassCount; }
    public void setPrincipalPassCount(Integer principalPassCount) { this.principalPassCount = principalPassCount; }
    public String getQualificationResults() { return qualificationResults; }
    public void setQualificationResults(String qualificationResults) { this.qualificationResults = qualificationResults; }
    public String getTurnstileToken() { return turnstileToken; }
    public void setTurnstileToken(String turnstileToken) { this.turnstileToken = turnstileToken; }
}