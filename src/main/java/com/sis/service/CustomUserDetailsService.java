package com.sis.service;

import com.sis.entity.User;
import com.sis.entity.Role;
import com.sis.entity.UserRoleAssignment;
import com.sis.repository.UserRepository;
import com.sis.repository.RolePermissionRepository;
import com.sis.repository.UserRoleAssignmentRepository;
import com.sis.security.PermissionAuthorityPolicy;
import com.sis.security.RoleSeparationPolicy;
import com.sis.security.RolePermissionPolicy;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.Optional;

@Service
public class CustomUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;
    private final RolePermissionRepository rolePermissionRepository;
    private final UserRoleAssignmentRepository userRoleAssignmentRepository;

    public CustomUserDetailsService(UserRepository userRepository, RolePermissionRepository rolePermissionRepository,
                                   UserRoleAssignmentRepository userRoleAssignmentRepository) {
        this.userRepository = userRepository;
        this.rolePermissionRepository = rolePermissionRepository;
        this.userRoleAssignmentRepository = userRoleAssignmentRepository;
    }

    @Override
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        String normalizedUsername = username == null ? null : username.trim();
        Optional<User> matchingUser = userRepository.findByUsernameIgnoreCase(normalizedUsername);
        if (matchingUser.isEmpty() && normalizedUsername != null) {
            matchingUser = userRepository.findByUserIdentifierIgnoreCase(normalizedUsername);
        }
        User user = matchingUser
                .orElseThrow(() -> new UsernameNotFoundException("User not found: " + username));

        return toUserDetails(user, user.getRole(), null);
    }

    public UserDetails loadUserByUsernameAndAssignment(String username, Long assignmentId, String expectedRole)
            throws UsernameNotFoundException {
        String normalizedUsername = username == null ? null : username.trim();
        User user = userRepository.findByUsernameIgnoreCase(normalizedUsername)
                .orElseThrow(() -> new UsernameNotFoundException("User not found: " + username));
        UserRoleAssignment assignment = userRoleAssignmentRepository
                .findByIdAndUserIdAndActiveTrue(assignmentId, user.getId())
                .orElseThrow(() -> new UsernameNotFoundException("Active role assignment not found"));
        if (assignment.getRole() == null || !assignment.getRole().name().equals(expectedRole)) {
            throw new UsernameNotFoundException("Role assignment does not match the access token");
        }
        return toUserDetails(user, assignment.getRole(), assignment);
    }

    private UserDetails toUserDetails(User user, Role role, UserRoleAssignment assignment) {
        java.util.List<Role> activeRoles = userRoleAssignmentRepository
                .findByUserIdAndActiveTrueOrderByRoleAscScopeTypeAscScopeIdAsc(user.getId()).stream()
                .map(UserRoleAssignment::getRole)
                .toList();
        if (RoleSeparationPolicy.conflictsWithAdmin(user.getRole(), activeRoles)) {
            throw new UsernameNotFoundException(
                    "System Admin and Security Admin role assignments cannot be combined with other roles");
        }

        java.util.List<String> authorities = new java.util.ArrayList<>();
        if (user.isMfaReenrollmentRequired()) {
            authorities.add("MFA_REENROLLMENT_REQUIRED");
        }
        if (user.isPasswordChangeRequired()) {
            authorities.add("PASSWORD_CHANGE_REQUIRED");
        } else {
            authorities.add(role.name());
            if (assignment != null) {
                authorities.add("SCOPE_TYPE_" + assignment.getScopeType());
                authorities.add("SCOPE_ID_" + assignment.getScopeId());
            }
            if (role != Role.ADMIN) {
                rolePermissionRepository.findByRole(role).stream()
                        .filter(item -> item.getPermission() != null)
                        .filter(item -> Boolean.TRUE.equals(item.getPermission().getActive()))
                        .filter(item -> !PermissionAuthorityPolicy.isReservedRoleAuthority(
                                item.getPermission().getCode()))
                        .filter(item -> RolePermissionPolicy.canReceive(role, item.getPermission().getCode()))
                        .map(item -> "PERM_" + item.getPermission().getCode())
                        .forEach(authorities::add);
            }
        }

        return org.springframework.security.core.userdetails.User.builder()
                .username(user.getUsername())
                .password(user.getPassword())
                .authorities(authorities.toArray(new String[0]))
                .accountExpired(false)
                .accountLocked(false)
                .credentialsExpired(false)
                // This used to be hardcoded to false, meaning a deactivated account
                // (AdminService.removeUser/removeStudent/removeTeacher - is_active=0)
                // could still authenticate successfully. Spring Security's
                // DaoAuthenticationProvider checks this flag and rejects login with
                // a DisabledException when true - now it actually reflects the
                // account's real state.
                .disabled(!Boolean.TRUE.equals(user.getIsActive()))
                .build();
    }

    public Optional<Integer> getCredentialVersion(String username) {
        String normalizedUsername = username == null ? null : username.trim();
        return userRepository.findByUsernameIgnoreCase(normalizedUsername).map(User::getCredentialVersion);
    }
}
