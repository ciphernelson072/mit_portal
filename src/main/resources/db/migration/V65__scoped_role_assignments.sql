CREATE TABLE IF NOT EXISTS roles (
    code VARCHAR(50) NOT NULL PRIMARY KEY,
    display_name VARCHAR(100) NOT NULL,
    active TINYINT(1) NOT NULL DEFAULT 1
);

INSERT IGNORE INTO roles (code, display_name) VALUES
    ('ADMIN', 'System Administrator'),
    ('TEACHER', 'Lecturer'),
    ('STUDENT', 'Student'),
    ('ACADEMIC_REGISTRAR', 'Academic Registrar'),
    ('BURSAR', 'Bursar / Finance Officer'),
    ('HOD', 'Head of Department'),
    ('ADMISSIONS_OFFICER', 'Admissions Officer'),
    ('EXAMINATION_OFFICER', 'Examination Officer');

CREATE TABLE IF NOT EXISTS user_role_assignments (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    role_code VARCHAR(50) NOT NULL,
    scope_type VARCHAR(30) NOT NULL DEFAULT 'GLOBAL',
    scope_id BIGINT NOT NULL DEFAULT 0,
    assigned_by BIGINT NULL,
    active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    revoked_at DATETIME NULL,
    CONSTRAINT fk_user_role_assignment_user FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT fk_user_role_assignment_role FOREIGN KEY (role_code) REFERENCES roles(code),
    CONSTRAINT fk_user_role_assignment_actor FOREIGN KEY (assigned_by) REFERENCES users(id),
    CONSTRAINT uk_user_role_assignment_scope UNIQUE (user_id, role_code, scope_type, scope_id),
    INDEX idx_user_role_assignment_active (user_id, active),
    INDEX idx_role_assignment_scope (role_code, scope_type, scope_id, active)
);

INSERT IGNORE INTO user_role_assignments (user_id, role_code, scope_type, scope_id, active)
SELECT id, role, 'GLOBAL', 0, 1
FROM users;

SET @active_role_assignment_column_exists =
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'refresh_tokens'
       AND COLUMN_NAME = 'active_role_assignment_id');
SET @active_role_assignment_column_sql =
    IF(@active_role_assignment_column_exists = 0,
       'ALTER TABLE refresh_tokens ADD COLUMN active_role_assignment_id BIGINT NULL',
       'SELECT 1');
PREPARE active_role_assignment_column_stmt FROM @active_role_assignment_column_sql;
EXECUTE active_role_assignment_column_stmt;
DEALLOCATE PREPARE active_role_assignment_column_stmt;

SET @active_role_assignment_constraint_exists =
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
     WHERE CONSTRAINT_SCHEMA = DATABASE()
       AND TABLE_NAME = 'refresh_tokens'
       AND CONSTRAINT_NAME = 'fk_refresh_token_active_role_assignment');
SET @active_role_assignment_constraint_sql =
    IF(@active_role_assignment_constraint_exists = 0,
       'ALTER TABLE refresh_tokens ADD CONSTRAINT fk_refresh_token_active_role_assignment FOREIGN KEY (active_role_assignment_id) REFERENCES user_role_assignments(id)',
       'SELECT 1');
PREPARE active_role_assignment_constraint_stmt FROM @active_role_assignment_constraint_sql;
EXECUTE active_role_assignment_constraint_stmt;
DEALLOCATE PREPARE active_role_assignment_constraint_stmt;

UPDATE refresh_tokens rt
JOIN users u ON u.id = rt.user_id
JOIN user_role_assignments assignment
    ON assignment.user_id = u.id
    AND assignment.role_code = u.role
    AND assignment.scope_type = 'GLOBAL'
    AND assignment.scope_id = 0
    AND assignment.active = 1
SET rt.active_role_assignment_id = assignment.id
WHERE rt.revoked = 0;

