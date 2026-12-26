package com.sis.controller;

import com.sis.dto.AdmissionApplicationRequest;
import com.sis.dto.AdmissionStatusRequest;
import com.sis.dto.AdmissionDocumentRequirementDto;
import com.sis.entity.AdmissionApplication;
import com.sis.repository.AcademicYearRepository;
import com.sis.repository.ProgramRepository;
import com.sis.repository.UserRepository;
import com.sis.service.AdmissionDocumentService;
import com.sis.service.AdmissionService;
import com.sis.service.AccountActivationService;
import com.sis.service.AccountActivationService;
import com.sis.service.EmailService;
import com.sis.service.PublicAdmissionSubmissionService;
import com.sis.service.TurnstileVerificationService;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartHttpServletRequest;
import org.springframework.security.core.context.SecurityContextHolder;
import com.sis.entity.User;
import org.springframework.beans.factory.annotation.Autowired;

import jakarta.validation.Valid;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.logging.Logger;

@RestController
@RequestMapping("/api/public/admissions")
public class PublicAdmissionsController {
    private static final Logger logger = Logger.getLogger(PublicAdmissionsController.class.getName());

    private final AdmissionService admissionService;
    private final AccountActivationService accountActivation;
    private final ProgramRepository programRepository;
    private final AcademicYearRepository academicYearRepository;
    private final EmailService emailService;
    private final AdmissionDocumentService admissionDocuments;
    private final PublicAdmissionSubmissionService submissions;
    private final TurnstileVerificationService turnstile;
    private final UserRepository userRepository;
    private final com.sis.service.AdmissionQualificationService qualifications;

    public PublicAdmissionsController(AdmissionService admissionService,
                                      AccountActivationService accountActivation,
                                      ProgramRepository programRepository,
                                      AcademicYearRepository academicYearRepository,
                                      EmailService emailService,
                                      AdmissionDocumentService admissionDocuments,
                                      PublicAdmissionSubmissionService submissions,
                                      TurnstileVerificationService turnstile,
                                      UserRepository userRepository) {
        this(admissionService, accountActivation, programRepository, academicYearRepository,
                emailService, admissionDocuments, submissions, turnstile, userRepository, null);
    }

    @Autowired
    public PublicAdmissionsController(AdmissionService admissionService,
                                      AccountActivationService accountActivation,
                                      ProgramRepository programRepository,
                                      AcademicYearRepository academicYearRepository, EmailService emailService,
                                      AdmissionDocumentService admissionDocuments,
                                      PublicAdmissionSubmissionService submissions,
                                      TurnstileVerificationService turnstile,
                                      UserRepository userRepository,
                                      com.sis.service.AdmissionQualificationService qualifications) {
        this.admissionService = admissionService;
        this.accountActivation = accountActivation;
        this.programRepository = programRepository;
        this.academicYearRepository = academicYearRepository;
        this.emailService = emailService;
        this.admissionDocuments = admissionDocuments;
        this.submissions = submissions;
        this.turnstile = turnstile;
        this.userRepository = userRepository;
        this.qualifications = qualifications;
    }

    @GetMapping("/security-config")
    public Map<String, Object> securityConfig() {
        String siteKey = turnstile.getSiteKey();
        return Map.of("turnstileEnabled", turnstile.isEnabled(), "turnstileSiteKey", siteKey == null ? "" : siteKey);
    }

    @GetMapping("/programs")
    public List<Map<String, Object>> programs() {
        return programRepository.findActiveProgramsInActiveDirectoryOrderByName().stream()
                .map(program -> {
                    Map<String, Object> result = new LinkedHashMap<>();
                    result.put("id", program.getId());
                    result.put("code", program.getCode());
                    result.put("name", program.getName());
                    result.put("awardTitle", program.getAwardTitle());
                    result.put("awardType", program.getAwardType() == null ? "" : program.getAwardType().name());
                    result.put("durationYears", program.getDurationYears());
                    return result;
                })
                .toList();
    }

    @GetMapping("/academic-year")
    public Map<String, Object> currentAcademicYear() {
        return academicYearRepository.findFirstByActiveTrueOrderByStartDateDesc()
                .map(year -> {
                    Map<String, Object> result = new LinkedHashMap<>();
                    result.put("id", year.getId());
                    result.put("code", year.getCode());
                    result.put("name", year.getName());
                    return result;
                })
                .orElseGet(LinkedHashMap::new);
    }

