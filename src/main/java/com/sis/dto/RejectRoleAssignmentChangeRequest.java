package com.sis.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RejectRoleAssignmentChangeRequest(
        @NotBlank @Size(max = 1000) String reason
) {
}
