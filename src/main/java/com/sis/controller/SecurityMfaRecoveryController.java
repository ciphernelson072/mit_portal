package com.sis.controller;

import com.sis.dto.CreateMfaRecoveryRequest;
import com.sis.dto.MfaRecoveryRequestDto;
import com.sis.dto.MfaRecoveryReviewRequest;
import com.sis.service.MfaRecoveryAdminService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/security/mfa-recovery")
@PreAuthorize("hasAuthority('SECURITY_ADMIN')")
public class SecurityMfaRecoveryController {

    private final MfaRecoveryAdminService recovery;

    public SecurityMfaRecoveryController(MfaRecoveryAdminService recovery) {
        this.recovery = recovery;
    }

    @GetMapping("/requests")
    public List<MfaRecoveryRequestDto> recentRequests() {
        return recovery.recentRequests();
    }

    @PostMapping("/requests")
    @ResponseStatus(HttpStatus.CREATED)
    public MfaRecoveryRequestDto propose(@Valid @RequestBody CreateMfaRecoveryRequest request) {
        return recovery.propose(request, currentUsername());
    }

    @PostMapping("/requests/{requestId}/approve")
    public MfaRecoveryRequestDto approve(@PathVariable Long requestId,
                                         @Valid @RequestBody MfaRecoveryReviewRequest request) {
        return recovery.approve(requestId, request.reviewNote(), currentUsername());
    }

    @PostMapping("/requests/{requestId}/reject")
    public MfaRecoveryRequestDto reject(@PathVariable Long requestId,
                                        @Valid @RequestBody MfaRecoveryReviewRequest request) {
        return recovery.reject(requestId, request.reviewNote(), currentUsername());
    }

    private String currentUsername() {
        return SecurityContextHolder.getContext().getAuthentication().getName();
    }
}
