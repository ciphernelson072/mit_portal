ALTER TABLE users
    ADD COLUMN mfa_reenrollment_required TINYINT(1) NOT NULL DEFAULT 0;

INSERT IGNORE INTO roles (code, display_name) VALUES
    ('SECURITY_ADMIN', 'Security Administrator');

CREATE TABLE mfa_recovery_requests (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    target_user_id BIGINT NOT NULL,
    proposed_by BIGINT NOT NULL,
    reviewed_by BIGINT NULL,
    ticket_reference VARCHAR(100) NOT NULL,
    reason VARCHAR(1000) NOT NULL,
    review_note VARCHAR(1000) NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    proposed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at DATETIME NULL,
    CONSTRAINT fk_mfa_recovery_target FOREIGN KEY (target_user_id) REFERENCES users(id),
    CONSTRAINT fk_mfa_recovery_proposer FOREIGN KEY (proposed_by) REFERENCES users(id),
    CONSTRAINT fk_mfa_recovery_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id),
    INDEX idx_mfa_recovery_request_status_time (status, proposed_at),
    INDEX idx_mfa_recovery_request_target_status (target_user_id, status)
);
