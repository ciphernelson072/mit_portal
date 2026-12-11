package com.sis.dto;

public record SystemAccountDto(
        Long id,
        String userIdentifier,
        String username,
        String email,
        boolean emailVerified,
        String role,
        boolean isActive) {
}
