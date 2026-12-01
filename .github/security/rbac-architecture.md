# Institutional RBAC and Clearance Architecture

**Status: proposal for institutional review.** This design is based on the code currently in the workspace: Spring Boot 4.1.2, Java 25, MySQL with Flyway, Spring Data JPA, and static HTML/CSS/JavaScript. The earlier reference to Spring Boot 3.x does not match the project; implementation should target the repository's actual dependencies unless the project is intentionally downgraded.

## Current-State Findings

- `User.role` remains as a legacy/default role, and scoped multi-role assignments, approved grant/revoke requests, and active assignment context have been added. The remaining Admin authorization surface still requires review.
- The System Admin role cannot receive delegated permissions. New role grants prevent combining Admin with academic or finance decision roles, and authentication fails closed for legacy mixed assignments.
- Standalone Admin account creation permits only the `ADMIN` role. Student, Teacher, and institutional decision roles cannot be created through the direct account-creation route and must use the managed workflow or approved role-assignment process.
- Admin account and test-email routes require explicit `ADMIN` method authorization. Student and teacher profile-image updates are limited to the account owner or Academic Registrar; the System Admin role cannot change them through this file-upload endpoint.
- Legacy bulk grade imports are restricted to HOD or grade-approval permission authorities. HOD imports are scope-checked against the course teacher's home department; Admin, Examination Officer, and general academic-operation permissions are not substitutes for grade-approval authority.
- Reviewed academic and finance routes now keep decisions with designated roles: Admissions Officers admit students, Academic Registrars manage student and teacher profile/lifecycle writes and course-structure writes, HODs authorize retakes, and Bursars administer scholarships. The generic Admin account-restore route refuses student accounts so it cannot bypass registrar authorization. Teachers remain restricted to assigned courses; Admin cannot browse course materials or use generic file-download endpoints to read another user's files.
- Access JWTs carry an active assignment ID, and the server validates assignment ownership and status. Role switching invalidates the previous credential context.
- `AuditLog` remains limited to actor/action/details/time, but application entity callbacks, a restricted insert/read repository, and MySQL mutation-blocking triggers now enforce append-only rows. HMAC chaining, off-database retention, and production database privilege separation remain unimplemented or unverified.
- `AcademicClearanceService` now uses active fee balances and blocks registration, exam permit requests/approvals, permit use, and result publication when balances remain or an active hold exists.
- `Fee` is still not associated with an academic term, and no verified HESFB/sponsor-credit entity exists. Active legacy fees therefore remain blocking; sponsor/HESFB credit automation is not implemented.

## Target Schema

Use the existing database and Flyway. Add the schema first, backfill, verify, then switch authorization reads. Keep `users.role` during the migration as a legacy/default role; new checks must use role assignments and active session context.

| Table | Target fields and constraints | Purpose |
|---|---|---|
| `roles` | `code` primary key, `display_name`, `description`, `active`, timestamps | Role catalog. Preserve existing codes `ADMIN`, `TEACHER`, and `STUDENT`; display `ADMIN` as System Administrator and `TEACHER` as Lecturer. Add `ACADEMIC_REGISTRAR`, `BURSAR`, `HOD`, `ADMISSIONS_OFFICER`, and `EXAMINATION_OFFICER`. |
| `user_roles` | `id`, `user_id` FK, `role_code` FK, `scope_type`, nullable `scope_id`, `assigned_by`, `active`, `created_at`, `revoked_at`; indexes on user/active and role/scope | Multi-role, scoped assignments with attribution and revocation. A HOD assignment must have a department scope. |
| `role_permissions` | Existing role/permission mapping with a foreign key from role code to `roles.code`, unique `(role_code, permission_id)` | Preserve the permission catalog while enabling the new role codes. |
| `refresh_tokens` | Add nullable `active_role_assignment_id` FK | Keep the active assignment on the current refresh session. The existing single-session policy plus credential-version increments invalidates old-role access tokens immediately after switching. |
| `audit_logs` | Add `actor_user_id`, `active_role_code`, `scope_type`, `scope_id`, `action_code`, `entity_type`, `entity_id`, `correlation_id`, `old_value`, `new_value`, `ip_address`, `user_agent`, `event_hash`, `previous_event_hash`, and UTC event time | Structured, attributable audit records. Retain legacy columns during a compatibility period. |
| `financial_clearance_policies` | `id`, `policy_code`, `academic_term_id`, `minimum_paid_percent`, `effective_from`, `effective_to`, `status`, `proposed_by`, `approved_by`, timestamps | Versioned registration/exam thresholds with maker-checker approval. |
| `student_financial_credits` | `id`, `student_id`, nullable `academic_term_id`, `source_code`, `reference`, `amount`, `status`, `evidence_reference`, `verified_by`, `verified_at`, timestamps | Record HESFB/sponsor credits. Only verified credits reduce obligations; pending/rejected/reversed credits do not. |
| `fees` | Add nullable `academic_term_id` FK and an index for student/term/status | Support term-specific calculations. Legacy rows with no term remain visible as unscoped obligations until Finance reviews their mapping; do not silently discard them. |

