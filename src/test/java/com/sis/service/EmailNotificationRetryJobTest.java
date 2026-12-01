package com.sis.service;

import org.junit.jupiter.api.Test;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class EmailNotificationRetryJobTest {
    @Test
    void usesTheDatabaseLeaseBeforeProcessingRetries() {
        EmailNotificationDeliveryService deliveries = mock(EmailNotificationDeliveryService.class);
        AutomationJobLockService locks = mock(AutomationJobLockService.class);
        EmailNotificationRetryJob job = new EmailNotificationRetryJob(deliveries, locks);
        when(locks.runIfAcquired(org.mockito.ArgumentMatchers.eq("email-notification-retries"),
                org.mockito.ArgumentMatchers.any())).thenAnswer(invocation -> {
                    Runnable work = invocation.getArgument(1);
                    work.run();
                    return true;
                });

        job.retryQueuedNotificationEmails();

        verify(deliveries).processDueDeliveries();
    }

    @Test
    void skipsProcessingWhenTheDatabaseLeaseIsHeld() {
        EmailNotificationDeliveryService deliveries = mock(EmailNotificationDeliveryService.class);
        AutomationJobLockService locks = mock(AutomationJobLockService.class);
        EmailNotificationRetryJob job = new EmailNotificationRetryJob(deliveries, locks);
        when(locks.runIfAcquired(org.mockito.ArgumentMatchers.eq("email-notification-retries"),
                org.mockito.ArgumentMatchers.any())).thenReturn(false);

        job.retryQueuedNotificationEmails();

        verifyNoInteractions(deliveries);
    }
}
