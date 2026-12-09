package com.sis.service;

import com.sis.exception.EmailDeliveryException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class OperationalAccountApprovedEventListener {
    private static final Logger logger = LoggerFactory.getLogger(OperationalAccountApprovedEventListener.class);

    private final AuthenticationService authenticationService;

    public OperationalAccountApprovedEventListener(AuthenticationService authenticationService) {
        this.authenticationService = authenticationService;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void sendPasswordSetupEmail(OperationalAccountApprovedEvent event) {
        try {
            authenticationService.requestPasswordReset(event.email());
        } catch (EmailDeliveryException failure) {
            logger.warn("Password setup email delivery failed for operational account id {}; the user can request another link.",
                    event.userId(), failure);
        }
    }
}