Use integer minor currency units or `DECIMAL` consistently for calculations; never use floating point for money. Enforce unique active assignments where the same user/role/scope combination must not be duplicated. Use foreign keys and indexes for all assignment, scope, credit, and audit references.

### Assignment Backfill

1. Seed the role catalog with legacy roles and the five requested institutional roles.
2. Create one global assignment for each existing user from `users.role`; verify counts by role against the source table.
3. Keep legacy `users.role` as a compatibility/default field during rollout; do not use it as the authorization source after cutover.
4. Assign scoped roles only from reviewed staff/department records. Do not infer HOD or other privileged role assignments from titles or names.
5. Run reconciliation queries and verify that every active account has an intended assignment before enabling assignment-only authorization.

## Proposed Permission Matrix

The machine-readable proposal is [rbac-permissions.proposed.json](./rbac-permissions.proposed.json). Every permission is checked against the active assignment and resource scope. A user's other assignments do not contribute authority during the current session.

| Domain | System Admin (`ADMIN`) | Lecturer (`TEACHER`) | Student | Academic Registrar | Bursar | HOD | Admissions Officer | Examination Officer |
|---|---|---|---|---|---|---|---|---|
| Identity and role administration | Manage accounts, assign/revoke roles, configure system; no academic/finance decision permissions | None | Self profile only | Read scoped academic identities | Read finance identities | Read department identities | Read applicant identities | Read exam identities |
| Admissions | No decision authority | None | Submit/view own application | Read admitted student records | None | Read department intake reports | Review and submit admission decisions | None |
| Finance | No finance actions or override | None | Read own balance, submit payment | Read clearance result only | Manage charges, reconcile payment, verify credits, propose policy; approve only when not the proposer | Read scoped aggregate only | None | Read clearance result only |
| Course registration | No registration decisions | Read assigned sections | Request/cancel own registration within policy | Manage term and registration operations | No registration decisions | Review scoped course capacity | None | Read registration eligibility |
| Marks and grading | No mark entry, change, approval, or unlock | Enter/update assigned-course marks before lock | Read own published results | Read finalized results; manage transcript record, not marks | None | Review/approve scoped marks; no self-approval | None | Lock/publish approved result sets; no mark authorship |
| Exam permits | No permit decisions or financial override | Read assigned-course roster | Request/view own permit | Read permit status | Verify financial clearance; no exam scheduling | Read scoped permit status | None | Schedule exams and issue permits only when centralized clearance passes |
| Transcripts | No issuance or alteration | None | Request/view own transcript | Prepare and issue transcripts from finalized records | None | None | None | Read results required for finalization |
| Audit | Read security audit; cannot alter | Read own relevant activity only | Read own relevant activity only | Read relevant academic activity | Read relevant finance activity | Read scoped academic activity | Read relevant admission activity | Read relevant exam activity |

This is a least-privilege starting point, not a claim that the institution's existing policies already match it. `ADMIN` is deliberately not a business-workflow superuser. Any policy override is a separate permission, requires a reason, is audited, and must be approved by a different authorized person.

## Backend Authorization and Separation of Duties

1. **Active role is singular per session.** A user may hold multiple assignments, but each request is authorized using exactly one active assignment ID, role code, and scope. No authority union across assignments.
2. **Server-validated switching.** A role-switch operation must verify that the assignment belongs to the authenticated user, is active, and has a valid scope. Update the server-side refresh session and issue a new access token. Do not trust a role or scope supplied by browser storage.
3. **Immediate context enforcement.** The current application permits one active refresh session per user. Switching increments the credential version, revokes prior refresh tokens, and issues a token containing the selected assignment ID; the request filter validates that the assignment is still active and belongs to the user.
4. **No hierarchy-based bypass.** Remove `ADMIN > TEACHER` and `ADMIN > STUDENT`. Replace broad role checks and `PermissionSecurity` bypasses with explicit permission checks such as `@PreAuthorize("@authorization.has('finance.payment.reconcile')")`.
5. **Scope is resolved from the record.** HOD and other scoped roles are authorized by loading the target record, deriving its department/term from trusted database relationships, and comparing it to the active assignment. Never accept a client-supplied department ID as proof of scope.
6. **Maker-checker is mandatory for high-impact decisions.** The proposer cannot approve the same admission decision, financial-credit verification, clearance-policy change, mark override/unlock, or role assignment. Check actor IDs inside the transaction and audit both stages.
7. **Centralized financial clearance.** Registration and exam permit services call one clearance service. It blocks active holds; calculates eligible obligations and verified credits in exact currency units; applies the effective, approved policy; and returns a reason-coded decision. Pending sponsor credits do not count.
8. **Auditing is part of the transaction.** Record actor, active role/scope, action, affected entity, before/after values, reason, correlation ID, and timestamp. Fail the consequential operation if its audit insert fails.
9. **Concurrency controls.** Use database transactions and pessimistic locks or conditional updates for approval transitions, credits, role assignments, and policy activation to prevent duplicate or conflicting decisions.

