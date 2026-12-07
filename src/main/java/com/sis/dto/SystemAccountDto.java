package com.sis.dto;

public record SystemAccountDto(
        Long id,
        String username,
        String email,
        boolean emailVerified,
        String role,
        boolean isActive) {
}
