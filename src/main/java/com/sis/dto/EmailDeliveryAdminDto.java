package com.sis.dto;

import com.sis.entity.EmailDeliveryStatus;

import java.time.LocalDateTime;

public record EmailDeliveryAdminDto(
        Long id,
        EmailDeliveryStatus status,
        int attemptCount,
        LocalDateTime nextAttemptAt,
        LocalDateTime createdAt,
        LocalDateTime sentAt) {
}
