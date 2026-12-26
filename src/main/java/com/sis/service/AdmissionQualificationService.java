package com.sis.service;

import com.sis.dto.AdmissionApplicationDocumentDto;
import com.sis.dto.AdmissionApplicationRequest;
import com.sis.dto.AdmissionQualificationReviewRequest;
import com.sis.entity.AdmissionApplication;
import com.sis.entity.AdmissionQualification;
import com.sis.entity.ProgramAwardType;
import com.sis.repository.AdmissionQualificationRepository;
import com.sis.repository.AdmissionEntryPolicyRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;

@Service
@Transactional
public class AdmissionQualificationService {
    public static final String POLICY_VERSION = "UG_ENTRY_V1";

    private final AdmissionQualificationRepository qualifications;
    private final AdmissionEntryPolicyRepository policies;

    public AdmissionQualificationService(
            AdmissionQualificationRepository qualifications,
            AdmissionEntryPolicyRepository policies) {
        this.qualifications = qualifications;
        this.policies = policies;
    }

    public AdmissionQualification record(
            AdmissionApplication application,
            AdmissionApplicationRequest request,
            List<AdmissionApplicationDocumentDto> documents) {
        String level = normalizeLevel(request.getQualificationLevel());
        if (level == null) {
            throw new IllegalArgumentException("Select UCE or UACE/UACE qualification level.");
        }
        if (request.getQualificationIndexNumber() == null
                || request.getQualificationIndexNumber().trim().isEmpty()) {
            throw new IllegalArgumentException("Enter the UNEB index number.");
        }
        if (request.getQualificationYear() == null
                || request.getQualificationYear() < 1900
                || request.getQualificationYear() > 2100) {
            throw new IllegalArgumentException("Enter a valid UNEB examination year.");
        }

        AdmissionQualification qualification = new AdmissionQualification();
        qualification.setApplication(application);
        qualification.setQualificationLevel(level);
        qualification.setIndexNumber(request.getQualificationIndexNumber().trim());
        qualification.setExaminationYear(request.getQualificationYear());
        qualification.setPassedSubjectCount(request.getPassedSubjectCount());
        qualification.setPrincipalPassCount(request.getPrincipalPassCount());
        qualification.setSubjectResults(normalizeResults(request.getQualificationResults()));
        qualification.setEvidenceDocumentId(findEvidenceDocument(documents, level));
        if (qualification.getEvidenceDocumentId() == null) {
            throw new IllegalArgumentException(level + " applications require the relevant uploaded evidence document.");
        } else {
            qualification.setEvidenceStatus("UPLOADED_UNVERIFIED");
        }

        String[] outcome = evaluate(application.getProgram().getAwardType(), level,
                request.getPassedSubjectCount(), request.getPrincipalPassCount());
        qualification.setRecommendedRoute(outcome[0]);
        qualification.setEligible("ELIGIBLE".equals(outcome[1]));
        qualification.setPolicyVersion(POLICY_VERSION);
        qualification.setRuleOutcome(outcome[2]);
        return qualifications.save(qualification);
    }

    @Transactional(readOnly = true)
    public AdmissionQualification find(Long applicationId) {
        return qualifications.findByApplicationId(applicationId).orElse(null);
    }

    public AdmissionQualification review(Long applicationId,
                                         AdmissionQualificationReviewRequest request,
                                         String reviewerUsername) {
        AdmissionQualification qualification = qualifications.findByApplicationId(applicationId)
                .orElseThrow(() -> new IllegalArgumentException("No UNEB qualification record exists for this application."));
        String status = request.getReviewStatus().trim().toUpperCase(Locale.ROOT);
        if (!status.equals("VERIFIED") && !status.equals("REJECTED") && !status.equals("MANUAL_REVIEW")) {
            throw new IllegalArgumentException("Review status must be VERIFIED, REJECTED, or MANUAL_REVIEW.");
        }
        String route = request.getRecommendedRoute() == null
                ? qualification.getRecommendedRoute()
                : request.getRecommendedRoute().trim().toUpperCase(Locale.ROOT);
        if (!route.equals("CERTIFICATE") && !route.equals("DIPLOMA")
                && !route.equals("DEGREE") && !route.equals("MANUAL_REVIEW")
                && !route.equals("NOT_ELIGIBLE")) {
            throw new IllegalArgumentException("Unsupported recommended route.");
        }
        qualification.setReviewStatus(status);
        qualification.setRecommendedRoute(route);
        qualification.setEligible(request.getEligible() != null
                ? request.getEligible()
                : "VERIFIED".equals(status));
        qualification.setEvidenceStatus("VERIFIED".equals(status) ? "VERIFIED" : "REVIEWED");
        qualification.setReviewedBy(reviewerUsername);
        qualification.setReviewedAt(java.time.LocalDateTime.now());
        qualification.setReviewNote(request.getReviewNote() == null
                ? null : request.getReviewNote().trim());
        return qualifications.save(qualification);
    }

