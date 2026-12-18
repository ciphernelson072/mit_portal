package com.sis.service;

import com.sis.dto.CreateMfaRecoveryRequest;
import com.sis.dto.MfaRecoveryRequestDto;
import com.sis.entity.*;
import com.sis.repository.AuditLogRepository;
import com.sis.repository.MfaRecoveryRequestRepository;
import com.sis.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@Transactional
public class MfaRecoveryAdminService {

    private final UserRepository users;
    private final MfaRecoveryRequestRepository requests;
    private final AuditLogRepository auditLogs;
    private final MfaRecoveryCodeService recoveryCodes;
    private final RefreshTokenService refreshTokens;

    public MfaRecoveryAdminService(UserRepository users, MfaRecoveryRequestRepository requests,
                                   AuditLogRepository auditLogs, MfaRecoveryCodeService recoveryCodes,
                                   RefreshTokenService refreshTokens) {
        this.users = users;
        this.requests = requests;
        this.auditLogs = auditLogs;
        this.recoveryCodes = recoveryCodes;
        this.refreshTokens = refreshTokens;
    }

    public MfaRecoveryRequestDto propose(CreateMfaRecoveryRequest request, String actorUsername) {
        User actor = requireSecurityAdmin(actorUsername);
        User target = users.findByIdForUpdate(request.targetUserId())
                .orElseThrow(() -> new IllegalArgumentException("Target user not found"));
        if (actor.getId().equals(target.getId())) {
            throw new IllegalArgumentException("Security administrators cannot request recovery for themselves");
        }
        if (!Boolean.TRUE.equals(target.getIsActive())) {
            throw new IllegalArgumentException("Cannot recover MFA for a disabled account");
        }
        if (!Boolean.TRUE.equals(target.getMfaEnabled())) {
            throw new IllegalArgumentException("Target account does not have MFA enabled");
        }
        if (requests.existsByTargetUser_IdAndStatus(target.getId(), MfaRecoveryRequestStatus.PENDING)) {
            throw new IllegalStateException("An MFA recovery request is already pending for this account");
        }

        String ticketReference = request.ticketReference().trim();
        String reason = request.reason().trim();
        MfaRecoveryRequest recoveryRequest = requests.save(
                new MfaRecoveryRequest(target, actor, ticketReference, reason));
        recordAudit(actor, "MFA_RECOVERY_REQUESTED",
                "requestId=" + recoveryRequest.getId() + "; ticket=" + ticketReference
                        + "; targetUserId=" + target.getId() + "; reason=" + reason);
        return MfaRecoveryRequestDto.from(recoveryRequest);
    }

    @Transactional(readOnly = true)
    public List<MfaRecoveryRequestDto> recentRequests() {
        return requests.findTop100ByOrderByProposedAtDescIdDesc().stream()
                .map(MfaRecoveryRequestDto::from)
                .toList();
    }

    public MfaRecoveryRequestDto approve(Long requestId, String reviewNote, String actorUsername) {
        MfaRecoveryRequest recoveryRequest = requirePendingRequest(requestId);
        User actor = requireIndependentReviewer(recoveryRequest, actorUsername);
        User target = users.findByIdForUpdate(recoveryRequest.getTargetUser().getId())
                .orElseThrow(() -> new IllegalArgumentException("Target user not found"));
        if (!Boolean.TRUE.equals(target.getIsActive())
                || !Boolean.TRUE.equals(target.getMfaEnabled())) {
            throw new IllegalStateException("Target account is no longer eligible for MFA recovery");
        }

        target.setMfaEnabled(false);
        target.setMfaSecret(null);
        target.setMfaReenrollmentRequired(true);
        users.save(target);
        recoveryCodes.revokeCodes(target);
        refreshTokens.revokeAllSessions(target.getId());

        LocalDateTime now = LocalDateTime.now();
        String note = reviewNote.trim();
        recoveryRequest.resolve(MfaRecoveryRequestStatus.APPROVED, actor, note, now);
        recordAudit(actor, "MFA_RECOVERY_APPROVED",
                "requestId=" + recoveryRequest.getId() + "; ticket="
                        + recoveryRequest.getTicketReference() + "; targetUserId=" + target.getId()
                        + "; proposedBy=" + recoveryRequest.getProposedBy().getUsername()
                        + "; reviewNote=" + note);
        return MfaRecoveryRequestDto.from(recoveryRequest);
    }

    public MfaRecoveryRequestDto reject(Long requestId, String reviewNote, String actorUsername) {
        MfaRecoveryRequest recoveryRequest = requirePendingRequest(requestId);
        User actor = requireIndependentReviewer(recoveryRequest, actorUsername);
        LocalDateTime now = LocalDateTime.now();
        String note = reviewNote.trim();
        recoveryRequest.resolve(MfaRecoveryRequestStatus.REJECTED, actor, note, now);
        recordAudit(actor, "MFA_RECOVERY_REJECTED",
                "requestId=" + recoveryRequest.getId() + "; ticket="
                        + recoveryRequest.getTicketReference() + "; targetUserId="
                        + recoveryRequest.getTargetUser().getId()
                        + "; proposedBy=" + recoveryRequest.getProposedBy().getUsername()
                        + "; reviewNote=" + note);
        return MfaRecoveryRequestDto.from(recoveryRequest);
    }

    private MfaRecoveryRequest requirePendingRequest(Long requestId) {
        MfaRecoveryRequest recoveryRequest = requests.findByIdForUpdate(requestId)
                .orElseThrow(() -> new IllegalArgumentException("MFA recovery request not found"));
        if (recoveryRequest.getStatus() != MfaRecoveryRequestStatus.PENDING) {
            throw new IllegalStateException("Only pending MFA recovery requests can be resolved");
        }
        return recoveryRequest;
    }

    private User requireIndependentReviewer(MfaRecoveryRequest recoveryRequest, String username) {
        User actor = requireSecurityAdmin(username);
        if (actor.getId().equals(recoveryRequest.getProposedBy().getId())) {
            throw new IllegalArgumentException("A different Security Administrator must review this request");
        }
        return actor;
    }

    private User requireSecurityAdmin(String username) {
        User actor = users.findByUsernameNormalized(username)
                .orElseThrow(() -> new IllegalStateException("Authenticated user not found"));
        if (actor.getRole() != Role.SECURITY_ADMIN
                || !Boolean.TRUE.equals(actor.getIsActive())
                || actor.isPasswordChangeRequired()) {
            throw new IllegalArgumentException("An active Security Administrator is required");
        }
        return actor;
    }

    private void recordAudit(User actor, String action, String details) {
        auditLogs.save(new AuditLog(actor.getId(), action, details));
    }
}
