package com.sis.dto;

import com.sis.entity.MfaRecoveryRequest;

import java.time.LocalDateTime;

public record MfaRecoveryRequestDto(
        Long id,
        Long targetUserId,
        String targetUsername,
        String targetRole,
        String ticketReference,
        String reason,
        String status,
        String proposedBy,
        String reviewedBy,
        String reviewNote,
        LocalDateTime proposedAt,
        LocalDateTime resolvedAt
) {
    public static MfaRecoveryRequestDto from(MfaRecoveryRequest request) {
        return new MfaRecoveryRequestDto(
                request.getId(),
                request.getTargetUser().getId(),
                request.getTargetUser().getUsername(),
                request.getTargetUser().getRole().name(),
                request.getTicketReference(),
                request.getReason(),
                request.getStatus().name(),
                request.getProposedBy().getUsername(),
                request.getReviewedBy() == null ? null : request.getReviewedBy().getUsername(),
                request.getReviewNote(),
                request.getProposedAt(),
                request.getResolvedAt());
    }
}
