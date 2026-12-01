package com.sis.dto;

import jakarta.validation.constraints.NotNull;

public record RoleSwitchRequest(@NotNull Long roleAssignmentId) {
}