### Tamper-Evident Audit Controls

- Application-level audit persistence is append-only: the repository exposes reads and inserts only, and entity callbacks reject JPA updates/deletes. MySQL `BEFORE UPDATE` and `BEFORE DELETE` triggers provide database-level row-mutation protection.
- Production grants still need verification: the application database principal should have `SELECT` and `INSERT`, but not `UPDATE`, `DELETE`, `TRUNCATE`, or DDL rights on audit storage. Run schema changes under a separate migration principal. MySQL deployments with binary logging must enable `log_bin_trust_function_creators` or grant the migration principal an approved equivalent before applying the trigger migration.
- Hash a canonical serialization of each event with an HMAC key held outside the database; include the previous event hash and stable event identity. Validate the chain in a scheduled integrity check and alert on a mismatch.
- A database administrator can still bypass triggers or destroy the database. Export/replicate audit events to separately controlled, retention-locked storage for stronger evidence; database triggers alone are not a complete immutability guarantee.
- Scheduled automation now uses database leases and centralized failure handling: exceptions release the lease, write an append-only audit event, and create a deduplicated System notification for active portal-setting/Admin recipients. Lock contention skips the job rather than starting duplicate processing.

## Financial Clearance Recommendation

**Approved and implemented baseline:** require 100% of active fee balances to be covered for course registration and exam permits. Active financial holds block independently of the calculated amount. The same calculation also gates result publication.

Calculate:

`outstanding = active charges - confirmed payment allocations - completed refunds - active approved waivers`

Only active charges are included; new draft charges do not block. Existing active fees have no term mapping and therefore remain outstanding until paid, waived, or otherwise resolved. The system currently has no sponsor-credit model; no sponsor credit is applied. HESFB credits remain manual in this release, as approved.

This implementation does not claim to verify HESFB eligibility or disbursements automatically. Term-specific clearance policies and verified sponsor credits require additional schema and Finance review.

## Admin and Active-Role UI Structure

Keep the existing static HTML/CSS/JavaScript stack; do not add a frontend framework solely for RBAC.

- **System Administration / Access Management:** user search, role assignment/revocation, scope selection, expiration, assignment history, and pending approvals. Role changes are auditable and require a second authorized administrator.
- **Header role switcher:** show the active role and scope; list only the user's active assignments; require explicit selection; show a confirmation when the destination role changes available tasks. Refresh tokens server-side and display the active context from the authenticated API response.
- **Role-specific workspaces:** show only actions the backend grants. The UI is convenience, not an authorization boundary.
- **Existing Admin Action Queue:** add review items for role assignments, admission decisions, credit verification, clearance-policy changes, grade unlocks, and other maker-checker actions. Show owner, deadline, status, and review history.
- **Clearance explanation:** show a reason code and itemized eligible balance/verified credits to authorized users; students receive a clear status and next action without internal audit details.
- **Audit view:** searchable, read-only log with actor, role/scope, action, time, entity, and approval chain. No edit/delete controls.

## Phased Implementation and Release Gates

1. Add role catalog, assignment, scope, refresh-session context, finance-credit/policy, term-link, and audit migrations. Test migration and assignment backfill on a production-like database copy.
2. Implement role/permission catalog, permission checks, active role/scope resolution, session switching, and removal of inherited admin authority.
3. Add maker-checker services and append-only structured audit with database triggers and external key configuration.
4. Centralize clearance and connect registration and exam permit decisions; provide explicit handling for legacy unscoped fees.
5. Implement the access-management, role-switcher, approval-queue, and audit UI.
6. Run targeted authorization, scoping, session-switch, migration, concurrency, clearance, and UI tests. Review the permission matrix and finance policy with institutional owners.
7. Deploy only after the above gates pass, a staging review succeeds, and operational database privileges/key management are configured. No deployment is part of this proposal.

## Decisions Required Before Implementation

1. Approve or change the proposed 100% registration and exam-permit thresholds.
2. Confirm that HESFB/sponsor credits are manually verified in the initial release; an automated integration requires an institution-approved provider and contract.
3. Confirm that legacy fees without a term remain blocking until Finance maps them, rather than being ignored or assigned to an assumed term.
4. Confirm that the System Administrator role cannot perform academic or financial decisions and that the listed maker-checker actions require two distinct people.
5. Confirm the role assignment mapping for existing `ADMIN`, `TEACHER`, and `STUDENT` accounts before the backfill is enabled.
