package com.sis.service;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import com.sis.repository.AuditLogRepository;
import com.sis.entity.User;
import com.sis.entity.NotificationCategory;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AutomationJobLockServiceTest {
    @Test
    void skipsAJobWhenAnotherInstanceHoldsTheDatabaseLease() {
        JdbcTemplate jdbcTemplate = mock(JdbcTemplate.class);
        when(jdbcTemplate.update(anyString(), any(Object[].class))).thenReturn(0);
        AutomationJobLockService locks = new AutomationJobLockService(jdbcTemplate);

        assertFalse(locks.runIfAcquired("daily-deadline-reminders", () -> {
            throw new AssertionError("A locked job must not run.");
        }));

        verify(jdbcTemplate, never()).update(
                org.mockito.ArgumentMatchers.contains("SET lock_token = NULL"), any(Object[].class));
    }

    @Test
    void releasesTheLeaseAfterTheJobCompletes() {
        JdbcTemplate jdbcTemplate = mock(JdbcTemplate.class);
        when(jdbcTemplate.update(anyString(), any(Object[].class))).thenReturn(1);
        AutomationJobLockService locks = new AutomationJobLockService(jdbcTemplate);
        boolean[] ran = {false};

        assertTrue(locks.runIfAcquired("daily-deadline-reminders", () -> ran[0] = true));

        assertTrue(ran[0]);
        verify(jdbcTemplate, org.mockito.Mockito.times(2)).update(anyString(), any(Object[].class));
    }

    @Test
    void recordsAndAlertsWhenAJobFails() {
        JdbcTemplate jdbcTemplate = mock(JdbcTemplate.class);
        AuditLogRepository auditLogs = mock(AuditLogRepository.class);
        NotificationRecipientService recipients = mock(NotificationRecipientService.class);
        NotificationService notifications = mock(NotificationService.class);
        User admin = new User("automation-admin", "encoded", com.sis.entity.Role.ADMIN);
        admin.setId(41L);
        when(jdbcTemplate.update(anyString(), any(Object[].class))).thenReturn(1);
        when(recipients.findActiveUsersWithPermission("PORTAL_SETTINGS_MANAGE",
                com.sis.entity.Role.ADMIN)).thenReturn(List.of(admin));
        AutomationJobLockService locks =
                new AutomationJobLockService(jdbcTemplate, auditLogs, recipients, notifications);

        assertTrue(locks.runIfAcquired("daily-deadline-reminders", () -> {
            throw new IllegalStateException("Reminder provider unavailable");
        }));

        verify(auditLogs).save(org.mockito.ArgumentMatchers.argThat(log ->
                "AUTOMATION_JOB_FAILED".equals(log.getAction())
                        && log.getDetails().contains("daily-deadline-reminders")
                        && log.getDetails().contains("Reminder provider unavailable")));
        verify(notifications).createAutomated(
                org.mockito.ArgumentMatchers.contains("automation-failure:daily-deadline-reminders"),
                org.mockito.ArgumentMatchers.eq(41L),
                org.mockito.ArgumentMatchers.eq("Automation job failed"),
                org.mockito.ArgumentMatchers.contains("Reminder provider unavailable"),
                org.mockito.ArgumentMatchers.eq(NotificationCategory.SYSTEM));
        verify(jdbcTemplate, org.mockito.Mockito.times(2)).update(anyString(), any(Object[].class));
    }
}
