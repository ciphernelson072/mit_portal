package com.sis.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record MfaRecoveryReviewRequest(
        @NotBlank @Size(min = 20, max = 1000) String reviewNote
) {
}
