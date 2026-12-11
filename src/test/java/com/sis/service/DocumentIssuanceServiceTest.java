package com.sis.service;

import com.sis.entity.DocumentIssuance;
import com.sis.entity.DocumentIssuanceStatus;
import com.sis.entity.PaymentTransaction;
import com.sis.repository.DocumentIssuanceRepository;
import com.sis.repository.FeeRepository;
import com.sis.repository.PaymentTransactionRepository;
import java.util.Optional;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class DocumentIssuanceServiceTest {

    @Test
    void returnsExistingIssuedDocumentForAnIdempotentRetry() {
        DocumentIssuanceRepository repository = mock(DocumentIssuanceRepository.class);
        HumanIdentifierService identifiers = mock(HumanIdentifierService.class);
        FeeRepository fees = mock(FeeRepository.class);
        PaymentTransactionRepository transactions = mock(PaymentTransactionRepository.class);
        DocumentIssuance existing = new DocumentIssuance(
                "RCT", "RCT-2026-000001", "PAYMENT", 17L, "a".repeat(43));
        when(transactions.findByIdForUpdate(17L)).thenReturn(Optional.of(new PaymentTransaction()));
        when(repository.findByDocumentTypeAndSourceTypeAndSourceId("RCT", "PAYMENT", 17L))
                .thenReturn(Optional.of(existing));
        DocumentIssuanceService service = new DocumentIssuanceService(
                repository, identifiers, fees, transactions);

        assertThat(service.ensureIssued("rct", "payment", 17L, 2026)).isSameAs(existing);
        verify(repository, never()).save(existing);
        verify(identifiers, never()).nextDocumentNumber("RCT", 2026);
    }

    @Test
    void voidingRequiresAReasonAndNeverRecyclesTheNumber() {
        DocumentIssuance issuance = new DocumentIssuance(
                "INV", "INV-2026-000001", "FEE", 5L, "b".repeat(43));

        assertThatThrownBy(() -> issuance.voidDocument("finance", " ", DocumentIssuanceStatus.VOIDED))
                .isInstanceOf(IllegalArgumentException.class);
        issuance.voidDocument("finance", "Reissued after a correction", DocumentIssuanceStatus.VOIDED);

        assertThat(issuance.getDocumentNumber()).isEqualTo("INV-2026-000001");
        assertThat(issuance.getStatus()).isEqualTo(DocumentIssuanceStatus.VOIDED);
        assertThatThrownBy(() -> issuance.voidDocument("finance", "duplicate", DocumentIssuanceStatus.CANCELLED))
                .isInstanceOf(IllegalStateException.class);
    }
}
