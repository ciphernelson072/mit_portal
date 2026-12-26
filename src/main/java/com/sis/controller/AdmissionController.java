package com.sis.controller;

import com.sis.dto.AdmissionDecisionRequest;
import com.sis.dto.AdmissionEnrollmentCredentialsResponse;
import com.sis.dto.CreateAdmittedStudentRequest;
import com.sis.dto.AdmissionDocumentRequirementRequest;
import com.sis.dto.EnrollAdmissionRequest;
import com.sis.entity.AdmissionApplicationStatus;
import com.sis.service.AdmissionService;
import com.sis.service.AdmissionDocumentService;
import com.sis.service.AdmissionQualificationService;
import com.sis.dto.AdmissionQualificationReviewRequest;
import com.sis.service.EmailService;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.http.ContentDisposition;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.beans.factory.annotation.Autowired;

import jakarta.validation.Valid;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.logging.Logger;
import java.util.Set;
import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/admissions")
@PreAuthorize("@permissionSecurity.canReviewAdmissions()")
public class AdmissionController {
    private static final Logger logger = Logger.getLogger(AdmissionController.class.getName());

    private final AdmissionService admissionService;
    private final EmailService emailService;
    private final AdmissionDocumentService admissionDocuments;
    private final AdmissionQualificationService admissionQualifications;

    public AdmissionController(
            AdmissionService admissionService, EmailService emailService,
            AdmissionDocumentService admissionDocuments) {
        this(admissionService, emailService, admissionDocuments, null);
    }

    @Autowired
    public AdmissionController(
            AdmissionService admissionService, EmailService emailService,
            AdmissionDocumentService admissionDocuments,
            AdmissionQualificationService admissionQualifications) {
        this.admissionService = admissionService;
        this.emailService = emailService;
        this.admissionDocuments = admissionDocuments;
        this.admissionQualifications = admissionQualifications;
    }

    @GetMapping("/document-requirements")
    public List<com.sis.dto.AdmissionDocumentRequirementDto> documentRequirements() {
        return admissionDocuments.listRequirements(true);
    }

    @PostMapping("/document-requirements")
    public ResponseEntity<com.sis.dto.AdmissionDocumentRequirementDto> createDocumentRequirement(
            @Valid @RequestBody AdmissionDocumentRequirementRequest request) {
        return ResponseEntity.status(201).body(admissionDocuments.createRequirement(request));
    }

    @PatchMapping("/document-requirements/{id}/active")
    public ResponseEntity<com.sis.dto.AdmissionDocumentRequirementDto> setDocumentRequirementActive(
            @PathVariable Long id, @RequestParam boolean active) {
        return ResponseEntity.ok(admissionDocuments.setRequirementActive(id, active));
    }

    @GetMapping("/applications/{id}/documents")
    public List<com.sis.dto.AdmissionApplicationDocumentDto> applicationDocuments(@PathVariable Long id) {
        return admissionDocuments.listApplicationDocuments(id);
    }

    @GetMapping("/applications/{id}/qualification")
    public ResponseEntity<Map<String, Object>> applicationQualification(@PathVariable Long id) {
        com.sis.entity.AdmissionQualification qualification =
                admissionQualifications.find(id);
        if (qualification == null) {
            return ResponseEntity.ok(Map.of("present", false));
        }
        return ResponseEntity.ok(Map.ofEntries(
                Map.entry("present", true),
                Map.entry("qualificationLevel", qualification.getQualificationLevel()),
                Map.entry("indexNumber", qualification.getIndexNumber()),
                Map.entry("examinationYear", qualification.getExaminationYear()),
                Map.entry("passedSubjectCount",
                        qualification.getPassedSubjectCount() == null ? "" : qualification.getPassedSubjectCount()),
                Map.entry("principalPassCount",
                        qualification.getPrincipalPassCount() == null ? "" : qualification.getPrincipalPassCount()),
                Map.entry("subjectResults",
                        qualification.getSubjectResults() == null ? "" : qualification.getSubjectResults()),
                Map.entry("evidenceDocumentId",
                        qualification.getEvidenceDocumentId() == null ? "" : qualification.getEvidenceDocumentId()),
                Map.entry("evidenceStatus", qualification.getEvidenceStatus()),
                Map.entry("recommendedRoute", qualification.getRecommendedRoute()),
                Map.entry("eligible", qualification.getEligible()),
                Map.entry("policyVersion", qualification.getPolicyVersion()),
                Map.entry("ruleOutcome",
                        qualification.getRuleOutcome() == null ? "" : qualification.getRuleOutcome()),
                Map.entry("reviewStatus", qualification.getReviewStatus()),
                Map.entry("reviewedBy",
                        qualification.getReviewedBy() == null ? "" : qualification.getReviewedBy()),
                Map.entry("reviewedAt",
                        qualification.getReviewedAt() == null ? "" : qualification.getReviewedAt()),
                Map.entry("reviewNote",
                        qualification.getReviewNote() == null ? "" : qualification.getReviewNote())
        ));
    }

