package com.sis.controller;

import com.sis.dto.GuardianLinkDecisionRequest;
import com.sis.dto.GuardianProvisionRequest;
import com.sis.entity.GuardianLinkStatus;
import com.sis.entity.GuardianProfile;
import com.sis.entity.GuardianStudentLink;
import com.sis.entity.Role;
import com.sis.entity.User;
import com.sis.repository.GuardianProfileRepository;
import com.sis.repository.GuardianStudentLinkRepository;
import com.sis.repository.StudentRepository;
import com.sis.repository.UserRepository;
import com.sis.repository.UserRoleAssignmentRepository;
import com.sis.service.AccountActivationService;
import com.sis.service.HumanIdentifierService;
import com.sis.service.RoleAssignmentIdentifierService;
import com.sis.entity.UserRoleAssignment;
import jakarta.validation.Valid;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.transaction.annotation.Transactional;

@RestController
@RequestMapping("/api/admin/guardians")
@PreAuthorize("hasAnyAuthority('ADMIN', 'ACADEMIC_REGISTRAR')")
public class GuardianAdminController {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;
    private final StudentRepository students;
    private final GuardianProfileRepository guardians;
    private final GuardianStudentLinkRepository links;
    private final UserRoleAssignmentRepository assignments;
    private final PasswordEncoder passwordEncoder;
    private final HumanIdentifierService identifiers;
    private final RoleAssignmentIdentifierService assignmentIdentifiers;
    private final AccountActivationService accountActivation;

    public GuardianAdminController(UserRepository users, StudentRepository students,
                                   GuardianProfileRepository guardians,
                                   GuardianStudentLinkRepository links,
                                   UserRoleAssignmentRepository assignments,
                                   PasswordEncoder passwordEncoder,
                                   HumanIdentifierService identifiers,
                                   RoleAssignmentIdentifierService assignmentIdentifiers,
                                   AccountActivationService accountActivation) {
        this.users = users;
        this.students = students;
        this.guardians = guardians;
        this.links = links;
        this.assignments = assignments;
        this.passwordEncoder = passwordEncoder;
        this.identifiers = identifiers;
        this.assignmentIdentifiers = assignmentIdentifiers;
        this.accountActivation = accountActivation;
    }

    @PostMapping
    @Transactional
    @PreAuthorize("hasAuthority('ADMIN') or hasAuthority('ACADEMIC_REGISTRAR')")
    public ResponseEntity<Map<String, Object>> provision(@Valid @RequestBody GuardianProvisionRequest request) {
        String email = request.email().trim().toLowerCase(java.util.Locale.ROOT);
        if (users.findByEmailIgnoreCase(email).isPresent()) {
            throw new IllegalArgumentException("Email is already associated with another account");
        }
        var student = students.findById(request.studentId())
                .orElseThrow(() -> new IllegalArgumentException("Student not found"));
        byte[] random = new byte[48];
        RANDOM.nextBytes(random);
        String username = "guardian-" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
        User user = new User(username, passwordEncoder.encode(
                Base64.getUrlEncoder().withoutPadding().encodeToString(random)), Role.GUARDIAN);
        user.setUserIdentifier(identifiers.nextUserIdentifier(identifiers.currentYear()));
        user.setEmail(email);
        user.setEmailVerified(false);
        user.setIsActive(false);
        user.setPasswordChangeRequired(true);
        user = users.save(user);
        GuardianProfile profile = guardians.save(new GuardianProfile(
                user, request.fullName().trim(), request.phone()));
        UserRoleAssignment assignment = new UserRoleAssignment(user, Role.GUARDIAN, "GLOBAL", 0L, null);
        assignmentIdentifiers.assign(assignment);
        assignments.save(assignment);
        links.save(new GuardianStudentLink(profile, student, request.relationshipType().trim()));
        accountActivation.sendActivation(user, "guardian");
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "userIdentifier", user.getUserIdentifier(),
                "username", username,
                "guardianProfileId", profile.getId(),
                "relationshipStatus", GuardianLinkStatus.PENDING,
                "activationEmailSent", true));
    }

    @PatchMapping("/links/{id}")
    @Transactional
    public ResponseEntity<Map<String, Object>> decide(
            @PathVariable Long id, @Valid @RequestBody GuardianLinkDecisionRequest request) {
        GuardianStudentLink link = links.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Guardian relationship not found"));
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        User reviewer = users.findByUsernameIgnoreCase(username)
                .orElseThrow(() -> new IllegalStateException("Authenticated reviewer account was not found"));
        link.review(request.status(), reviewer, request.note());
        links.save(link);
        return ResponseEntity.ok(Map.of(
                "id", link.getId(),
                "status", link.getStatus(),
                "reviewedAt", link.getReviewedAt() == null ? LocalDateTime.now() : link.getReviewedAt()));
    }
}
