ALTER TABLE users
  MODIFY COLUMN user_identifier VARCHAR(40) NOT NULL,
  ADD CONSTRAINT uk_user_identifier UNIQUE (user_identifier);

ALTER TABLE fees
  MODIFY COLUMN invoice_number VARCHAR(80) NOT NULL,
  ADD CONSTRAINT uk_fee_invoice_number UNIQUE (invoice_number);

ALTER TABLE payment_transactions
  MODIFY COLUMN receipt_number VARCHAR(80) NOT NULL,
  ADD CONSTRAINT uk_payment_receipt_number UNIQUE (receipt_number);

ALTER TABLE user_role_assignments
  MODIFY COLUMN assignment_identifier VARCHAR(100) NOT NULL,
  ADD CONSTRAINT uk_role_assignment_identifier UNIQUE (assignment_identifier);
