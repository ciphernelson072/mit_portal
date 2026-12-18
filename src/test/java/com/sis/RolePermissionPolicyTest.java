package com.sis;

import com.sis.entity.Role;
import com.sis.security.RolePermissionPolicy;
import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RolePermissionPolicyTest {

    @Test
    void delegatedPermissionsStayWithinEachExistingRoleDomain() {
        Map<Role, Set<String>> expected = Map.of(
                Role.ADMIN, Set.of(),
                Role.SECURITY_ADMIN, Set.of(),
                Role.STUDENT, Set.of(),
                Role.TEACHER, Set.of("ASSIGNMENT_MANAGE", "ANNOUNCEMENT_MANAGE",
                        "COURSE_MATERIAL_MANAGE", "ATTENDANCE_MANAGE", "LEAVE_REQUEST"),
                Role.ACADEMIC_REGISTRAR, Set.of(
                        "REGISTRATION_MANAGE", "ACADEMIC_OPS_MANAGE", "REPORTS_VIEW"),
                Role.BURSAR, Set.of(
                        "FINANCE_HOLD_MANAGE", "FINANCE_FEE_MANAGE", "FINANCE_PAYMENT_CONFIRM",
                        "FINANCE_REFUND", "FINANCE_RECONCILIATION", "FINANCE_WAIVER"),
                Role.HOD, Set.of("GRADE_APPROVAL"),
                Role.ADMISSIONS_OFFICER, Set.of("ADMISSIONS_REVIEW"),
                Role.EXAMINATION_OFFICER, Set.of(
                        "EXAM_PERMIT_MANAGE", "EXAM_RESULT_PUBLISH", "EXAM_MANAGE"));

        expected.forEach((role, permissions) ->
                assertEquals(permissions, RolePermissionPolicy.assignablePermissions(role), role.name()));
    }

    @Test
    void systemAdministratorAndUnmappedDomainsCannotReceiveBusinessPermissions() {
        assertFalse(RolePermissionPolicy.canReceive(Role.ADMIN, "FINANCE_REFUND"));
        assertFalse(RolePermissionPolicy.canReceive(Role.SECURITY_ADMIN, "PORTAL_SETTINGS_MANAGE"));
        assertFalse(RolePermissionPolicy.canReceive(Role.TEACHER, "HR_MANAGE"));
        assertFalse(RolePermissionPolicy.canReceive(Role.TEACHER, "SERVICE_REQUEST_MANAGE"));
        assertFalse(RolePermissionPolicy.canReceive(Role.TEACHER, "PROCUREMENT_MANAGE"));
        assertFalse(RolePermissionPolicy.canReceive(Role.TEACHER, "PORTAL_SETTINGS_MANAGE"));
        assertTrue(RolePermissionPolicy.canReceive(Role.EXAMINATION_OFFICER, "PERM_EXAM_RESULT_PUBLISH"));
    }
}
