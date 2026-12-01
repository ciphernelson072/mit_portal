INSERT IGNORE INTO automation_job_locks (job_key)
VALUES
    ('daily-backup-health-monitor'),
    ('email-notification-retries');
