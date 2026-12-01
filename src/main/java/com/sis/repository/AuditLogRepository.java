package com.sis.repository;
import com.sis.entity.AuditLog;
import org.springframework.data.repository.Repository;
import java.util.List;
public interface AuditLogRepository extends Repository<AuditLog, Long> {
    <S extends AuditLog> S save(S auditLog);
    List<AuditLog> findAll();
    List<AuditLog> findTop100ByOrderByCreatedAtDesc();
}
