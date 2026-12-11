# Hierarchical identifier system

The database primary key remains the immutable internal relationship key. Human-readable identifiers are separate, unique business identifiers. Identifiers are never reused; issued financial documents are voided/cancelled rather than deleted.

| Record / role | Canonical format | Sequence scope / lifecycle |
|---|---|---|
| User account (all roles) | `MIT-U-YYYY-NNNNNN` | Calendar year; immutable after issue |
| Applicant account | Same user account format | Created inactive when a new application is submitted; one-time email link sets the password |
| Application | `APP-YYYY-NNNNNN` | Start year of the academic year; linked to the submitting account when authenticated |
| Student registration | `MIT/YY/PROGRAM/NNNN` | Start year + validated program code; assigned at enrollment, retained across transfers |
| Employee profile | `MIT-EMP-YYYY-NNNNNN` | Hire year; employee number is distinct from the user account ID |
| Role assignment | `<ROLE>-<UNIT>-YYYY-NNNN` | Role + organizational unit + assignment year; distinct from the account ID |
| Invoice | `INV-YYYY-NNNNNN` | Calendar year; durable issuance record |
| Receipt | `RCT-YYYY-NNNNNN` | Calendar year; durable issuance record created on payment confirmation |

Role codes are `SYS` (administrator), `LEC` (teacher/lecturer), `STU` (student), `REG` (registrar), `FIN` (bursar/finance), `HOD`, `ADMO` (admissions), `EXAM` (examinations), `APP` (applicant), and `GRD` (guardian). Role-assignment unit codes use the existing department code, `ADM` for admissions, and `HQ` for global roles.

Legacy application, student, employee, invoice, and receipt values are retained in the identifier alias table for lookup. Public document verification returns only the document number, type, status, validity, and issue/void timestamps; the verification token is a random, unguessable value.

## Production rollout

1. Back up the database and rehearse Flyway migrations V70–V72 against a production-like copy.
2. Before V71, map every existing student to a valid `StudentProgram` with a valid program code and academic year. V71 intentionally stops with the affected student IDs if that data is incomplete or invalid.
3. Check role-assignment scope/role values and ensure all historical fees, payments, and users are in a consistent state. Do not edit issued numbers manually.
4. Deploy the application and let Flyway apply V70 (new tables/columns), V71 (canonical backfill and aliases), then V72 (unique and non-null enforcement). Confirm all three are successful before opening traffic.
5. Verify unique/non-null values and reconciliation counts for users, students, assignments, fees, payments, and document issuances. Test applicant activation email delivery, authenticated application association, guardian approval, and public document verification.
6. Configure `identifiers.default-seed` only for new sequence scopes. Never lower an existing sequence value. Allocation inserts the initial sequence row or locks an existing row with `SELECT ... FOR UPDATE`, increments it, and commits within the caller's transaction; verify this locking behavior on the production MySQL/TiDB version during rehearsal.

Formats are institution-defined conventions, not a claim that NCHE mandates these exact patterns. Confirm the fiscal-year policy before changing financial document year scopes.
