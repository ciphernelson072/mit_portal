package com.sis.security;

import com.sis.entity.Role;

import java.util.Locale;
import java.util.Map;
import java.util.Set;

public final class RolePermissionPolicy {

    private static final Map<Role, Set<String>> ASSIGNABLE_PERMISSIONS = Map.of(
            Role.ADMIN, Set.of(),
            Role.STUDENT, Set.of(),
            Role.TEACHER, Set.of(
                    "ASSIGNMENT_MANAGE",
                    "ANNOUNCEMENT_MANAGE",
                    "COURSE_MATERIAL_MANAGE",
                    "ATTENDANCE_MANAGE",
                    "LEAVE_REQUEST"),
            Role.ACADEMIC_REGISTRAR, Set.of(
                    "REGISTRATION_MANAGE",
                    "ACADEMIC_OPS_MANAGE",
                    "REPORTS_VIEW"),
            Role.BURSAR, Set.of(
                    "FINANCE_HOLD_MANAGE",
                    "FINANCE_FEE_MANAGE",
                    "FINANCE_PAYMENT_CONFIRM",
                    "FINANCE_REFUND",
                    "FINANCE_RECONCILIATION",
                    "FINANCE_WAIVER"),
            Role.HOD, Set.of("GRADE_APPROVAL"),
            Role.ADMISSIONS_OFFICER, Set.of("ADMISSIONS_REVIEW"),
            Role.EXAMINATION_OFFICER, Set.of(
                    "EXAM_PERMIT_MANAGE",
                    "EXAM_RESULT_PUBLISH",
                    "EXAM_MANAGE"));

    private RolePermissionPolicy() {
    }

    public static boolean canReceive(Role role, String permissionCode) {
        return role != null && permissionCode != null
                && ASSIGNABLE_PERMISSIONS.getOrDefault(role, Set.of())
                        .contains(normalize(permissionCode));
    }

    public static Set<String> assignablePermissions(Role role) {
        return role == null ? Set.of() : ASSIGNABLE_PERMISSIONS.getOrDefault(role, Set.of());
    }

    private static String normalize(String permissionCode) {
        String normalized = permissionCode.trim().toUpperCase(Locale.ROOT);
        return normalized.startsWith("PERM_") ? normalized.substring("PERM_".length()) : normalized;
    }
}
