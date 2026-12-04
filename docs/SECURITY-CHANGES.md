# Security Changes Summary

## Role-aware staff workbench and scoped access (2 December 2026)

The unified and staff sign-in flows now route all five institutional roles
(Academic Registrar, Bursar, HOD, Admissions Officer, and Examination Officer)
to the shared Operations workbench. The admin, teacher, student, and operations
headers expose a role switcher only when the authenticated user's active
assignment list contains multiple entries. Assignment choices come from
`GET /api/auth/role-assignments`; a switch is posted by assignment ID and the
server verifies ownership, active state, scope, and MFA policy before issuing
the new session. Browser storage remains a UI hint and is not an authorization
source.

Operations workflow visibility now follows authorities returned by the server;
the former blanket `ADMIN` visibility bypass was removed. Department-scoped HOD
grade queues and review actions are limited to grades taught within the active
department. Bursar report access no longer grants access to individual academic
records; transcript and academic-report access requires the registrar/report
authority or student ownership.

Grade-file imports are exposed in Operations only to HODs and users with an
explicit grade-approval authority. The admin dashboard no longer shows import
controls that its role cannot use; the server's scoped authorization and file
validation remain authoritative.

Frontend syntax/build checks and all 37 unit tests passed. The isolated browser
tests for institutional-role routing and active-assignment switching passed.
The targeted backend authorization, grade-scoping, repository, and academic
record tests passed (17 tests). No deployment was performed.

## MFA CSRF refresh and live verification (26 November 2026)

The browser now discards its cached CSRF-token promise after each state-changing
API request, so the next mutation obtains a fresh token even when the previous
request failed. Regression coverage verifies a fresh token is used after a
403. The service-worker cache was bumped to v40 so clients fetch the updated
authentication script.

