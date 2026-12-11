package com.sis.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.LocalDateTime;

@Entity
@Table(name = "identifier_sequences")
public class IdentifierSequence {

    @Id
    @Column(name = "scope_key", length = 160)
    private String scopeKey;

    @Column(name = "seed_value", nullable = false)
    private long seedValue;

    @Column(name = "current_value", nullable = false)
    private long currentValue;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();

    @Version
    private long version;

    protected IdentifierSequence() {
    }

    public String getScopeKey() {
        return scopeKey;
    }

    public long getSeedValue() {
        return seedValue;
    }

    public long getCurrentValue() {
        return currentValue;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }
}
