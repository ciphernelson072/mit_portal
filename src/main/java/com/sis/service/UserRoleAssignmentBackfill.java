package com.sis.service;

import com.sis.repository.UserRoleAssignmentRepository;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

@Component
public class UserRoleAssignmentBackfill {

    private final UserRoleAssignmentRepository assignmentRepository;
    private final UserRoleAssignmentService assignmentService;

    public UserRoleAssignmentBackfill(UserRoleAssignmentRepository assignmentRepository,
                                      UserRoleAssignmentService assignmentService) {
        this.assignmentRepository = assignmentRepository;
        this.assignmentService = assignmentService;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void backfillLegacyAssignments() {
        assignmentRepository.findUsersWithoutActiveAssignments()
                .forEach(assignmentService::ensureLegacyDefault);
    }
}
