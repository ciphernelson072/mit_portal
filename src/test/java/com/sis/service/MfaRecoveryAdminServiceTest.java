package com.sis.service;

import com.sis.dto.CreateMfaRecoveryRequest;
import com.sis.dto.MfaRecoveryRequestDto;
import com.sis.entity.*;
import com.sis.repository.AuditLogRepository;
import com.sis.repository.MfaRecoveryCodeRepository;
import com.sis.repository.MfaRecoveryRequestRepository;
import com.sis.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;

@DataJpaTest(properties = "sis.sample-data.enabled=false")
@Import({MfaRecoveryAdminService.class, MfaRecoveryCodeService.class})
class MfaRecoveryAdminServiceTest {

    @Autowired
    private MfaRecoveryAdminService service;

    @Autowired
    private UserRepository users;

    @Autowired
    private MfaRecoveryRequestRepository requests;

    @Autowired
    private MfaRecoveryCodeRepository recoveryCodes;

    @Autowired
    private AuditLogRepository auditLogs;

    @MockitoBean
    private RefreshTokenService refreshTokens;

    @MockitoBean
    private OperationalMetricsService operationalMetrics;

    @Autowired
    private MfaRecoveryCodeService recoveryCodeService;

    @Test
    void recoveryRequestRequiresAnotherSecurityAdminAndAnActiveMfaAccount() {
        User requester = createUser("recovery-requester", Role.SECURITY_ADMIN, false);
        User target = createUser("recovery-target", Role.ADMIN, true);
        CreateMfaRecoveryRequest request = requestFor(target, "SUPPORT-1042");

        MfaRecoveryRequestDto created = service.propose(request, requester.getUsername());

        assertThat(created.status()).isEqualTo("PENDING");
        assertThat(created.proposedBy()).isEqualTo(requester.getUsername());
        assertThat(created.ticketReference()).isEqualTo("SUPPORT-1042");
        assertThat(requests.existsByTargetUser_IdAndStatus(
                target.getId(), MfaRecoveryRequestStatus.PENDING)).isTrue();
        assertThat(auditLogs.findAll()).anySatisfy(log -> {
            assertThat(log.getAction()).isEqualTo("MFA_RECOVERY_REQUESTED");
            assertThat(log.getDetails()).contains("SUPPORT-1042", "targetUserId=" + target.getId());
        });

        assertThatThrownBy(() -> service.propose(
                requestFor(requester, "SUPPORT-SELF"), requester.getUsername()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("cannot request recovery for themselves");
        assertThatThrownBy(() -> service.propose(
                requestFor(target, "SUPPORT-1043"), requester.getUsername()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("already pending");

        User noMfa = createUser("recovery-no-mfa", Role.TEACHER, false);
        assertThatThrownBy(() -> service.propose(
                requestFor(noMfa, "SUPPORT-1044"), requester.getUsername()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("does not have MFA enabled");
    }

    @Test
    void approvalRequiresAnIndependentReviewerAndAtomicallyRevokesMfaCodesAndSessions() {
        User requester = createUser("recovery-approver-requester", Role.SECURITY_ADMIN, false);
        User approver = createUser("recovery-approver", Role.SECURITY_ADMIN, false);
        User target = createUser("recovery-approval-target", Role.ADMIN, true);
        recoveryCodeService.replaceCodes(target);
        assertThat(recoveryCodes.count()).isEqualTo(10);

        MfaRecoveryRequestDto created = service.propose(
                requestFor(target, "SUPPORT-2042"), requester.getUsername());

        assertThatThrownBy(() -> service.approve(
                created.id(), "Identity evidence confirmed through the approved support channel.",
                requester.getUsername()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("different Security Administrator");
        assertThat(recoveryCodes.count()).isEqualTo(10);

        MfaRecoveryRequestDto approved = service.approve(
                created.id(), "Identity evidence confirmed through the approved support channel.",
                approver.getUsername());
        User recovered = users.findById(target.getId()).orElseThrow();

        assertThat(approved.status()).isEqualTo("APPROVED");
        assertThat(approved.reviewedBy()).isEqualTo(approver.getUsername());
        assertThat(approved.reviewNote()).contains("Identity evidence confirmed");
        assertThat(recovered.getMfaEnabled()).isFalse();
        assertThat(recovered.getMfaSecret()).isNull();
        assertThat(recovered.isMfaReenrollmentRequired()).isTrue();
        assertThat(recoveryCodes.count()).isZero();
        verify(refreshTokens).revokeAllSessions(target.getId());
        assertThat(auditLogs.findAll()).anySatisfy(log -> {
            assertThat(log.getAction()).isEqualTo("MFA_RECOVERY_APPROVED");
            assertThat(log.getDetails()).contains("SUPPORT-2042", "proposedBy=" + requester.getUsername());
        });
    }

    @Test
    void rejectionRecordsTheReviewerWithoutChangingTheTargetMfa() {
        User requester = createUser("recovery-reject-requester", Role.SECURITY_ADMIN, false);
        User reviewer = createUser("recovery-reject-reviewer", Role.SECURITY_ADMIN, false);
        User target = createUser("recovery-reject-target", Role.ADMIN, true);
        MfaRecoveryRequestDto created = service.propose(
                requestFor(target, "SUPPORT-3042"), requester.getUsername());

        MfaRecoveryRequestDto rejected = service.reject(
                created.id(), "Ticket evidence did not match the account owner.", reviewer.getUsername());
        User unchanged = users.findById(target.getId()).orElseThrow();

        assertThat(rejected.status()).isEqualTo("REJECTED");
        assertThat(rejected.reviewedBy()).isEqualTo(reviewer.getUsername());
        assertThat(unchanged.getMfaEnabled()).isTrue();
        assertThat(unchanged.getMfaSecret()).isEqualTo("encrypted-test-secret");
        assertThat(unchanged.isMfaReenrollmentRequired()).isFalse();
        assertThat(auditLogs.findAll()).anySatisfy(log ->
                assertThat(log.getAction()).isEqualTo("MFA_RECOVERY_REJECTED"));
    }

    private User createUser(String username, Role role, boolean mfaEnabled) {
        User user = new User(username, "encoded", role);
        user.setMfaEnabled(mfaEnabled);
        user.setMfaSecret(mfaEnabled ? "encrypted-test-secret" : null);
        return users.saveAndFlush(user);
    }

    private CreateMfaRecoveryRequest requestFor(User target, String ticket) {
        return new CreateMfaRecoveryRequest(
                target.getId(), ticket, "Approved support recovery after identity review.");
    }
}
