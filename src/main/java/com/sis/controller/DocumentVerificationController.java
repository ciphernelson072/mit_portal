package com.sis.controller;

import com.sis.entity.DocumentIssuance;
import com.sis.entity.DocumentIssuanceStatus;
import com.sis.service.DocumentIssuanceService;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public/documents/verify")
public class DocumentVerificationController {

    private final DocumentIssuanceService issuances;

    public DocumentVerificationController(DocumentIssuanceService issuances) {
        this.issuances = issuances;
    }

    @GetMapping("/{token}")
    public ResponseEntity<Map<String, Object>> verify(@PathVariable String token) {
        return issuances.verify(token)
                .map(this::response)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    private Map<String, Object> response(DocumentIssuance issuance) {
        return Map.of(
                "documentNumber", issuance.getDocumentNumber(),
                "documentType", issuance.getDocumentType(),
                "status", issuance.getStatus(),
                "valid", issuance.getStatus() == DocumentIssuanceStatus.ISSUED,
                "issuedAt", issuance.getIssuedAt(),
                "voidedAt", issuance.getVoidedAt() == null ? "" : issuance.getVoidedAt());
    }
}
