package com.sis.security;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.Locale;

@Component("permissionSecurity")
public class PermissionSecurity {

    public boolean canManageFinancialHolds() {
        return hasAnyAuthority("BURSAR", "FINANCE_HOLD_MANAGE", "PERM_FINANCE_HOLD_MANAGE");
    }

    public boolean canManageStudentFees() {
        return hasAnyAuthority("BURSAR", "FINANCE_FEE_MANAGE", "PERM_FINANCE_FEE_MANAGE");
    }

    public boolean canConfirmPayments() {
        return hasAnyAuthority("BURSAR", "FINANCE_PAYMENT_CONFIRM", "PERM_FINANCE_PAYMENT_CONFIRM");
    }

    public boolean canRefundPayments() {
        return hasAnyAuthority("BURSAR", "FINANCE_REFUND", "PERM_FINANCE_REFUND");
    }

    public boolean canReconcilePayments() {
        return hasAnyAuthority("BURSAR", "FINANCE_RECONCILIATION", "PERM_FINANCE_RECONCILIATION");
    }

    public boolean canApproveFeeWaivers() {
        return hasAnyAuthority("BURSAR", "FINANCE_WAIVER", "PERM_FINANCE_WAIVER");
    }

    public boolean canReviewAdmissions() {
        return hasAnyAuthority("ADMISSIONS_OFFICER", "ADMISSIONS_REVIEW", "PERM_ADMISSIONS_REVIEW");
    }

    public boolean canManageRegistration() {
        return hasAnyAuthority("ACADEMIC_REGISTRAR", "REGISTRATION_MANAGE", "PERM_REGISTRATION_MANAGE");
    }

    public boolean canManageInstitutionStructure() {
        return hasAnyAuthority("ACADEMIC_REGISTRAR", "ACADEMIC_OPS_MANAGE", "PERM_ACADEMIC_OPS_MANAGE",
                "REGISTRATION_MANAGE", "PERM_REGISTRATION_MANAGE");
    }

    public boolean canViewRegistrationSections() {
        return hasAnyAuthority("STUDENT", "TEACHER", "ACADEMIC_REGISTRAR", "HOD",
                "REGISTRATION_MANAGE", "ACADEMIC_OPS_MANAGE",
                "PERM_REGISTRATION_MANAGE", "PERM_ACADEMIC_OPS_MANAGE");
    }

    public boolean canManageExamPermits() {
        return hasAnyAuthority("EXAMINATION_OFFICER", "EXAM_PERMIT_MANAGE", "PERM_EXAM_PERMIT_MANAGE");
    }

    public boolean canPublishExamResults() {
        return hasAnyAuthority("EXAMINATION_OFFICER", "PERM_EXAM_RESULTS_PUBLISH");
    }

    public boolean canReviewGradeApprovals() {
        return hasAnyAuthority("HOD", "PERM_GRADE_APPROVAL");
    }

    public boolean canManageEmailCampaigns() {
        return hasAnyAuthority("ADMIN", "EMAIL_CAMPAIGN_MANAGE", "PERM_EMAIL_CAMPAIGN_MANAGE");
    }

    public boolean canManageServiceRequests() {
        return hasAnyAuthority("ADMIN", "SERVICE_REQUEST_MANAGE", "PERM_SERVICE_REQUEST_MANAGE");
    }

    public boolean canManageProcurement() {
        return hasAnyAuthority("PROCUREMENT_MANAGE", "PERM_PROCUREMENT_MANAGE");
    }

    public boolean canManageHumanResources() {
        return hasAnyAuthority("ADMIN", "HR_MANAGE", "PERM_HR_MANAGE");
    }

    public boolean canManageLibrary() {
        return hasAnyAuthority("LIBRARY_MANAGE", "PERM_LIBRARY_MANAGE");
    }

    public boolean canManageAccommodation() {
        return hasAnyAuthority("ACCOMMODATION_MANAGE", "PERM_ACCOMMODATION_MANAGE");
    }

    public boolean canReviewQuality() {
        return hasAnyAuthority("QUALITY_REVIEW", "PERM_QUALITY_REVIEW");
    }

    public boolean canReviewResearch() {
        return hasAnyAuthority("RESEARCH_REVIEW", "PERM_RESEARCH_REVIEW");
    }

    public boolean canManageAssignments() {
        return hasAnyAuthority("TEACHER", "ASSIGNMENT_MANAGE", "PERM_ASSIGNMENT_MANAGE");
    }

    public boolean canManagePortalSettings() {
        return hasAnyAuthority("ADMIN", "PORTAL_SETTINGS_MANAGE", "PERM_PORTAL_SETTINGS_MANAGE");
    }

    public boolean canManageRolePermissions() {
        return hasAnyAuthority("ADMIN");
    }

    public boolean canManageExams() {
        return hasAnyAuthority("EXAMINATION_OFFICER", "EXAM_MANAGE", "PERM_EXAM_MANAGE");
    }

    public boolean canViewInstitutionalReports() {
        return hasAnyAuthority("ACADEMIC_REGISTRAR", "BURSAR", "REPORTS_VIEW", "PERM_REPORTS_VIEW");
    }

    public boolean canViewAcademicRecords() {
        return hasAnyAuthority("ACADEMIC_REGISTRAR", "REPORTS_VIEW", "PERM_REPORTS_VIEW");
    }

    public boolean canApproveStudentReports() {
        return hasAnyAuthority("ACADEMIC_REGISTRAR");
    }

    public boolean canManageAnnouncements() {
        return hasAnyAuthority("TEACHER", "ANNOUNCEMENT_MANAGE", "PERM_ANNOUNCEMENT_MANAGE");
    }

    public boolean canManageAcademicOperations() {
        return hasAnyAuthority("TEACHER", "ACADEMIC_REGISTRAR", "HOD",
                "ACADEMIC_OPS_MANAGE", "PERM_ACADEMIC_OPS_MANAGE");
    }

    public boolean canManageCourseMaterials() {
        return hasAnyAuthority("TEACHER", "COURSE_MATERIAL_MANAGE", "PERM_COURSE_MATERIAL_MANAGE");
    }

    public boolean canManageAttendance() {
        return hasAnyAuthority("TEACHER", "ATTENDANCE_MANAGE", "PERM_ATTENDANCE_MANAGE");
    }

    public boolean canRequestLeave() {
        return hasAnyAuthority("TEACHER", "LEAVE_REQUEST", "PERM_LEAVE_REQUEST");
    }

    private boolean hasAnyAuthority(String... authorities) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            return false;
        }
        for (GrantedAuthority authority : authentication.getAuthorities()) {
            String currentAuthority = authority.getAuthority();
            if (currentAuthority == null) {
                continue;
            }
            String currentNormalized = normalizeAuthority(currentAuthority);
            for (String required : authorities) {
                if (required != null && currentNormalized.equals(normalizeAuthority(required))) {
                    return true;
                }
            }
        }
        return false;
    }

    private String normalizeAuthority(String authority) {
        if (authority == null) {
            return "";
        }
        String value = authority.trim();
        if (value.startsWith("PERM_")) {
            value = value.substring("PERM_".length());
        }
        return value.toUpperCase(Locale.ROOT);
    }
}
