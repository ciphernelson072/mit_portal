package com.sis.security;

import com.sis.entity.Role;

import java.util.Locale;
import java.util.Map;
import java.util.Set;

public final class RolePermissionPolicy {

    private static final Map<Role, Set<String>> ASSIGNABLE_PERMISSIONS = Map.ofEntries(
            Map.entry(Role.ADMIN, Set.of()),
            Map.entry(Role.SECURITY_ADMIN, Set.of()),
            Map.entry(Role.STUDENT, Set.of()),
            Map.entry(Role.TEACHER, Set.of(
                    "ASSIGNMENT_MANAGE",
                    "ANNOUNCEMENT_MANAGE",
                    "COURSE_MATERIAL_MANAGE",
                    "ATTENDANCE_MANAGE",
                    "LEAVE_REQUEST")),
            Map.entry(Role.ACADEMIC_REGISTRAR, Set.of(
                    "REGISTRATION_MANAGE",
                    "ACADEMIC_OPS_MANAGE",
                    "REPORTS_VIEW")),
            Map.entry(Role.BURSAR, Set.of(
                    "FINANCE_HOLD_MANAGE",
                    "FINANCE_FEE_MANAGE",
                    "FINANCE_PAYMENT_CONFIRM",
                    "FINANCE_REFUND",
                    "FINANCE_RECONCILIATION",
                    "FINANCE_WAIVER")),
            Map.entry(Role.HOD, Set.of("GRADE_APPROVAL")),
            Map.entry(Role.ADMISSIONS_OFFICER, Set.of("ADMISSIONS_REVIEW")),
            Map.entry(Role.EXAMINATION_OFFICER, Set.of(
                    "EXAM_PERMIT_MANAGE",
                    "EXAM_RESULT_PUBLISH",
                    "EXAM_MANAGE")),
            Map.entry(Role.APPLICANT, Set.of()),
            Map.entry(Role.GUARDIAN, Set.of()));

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
