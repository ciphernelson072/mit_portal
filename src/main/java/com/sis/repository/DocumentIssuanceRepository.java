package com.sis.repository;

import com.sis.entity.DocumentIssuance;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DocumentIssuanceRepository extends JpaRepository<DocumentIssuance, Long> {
    Optional<DocumentIssuance> findByDocumentTypeAndSourceTypeAndSourceId(
            String documentType, String sourceType, Long sourceId);
    Optional<DocumentIssuance> findByVerificationToken(String verificationToken);
}
