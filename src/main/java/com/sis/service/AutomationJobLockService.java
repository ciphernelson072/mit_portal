package com.sis.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import com.sis.entity.AuditLog;
import com.sis.entity.NotificationCategory;
import com.sis.repository.AuditLogRepository;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

@Service
public class AutomationJobLockService {
    private static final Logger logger = LoggerFactory.getLogger(AutomationJobLockService.class);
    private static final String ACQUIRE_SQL = """
            UPDATE automation_job_locks
            SET lock_token = ?, locked_until = TIMESTAMPADD(MINUTE, 60, CURRENT_TIMESTAMP)
            WHERE job_key = ? AND locked_until <= CURRENT_TIMESTAMP
            """;
    private static final String RELEASE_SQL = """
            UPDATE automation_job_locks
            SET lock_token = NULL, locked_until = CURRENT_TIMESTAMP
            WHERE job_key = ? AND lock_token = ?
            """;

    private final JdbcTemplate jdbcTemplate;
    private final AuditLogRepository auditLogs;
    private final NotificationRecipientService recipients;
    private final NotificationService notifications;

    public AutomationJobLockService(JdbcTemplate jdbcTemplate) {
        this(jdbcTemplate, null, null, null);
    }

    @Autowired
    public AutomationJobLockService(JdbcTemplate jdbcTemplate, AuditLogRepository auditLogs,
                                    NotificationRecipientService recipients,
                                    NotificationService notifications) {
        this.jdbcTemplate = jdbcTemplate;
        this.auditLogs = auditLogs;
        this.recipients = recipients;
        this.notifications = notifications;
    }

    public boolean runIfAcquired(String jobKey, Runnable job) {
        String token = UUID.randomUUID().toString();
        if (jdbcTemplate.update(ACQUIRE_SQL, token, jobKey) != 1) {
            return false;
        }
        try {
            job.run();
        } catch (RuntimeException failure) {
            String message = failure.getMessage() == null ? failure.getClass().getSimpleName() : failure.getMessage();
            logger.error("Automation job '{}' failed: {}", jobKey, message, failure);
            recordFailure(jobKey, message);
        } finally {
            jdbcTemplate.update(RELEASE_SQL, jobKey, token);
        }
        return true;
    }

    private void recordFailure(String jobKey, String message) {
        if (auditLogs != null) {
            try {
                auditLogs.save(new AuditLog(null, "AUTOMATION_JOB_FAILED",
                        "jobKey=" + jobKey + "; error=" + truncate(message)));
            } catch (RuntimeException exception) {
                logger.error("Could not persist automation failure audit for job {}", jobKey, exception);
            }
        }
        if (recipients != null && notifications != null) {
            String date = LocalDate.now().format(DateTimeFormatter.ISO_DATE);
            for (var recipient : recipients.findActiveUsersWithPermission("PORTAL_SETTINGS_MANAGE",
                    com.sis.entity.Role.ADMIN)) {
                try {
                    notifications.createAutomated(
                            "automation-failure:" + jobKey + ":" + date,
                            recipient.getId(),
                            "Automation job failed",
                            "The '" + jobKey + "' automation failed: " + truncate(message),
                            NotificationCategory.SYSTEM);
                } catch (RuntimeException exception) {
                    logger.error("Could not alert automation owner for job {}", jobKey, exception);
                }
            }
        }
    }

    private String truncate(String value) {
        if (value == null) return "Unknown error";
        return value.length() <= 1000 ? value : value.substring(0, 1000);
    }
}
