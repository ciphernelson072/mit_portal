package com.sis.service;

import com.sis.entity.Role;
import com.sis.entity.User;
import com.sis.entity.UserRoleAssignment;
import com.sis.repository.UserRoleAssignmentRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.time.LocalDateTime;

@Service
@Transactional
public class UserRoleAssignmentService {

    private final UserRoleAssignmentRepository assignments;
    private final RoleAssignmentIdentifierService assignmentIdentifiers;

    public UserRoleAssignmentService(UserRoleAssignmentRepository assignments,
                                     RoleAssignmentIdentifierService assignmentIdentifiers) {
        this.assignments = assignments;
        this.assignmentIdentifiers = assignmentIdentifiers;
    }

    @Transactional(readOnly = true)
    public List<UserRoleAssignment> activeAssignments(Long userId) {
        return assignments.findByUserIdAndActiveTrueOrderByRoleAscScopeTypeAscScopeIdAsc(userId);
    }

    @Transactional(readOnly = true)
    public UserRoleAssignment requireActiveAssignment(Long userId, Long assignmentId) {
        if (userId == null || assignmentId == null) {
            throw new IllegalArgumentException("User and role assignment are required");
        }
        return assignments.findByIdAndUserIdAndActiveTrue(assignmentId, userId)
                .orElseThrow(() -> new IllegalArgumentException("Active role assignment not found"));
    }

    public UserRoleAssignment ensureLegacyDefault(User user) {
        if (user == null || user.getId() == null || user.getRole() == null) {
            throw new IllegalArgumentException("A persisted user with a legacy role is required");
        }
        List<UserRoleAssignment> active = activeAssignments(user.getId());
        if (active.isEmpty()) {
            UserRoleAssignment assignment = new UserRoleAssignment(
                    user, user.getRole(), "GLOBAL", 0L, null);
            assignmentIdentifiers.assign(assignment);
            return assignments.save(assignment);
        }
        return active.stream()
                .filter(assignment -> assignment.getRole() == user.getRole()
                        && "GLOBAL".equals(assignment.getScopeType())
                        && Long.valueOf(0L).equals(assignment.getScopeId()))
                .findFirst()
                .orElse(active.get(0));
    }

    public void promoteApplicantToStudent(User user) {
        if (user == null || user.getId() == null || user.getRole() != Role.APPLICANT) {
            throw new IllegalArgumentException("Only a persisted applicant account can be enrolled as a student");
        }
        List<UserRoleAssignment> active = activeAssignments(user.getId());
        for (UserRoleAssignment assignment : active) {
            if (assignment.getRole() == Role.APPLICANT) {
                assignment.revoke(LocalDateTime.now());
                assignments.save(assignment);
            }
        }
        UserRoleAssignment studentAssignment = assignments
                .findByUserIdAndRoleAndScopeTypeAndScopeIdAndActiveTrue(
                        user.getId(), Role.STUDENT, "GLOBAL", 0L)
                .orElseGet(() -> new UserRoleAssignment(user, Role.STUDENT, "GLOBAL", 0L, null));
        assignmentIdentifiers.assign(studentAssignment);
        assignments.save(studentAssignment);
        user.setRole(Role.STUDENT);
    }
}
