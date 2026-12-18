package com.sis.service;

import com.sis.dto.CreateRoleAssignmentChangeRequest;
import com.sis.dto.ProvisionOperationalAccountRequest;
import com.sis.dto.RoleAssignmentChangeDto;
import com.sis.entity.Department;
import com.sis.entity.Role;
import com.sis.entity.User;
import com.sis.entity.UserRoleAssignment;
import com.sis.repository.DepartmentRepository;
import com.sis.repository.RoleAssignmentChangeRepository;
import com.sis.repository.UserRepository;
import com.sis.repository.UserRoleAssignmentRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@DataJpaTest(properties = "sis.sample-data.enabled=false")
@Import({RoleAssignmentChangeService.class, HumanIdentifierService.class,
        RoleAssignmentIdentifierService.class})
class RoleAssignmentChangeServiceTest {

    @Autowired
    private RoleAssignmentChangeService service;

    @Autowired
    private UserRepository users;

    @Autowired
    private UserRoleAssignmentRepository assignments;

    @Autowired
    private RoleAssignmentChangeRepository changes;

    @MockitoBean
    private RefreshTokenService refreshTokens;

    @MockitoBean
    private PasswordEncoder passwordEncoder;

    @MockitoBean
    private DepartmentRepository departments;

    @Test
    void operationalAccountRemainsDisabledUntilVerifiedAndIndependentlyApproved() {
        User proposer = createUser("provision-proposer", Role.ADMIN);
        User approver = createUser("provision-approver", Role.ADMIN);
        when(passwordEncoder.encode(anyString())).thenReturn("encoded-random-password");

        RoleAssignmentChangeDto request = service.provisionOperationalAccount(
                new ProvisionOperationalAccountRequest("new-bursar", "bursar@example.test",
                        Role.BURSAR, null, "Appointed to manage finance operations"),
                proposer.getUsername());

        User pendingAccount = users.findById(request.userId()).orElseThrow();
        assertThat(request.action()).isEqualTo("PROVISION");
        assertThat(request.email()).isEqualTo("bursar@example.test");
        assertThat(request.emailVerified()).isFalse();
        assertThat(pendingAccount.getIsActive()).isFalse();
        assertThat(pendingAccount.isPasswordChangeRequired()).isTrue();
        assertThat(assignments.findByUserIdAndRoleAndScopeTypeAndScopeIdAndActiveTrue(
                request.userId(), Role.BURSAR, "GLOBAL", 0L)).isEmpty();
        assertThat(assignments.findUsersWithoutActiveAssignments()).doesNotContain(pendingAccount);

        assertThatThrownBy(() -> service.approve(request.id(), approver.getUsername()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Verify the account email");
        assertThatThrownBy(() -> service.approve(request.id(), proposer.getUsername()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("different administrator");
        assertThat(pendingAccount.getIsActive()).isFalse();

        pendingAccount.setEmailVerified(true);
        users.saveAndFlush(pendingAccount);
        RoleAssignmentChangeDto approved = service.approve(request.id(), approver.getUsername());

        assertThat(approved.status()).isEqualTo("APPROVED");
        assertThat(users.findById(request.userId()).orElseThrow().getIsActive()).isTrue();
        assertThat(assignments.findByUserIdAndRoleAndScopeTypeAndScopeIdAndActiveTrue(
                request.userId(), Role.BURSAR, "GLOBAL", 0L)).isPresent();
    }

    @Test
    void operationalAccountProvisioningSupportsAllSixRolesWithExpectedScopes() {
        User proposer = createUser("all-roles-provisioner", Role.ADMIN);
        Department department = new Department();
        department.setId(5L);
        department.setActive(true);
        when(departments.findById(5L)).thenReturn(Optional.of(department));
        when(passwordEncoder.encode(anyString())).thenReturn("encoded-random-password");

        Map<Role, String> expectedScopes = Map.of(
                Role.ACADEMIC_REGISTRAR, "GLOBAL",
                Role.BURSAR, "GLOBAL",
                Role.HOD, "DEPARTMENT",
                Role.ADMISSIONS_OFFICER, "ADMISSIONS",
                Role.EXAMINATION_OFFICER, "GLOBAL",
                Role.SECURITY_ADMIN, "GLOBAL");

        for (Map.Entry<Role, String> roleScope : expectedScopes.entrySet()) {
            Role role = roleScope.getKey();
            Long departmentId = role == Role.HOD ? 5L : null;
            String username = "provision-" + role.name().toLowerCase();
            String email = username + "@example.test";

            RoleAssignmentChangeDto request = service.provisionOperationalAccount(
                    new ProvisionOperationalAccountRequest(username, email, role, departmentId,
                            "Appointment for " + role.name()),
                    proposer.getUsername());

            assertThat(request.role()).isEqualTo(role.name());
            assertThat(request.scopeType()).isEqualTo(roleScope.getValue());
            assertThat(request.scopeId()).isEqualTo(role == Role.HOD ? 5L : 0L);
            assertThat(request.emailVerified()).isFalse();
        }
    }

    @Test
    void operationalAccountProvisioningRejectsAdminRoleAndDuplicateIdentity() {
        User proposer = createUser("provision-validation-admin", Role.ADMIN);
        when(passwordEncoder.encode(anyString())).thenReturn("encoded-random-password");

        assertThatThrownBy(() -> service.provisionOperationalAccount(
                new ProvisionOperationalAccountRequest("should-not-exist", "new@example.test",
                        Role.ADMIN, null, "Invalid administrator provisioning"),
                proposer.getUsername()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("approved operational roles");

        createUser("existing-staff", Role.TEACHER);
        assertThatThrownBy(() -> service.provisionOperationalAccount(
                new ProvisionOperationalAccountRequest("EXISTING-STAFF", "another@example.test",
                        Role.HOD, 5L, "Duplicate username"),
                proposer.getUsername()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Username already exists");
    }

    @Test
    void grantRequiresIndependentApprovalAndCreatesScopedAssignment() {
        User proposer = createUser("role-proposer", Role.ADMIN);
        User approver = createUser("role-approver", Role.ADMIN);
        User target = createUser("role-target", Role.STUDENT);

        RoleAssignmentChangeDto request = service.proposeGrant(
                new CreateRoleAssignmentChangeRequest(
                        target.getId(), Role.BURSAR, "GLOBAL", 0L, "Finance duties"),
                proposer.getUsername());

        assertThat(request.status()).isEqualTo("PENDING");
        assertThatThrownBy(() -> service.approve(request.id(), proposer.getUsername()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("different administrator");
        assertThat(assignments.findByUserIdAndRoleAndScopeTypeAndScopeIdAndActiveTrue(
                target.getId(), Role.BURSAR, "GLOBAL", 0L)).isEmpty();

        RoleAssignmentChangeDto approved = service.approve(request.id(), approver.getUsername());

        assertThat(approved.status()).isEqualTo("APPROVED");
        assertThat(approved.approvedBy()).isEqualTo(approver.getUsername());
        assertThat(assignments.findByUserIdAndRoleAndScopeTypeAndScopeIdAndActiveTrue(
                target.getId(), Role.BURSAR, "GLOBAL", 0L)).isPresent();
    }

    @Test
    void grantRejectsInvalidScopeAndSelfAssignment() {
        User actor = createUser("role-self-actor", Role.ADMIN);

        assertThatThrownBy(() -> service.proposeGrant(
                new CreateRoleAssignmentChangeRequest(
                        actor.getId(), Role.BURSAR, "GLOBAL", 0L, "Self assignment"),
                actor.getUsername()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("own role assignments");

        User target = createUser("role-invalid-scope-target", Role.STUDENT);
        assertThatThrownBy(() -> service.proposeGrant(
                new CreateRoleAssignmentChangeRequest(
                        target.getId(), Role.HOD, "GLOBAL", 0L, "Invalid HOD scope"),
                actor.getUsername()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("department scope");
    }

    @Test
    void preventsSystemAdminAndAcademicOrFinanceDecisionRolesFromCoexisting() {
        User proposer = createUser("role-separation-proposer", Role.ADMIN);
        User adminTarget = createUser("role-separation-admin", Role.ADMIN);

        assertThatThrownBy(() -> service.proposeGrant(
                new CreateRoleAssignmentChangeRequest(
                        adminTarget.getId(), Role.BURSAR, "GLOBAL", 0L, "Finance duties"),
                proposer.getUsername()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("cannot be combined");

        User businessTarget = createUser("role-separation-business", Role.BURSAR);
        assertThatThrownBy(() -> service.proposeGrant(
                new CreateRoleAssignmentChangeRequest(
                        businessTarget.getId(), Role.ADMIN, "GLOBAL", 0L, "System administration"),
                proposer.getUsername()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("cannot be combined");

        User mixedTarget = createUser("role-separation-mixed", Role.STUDENT);
        assignments.saveAndFlush(new UserRoleAssignment(
                mixedTarget, Role.ADMIN, "GLOBAL", 0L, proposer));
        assertThatThrownBy(() -> service.proposeGrant(
                new CreateRoleAssignmentChangeRequest(
                        mixedTarget.getId(), Role.BURSAR, "GLOBAL", 0L, "Finance duties"),
                proposer.getUsername()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("cannot be combined");
    }

    @Test
    void securityAdminMustUseAnIsolatedDedicatedRole() {
        User proposer = createUser("security-role-proposer", Role.ADMIN);
        User securityAdmin = createUser("security-role-target", Role.SECURITY_ADMIN);
        User operationalStaff = createUser("security-role-staff", Role.TEACHER);

        assertThatThrownBy(() -> service.proposeGrant(
                new CreateRoleAssignmentChangeRequest(
                        securityAdmin.getId(), Role.BURSAR, "GLOBAL", 0L, "Finance duties"),
                proposer.getUsername()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("cannot be combined");

        assertThatThrownBy(() -> service.proposeGrant(
                new CreateRoleAssignmentChangeRequest(
                        operationalStaff.getId(), Role.SECURITY_ADMIN, "GLOBAL", 0L,
                        "Security administration duties"),
                proposer.getUsername()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("cannot be combined");
    }

    @Test
    void approvedRevocationInvalidatesTargetSessions() {
        User proposer = createUser("role-revoke-proposer", Role.ADMIN);
        User approver = createUser("role-revoke-approver", Role.ADMIN);
        User target = createUser("role-revoke-target", Role.STUDENT);
        UserRoleAssignment assignment = assignments.saveAndFlush(
                new UserRoleAssignment(target, Role.BURSAR, "GLOBAL", 0L, proposer));

        RoleAssignmentChangeDto request = service.proposeRevoke(
                assignment.getId(), "Role no longer required", proposer.getUsername());
        RoleAssignmentChangeDto approved = service.approve(request.id(), approver.getUsername());

        assertThat(approved.status()).isEqualTo("APPROVED");
        assertThat(assignments.findById(assignment.getId()).orElseThrow().isActive()).isFalse();
        verify(refreshTokens).revokeAllSessions(target.getId());
    }

    private User createUser(String username, Role role) {
        return users.saveAndFlush(new User(username, "encoded", role));
    }
}
