package com.sis.controller;

import com.sis.dto.*;
import com.sis.service.RoleAssignmentChangeService;
import com.sis.service.UserRoleAssignmentService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/admin/role-assignments")
@PreAuthorize("@permissionSecurity.canManageRolePermissions()")
public class RoleAssignmentAdminController {

    private final RoleAssignmentChangeService changes;
    private final UserRoleAssignmentService assignments;

    public RoleAssignmentAdminController(RoleAssignmentChangeService changes,
                                         UserRoleAssignmentService assignments) {
        this.changes = changes;
        this.assignments = assignments;
    }

    @GetMapping("/users/{userId}")
    public List<RoleAssignmentDto> assignments(@PathVariable Long userId) {
        try {
            return changes.assignmentsForUser(userId);
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, ex.getMessage(), ex);
        }
    }

    @GetMapping("/requests")
    public List<RoleAssignmentChangeDto> pendingRequests() {
        return changes.pendingChanges();
    }

    @PostMapping("/requests/grant")
    @ResponseStatus(HttpStatus.CREATED)
    public RoleAssignmentChangeDto proposeGrant(@Valid @RequestBody CreateRoleAssignmentChangeRequest request) {
        return changes.proposeGrant(request, currentUsername());
    }

    @PostMapping("/requests/provision")
    @ResponseStatus(HttpStatus.CREATED)
    public RoleAssignmentChangeDto provisionOperationalAccount(
            @Valid @RequestBody ProvisionOperationalAccountRequest request) {
        return changes.provisionOperationalAccount(request, currentUsername());
    }

    @PostMapping("/requests/revoke")
    @ResponseStatus(HttpStatus.CREATED)
    public RoleAssignmentChangeDto proposeRevoke(@Valid @RequestBody RevokeRoleAssignmentRequest request) {
        return changes.proposeRevoke(request.assignmentId(), request.reason(), currentUsername());
    }

    @PostMapping("/requests/{changeId}/approve")
    public RoleAssignmentChangeDto approve(@PathVariable Long changeId) {
        return changes.approve(changeId, currentUsername());
    }

    @PostMapping("/requests/{changeId}/reject")
    public RoleAssignmentChangeDto reject(@PathVariable Long changeId,
                                          @Valid @RequestBody RejectRoleAssignmentChangeRequest request) {
        return changes.reject(changeId, request.reason(), currentUsername());
    }

    private String currentUsername() {
        return SecurityContextHolder.getContext().getAuthentication().getName();
    }
}