    @PatchMapping("/applications/{id}/qualification")
    public ResponseEntity<Map<String, Object>> reviewQualification(
            @PathVariable Long id,
            @Valid @RequestBody AdmissionQualificationReviewRequest request) {
        String actorUsername = SecurityContextHolder.getContext().getAuthentication().getName();
        com.sis.entity.AdmissionQualification qualification =
                admissionQualifications.review(id, request, actorUsername);
        return ResponseEntity.ok(Map.of(
                "reviewStatus", qualification.getReviewStatus(),
                "recommendedRoute", qualification.getRecommendedRoute(),
                "eligible", qualification.getEligible(),
                "evidenceStatus", qualification.getEvidenceStatus(),
                "reviewedBy", qualification.getReviewedBy(),
                "reviewedAt", qualification.getReviewedAt(),
                "reviewNote", qualification.getReviewNote() == null ? "" : qualification.getReviewNote()
        ));
    }

    @GetMapping("/applications/{id}/documents/{documentId}/download")
    public ResponseEntity<Resource> downloadApplicationDocument(
            @PathVariable Long id, @PathVariable Long documentId) throws java.io.IOException {
        AdmissionDocumentService.AdmissionDocumentDownload document =
                admissionDocuments.download(id, documentId);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment()
                                .filename(document.name(), StandardCharsets.UTF_8).build().toString())
                .body(new ByteArrayResource(document.content()));
    }

    @GetMapping("/applications")
    public List<Map<String, Object>> applications(@RequestParam(required = false) AdmissionApplicationStatus status) {
        Set<Long> enrolledApplications = admissionService.enrolledApplicationIds();
        return admissionService.list(status).stream()
                .map(application -> toResponse(application, enrolledApplications.contains(application.getId())))
                .toList();
    }

    @PatchMapping("/applications/{id}/decision")
    public ResponseEntity<Map<String, Object>> decide(@PathVariable Long id,
                                                       @Valid @RequestBody AdmissionDecisionRequest request) {
        String actorUsername = SecurityContextHolder.getContext().getAuthentication().getName();
        return ResponseEntity.ok(toResponse(admissionService.decide(id, request, actorUsername)));
    }

    @PostMapping("/applications/{id}/enroll")
    public ResponseEntity<Map<String, Object>> enroll(@PathVariable Long id,
                                                       @Valid @RequestBody EnrollAdmissionRequest request) {
        String changedBy = SecurityContextHolder.getContext().getAuthentication().getName();
        com.sis.service.AdmissionEnrollmentResult result = admissionService.enroll(id, request, changedBy);
        return enrollmentResponse(result);
    }

    @PostMapping("/applications/{id}/enroll-new")
    public ResponseEntity<AdmissionEnrollmentCredentialsResponse> createStudentAndEnroll(@PathVariable Long id,
            @Valid @RequestBody CreateAdmittedStudentRequest request) {
        String changedBy = SecurityContextHolder.getContext().getAuthentication().getName();
        AdmissionEnrollmentCredentialsResponse result =
                admissionService.createStudentAndEnroll(id, request, changedBy);
        if (result.isExistingApplicantAccount()) {
            emailService.sendApplicantEnrollmentConfirmation(
                    request.getEmail(), request.getFullName(), result.getUserIdentifier());
            result.recordEmailDelivery(true,
                    "Your existing applicant account is now a student account. Sign in with your existing password.");
        } else if (!emailService.isDeliveryConfigured()) {
            result.recordEmailDelivery(false, "Email is not configured; share the temporary password privately.");
        } else {
            try {
                String accountEmail = request.getEmail().trim().toLowerCase(Locale.ROOT);
                emailService.sendAdmissionCredentialsEmail(accountEmail, request.getFullName(),
                        result.getUsername(), result.getTemporaryPassword());
                result.recordEmailDelivery(true, "One-time sign-in details sent to the applicant's email.");
            } catch (IllegalStateException ex) {
                logger.warning("Admission sign-in email could not be delivered; using private admin handoff.");
                result.recordEmailDelivery(false,
                        "Email delivery failed; share the temporary password privately.");
            }
        }
        return ResponseEntity.status(201)
                .cacheControl(CacheControl.noStore())
                .body(result);
    }

    private ResponseEntity<Map<String, Object>> enrollmentResponse(
            com.sis.service.AdmissionEnrollmentResult result) {
        com.sis.entity.StudentProgram enrollment = result.enrollment();
        return ResponseEntity.status(201).body(Map.of(
                "id", enrollment.getId(),
                "studentId", enrollment.getStudent().getId(),
                "programId", enrollment.getProgram().getId(),
                "academicYearId", enrollment.getAcademicYear().getId(),
                "status", enrollment.getStatus(),
                "currentSemester", enrollment.getCurrentSemester(),
                "automaticAssignments", result.automaticAssignments()
        ));
    }

    @GetMapping("/applications/{id}/enrollment-candidates")
    public List<Map<String, Object>> enrollmentCandidates(@PathVariable Long id) {
        return admissionService.enrollmentCandidates(id);
    }

    private Map<String, Object> toResponse(com.sis.entity.AdmissionApplication application) {
        return toResponse(application, admissionService.isEnrolled(application));
    }

    private Map<String, Object> toResponse(com.sis.entity.AdmissionApplication application, boolean enrolled) {
        com.sis.entity.AdmissionQualification qualification =
                admissionQualifications == null ? null : admissionQualifications.find(application.getId());
        java.util.Map<String, Object> response = new java.util.LinkedHashMap<>();
        response.putAll(Map.ofEntries(
                Map.entry("id", application.getId()),
                Map.entry("applicationNumber", application.getApplicationNumber()),
                Map.entry("applicantName", application.getApplicantName()),
                Map.entry("email", application.getEmail()),
                Map.entry("phone", application.getPhone() == null ? "" : application.getPhone()),
                Map.entry("programId", application.getProgram().getId()),
                Map.entry("programName", application.getProgram().getName()),
                Map.entry("academicYearId", application.getAcademicYear().getId()),
                Map.entry("academicYearName", application.getAcademicYear().getName()),
                Map.entry("status", application.getStatus()),
                Map.entry("enrolled", enrolled),
                Map.entry("reviewerNotes", application.getReviewerNotes() == null ? "" : application.getReviewerNotes()),
                Map.entry("submittedAt", application.getSubmittedAt()),
                Map.entry("decidedAt", application.getDecidedAt() == null ? "" : application.getDecidedAt())
        ));
        if (qualification != null) {
            response.put("qualificationLevel", qualification.getQualificationLevel());
            response.put("recommendedRoute", qualification.getRecommendedRoute());
            response.put("qualificationReviewStatus", qualification.getReviewStatus());
            response.put("qualificationEligible", qualification.getEligible());
        } else {
            response.put("qualificationLevel", "");
            response.put("recommendedRoute", "");
            response.put("qualificationReviewStatus", "");
            response.put("qualificationEligible", false);
        }
        return response;
    }
}