package com.sis.controller;

import com.sis.entity.AdmissionApplication;
import com.sis.repository.AdmissionApplicationRepository;
import java.util.List;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.sis.repository.UserRepository;

@RestController
@RequestMapping("/api/my")
@PreAuthorize("isAuthenticated()")
public class ApplicantController {

    private final AdmissionApplicationRepository applications;
    private final UserRepository users;

    public ApplicantController(AdmissionApplicationRepository applications, UserRepository users) {
        this.applications = applications;
        this.users = users;
    }

    @GetMapping("/applications")
    public List<Map<String, Object>> myApplications() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        Long userId = users.findByUsernameIgnoreCase(username)
                .orElseThrow(() -> new IllegalStateException("Authenticated applicant account was not found"))
                .getId();
        return applications.findByApplicantUserIdOrderBySubmittedAtDesc(userId).stream()
                .map(this::toResponse)
                .toList();
    }

    @GetMapping("/account")
    public Map<String, String> me() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        var user = users.findByUsernameIgnoreCase(username)
                .orElseThrow(() -> new IllegalStateException("Authenticated applicant account was not found"));
        return Map.of("userIdentifier", user.getUserIdentifier(), "username", user.getUsername());
    }

    private Map<String, Object> toResponse(AdmissionApplication application) {
        return Map.of(
                "applicationNumber", application.getApplicationNumber(),
                "program", application.getProgram().getName(),
                "academicYear", application.getAcademicYear().getName(),
                "status", application.getStatus(),
                "submittedAt", application.getSubmittedAt());
    }
}
