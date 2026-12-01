package com.sis.service;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class EmailNotificationRetryJob {
    private final EmailNotificationDeliveryService deliveries;
    private final AutomationJobLockService locks;

    public EmailNotificationRetryJob(EmailNotificationDeliveryService deliveries,
                                     AutomationJobLockService locks) {
        this.deliveries = deliveries;
        this.locks = locks;
    }

    @Scheduled(fixedDelayString = "${app.automation.email-retry-poll-ms:30000}")
    public void retryQueuedNotificationEmails() {
        locks.runIfAcquired("email-notification-retries", deliveries::processDueDeliveries);
    }
}
