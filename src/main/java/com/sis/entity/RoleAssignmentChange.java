package com.sis.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "role_assignment_changes", indexes = {
        @Index(name = "idx_role_change_status_time", columnList = "status,proposed_at"),
        @Index(name = "idx_role_change_target_status", columnList = "target_user_id,status")
})
public class RoleAssignmentChange {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "target_user_id", nullable = false)
    private User targetUser;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assignment_id")
    private UserRoleAssignment assignment;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private RoleAssignmentChangeAction action;

    @Enumerated(EnumType.STRING)
    @Column(name = "role_code", length = 50)
    private Role role;

    @Column(name = "scope_type", length = 30)
    private String scopeType;

    @Column(name = "scope_id")
    private Long scopeId;

    @Column(nullable = false, length = 1000)
    private String reason;

    @Column(name = "review_note", length = 1000)
    private String reviewNote;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private RoleAssignmentChangeStatus status = RoleAssignmentChangeStatus.PENDING;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "proposed_by", nullable = false)
    private User proposedBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "approved_by")
    private User approvedBy;

    @Column(name = "proposed_at", nullable = false)
    private LocalDateTime proposedAt = LocalDateTime.now();

    @Column(name = "resolved_at")
    private LocalDateTime resolvedAt;

    protected RoleAssignmentChange() {
    }

    public RoleAssignmentChange(User targetUser, UserRoleAssignment assignment,
                                RoleAssignmentChangeAction action, Role role,
                                String scopeType, Long scopeId, String reason, User proposedBy) {
        this.targetUser = targetUser;
        this.assignment = assignment;
        this.action = action;
        this.role = role;
        this.scopeType = scopeType;
        this.scopeId = scopeId;
        this.reason = reason;
        this.proposedBy = proposedBy;
    }

    public Long getId() {
        return id;
    }

    public User getTargetUser() {
        return targetUser;
    }

    public UserRoleAssignment getAssignment() {
        return assignment;
    }

    public RoleAssignmentChangeAction getAction() {
        return action;
    }

    public Role getRole() {
        return role;
    }

    public String getScopeType() {
        return scopeType;
    }

    public Long getScopeId() {
        return scopeId;
    }

    public String getReason() {
        return reason;
    }

    public String getReviewNote() {
        return reviewNote;
    }

    public RoleAssignmentChangeStatus getStatus() {
        return status;
    }

    public User getProposedBy() {
        return proposedBy;
    }

    public User getApprovedBy() {
        return approvedBy;
    }

    public LocalDateTime getProposedAt() {
        return proposedAt;
    }

    public LocalDateTime getResolvedAt() {
        return resolvedAt;
    }

    public void resolve(RoleAssignmentChangeStatus result, User approver, String reviewNote,
                        LocalDateTime resolvedAt) {
        if (status != RoleAssignmentChangeStatus.PENDING) {
            throw new IllegalStateException("Only pending role changes can be resolved");
        }
        status = result;
        approvedBy = approver;
        this.reviewNote = reviewNote;
        this.resolvedAt = resolvedAt;
    }
}
