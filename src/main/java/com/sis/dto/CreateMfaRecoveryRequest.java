package com.sis.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public record CreateMfaRecoveryRequest(
        @NotNull @Positive Long targetUserId,
        @NotBlank @Size(max = 100) String ticketReference,
        @NotBlank @Size(min = 20, max = 1000) String reason
) {
}