    private String[] evaluate(ProgramAwardType awardType, String level,
                              Integer passedSubjects, Integer principalPasses) {
        if (awardType == null) {
            return new String[]{"MANUAL_REVIEW", "MANUAL_REVIEW",
                    "Programme award type is not configured; admissions review is required."};
        }
        String awardName = awardType.name();
        var activePolicies = policies.findByQualificationLevelAndAwardTypeAndActiveTrue(level, awardName);
        var policy = activePolicies.stream()
                .filter(item -> item.getApprovedBy() != null
                        && !item.getApprovedBy().trim().isEmpty())
                .filter(item -> item.getApprovalReference() != null
                        && !item.getApprovalReference().trim().isEmpty()
                        && !"Pending institutional/senate approval".equalsIgnoreCase(item.getApprovalReference().trim()))
                .findFirst();
        if (policy.isEmpty()) {
            return new String[]{"MANUAL_REVIEW", "MANUAL_REVIEW",
                    "No institution-approved entry policy is active for " + level + " to " + awardName
                            + "; admissions manual review is required."};
        }
        String policyVersion = policy.get().getPolicyVersion();
        if ("UCE".equals(level)) {
            if (awardType != ProgramAwardType.CERTIFICATE) {
                return new String[]{"MANUAL_REVIEW", "MANUAL_REVIEW",
                        "UCE is the UCE-to-Certificate route; Diploma or Degree requires an approved UACE or prior qualification review."};
            }
            int passes = passedSubjects == null ? 0 : passedSubjects;
            int minimum = policy.get().getMinimumPassedSubjects() == null
                    ? 5 : policy.get().getMinimumPassedSubjects();
            if (passes >= minimum) {
                return new String[]{"CERTIFICATE", "ELIGIBLE",
                        "UCE passed-subject count meets approved " + policyVersion
                                + " Certificate minimum of " + minimum + "."};
            }
            return new String[]{"NOT_ELIGIBLE", "NOT_ELIGIBLE",
                    "UCE passed-subject count is below approved " + policyVersion
                            + " Certificate minimum of " + minimum + "."};
        }
        if ("UACE".equals(level)) {
            int principals = principalPasses == null ? 0 : principalPasses;
            Integer minimumPrincipals = policy.get().getMinimumPrincipalPasses();
            int minimum = minimumPrincipals == null ? 1 : minimumPrincipals;
            if (awardType == ProgramAwardType.BACHELOR && principals >= minimum) {
                return new String[]{"DEGREE", "ELIGIBLE",
                        "UACE principal-pass count meets approved " + policyVersion
                                + " Degree minimum of " + minimum + "."};
            }
            if (awardType == ProgramAwardType.DIPLOMA && principals >= minimum) {
                return new String[]{"DIPLOMA", "ELIGIBLE",
                        "UACE principal-pass count meets approved " + policyVersion
                                + " Diploma minimum of " + minimum + "."};
            }
            if (awardType == ProgramAwardType.BACHELOR) {
                return new String[]{"NOT_ELIGIBLE", "NOT_ELIGIBLE",
                        "UACE principal-pass count is below approved " + policyVersion
                                + " Degree minimum of " + minimum + "."};
            }
            if (awardType == ProgramAwardType.DIPLOMA) {
                return new String[]{"NOT_ELIGIBLE", "NOT_ELIGIBLE",
                        "UACE principal-pass count is below approved " + policyVersion
                                + " Diploma minimum of " + minimum + "."};
            }
        }
        return new String[]{"MANUAL_REVIEW", "MANUAL_REVIEW",
                "Qualification level or programme route requires admissions verification."};
    }

    private String normalizeLevel(String level) {
        if (level == null) return null;
        String normalized = level.trim().toUpperCase(Locale.ROOT);
        if ("UCE".equals(normalized)) return "UCE";
        if ("UACE".equals(normalized) || "A_LEVEL".equals(normalized) || "S6".equals(normalized)) return "UACE";
        return null;
    }

    private String normalizeResults(String results) {
        return results == null || results.trim().isEmpty() ? null : results.trim();
    }

    private Long findEvidenceDocument(List<AdmissionApplicationDocumentDto> documents, String level) {
        if (documents == null) return null;
        String needle = level.equals("UCE") ? "uce" : "uace";
        return documents.stream()
                .filter(document -> document.requirementName() != null
                        && document.requirementName().toLowerCase(Locale.ROOT).contains(needle))
                .map(AdmissionApplicationDocumentDto::id)
                .findFirst()
                .orElse(null);
    }
}
