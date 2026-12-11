package com.sis.repository;

import com.sis.entity.GuardianStudentLink;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface GuardianStudentLinkRepository extends JpaRepository<GuardianStudentLink, Long> {
    boolean existsByGuardianIdAndStudentId(Long guardianId, Long studentId);
    java.util.List<GuardianStudentLink> findByGuardian_IdOrderByCreatedAtDesc(Long guardianId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select link from GuardianStudentLink link where link.id = :id")
    Optional<GuardianStudentLink> findByIdForUpdate(@Param("id") Long id);
}
