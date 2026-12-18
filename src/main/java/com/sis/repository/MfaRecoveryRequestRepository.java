package com.sis.repository;

import com.sis.entity.MfaRecoveryRequest;
import com.sis.entity.MfaRecoveryRequestStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface MfaRecoveryRequestRepository extends JpaRepository<MfaRecoveryRequest, Long> {
    boolean existsByTargetUser_IdAndStatus(Long targetUserId, MfaRecoveryRequestStatus status);

    List<MfaRecoveryRequest> findTop100ByOrderByProposedAtDescIdDesc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select request from MfaRecoveryRequest request where request.id = :id")
    Optional<MfaRecoveryRequest> findByIdForUpdate(@Param("id") Long id);
}
