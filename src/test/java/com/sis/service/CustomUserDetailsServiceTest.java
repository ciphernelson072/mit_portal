package com.sis.service;

import com.sis.entity.Role;
import com.sis.entity.User;
import com.sis.repository.RolePermissionRepository;
import com.sis.repository.UserRepository;
import com.sis.repository.UserRoleAssignmentRepository;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class CustomUserDetailsServiceTest {

    private final UserRepository users = mock(UserRepository.class);
    private final UserRoleAssignmentRepository assignments = mock(UserRoleAssignmentRepository.class);
    private final CustomUserDetailsService service = new CustomUserDetailsService(
            users, mock(RolePermissionRepository.class), assignments);

    @Test
    void authenticatesByAccountIdentifierButKeepsUsernameAsPrincipal() {
        User user = new User("student@example.test", "encoded-password", Role.STUDENT);
        user.setUserIdentifier("MIT-U-2026-000001");
        when(users.findByUsernameIgnoreCase("MIT-U-2026-000001")).thenReturn(Optional.empty());
        when(users.findByUserIdentifierIgnoreCase("MIT-U-2026-000001")).thenReturn(Optional.of(user));
        when(assignments.findByUserIdAndActiveTrueOrderByRoleAscScopeTypeAscScopeIdAsc(any()))
                .thenReturn(List.of());

        UserDetails details = service.loadUserByUsername(" MIT-U-2026-000001 ");

        assertThat(details.getUsername()).isEqualTo("student@example.test");
        verify(users).findByUserIdentifierIgnoreCase("MIT-U-2026-000001");
    }

    @Test
    void doesNotAttemptIdentifierLookupWhenUsernameMatches() {
        User user = new User("student@example.test", "encoded-password", Role.STUDENT);
        when(users.findByUsernameIgnoreCase("student@example.test")).thenReturn(Optional.of(user));
        when(assignments.findByUserIdAndActiveTrueOrderByRoleAscScopeTypeAscScopeIdAsc(any()))
                .thenReturn(List.of());

        assertThat(service.loadUserByUsername("student@example.test").getUsername())
                .isEqualTo("student@example.test");
        verify(users, never()).findByUserIdentifierIgnoreCase(any());
    }

    @Test
    void throwsWhenNeitherUsernameNorAccountIdentifierMatches() {
        when(users.findByUsernameIgnoreCase("unknown")).thenReturn(Optional.empty());
        when(users.findByUserIdentifierIgnoreCase("unknown")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.loadUserByUsername("unknown"))
                .isInstanceOf(UsernameNotFoundException.class);
    }
}
