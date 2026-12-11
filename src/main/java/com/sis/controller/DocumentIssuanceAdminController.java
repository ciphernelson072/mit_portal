package com.sis.controller;

import com.sis.dto.DocumentVoidRequest;
import com.sis.entity.AuditLog;
import com.sis.repository.AuditLogRepository;
import com.sis.repository.UserRepository;
import com.sis.service.DocumentIssuanceService;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/document-issuances")
@PreAuthorize("hasAnyAuthority('BURSAR', 'ACADEMIC_REGISTRAR')")
public class DocumentIssuanceAdminController {

    private final DocumentIssuanceService issuances;
    private final UserRepository users;
    private final AuditLogRepository auditLogs;

    public DocumentIssuanceAdminController(DocumentIssuanceService issuances, UserRepository users,
                                           AuditLogRepository auditLogs) {
        this.issuances = issuances;
        this.users = users;
        this.auditLogs = auditLogs;
    }

    @PatchMapping("/{id}/void")
    @Transactional
    public Map<String, Object> voidDocument(@PathVariable Long id,
                                            @Valid @RequestBody DocumentVoidRequest request) {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        var actor = users.findByUsernameIgnoreCase(username)
                .orElseThrow(() -> new IllegalStateException("Authenticated document issuer was not found"));
        var issuance = issuances.voidDocument(id, actor.getUsername(), request.reason(), request.status());
        auditLogs.save(new AuditLog(actor.getId(), "OFFICIAL_DOCUMENT_" + request.status(),
                issuance.getDocumentNumber() + " | " + request.reason().trim()));
        return Map.of(
                "documentNumber", issuance.getDocumentNumber(),
                "status", issuance.getStatus(),
                "valid", false);
    }
}
