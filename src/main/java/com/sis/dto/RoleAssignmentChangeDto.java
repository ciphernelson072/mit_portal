package com.sis.dto;

import com.sis.entity.RoleAssignmentChange;

import java.time.LocalDateTime;

public record RoleAssignmentChangeDto(
        Long id,
        Long userId,
        String username,
        String email,
        boolean emailVerified,
        String action,
        Long assignmentId,
        String role,
        String scopeType,
        Long scopeId,
        String reason,
        String reviewNote,
        String status,
        String proposedBy,
        String approvedBy,
        LocalDateTime proposedAt,
        LocalDateTime resolvedAt
) {
    public static RoleAssignmentChangeDto from(RoleAssignmentChange change) {
        return new RoleAssignmentChangeDto(
                change.getId(),
                change.getTargetUser().getId(),
                change.getTargetUser().getUsername(),
                change.getTargetUser().getEmail(),
                change.getTargetUser().isEmailVerified(),
                change.getAction().name(),
                change.getAssignment() == null ? null : change.getAssignment().getId(),
                change.getRole() == null ? null : change.getRole().name(),
                change.getScopeType(),
                change.getScopeId(),
                change.getReason(),
                change.getReviewNote(),
                change.getStatus().name(),
                change.getProposedBy().getUsername(),
                change.getApprovedBy() == null ? null : change.getApprovedBy().getUsername(),
                change.getProposedAt(),
                change.getResolvedAt());
    }
}
