package com.sis.repository;

import com.sis.entity.Role;
import com.sis.entity.User;
import com.sis.entity.UserRoleAssignment;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.List;

public interface UserRoleAssignmentRepository extends JpaRepository<UserRoleAssignment, Long> {
    @Query("select user from User user where user.isActive = true and not exists "
            + "(select assignment.id from UserRoleAssignment assignment "
            + "where assignment.user = user and assignment.active = true)")
    List<User> findUsersWithoutActiveAssignments();

    List<UserRoleAssignment> findByUserIdAndActiveTrueOrderByRoleAscScopeTypeAscScopeIdAsc(Long userId);

    Optional<UserRoleAssignment> findByIdAndUserIdAndActiveTrue(Long id, Long userId);

    Optional<UserRoleAssignment> findByUserIdAndRoleAndScopeTypeAndScopeIdAndActiveTrue(
            Long userId, Role role, String scopeType, Long scopeId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select assignment from UserRoleAssignment assignment where assignment.id = :id")
    Optional<UserRoleAssignment> findByIdForUpdate(@Param("id") Long id);
}