GitHub Actions run
[141](https://github.com/ciphernelson072/mit_portal/actions/runs/45782376626)
passed the backend, MySQL migration, frontend, browser E2E, image-build, and
publication gates. Render deployment `dep-dc3utlt6e07s73dm37vg` is Live on
image/commit `sha-4a3f1c1b63ab664704268e61774b15d9ac76a501`; health and
readiness returned HTTP 200, and live assets confirm cache v40 and the CSRF
refresh behavior. The administrator reports that the login/MFA flow now works.
The original rejecting filter was not captured, so this is a successful
post-deployment result, not a confirmed root-cause diagnosis. The release does
not change MFA's optional policy or independently verify the account's
enrollment state.

## Security hardening update (23 November 2026, historical checkpoint)

The review confirmed no exploitable vulnerability, but identified four
hardening gaps. The current working tree now validates upload signatures,
requires cookie-backed CSRF tokens for unsafe browser requests, rejects inline
scripts/styles and removes the jsDelivr CSP allowance, and fails production
startup unless privileged MFA and a valid persistent key are configured.
Focused backend and frontend checks passed. At that checkpoint, the active
Render image still emitted the previous permissive CSP; the 24 November
deployment superseded that status. See
[Security hardening and release checks](./SECURITY_HARDENING.md) for the
verified live headers and remaining acceptance checks.

## MFA enrollment and credential-case fix (24 November 2026)

Commit `e7a6f502caed9e180e9f1451ed267f030ae4d2af` fixes an administrator MFA
enrollment 403 when a short-lived enrollment token outlives a change from
required to optional MFA. The filter applies current policy while retaining
restricted enrollment access when MFA is still enforced. Each new setup
request replaces an unverified pending TOTP seed. Passwords remain
case-sensitive; usernames and email matching remain trimmed and
case-insensitive, with roles and permissions determined server-side.

Regression tests cover the policy transition, seed replacement, all three
roles, and password casing. CI run
[133](https://github.com/ciphernelson072/mit_portal/actions/runs/45383385603)
passed, and the immutable image was deployed to the Render test service.
Later screenshot review found account-security CSS overriding native hidden
states, making unavailable MFA buttons visible. Corrective CSS and UI guards,
a backend 409 response for verify-before-setup, regression tests, and service-
worker cache v39 were included in commit
`05874d1e450c44e6dabcdbcb3132be0ef1e8c6be`. Focused backend tests (96),
frontend tests (29), syntax checks (41 files), and GitHub Actions runs
[134](https://github.com/ciphernelson072/mit_portal/actions/runs/45484000672)
and [135](https://github.com/ciphernelson072/mit_portal/actions/runs/45487818308)
passed. The immutable image is deployed as Render release
`dep-dc3117h5efls739467gg` and reports Live. Public MFA assets returned HTTP
200. At that checkpoint, authenticated enrollment/sign-in acceptance remained
pending; the 26 November release and user report above supersede that status.
Treat the screenshot-exposed pending seed as compromised and replace it.

## Permission model

The project now uses a blended authorization model:

- Defense-in-depth role checks remain in the security config and on obvious admin-only routes.
- Controller-level decisions use `@permissionSecurity.*` checks for delegated operations.
- Ownership checks remain in place for user-scoped resources and course/student access boundaries.

Sensitive actions require the explicit role or permission checked by their
controller; `ADMIN` is not a universal business-workflow fallback. Delegated
grants such as `PERM_FINANCE_PAYMENT_CONFIRM`, `PERM_REPORTS_VIEW`, and
`PERM_ADMISSIONS_REVIEW` remain independently enforceable.

## Role and dashboard boundaries

The application roles are `ADMIN`, `TEACHER`, `STUDENT`, `ACADEMIC_REGISTRAR`,
`BURSAR`, `HOD`, `ADMISSIONS_OFFICER`, and `EXAMINATION_OFFICER`. Each request
uses the one active role assignment in the authenticated session; authorities
from other assignments are not combined. HOD assignments require a department
scope. The five institutional staff roles share the Operations workbench, whose
workflow cards are filtered using server-returned authorities. API path rules,
controller permission checks, and resource ownership/scope checks remain the
authorization boundary; frontend role and assignment values are UI hints only.

Server-side static-page rules now match the role guards in the frontend. Student
dashboard and student-only modules (including announcements, documents, hostel,
library, notifications, research, scholarships, and support tickets) require the
`STUDENT` authority. Teacher and admin dashboard shells retain their own role gates.
Browser role values are UI hints only; they do not grant access. The
`SecurityIntegrationTest` suite checks positive dashboard access, cross-role
denials, student-only page access, and API separation.

Course registration is constrained by the student's active programme curriculum
for the academic year, and student section listings apply that same curriculum
boundary. Programme selection also requires an active department, faculty, and
campus. Course-material and teacher-to-student access checks recognize active
course registrations as well as the legacy course roster, so dropping a current
registration removes the new enrollment-based access path without breaking
existing roster data.

Teachers now have a normalized home-department assignment through
`teachers.department_id`. New hires and updates must select a department in an
active campus/faculty hierarchy. This is an organizational assignment only:
teaching rights continue to come from explicit course assignments, allowing a
teacher to teach across departments without extending access based on their home
department. Existing free-text teacher department values are preserved as subject
specializations and are not automatically mapped to departments because those
values may be ambiguous.

Institution directory and academic-term administration requires an administrator
or an explicitly granted academic-operations/registration permission; the base
teacher role alone does not grant these setup capabilities. Teacher attendance
reads are restricted to courses assigned to that teacher, while a teacher's
student-wide attendance requests return only those assigned-course records.
Student course feeds, course-unit feeds, assignments, exams, and teacher course
rosters include registered course-section enrollments as well as legacy roster
links. A student's units are derived from registered parent courses while
explicit legacy course-unit assignments remain visible; dropped course
registrations do not grant access through that registration.
Custom permission codes cannot reuse built-in role names, and any pre-existing
role assignment with such an alias is ignored when authorities are loaded. This
prevents delegated permission naming from shadowing ADMIN, TEACHER, or STUDENT.

Programme discovery and admission now require the complete campus → faculty →
department → programme chain to be active. This is enforced both when public
applicants list or submit a programme and when staff enroll an accepted applicant;
authenticated institution directory reads also omit records whose ancestors are
inactive. A programme accepted earlier cannot create a new student enrollment
after any part of its directory hierarchy has been deactivated.

## Added permission scopes

The catalog now includes permission codes used by the delegated access rules, including:

- `FINANCE_HOLD_MANAGE`
- `FINANCE_PAYMENT_CONFIRM`
- `FINANCE_REFUND`
- `FINANCE_RECONCILIATION`
- `FINANCE_WAIVER`
- `PROCUREMENT_MANAGE`
- `ADMISSIONS_REVIEW`
- `REGISTRATION_MANAGE`
- `EXAM_PERMIT_MANAGE`
- `EXAM_RESULT_PUBLISH`
- `EXAM_MANAGE`
- `ASSIGNMENT_MANAGE`
- `ANNOUNCEMENT_MANAGE`
- `ACADEMIC_OPS_MANAGE`
- `COURSE_MATERIAL_MANAGE`
- `ATTENDANCE_MANAGE`
- `LEAVE_REQUEST`
- `REPORTS_VIEW`
- `PORTAL_SETTINGS_MANAGE`

The `/api/teacher/**` request-level gate also accepts `PERM_ACADEMIC_OPS_MANAGE`,
so delegated academic staff can reach the controller-level checks instead of being
rejected by the coarse path filter. Course ownership checks still apply to course
and student records.

JWT-authenticated requests reload the current user details; disabled accounts are
not authenticated from previously issued access tokens. Deactivating an account
therefore blocks its existing tokens on the next request.

Refresh tokens are single-use: `/api/auth/refresh` atomically revokes the presented
token and returns a replacement. Replays of a consumed token are rejected, including
concurrent reuse attempts; integration tests cover sequential replay and concurrent
refresh requests.

Authentication rate limiting ignores `X-Forwarded-For` unless the socket peer is
listed in `AUTH_TRUSTED_PROXY_IPS` (comma-separated exact proxy IPs). For trusted
proxies, the limiter uses the final forwarded address, so the proxy must overwrite
the header or append the verified connecting client IP. Leaving the setting empty
is the secure default for direct deployments.

Access JWTs carry the user's credential version, which is checked against the
current account on every request. Password changes, password resets, and admin
password or role updates increment that version, invalidating existing access JWTs.
Deactivation and revoke-all-sessions also increment the version, so an access token
cannot become valid again after account restoration, and revoke-all immediately
blocks existing access tokens. Flyway migration `V24__user_credential_version.sql`

Profile privacy, notification, and quick-link preferences are loaded and saved
without overwriting each other's settings. The Profile page explicitly notes that
the current privacy selections do not alter institutional access rules, notification
delivery is controlled by configured services, and quick-link visibility is applied
to dashboard shortcuts. Unsupported language choices are disabled rather than
implying a translated interface exists. Dashboard quick links use the saved selection
for courses, assignments, campus events, and messages; assignment and event links open
their corresponding tabs. The former unsupported "Peer Forums" choice is now
"Messages," which points to the existing inbox. Flyway migration
`V24__user_credential_version.sql` adds the persisted field; older JWTs without the
claim are rejected after deployment and users must authenticate again.

Notification records now carry an explicit category (`ASSIGNMENT`, `GRADE`, `SYSTEM`,
`PAYMENT`, `ATTENDANCE`, or `ANNOUNCEMENT`). Existing records default to `SYSTEM`;
profile notification selections filter the dashboard preview only and do not suppress
notices from the full notifications page or change email delivery. Existing notification
producers still create system notices for general events; approved grades and confirmed
payments generate category-specific notifications. New assignments notify students
enrolled in the associated course; repeated grade publication and payment confirmation
do not create duplicate notices. Attendance exceptions and announcements use their own
categories; optional announcement email remains separately governed by the explicit
email preference.
Flyway migration
`V26__categorize_notifications.sql` adds the category field.

Password-reset secrets are SHA-256 hashed before persistence. A conditional update
atomically consumes each valid reset token, so concurrent reset requests cannot both
change the password with the same link. Outstanding reset links issued before this
change will no longer validate and must be requested again.
The reset endpoint enforces the same 8–100 character password length policy as
authenticated password changes and accepts the new password in a JSON request body,
not in the URL query string. Reset-token validation also uses a POST body, the reset
page captures and removes the token query in the document head before loading other
resources, and sends no referrer information.

User JSON responses omit credential-version, password-change, and normalized
identity internals. Password-reset, email-verification, and refresh-token entities
also suppress their stored token values/hashes from serialization. Request DTOs now
enforce the corresponding persisted field limits for chat, hostel applications,
assignment submissions, rejection reasons, system settings, and exam permit IDs.

Admin-provisioned student accounts require a password change before portal API
access. Their initial authenticated session has no role or permission authorities;
the JWT filter allows only password change, logout, login, and password/email
recovery endpoints until the account password is changed. The successful change
invalidates prior access and refresh credentials. Flyway migration
`V27__require_password_change_for_provisioned_users.sql` adds the persisted flag;
existing accounts are not forced through the new flow.

Public admissions status checks require both the application number and matching
email in a POST request body. Number and email mismatches produce the same error,
and the response omits applicant name and email.
Public admissions submissions and status checks share a per-client IP token
bucket (5 requests per minute by default); programme and academic-year option
reads are not limited. Like the existing authentication limiter, this is
in-memory and per application instance, so multi-instance deployments need a
shared rate-limit store for cluster-wide enforcement.

Admission submission normalizes email before persistence and enforces a unique
normalized email/academic-year key in the database, closing the concurrent
check-then-insert gap. Before V28 is applied to an existing database, operators
must review normalized email/year duplicates with the documented query and
resolve them without deleting records.

Email-verification secrets are also SHA-256 hashed at rest and atomically consumed
when confirming an address. Verification tokens are posted in request bodies after
the browser removes them from history; new email links carry the token in the URL
fragment, which browsers do not send in the initial HTTP request. The page sets a
`no-referrer` policy. Links issued before the new static-page URL format was
deployed may need to be requested again.

Email addresses for password-reset and resend requests are accepted in validated
JSON bodies rather than URL query strings, preventing those addresses from being
copied into access logs and URL history. New reset and verification emails link to
the actual `.html` static pages and place their tokens in fragments.
Password-reset and email-verification resend requests return the same response
for known and unknown addresses, preventing account enumeration through those
public endpoints. Provider delivery failures are logged server-side but do not
change these generic public responses; the failed token-creation transaction is
rolled back rather than leaving an unusable reset/verification token behind.

The user's TOTP secret is excluded from JSON serialization, so returning a user
entity from an API cannot disclose the authenticator seed.

TOTP seeds are now encrypted at rest with AES-256-GCM using the externally managed
`MFA_ENCRYPTION_KEY` (Base64-encoded 32-byte key). The application fails startup if
MFA is enabled without a valid key; retain the same key across restarts and backups.
Existing plaintext seeds are accepted for authentication and encrypted after
successful use or setup. New TOTP seeds use RFC 4648 Base32. Migration V25 disables
accounts that have no complete valid seed, correcting the previous schema default
that marked un-enrolled users MFA-enabled. Student and staff login forms now prompt
for an authenticator code when the API signals that MFA is required. MFA setup and
verification now require the current password; disabling active MFA requires both
the current password and a valid TOTP code. Enabling or disabling MFA increments the
credential version and revokes refresh sessions, requiring the user to sign in again.
Migration V25 clears malformed legacy seeds and disables MFA for those accounts;
users with a cleared seed must enroll again.

This earlier security note described the state before cookie-backed CSRF
protection was implemented. The current configuration uses
`CookieCsrfTokenRepository` for unsafe requests authenticated by access-token
cookies, and the shared browser fetch wrapper obtains `/api/auth/csrf` and sends
`X-XSRF-TOKEN`. Origin validation and the secure SameSite cookie policy remain
additional protections. The current implementation is described in
[Security hardening and release checks](./SECURITY_HARDENING.md).

Profile → Security now displays the refresh sessions returned by the authenticated
session API and supports revoking an individual refresh token or signing out
everywhere. Individual revocation prevents that session from refreshing; its
already-issued access token can remain usable until expiry. “Sign out everywhere”
also increments the credential version, immediately invalidating existing access
tokens.

## Important rule

Delegated grants must remain narrow. For example:

- `FINANCE_PAYMENT_CONFIRM` does not authorize refunding or reconciliation.
- `REPORTS_VIEW` does not grant portal settings or admin operations.
- `ASSIGNMENT_MANAGE` does not grant exam or portal-admin access.
- `ACADEMIC_OPS_MANAGE` does not grant procurement access.
- `PERM_*` assignments are checked server-side; they do not bypass ownership constraints.

## Validation

The focused security integration suite remains the source of truth for authorization boundaries. The current green run validates the delegated-permission behavior, including positive and negative flows across finance, reporting, admissions, procurement, HR, and library permissions.

HR onboarding is an explicit administrator action; the application does not invent
employee identifiers or employment dates. Staff records can only be linked to active
administrator or teacher accounts, and leave self-service remains scoped to the
authenticated user's own active staff profile.

Scholarship administration is administrator-only. Student applications are accepted
only while the scholarship is open; submission is serialized on the scholarship
record, duplicate submissions remain idempotent, and administrator review may only
finalize a submitted application as approved or rejected.

Campus event registration and cancellation are limited to the authenticated
student's own registration. The event record is locked while changing registration
state, and no new registration or cancellation is accepted after the event starts.
Retries for an already active registration remain idempotent and do not create a
new registration after the event has started.
Hostel allocation serializes on the student record and rejects any additional room
assignment while an active allocation already exists; additional open applications
are closed when one is successfully assigned.
