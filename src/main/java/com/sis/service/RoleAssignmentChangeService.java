package com.sis.service;

import com.sis.dto.CreateRoleAssignmentChangeRequest;
import com.sis.dto.ProvisionOperationalAccountRequest;
import com.sis.dto.RoleAssignmentChangeDto;
import com.sis.dto.RoleAssignmentDto;
import com.sis.entity.*;
import com.sis.repository.*;
import com.sis.security.RoleSeparationPolicy;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
@Transactional
public class RoleAssignmentChangeService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final Set<Role> OPERATIONAL_ROLES = EnumSet.of(
            Role.ACADEMIC_REGISTRAR, Role.BURSAR, Role.HOD,
            Role.ADMISSIONS_OFFICER, Role.EXAMINATION_OFFICER, Role.SECURITY_ADMIN);

    private final UserRepository users;
    private final UserRoleAssignmentRepository assignments;
    private final RoleAssignmentChangeRepository changes;
    private final DepartmentRepository departments;
    private final AuditLogRepository auditLogs;
    private final RefreshTokenService refreshTokens;
    private final EmailVerificationTokenRepository emailVerificationTokens;
    private final PasswordEncoder passwordEncoder;
    private final ApplicationEventPublisher eventPublisher;
    private final HumanIdentifierService humanIdentifiers;
    private final RoleAssignmentIdentifierService assignmentIdentifiers;

    public RoleAssignmentChangeService(UserRepository users, UserRoleAssignmentRepository assignments,
                                       RoleAssignmentChangeRepository changes, DepartmentRepository departments,
                                       AuditLogRepository auditLogs, RefreshTokenService refreshTokens,
                                       EmailVerificationTokenRepository emailVerificationTokens,
                                       PasswordEncoder passwordEncoder, ApplicationEventPublisher eventPublisher,
                                       HumanIdentifierService humanIdentifiers,
                                       RoleAssignmentIdentifierService assignmentIdentifiers) {
        this.users = users;
        this.assignments = assignments;
        this.changes = changes;
        this.departments = departments;
        this.auditLogs = auditLogs;
        this.refreshTokens = refreshTokens;
        this.emailVerificationTokens = emailVerificationTokens;
        this.passwordEncoder = passwordEncoder;
        this.eventPublisher = eventPublisher;
        this.humanIdentifiers = humanIdentifiers;
        this.assignmentIdentifiers = assignmentIdentifiers;
    }

    public RoleAssignmentChangeDto proposeGrant(CreateRoleAssignmentChangeRequest request, String actorUsername) {
        User actor = requireActor(actorUsername);
        User target = users.findByIdForUpdate(request.userId())
                .orElseThrow(() -> new IllegalArgumentException("Target user not found"));
        ensureDifferentActor(actor, target);
        ensureAdminRoleSeparation(target, request.role());
        String scopeType = normalizeScopeType(request.scopeType());
        validateScope(request.role(), scopeType, request.scopeId());
        if (assignments.findByUserIdAndRoleAndScopeTypeAndScopeIdAndActiveTrue(
                target.getId(), request.role(), scopeType, request.scopeId()).isPresent()) {
            throw new IllegalStateException("The user already has this active role assignment");
        }
        if (changes.existsByTargetUserIdAndRoleAndScopeTypeAndScopeIdAndStatus(
                target.getId(), request.role(), scopeType, request.scopeId(),
                RoleAssignmentChangeStatus.PENDING)) {
            throw new IllegalStateException("A matching role assignment request is already pending");
        }

        RoleAssignmentChange change = changes.save(new RoleAssignmentChange(
                target, null, RoleAssignmentChangeAction.GRANT, request.role(),
                scopeType, request.scopeId(), request.reason().trim(), actor));
        recordAudit(actor, "ROLE_ASSIGNMENT_PROPOSED",
                "changeId=" + change.getId() + "; targetUserId=" + target.getId()
                        + "; role=" + request.role().name() + "; scope=" + scopeType
                        + ":" + request.scopeId() + "; reason=" + request.reason().trim());
        return RoleAssignmentChangeDto.from(change);
    }

    public RoleAssignmentChangeDto provisionOperationalAccount(
            ProvisionOperationalAccountRequest request, String actorUsername) {
        User actor = requireActor(actorUsername);
        if (actor.getRole() != Role.ADMIN) {
            throw new IllegalArgumentException("Only a System Administrator can provision operational accounts");
        }
        if (!OPERATIONAL_ROLES.contains(request.role())) {
            throw new IllegalArgumentException("Select one of the approved operational roles");
        }

        String username = request.username().trim().toLowerCase(Locale.ROOT);
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (users.findByUsernameIgnoreCase(username).isPresent()) {
            throw new IllegalArgumentException("Username already exists: " + username);
        }
        if (users.findByEmailIgnoreCase(email).isPresent()) {
            throw new IllegalArgumentException("Email is already associated with another user");
        }
        emailVerificationTokens.findByEmailIgnoreCase(email)
                .filter(token -> !Boolean.TRUE.equals(token.getVerified()))
                .ifPresent(token -> {
                    throw new IllegalArgumentException("Email is already pending verification for another user");
                });

        String scopeType = request.role() == Role.HOD ? "DEPARTMENT"
                : request.role() == Role.ADMISSIONS_OFFICER ? "ADMISSIONS" : "GLOBAL";
        Long scopeId = request.role() == Role.HOD ? request.departmentId() : 0L;
        validateScope(request.role(), scopeType, scopeId);

        User target = new User(username, passwordEncoder.encode(randomInitialPassword()), request.role());
        target.setUserIdentifier(humanIdentifiers.nextUserIdentifier(humanIdentifiers.currentYear()));
        target.setEmail(email);
        target.setEmailVerified(false);
        target.setIsActive(false);
        target.setPasswordChangeRequired(true);
        target = users.save(target);

        eventPublisher.publishEvent(new UserEmailVerificationRequestedEvent(target.getId(), email));
        RoleAssignmentChange change = changes.save(new RoleAssignmentChange(
                target, null, RoleAssignmentChangeAction.PROVISION, request.role(),
                scopeType, scopeId, request.reason().trim(), actor));
        recordAudit(actor, "OPERATIONAL_ACCOUNT_PROVISIONED",
                "changeId=" + change.getId() + "; targetUserId=" + target.getId()
                        + "; role=" + request.role().name() + "; scope=" + scopeType + ":" + scopeId);
        return RoleAssignmentChangeDto.from(change);
    }

    public RoleAssignmentChangeDto proposeRevoke(Long assignmentId, String reason, String actorUsername) {
        User actor = requireActor(actorUsername);
        UserRoleAssignment assignment = assignments.findByIdForUpdate(assignmentId)
                .orElseThrow(() -> new IllegalArgumentException("Role assignment not found"));
        if (!assignment.isActive()) {
            throw new IllegalStateException("Role assignment is already inactive");
        }
        User target = assignment.getUser();
        ensureDifferentActor(actor, target);
        if (changes.existsByAssignmentIdAndStatus(assignmentId, RoleAssignmentChangeStatus.PENDING)) {
            throw new IllegalStateException("A revocation request for this assignment is already pending");
        }
        RoleAssignmentChange change = changes.save(new RoleAssignmentChange(
                target, assignment, RoleAssignmentChangeAction.REVOKE, assignment.getRole(),
                assignment.getScopeType(), assignment.getScopeId(), reason.trim(), actor));
        recordAudit(actor, "ROLE_ASSIGNMENT_REVOCATION_PROPOSED",
                "changeId=" + change.getId() + "; assignmentId=" + assignmentId
                        + "; targetUserId=" + target.getId() + "; reason=" + reason.trim());
        return RoleAssignmentChangeDto.from(change);
    }

    @Transactional(readOnly = true)
    public List<RoleAssignmentChangeDto> pendingChanges() {
        return changes.findByStatusOrderByProposedAtAscIdAsc(RoleAssignmentChangeStatus.PENDING).stream()
                .map(RoleAssignmentChangeDto::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<RoleAssignmentDto> assignmentsForUser(Long userId) {
        if (!users.existsById(userId)) {
            throw new IllegalArgumentException("Target user not found");
        }
        return assignments.findByUserIdAndActiveTrueOrderByRoleAscScopeTypeAscScopeIdAsc(userId).stream()
                .map(RoleAssignmentDto::from)
                .toList();
    }

    public RoleAssignmentChangeDto approve(Long changeId, String actorUsername) {
        RoleAssignmentChange change = changes.findByIdForUpdate(changeId)
                .orElseThrow(() -> new IllegalArgumentException("Role assignment request not found"));
        User actor = requireActor(actorUsername);
        requirePendingAndIndependent(change, actor);
        LocalDateTime now = LocalDateTime.now();

        if (change.getAction() != RoleAssignmentChangeAction.REVOKE) {
            User target = users.findByIdForUpdate(change.getTargetUser().getId())
                    .orElseThrow(() -> new IllegalArgumentException("Target user not found"));
            boolean provisioning = change.getAction() == RoleAssignmentChangeAction.PROVISION;
            if (provisioning && (Boolean.TRUE.equals(target.getIsActive())
                    || target.getRole() != change.getRole())) {
                throw new IllegalStateException("The pending operational account is not eligible for activation");
            }
            if (provisioning && !target.isEmailVerified()) {
                throw new IllegalStateException("Verify the account email before approving activation");
            }
            if (!provisioning && !Boolean.TRUE.equals(target.getIsActive())) {
                throw new IllegalStateException("Cannot grant a role to a disabled user");
            }
            ensureAdminRoleSeparation(target, change.getRole());
            validateScope(change.getRole(), change.getScopeType(), change.getScopeId());
            if (assignments.findByUserIdAndRoleAndScopeTypeAndScopeIdAndActiveTrue(
                    target.getId(), change.getRole(), change.getScopeType(), change.getScopeId()).isPresent()) {
                throw new IllegalStateException("The user already has this active role assignment");
            }
            UserRoleAssignment assignment = new UserRoleAssignment(target, change.getRole(),
                    change.getScopeType(), change.getScopeId(), actor);
            assignmentIdentifiers.assign(assignment);
            assignments.save(assignment);
            if (provisioning) {
                target.setIsActive(true);
                users.save(target);
                eventPublisher.publishEvent(new OperationalAccountApprovedEvent(target.getId(), target.getEmail()));
            }
        } else {
            UserRoleAssignment assignment = assignments.findByIdForUpdate(change.getAssignment().getId())
                    .orElseThrow(() -> new IllegalArgumentException("Role assignment not found"));
            if (!assignment.isActive()) {
                throw new IllegalStateException("Role assignment is already inactive");
            }
            assignment.revoke(now);
            assignments.save(assignment);
            refreshTokens.revokeAllSessions(change.getTargetUser().getId());
        }

        change.resolve(RoleAssignmentChangeStatus.APPROVED, actor, null, now);
        recordAudit(actor, "ROLE_ASSIGNMENT_CHANGE_APPROVED",
                "changeId=" + change.getId() + "; action=" + change.getAction()
                        + "; targetUserId=" + change.getTargetUser().getId()
                        + "; role=" + change.getRole() + "; reason=" + change.getReason());
        return RoleAssignmentChangeDto.from(change);
    }

    public RoleAssignmentChangeDto reject(Long changeId, String reason, String actorUsername) {
        RoleAssignmentChange change = changes.findByIdForUpdate(changeId)
                .orElseThrow(() -> new IllegalArgumentException("Role assignment request not found"));
        User actor = requireActor(actorUsername);
        requirePendingAndIndependent(change, actor);
        LocalDateTime now = LocalDateTime.now();
        change.resolve(RoleAssignmentChangeStatus.REJECTED, actor, reason.trim(), now);
        recordAudit(actor, "ROLE_ASSIGNMENT_CHANGE_REJECTED",
                "changeId=" + change.getId() + "; targetUserId=" + change.getTargetUser().getId()
                        + "; reviewNote=" + reason.trim());
        return RoleAssignmentChangeDto.from(change);
    }

    private User requireActor(String username) {
        return users.findByUsernameNormalized(username)
                .orElseThrow(() -> new IllegalStateException("Authenticated user not found"));
    }

    private void ensureDifferentActor(User actor, User target) {
        if (actor.getId().equals(target.getId())) {
            throw new IllegalArgumentException("Users cannot propose changes to their own role assignments");
        }
    }

    private void ensureAdminRoleSeparation(User target, Role requestedRole) {
        List<Role> roles = assignments.findByUserIdAndActiveTrueOrderByRoleAscScopeTypeAscScopeIdAsc(
                        target.getId()).stream()
                .map(UserRoleAssignment::getRole)
                .collect(java.util.stream.Collectors.toCollection(java.util.ArrayList::new));
        roles.add(requestedRole);
        if (RoleSeparationPolicy.conflictsWithAdmin(target.getRole(), roles)) {
            throw new IllegalArgumentException(
                    "System Admin and Security Admin assignments cannot be combined with other roles");
        }
    }

    private void requirePendingAndIndependent(RoleAssignmentChange change, User actor) {
        if (change.getStatus() != RoleAssignmentChangeStatus.PENDING) {
            throw new IllegalStateException("Only pending role assignment requests can be resolved");
        }
        if (actor.getId().equals(change.getProposedBy().getId())) {
            throw new IllegalArgumentException("A different administrator must review this request");
        }
    }

    private String normalizeScopeType(String scopeType) {
        return scopeType.trim().toUpperCase(Locale.ROOT);
    }

    private String randomInitialPassword() {
        byte[] random = new byte[48];
        SECURE_RANDOM.nextBytes(random);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(random);
    }

    private void validateScope(Role role, String scopeType, Long scopeId) {
        if (role == Role.HOD) {
            if (!"DEPARTMENT".equals(scopeType) || scopeId == null || scopeId <= 0) {
                throw new IllegalArgumentException("HOD assignments require a department scope");
            }
            Department department = departments.findById(scopeId)
                    .orElseThrow(() -> new IllegalArgumentException("Department scope not found"));
            if (!Boolean.TRUE.equals(department.getActive())) {
                throw new IllegalArgumentException("Cannot assign HOD to an inactive department");
            }
            return;
        }
        if (role == Role.ADMISSIONS_OFFICER) {
            if (!"ADMISSIONS".equals(scopeType) || !Long.valueOf(0L).equals(scopeId)) {
                throw new IllegalArgumentException("Admissions Officer assignments require ADMISSIONS scope");
            }
            return;
        }
        if (!"GLOBAL".equals(scopeType) || !Long.valueOf(0L).equals(scopeId)) {
            throw new IllegalArgumentException("This role requires GLOBAL scope");
        }
    }

    private void recordAudit(User actor, String action, String details) {
        auditLogs.save(new AuditLog(actor.getId(), action, details));
    }
}