    @GetMapping("/document-requirements")
    public List<AdmissionDocumentRequirementDto> documentRequirements() {
        return admissionDocuments.listRequirements(false);
    }

    @PostMapping("/applications")
    public ResponseEntity<Map<String, Object>> submit(@Valid @RequestBody AdmissionApplicationRequest request) {
        turnstile.verify(request.getTurnstileToken(), "admission_submit");
        if (request.getQualificationLevel() != null
                && !request.getQualificationLevel().trim().isEmpty()) {
            throw new IllegalStateException(
                    "UNEB qualification applications must use the multipart application form so the relevant evidence document is uploaded.");
        }
        if (admissionDocuments.hasActiveRequiredDocuments()) {
            throw new IllegalStateException(
                    "Upload the required admission documents using the application form.");
        }
        AdmissionApplication application = admissionService.submit(request, authenticatedUser());
        return applicationResponse(application);
    }

    @PostMapping(value = "/applications", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> submitWithDocuments(
            @Valid @ModelAttribute AdmissionApplicationRequest request,
            MultipartHttpServletRequest multipartRequest) {
        turnstile.verify(request.getTurnstileToken(), "admission_submit");
        AdmissionApplication application = submissions.submit(
                request, multipartRequest.getFileMap(), authenticatedUser());
        return applicationResponse(application);
    }

    private User authenticatedUser() {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            return null;
        }
        return userRepository.findByUsernameIgnoreCase(authentication.getName())
                .orElseThrow(() -> new IllegalStateException("Authenticated account could not be resolved"));
    }

    private ResponseEntity<Map<String, Object>> applicationResponse(AdmissionApplication application) {
        boolean emailSent = false;
        String emailMessage;
        if (application.getApplicantUser() != null
                && !application.getApplicantUser().isEmailVerified()) {
            try {
                accountActivation.sendActivation(application.getApplicantUser(), "applicant");
                emailSent = true;
                emailMessage = "A one-time account activation link has been sent to your email.";
            } catch (IllegalStateException ex) {
                logger.warning("Applicant account activation email could not be delivered.");
                emailMessage = "Your application was saved, but the account activation email could not be sent. Contact Admissions.";
            }
        } else if (!emailService.isDeliveryConfigured()) {
            emailMessage = "Application saved. Email confirmation could not be sent because email delivery is not configured.";
        } else {
            try {
                emailService.sendApplicationReceivedEmail(
                        application.getEmail(),
                        application.getApplicantName(),
                        application.getApplicationNumber(),
                        application.getProgram().getName(),
                        application.getAcademicYear().getName());
                emailSent = true;
                emailMessage = "Application saved. A confirmation email has been sent; check your inbox and spam folder.";
            } catch (IllegalStateException ex) {
                logger.warning("Admission receipt email could not be delivered; application remains saved.");
                emailMessage = "Application saved, but the confirmation email could not be sent. Keep your application number shown on this page.";
            }
        }
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("applicationNumber", application.getApplicationNumber());
        response.put("userIdentifier", application.getApplicantUser() == null
                ? "" : application.getApplicantUser().getUserIdentifier());
        response.put("accountActivationRequired", application.getApplicantUser() != null
                && !application.getApplicantUser().isEmailVerified());
        response.put("status", application.getStatus());
        response.put("message", "Application submitted successfully");
        response.put("emailSent", emailSent);
        response.put("emailMessage", emailMessage);
        com.sis.entity.AdmissionQualification qualification =
                qualifications == null ? null : qualifications.find(application.getId());
        if (qualification != null) {
            response.put("qualificationRoute", qualification.getRecommendedRoute());
            response.put("qualificationReviewStatus", qualification.getReviewStatus());
            response.put("qualificationEvidenceStatus", qualification.getEvidenceStatus());
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/applications/status")
    public Map<String, Object> status(@Valid @RequestBody AdmissionStatusRequest request) {
        turnstile.verify(request.getTurnstileToken(), "application_status");
        AdmissionApplication application = admissionService.findStatus(request);
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("applicationNumber", application.getApplicationNumber());
        response.put("program", application.getProgram().getName());
        response.put("academicYear", application.getAcademicYear().getName());
        response.put("status", application.getStatus());
        com.sis.entity.AdmissionQualification qualification =
                qualifications == null ? null : qualifications.find(application.getId());
        if (qualification != null) {
            response.put("qualificationRoute", qualification.getRecommendedRoute());
            response.put("qualificationReviewStatus", qualification.getReviewStatus());
        }
        return response;
    }
}