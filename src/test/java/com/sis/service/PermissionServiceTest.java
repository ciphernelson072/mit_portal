package com.sis.service;

import com.sis.dto.CreatePermissionRequest;
import com.sis.dto.AssignPermissionRequest;
import com.sis.repository.AuditLogRepository;
import com.sis.repository.PermissionRepository;
import com.sis.repository.RolePermissionRepository;
import com.sis.repository.UserRepository;
import com.sis.repository.UserRoleAssignmentRepository;
import com.sis.entity.Permission;
import com.sis.entity.Role;
import com.sis.entity.RolePermission;
import com.sis.entity.UserRoleAssignment;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

class PermissionServiceTest {

    private final PermissionRepository permissions = mock(PermissionRepository.class);
    private final RolePermissionRepository assignments = mock(RolePermissionRepository.class);
    private final PermissionService service = new PermissionService(
            permissions, assignments, mock(AuditLogRepository.class), mock(UserRepository.class));

    @Test
    void cannotCreatePermissionThatShadowsBuiltInRoleAuthority() {
        for (String code : new String[]{"ADMIN", " teacher ", "PERM_STUDENT"}) {
            CreatePermissionRequest request = new CreatePermissionRequest();
            request.setCode(code);
            request.setDescription("Role alias");

            assertThatThrownBy(() -> service.create(request, "admin"))
                    .isInstanceOf(IllegalArgumentException.class)
                    .hasMessageContaining("built-in role");
        }
        verify(permissions, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void cannotGrantDelegatedPermissionsToSystemAdminRole() {
        AssignPermissionRequest request = new AssignPermissionRequest();
        request.setRole(Role.ADMIN);
        request.setPermissionId(1L);

        assertThatThrownBy(() -> service.assign(request, "admin"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("System Admin role");

        verify(assignments, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void legacyDelegatedPermissionsAreNotLoadedForSystemAdmin() {
        UserRepository users = mock(UserRepository.class);
        RolePermissionRepository assignments = mock(RolePermissionRepository.class);
        UserRoleAssignmentRepository roleAssignments = mock(UserRoleAssignmentRepository.class);
        CustomUserDetailsService details = new CustomUserDetailsService(
                users, assignments, roleAssignments);
        com.sis.entity.User user = new com.sis.entity.User("admin", "encoded", Role.ADMIN);
        user.setId(42L);
        when(users.findByUsernameIgnoreCase("admin")).thenReturn(java.util.Optional.of(user));
        when(roleAssignments.findByUserIdAndActiveTrueOrderByRoleAscScopeTypeAscScopeIdAsc(42L))
                .thenReturn(List.of());

        var authorities = details.loadUserByUsername("admin").getAuthorities();

        assertThat(authorities).extracting("authority")
                .contains("ADMIN")
                .doesNotContain("PERM_FINANCE_RECONCILIATION");
        verify(assignments, never()).findByRole(Role.ADMIN);
    }

    @Test
    void rejectsAuthenticationForLegacyAdminWithAnActiveBusinessRole() {
        UserRepository users = mock(UserRepository.class);
        UserRoleAssignmentRepository roleAssignments = mock(UserRoleAssignmentRepository.class);
        CustomUserDetailsService details = new CustomUserDetailsService(
                users, mock(RolePermissionRepository.class), roleAssignments);
        com.sis.entity.User user = new com.sis.entity.User("admin", "encoded", Role.ADMIN);
        user.setId(42L);
        UserRoleAssignment bursar = mock(UserRoleAssignment.class);
        when(bursar.getRole()).thenReturn(Role.BURSAR);
        when(users.findByUsernameIgnoreCase("admin")).thenReturn(java.util.Optional.of(user));
        when(roleAssignments.findByUserIdAndActiveTrueOrderByRoleAscScopeTypeAscScopeIdAsc(42L))
                .thenReturn(List.of(bursar));

        assertThatThrownBy(() -> details.loadUserByUsername("admin"))
                .isInstanceOf(org.springframework.security.core.userdetails.UsernameNotFoundException.class)
                .hasMessageContaining("cannot be combined with other roles");
    }

    @Test
    void legacyRoleAliasPermissionsAreNotLoadedAsDelegatedAuthorities() {
        UserRepository users = mock(UserRepository.class);
        RolePermissionRepository assignments = mock(RolePermissionRepository.class);
        CustomUserDetailsService details = new CustomUserDetailsService(
                users, assignments, mock(UserRoleAssignmentRepository.class));
        com.sis.entity.User user = new com.sis.entity.User("teacher", "encoded", Role.TEACHER);
        Permission adminAlias = permission("ADMIN");
        Permission validPermission = permission("ATTENDANCE_MANAGE");
        Permission crossDomainPermission = permission("HR_MANAGE");
        when(users.findByUsernameIgnoreCase("teacher")).thenReturn(java.util.Optional.of(user));
        when(assignments.findByRole(Role.TEACHER)).thenReturn(List.of(
                assignment(adminAlias), assignment(validPermission), assignment(crossDomainPermission)));

        var authorities = details.loadUserByUsername("teacher").getAuthorities();

        assertThat(authorities).extracting("authority")
                .contains("TEACHER", "PERM_ATTENDANCE_MANAGE")
                .doesNotContain("PERM_ADMIN", "PERM_HR_MANAGE");
    }

    @Test
    void cannotGrantPermissionOutsideTheRoleDomainAllowlist() {
        Permission permission = permission("HR_MANAGE");
        when(permissions.findById(1L)).thenReturn(java.util.Optional.of(permission));
        AssignPermissionRequest request = new AssignPermissionRequest();
        request.setRole(Role.TEACHER);
        request.setPermissionId(1L);

        assertThatThrownBy(() -> service.assign(request, "admin"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("not approved for the selected role");
        verify(assignments, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void cannotCreatePermissionOutsideTheApprovedCatalog() {
        CreatePermissionRequest request = new CreatePermissionRequest();
        request.setCode("UNAPPROVED_ACCESS");
        request.setDescription("unapproved");

        assertThatThrownBy(() -> service.create(request, "admin"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("approved permission catalog");
        verify(permissions, never()).save(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void accessTokenRoleAssignmentOverridesLegacyPrimaryRole() {
        UserRepository users = mock(UserRepository.class);
        RolePermissionRepository assignments = mock(RolePermissionRepository.class);
        UserRoleAssignmentRepository roleAssignments = mock(UserRoleAssignmentRepository.class);
        CustomUserDetailsService details = new CustomUserDetailsService(users, assignments, roleAssignments);
        com.sis.entity.User user = new com.sis.entity.User("staff", "encoded", Role.STUDENT);
        user.setId(42L);
        UserRoleAssignment bursar = mock(UserRoleAssignment.class);
        when(bursar.getRole()).thenReturn(Role.BURSAR);
        when(bursar.getScopeType()).thenReturn("GLOBAL");
        when(bursar.getScopeId()).thenReturn(0L);
        when(users.findByUsernameIgnoreCase("staff")).thenReturn(java.util.Optional.of(user));
        when(roleAssignments.findByIdAndUserIdAndActiveTrue(9L, 42L))
                .thenReturn(java.util.Optional.of(bursar));
        when(assignments.findByRole(Role.BURSAR)).thenReturn(List.of(assignment(permission("FINANCE_RECONCILIATION"))));

        var authorities = details.loadUserByUsernameAndAssignment("staff", 9L, "BURSAR").getAuthorities();

        assertThat(authorities).extracting("authority")
                .contains("BURSAR", "SCOPE_TYPE_GLOBAL", "SCOPE_ID_0", "PERM_FINANCE_RECONCILIATION")
                .doesNotContain("STUDENT");
    }

    @Test
    void refusesAssignmentThatDoesNotMatchTheSignedRoleClaim() {
        UserRepository users = mock(UserRepository.class);
        RolePermissionRepository permissions = mock(RolePermissionRepository.class);
        UserRoleAssignmentRepository roleAssignments = mock(UserRoleAssignmentRepository.class);
        CustomUserDetailsService details = new CustomUserDetailsService(users, permissions, roleAssignments);
        com.sis.entity.User user = new com.sis.entity.User("staff", "encoded", Role.STUDENT);
        user.setId(42L);
        UserRoleAssignment assignment = mock(UserRoleAssignment.class);
        when(assignment.getRole()).thenReturn(Role.BURSAR);
        when(users.findByUsernameIgnoreCase("staff")).thenReturn(java.util.Optional.of(user));
        when(roleAssignments.findByIdAndUserIdAndActiveTrue(9L, 42L))
                .thenReturn(java.util.Optional.of(assignment));

        assertThatThrownBy(() -> details.loadUserByUsernameAndAssignment("staff", 9L, "ADMIN"))
                .isInstanceOf(org.springframework.security.core.userdetails.UsernameNotFoundException.class)
                .hasMessageContaining("does not match");
    }

    private Permission permission(String code) {
        Permission permission = new Permission();
        permission.setCode(code);
        permission.setActive(true);
        return permission;
    }

    private RolePermission assignment(Permission permission) {
        RolePermission assignment = new RolePermission();
        assignment.setRole(Role.TEACHER);
        assignment.setPermission(permission);
        return assignment;
    }
}
