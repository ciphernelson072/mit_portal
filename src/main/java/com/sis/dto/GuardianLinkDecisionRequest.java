package com.sis.dto;

import com.sis.entity.GuardianLinkStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record GuardianLinkDecisionRequest(
        @NotNull GuardianLinkStatus status,
        @Size(max = 500) String note) {
}
