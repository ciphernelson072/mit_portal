INSERT IGNORE INTO admission_document_requirements
    (name, description, required, active, sort_order)
VALUES
    ('UCE certificate/result slip',
     'Upload the relevant UNEB UCE/S4 certificate or verified result slip.',
     FALSE, TRUE, 1),
    ('UACE certificate/result slip',
     'Upload the relevant UNEB UACE/S6 certificate or verified result slip.',
     FALSE, TRUE, 2);

CREATE TABLE IF NOT EXISTS admission_qualifications (
    id BIGINT NOT NULL AUTO_INCREMENT,
    application_id BIGINT NOT NULL,
    qualification_level VARCHAR(20) NOT NULL,
    index_number VARCHAR(30) NULL,
    examination_year INT NULL,
    passed_subject_count INT NULL,
    principal_pass_count INT NULL,
    subject_results TEXT NULL,
    evidence_document_id BIGINT NULL,
    evidence_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    recommended_route VARCHAR(20) NOT NULL DEFAULT 'MANUAL_REVIEW',
    eligible BOOLEAN NOT NULL DEFAULT FALSE,
    policy_version VARCHAR(40) NOT NULL DEFAULT 'UG_ENTRY_V1',
    rule_outcome TEXT NULL,
    review_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    reviewed_by VARCHAR(100) NULL,
    reviewed_at DATETIME NULL,
    review_note TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT uk_admission_qualification_application UNIQUE (application_id),
    CONSTRAINT fk_admission_qualification_application FOREIGN KEY (application_id)
        REFERENCES admission_applications (id) ON DELETE CASCADE,
    INDEX idx_admission_qualification_route (recommended_route, review_status)
);

CREATE TABLE IF NOT EXISTS admission_entry_policies (
    id BIGINT NOT NULL AUTO_INCREMENT,
    qualification_level VARCHAR(20) NOT NULL,
    award_type VARCHAR(20) NOT NULL,
    minimum_passed_subjects INT NULL,
    minimum_principal_passes INT NULL,
    policy_version VARCHAR(40) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    approved_by VARCHAR(200) NULL,
    approval_reference VARCHAR(200) NULL,
    effective_academic_year_id BIGINT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT uk_admission_entry_policy UNIQUE
        (qualification_level, award_type, policy_version, effective_academic_year_id),
    INDEX idx_admission_entry_policy_lookup
        (qualification_level, award_type, active, effective_academic_year_id)
);

INSERT IGNORE INTO admission_entry_policies
    (qualification_level, award_type, minimum_passed_subjects, minimum_principal_passes,
     policy_version, active, approved_by, approval_reference)
VALUES
    ('UCE', 'CERTIFICATE', 5, NULL, 'UG_ENTRY_V1_PROVISIONAL', TRUE, NULL,
     'Pending institutional/senate approval'),
    ('UACE', 'DIPLOMA', NULL, 1, 'UG_ENTRY_V1_PROVISIONAL', TRUE, NULL,
     'Pending institutional/senate approval'),
    ('UACE', 'BACHELOR', NULL, 2, 'UG_ENTRY_V1_PROVISIONAL', TRUE, NULL,
     'Pending institutional/senate approval');
