package com.sis.security;

import com.sis.entity.Role;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RoleSeparationPolicyTest {

    @Test
    void allowsSystemAdministratorWithOnlyAdminRole() {
        assertFalse(RoleSeparationPolicy.conflictsWithAdmin(Role.ADMIN, List.of(Role.ADMIN)));
    }

    @Test
    void rejectsStudentRoleCombinedWithSystemAdministrator() {
        assertTrue(RoleSeparationPolicy.conflictsWithAdmin(
                Role.ADMIN, List.of(Role.ADMIN, Role.STUDENT)));
    }

    @Test
    void rejectsSystemAdministratorAssignmentToStudentAccount() {
        assertTrue(RoleSeparationPolicy.conflictsWithAdmin(
                Role.STUDENT, List.of(Role.ADMIN, Role.STUDENT)));
    }
}
