package com.sis.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.LocalDateTime;

@Entity
@Table(name = "identifier_aliases",
        uniqueConstraints = @UniqueConstraint(name = "uk_identifier_alias_value", columnNames = "alias_value"),
        indexes = @Index(name = "idx_identifier_alias_owner", columnList = "entity_type,entity_id"))
public class IdentifierAlias {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "alias_value", nullable = false, length = 120)
    private String aliasValue;

    @Column(name = "entity_type", nullable = false, length = 40)
    private String entityType;

    @Column(name = "entity_id", nullable = false)
    private Long entityId;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    protected IdentifierAlias() {
    }

    public IdentifierAlias(String aliasValue, String entityType, Long entityId) {
        this.aliasValue = aliasValue;
        this.entityType = entityType;
        this.entityId = entityId;
    }

    public Long getId() {
        return id;
    }

    public String getAliasValue() {
        return aliasValue;
    }

    public String getEntityType() {
        return entityType;
    }

    public Long getEntityId() {
        return entityId;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
