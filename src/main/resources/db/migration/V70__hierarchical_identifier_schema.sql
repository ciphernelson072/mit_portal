ALTER TABLE users
  ADD COLUMN user_identifier VARCHAR(40) NULL,
  ADD COLUMN identifier_issued_at DATETIME NULL;

ALTER TABLE students
  MODIFY COLUMN registration_number VARCHAR(80) NOT NULL;

ALTER TABLE fees
  ADD COLUMN invoice_number VARCHAR(80) NULL;

ALTER TABLE payment_transactions
  ADD COLUMN receipt_number VARCHAR(80) NULL;

ALTER TABLE admission_applications
  ADD COLUMN applicant_user_id BIGINT NULL;

ALTER TABLE user_role_assignments
  ADD COLUMN assignment_identifier VARCHAR(100) NULL;

CREATE TABLE identifier_sequences (
  scope_key VARCHAR(160) NOT NULL,
  seed_value BIGINT NOT NULL,
  current_value BIGINT NOT NULL,
  updated_at DATETIME NOT NULL,
  version BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (scope_key)
);

CREATE TABLE identifier_aliases (
  id BIGINT NOT NULL AUTO_INCREMENT,
  alias_value VARCHAR(120) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id BIGINT NOT NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT uk_identifier_alias_value UNIQUE (alias_value),
  KEY idx_identifier_alias_owner (entity_type, entity_id)
);

CREATE TABLE document_issuances (
  id BIGINT NOT NULL AUTO_INCREMENT,
  document_type VARCHAR(20) NOT NULL,
  document_number VARCHAR(80) NOT NULL,
  source_type VARCHAR(40) NOT NULL,
  source_id BIGINT NOT NULL,
  verification_token VARCHAR(64) NOT NULL,
  issued_at DATETIME NOT NULL,
  status VARCHAR(20) NOT NULL,
  voided_at DATETIME NULL,
  voided_by VARCHAR(255) NULL,
  void_reason VARCHAR(500) NULL,
  PRIMARY KEY (id),
  CONSTRAINT uk_document_number UNIQUE (document_number),
  CONSTRAINT uk_document_source UNIQUE (document_type, source_type, source_id),
  CONSTRAINT uk_document_verification_token UNIQUE (verification_token),
  KEY idx_document_issue_date (document_type, issued_at)
);

CREATE TABLE account_activation_tokens (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  token_hash VARCHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  consumed_at DATETIME NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT uk_activation_token_hash UNIQUE (token_hash),
  CONSTRAINT uk_activation_user UNIQUE (user_id),
  CONSTRAINT fk_activation_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE guardian_profiles (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  full_name VARCHAR(200) NOT NULL,
  phone VARCHAR(30) NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT uk_guardian_profile_user UNIQUE (user_id),
  CONSTRAINT fk_guardian_profile_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE guardian_student_links (
  id BIGINT NOT NULL AUTO_INCREMENT,
  guardian_id BIGINT NOT NULL,
  student_id BIGINT NOT NULL,
  relationship_type VARCHAR(40) NOT NULL,
  status VARCHAR(20) NOT NULL,
  created_at DATETIME NOT NULL,
  reviewed_at DATETIME NULL,
  reviewed_by BIGINT NULL,
  review_note VARCHAR(500) NULL,
  PRIMARY KEY (id),
  CONSTRAINT uk_guardian_student_link UNIQUE (guardian_id, student_id),
  CONSTRAINT fk_guardian_link_guardian FOREIGN KEY (guardian_id) REFERENCES guardian_profiles(id),
  CONSTRAINT fk_guardian_link_student FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_guardian_link_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id),
  KEY idx_guardian_link_student_status (student_id, status),
  KEY idx_guardian_link_guardian_status (guardian_id, status)
);
