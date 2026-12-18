package com.sis.dto;

public record RoleAssignmentDto(
        Long id,
        String assignmentIdentifier,
        String role,
        String label,
        String scopeType,
        Long scopeId
) {
    public static RoleAssignmentDto from(com.sis.entity.UserRoleAssignment assignment) {
        String role = assignment.getRole().name();
        String label = switch (assignment.getRole()) {
            case ADMIN -> "System Administrator";
            case SECURITY_ADMIN -> "Security Administrator";
            case TEACHER -> "Lecturer";
            case STUDENT -> "Student";
            case ACADEMIC_REGISTRAR -> "Academic Registrar";
            case BURSAR -> "Bursar / Finance Officer";
            case HOD -> "Head of Department";
            case ADMISSIONS_OFFICER -> "Admissions Officer";
            case EXAMINATION_OFFICER -> "Examination Officer";
            case APPLICANT -> "Applicant";
            case GUARDIAN -> "Guardian";
        };
        return new RoleAssignmentDto(assignment.getId(), assignment.getAssignmentIdentifier(), role, label,
                assignment.getScopeType(), assignment.getScopeId());
    }
}
