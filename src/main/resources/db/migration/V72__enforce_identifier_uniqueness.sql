ALTER TABLE users
  MODIFY COLUMN user_identifier VARCHAR(40) NOT NULL,
  MODIFY COLUMN identifier_issued_at DATETIME NOT NULL;

ALTER TABLE fees
  MODIFY COLUMN invoice_number VARCHAR(80) NOT NULL;

ALTER TABLE payment_transactions
  MODIFY COLUMN receipt_number VARCHAR(80) NOT NULL;

ALTER TABLE user_role_assignments
  MODIFY COLUMN assignment_identifier VARCHAR(100) NOT NULL;

SET @user_identifier_constraint_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'users'
    AND CONSTRAINT_NAME = 'uk_user_identifier' AND CONSTRAINT_TYPE = 'UNIQUE'
);
SET @user_identifier_constraint_sql = IF(
  @user_identifier_constraint_exists = 0,
  'ALTER TABLE users ADD CONSTRAINT uk_user_identifier UNIQUE (user_identifier)',
  'SELECT 1'
);
PREPARE stmt FROM @user_identifier_constraint_sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @fee_invoice_constraint_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'fees'
    AND CONSTRAINT_NAME = 'uk_fee_invoice_number' AND CONSTRAINT_TYPE = 'UNIQUE'
);
SET @fee_invoice_constraint_sql = IF(
  @fee_invoice_constraint_exists = 0,
  'ALTER TABLE fees ADD CONSTRAINT uk_fee_invoice_number UNIQUE (invoice_number)',
  'SELECT 1'
);
PREPARE stmt FROM @fee_invoice_constraint_sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @receipt_constraint_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'payment_transactions'
    AND CONSTRAINT_NAME = 'uk_payment_receipt_number' AND CONSTRAINT_TYPE = 'UNIQUE'
);
SET @receipt_constraint_sql = IF(
  @receipt_constraint_exists = 0,
  'ALTER TABLE payment_transactions ADD CONSTRAINT uk_payment_receipt_number UNIQUE (receipt_number)',
  'SELECT 1'
);
PREPARE stmt FROM @receipt_constraint_sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @role_assignment_constraint_exists = (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
  WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'user_role_assignments'
    AND CONSTRAINT_NAME = 'uk_role_assignment_identifier' AND CONSTRAINT_TYPE = 'UNIQUE'
);
SET @role_assignment_constraint_sql = IF(
  @role_assignment_constraint_exists = 0,
  'ALTER TABLE user_role_assignments ADD CONSTRAINT uk_role_assignment_identifier UNIQUE (assignment_identifier)',
  'SELECT 1'
);
PREPARE stmt FROM @role_assignment_constraint_sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
