package com.sis.service;

import com.sis.dto.CreateRoleAssignmentChangeRequest;
import com.sis.dto.RoleAssignmentChangeDto;
import com.sis.entity.Role;
import com.sis.entity.User;
import com.sis.entity.UserRoleAssignment;
import com.sis.repository.RoleAssignmentChangeRepository;
import com.sis.repository.UserRepository;
import com.sis.repository.UserRoleAssignmentRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;

@DataJpaTest(properties = "sis.sample-data.enabled=false")
@Import(RoleAssignmentChangeService.class)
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
