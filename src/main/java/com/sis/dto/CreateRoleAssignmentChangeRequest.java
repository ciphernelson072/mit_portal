package com.sis.dto;

import com.sis.entity.Role;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

public record CreateRoleAssignmentChangeRequest(
        @NotNull Long userId,
        @NotNull Role role,
        @NotBlank @Size(max = 30) String scopeType,
        @NotNull @PositiveOrZero Long scopeId,
        @NotBlank @Size(max = 1000) String reason
) {
}
