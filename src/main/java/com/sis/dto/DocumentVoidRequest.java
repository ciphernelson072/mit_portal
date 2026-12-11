package com.sis.dto;

import com.sis.entity.DocumentIssuanceStatus;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record DocumentVoidRequest(
        @NotNull DocumentIssuanceStatus status,
        @NotBlank @Size(max = 500) String reason) {
}
