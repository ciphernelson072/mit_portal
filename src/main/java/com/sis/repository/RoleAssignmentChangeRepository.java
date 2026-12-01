package com.sis.repository;

import com.sis.entity.RoleAssignmentChange;
import com.sis.entity.RoleAssignmentChangeStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface RoleAssignmentChangeRepository extends JpaRepository<RoleAssignmentChange, Long> {
    List<RoleAssignmentChange> findByStatusOrderByProposedAtAscIdAsc(RoleAssignmentChangeStatus status);

    boolean existsByTargetUserIdAndRoleAndScopeTypeAndScopeIdAndStatus(
            Long targetUserId, com.sis.entity.Role role, String scopeType, Long scopeId,
            RoleAssignmentChangeStatus status);

    boolean existsByAssignmentIdAndStatus(Long assignmentId, RoleAssignmentChangeStatus status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select change from RoleAssignmentChange change where change.id = :id")
    Optional<RoleAssignmentChange> findByIdForUpdate(@Param("id") Long id);
}
