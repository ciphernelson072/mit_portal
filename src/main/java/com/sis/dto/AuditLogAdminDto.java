package com.sis.dto;

import java.time.LocalDateTime;

public record AuditLogAdminDto(
        Long id,
        Long actorUserId,
        String action,
        LocalDateTime createdAt) {
}
