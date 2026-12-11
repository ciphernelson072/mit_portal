package com.sis.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "user_role_assignments", uniqueConstraints = @UniqueConstraint(
        name = "uk_user_role_assignment_scope",
        columnNames = {"user_id", "role_code", "scope_type", "scope_id"}),
        indexes = {
                @Index(name = "idx_user_role_assignment_active", columnList = "user_id,active"),
                @Index(name = "idx_role_assignment_scope", columnList = "role_code,scope_type,scope_id,active")
        })
public class UserRoleAssignment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(name = "role_code", nullable = false, length = 50)
    private Role role;

    @Column(name = "assignment_identifier", unique = true, length = 100)
    private String assignmentIdentifier;

    @Column(name = "scope_type", nullable = false, length = 30)
    private String scopeType = "GLOBAL";

    @Column(name = "scope_id", nullable = false)
    private Long scopeId = 0L;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_by")
    private User assignedBy;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "revoked_at")
    private LocalDateTime revokedAt;

    protected UserRoleAssignment() {
    }

    public UserRoleAssignment(User user, Role role, String scopeType, Long scopeId, User assignedBy) {
        this.user = user;
        this.role = role;
        this.scopeType = scopeType;
        this.scopeId = scopeId;
        this.assignedBy = assignedBy;
    }

    public Long getId() {
        return id;
    }

    public User getUser() {
        return user;
    }

    public Role getRole() {
        return role;
    }

    public String getAssignmentIdentifier() {
        return assignmentIdentifier;
    }

    public void setAssignmentIdentifier(String assignmentIdentifier) {
        this.assignmentIdentifier = assignmentIdentifier;
    }

    public String getScopeType() {
        return scopeType;
    }

    public Long getScopeId() {
        return scopeId;
    }

    public User getAssignedBy() {
        return assignedBy;
    }

    public boolean isActive() {
        return active;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getRevokedAt() {
        return revokedAt;
    }

    public void revoke(LocalDateTime revokedAt) {
        this.active = false;
        this.revokedAt = revokedAt;
    }
}
