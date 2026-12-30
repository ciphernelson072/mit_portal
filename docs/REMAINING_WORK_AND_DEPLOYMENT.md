# Remaining Work and Render Deployment Runbook

Last reviewed: 30 December 2026

This document records current release status and remaining production-readiness
work. Use it with
the [Render deployment details](./RENDER_DEPLOYMENT.md), the
[release checklist](./RELEASE_CHECKLIST.md), and the
[integration inventory](./INTEGRATION_GAPS.md).
The role-by-role cross-workflow findings are recorded in
[ROLE_WORKFLOW_GAPS.md](./ROLE_WORKFLOW_GAPS.md).

## Deployment incident and free-tier recovery (26-27 December 2026)

Render deployment `dep-dcnqe056e07s738q600g` for merge commit
`56cdc3e` failed during startup because the TiDB Cloud Starter cluster had
exhausted its free usage quota. The dashboard showed a previous image as Live,
but the replacement was not deployed and readiness probes timed out. The UNEB
admission changes are not confirmed as deployed.

The CI workflow is configured for one recovery attempt at 02:30 UTC on the
first day of each month, after TiDB's documented monthly quota reset. It runs
the verification suite and only deploys if the Live image differs from `main`.
The monthly attempt does not require readiness to be UP first, since an
unavailable database is the incident being recovered from. It does not raise
spending limits or make repeated attempts. Normal push and manual deployments
are skipped when readiness is down. Keep the pilot synthetic-data-only until
the intended image is Live and readiness passes.

## Historical release update (23 December 2026)

The local Java project test suite passed in the active workspace on 23 December
2026 after two operations-review fixes were applied: backup checksum
verification now streams archive data in 8 KiB reads, and required-course
reconciliation continues across open terms before surfacing aggregated term
failures to the existing distributed job-lock alert/audit path. A focused
reconciliation test covers continuation to another term and final failure
propagation. PR
[#51](https://github.com/ciphernelson072/mit_portal/pull/51) merged these fixes
at commit `f32f22dc9703cca9e61a69724e3b6f181f8522ba`.

GitHub Actions run
[261](https://github.com/ciphernelson072/mit_portal/actions/runs/51052820985)
is recorded for the earlier Security Administrator routing release. GitHub
Actions run
[264](https://github.com/ciphernelson072/mit_portal/actions/runs/51408984739)
then passed verification, image publication, Render Free test deployment, and
readiness for commit `f32f22dc9703cca9e61a69724e3b6f181f8522ba`.
Render reports digest `1eed1fa58cdf622665d96b3c332bfcdbc2528ec5d83ef080deca29366e5b5fab`
Live and readiness is `UP`. PR
[#50](https://github.com/ciphernelson072/mit_portal/pull/50) fixed Security
Administrator sign-in routing to the dedicated recovery portal.

The live Users page showed three active Security Administrator accounts and no
pending role requests. The owner reports completing account/MFA workflow
testing; detailed sanitized test cases and results were not independently
recorded in this run. The dashboard still reports email delivery as not tested
and database/upload backup status as not configured. A reported setup-email
receipt does not replace full provider acceptance. The current service remains
the Free test target with ephemeral uploads. Keep it synthetic-data-only.
The owner reports no off-site storage provider has been selected and no
recurring storage budget is approved. Do not provision paid storage or claim
disaster-recovery coverage until the institution selects and approves a
destination.

The owner reports that the current Render value for
`MFA_REQUIRED_FOR_PRIVILEGED` is `false` and `MFA_ENCRYPTION_KEY` is configured.
These settings were not independently inspected; key presence does not prove
persistence or successful encryption/decryption. A successful login or
account-level test is not evidence that privileged MFA enforcement is enabled.
The owner requested keeping MFA optional for now; no environment setting was
changed. Do not enable mandatory MFA unless the owner revisits the policy after
all active privileged accounts have working enrollment and recovery has been
tested.

## Historical release update (8 December 2026)

The latest manual Production deployment,
[`dep-dcbomumq1p3s73bcl58g`](https://dashboard.render.com/web/srv-dbgdds6tlv9c73dveld0/deploys/dep-dcbomumq1p3s73bcl58g),
is Live on image digest
`sha256:5e89ff5eb7657c3f6932af5649b61aa584258f75115e5e3b97f0d797a2f34d27`.
The image was published from commit `e457106`, which changed documentation
only; application code remains the same as the verified `6d9535f` release.
The readiness endpoint returned `UP` with HTTP 200.

The owner explicitly authorized automatic deployment to the dashboard's
`Production` service after all CI checks pass. The workflow is being changed
to deploy only the immutable image for a `main` push or manual workflow run
on `main`, then poll that exact Render deployment and verify readiness. The
target service ID and URL are pinned in the workflow. Render's own
auto-deploy remains disabled.

The GitHub environment is named `render-test`, is restricted to `main`, and
deploys to the current Free Render service, which the owner has designated
test-only. Its deploy hook and service settings still use legacy
`RENDER_PRODUCTION_*` names. A separate paid Production service/database and a
dedicated staging service/database are not configured. Do not use the test
service for real institutional data.

On 7 December 2026, the owner confirmed that the active TiDB database is an
isolated test database with a least-privilege application account. This is an
owner confirmation; database grants were not independently audited. No new
spending was authorized, no external backup or monitoring provider was
selected, operational owners remain unassigned, and no written campus-pilot
or real-data approval was provided. Keep the Free service synthetic-data-only. A separate paid Production service
is the selected target, but confirm budget approval before provisioning.

## Historical test deployment status (2 December 2026)

Render reports deployment
[`dep-dc7sen3m8hqs73dg0m80`](https://dashboard.render.com/web/srv-dbgdds6tlv9c73dveld0/deploys/dep-dc7sen3m8hqs73dg0m80)
successful on image digest
`sha256:aa4d51d6d5138fcda64b11e651b23b1a1bffd9516b5815199479636eb5ed4d2e`.
The digest matches Docker Hub `latest` and the commit-specific image for
`c80ec51be9413e47f14b467749dd7273a5a745a2`. GitHub Actions run
[169](https://github.com/ciphernelson072/mit_portal/actions/runs/46757448751)
passed verification and image publication. The clean Docker MySQL migration
suite passed 7/7 tests. Render logs report Flyway validated 69 migrations and
schema version 69 is up to date. `/actuator/health/readiness` returned HTTP 200
with status `UP`; the deployed Users JavaScript returned HTTP 200 and contains
the managed-lifecycle UI.

The deployed JDBC endpoint is TiDB Cloud. V67 skips MySQL-specific audit trigger
creation on TiDB; the MySQL trigger tests do not prove database-level
append-only enforcement on this deployment. Verify least-privilege database
grants and external audit retention before production use. Authenticated live
user workflows have not been independently re-tested.

## Previous test deployment status (26 November 2026)

Render reports deployment `dep-dc3utlt6e07s73dm37vg` Live on immutable image
`docker.io/ciphernelson/mit-portal:sha-4a3f1c1b63ab664704268e61774b15d9ac76a501`
for commit `4a3f1c1b63ab664704268e61774b15d9ac76a501`. GitHub Actions run
[141](https://github.com/ciphernelson072/mit_portal/actions/runs/45782376626)
passed backend, MySQL migration, frontend, browser E2E, image-build, and
publication gates. Public `/actuator/health` returned HTTP 200 with status
`UP`; Render's deployment log recorded `/actuator/health/readiness` returning
HTTP 200. The served service worker reports cache v40, and the authentication
script invalidates its cached CSRF token after state-changing requests.

The administrator reports the login/MFA flow now works and provided a
screenshot showing admin-dashboard access. The earlier failed request was not
captured with a filter-level trace, so the exact cause of the 403 is not
confirmed and the account's MFA enrollment state was not independently
inspected. The supplied screenshot captured dashboard metrics and pending
actions while requests were processing. A follow-up read of the active page
showed the metrics and recent registrations rendered and no pending actions.
Recheck after a Render Free idle/cold start to determine whether that initial
loading delay recurs.

This remains a controlled Render Free test deployment. Uploads use ephemeral
`/tmp/uploads`; do not store real student records there. Email delivery,
Render private MFA configuration, database isolation, recovery, and production
readiness have not been verified.

## Previous test deployment status (20 November 2026)

Render deployed immutable image
`docker.io/ciphernelson/mit-portal:sha-682553db36256d08a93362e22b069776c8c2a096`
for commit `682553db36256d08a93362e22b069776c8c2a096` (deployment
`dep-dc04tdqjnfac738vi3sg`). GitHub Actions run
[44744430275](https://github.com/ciphernelson072/mit_portal/actions/runs/44744430275)
passed. Health and readiness reported `UP`; the public login and admissions
routes returned HTTP 200. The release includes the current automation,
session, admission-document, fee-approval, and email-retry changes.

The health and route checks do not establish successful role-based sign-in,
end-to-end email delivery, full workflow acceptance, or a production database
migration/restore rehearsal. This remains a controlled Render Free test
deployment. Uploads use ephemeral `/tmp/uploads`; do not store real student
records there. The V57 recovery fix is included in this release, but verify
the target database's migration history and data-preserving upgrade plan before
any future migration of an existing database.

The dated entries below preserve their historical test results and point-in-
time status. A statement that source work was pending deployment refers to
that earlier date unless repeated in the current status above.

## Historical verification update (11 November 2026)

Docker Desktop is responsive (29.8.2). The isolated MySQL 8.0 Testcontainers
check passed: Flyway applied all 53 migrations through V53 and the Spring
application context passed Hibernate schema validation (1 test, 0 failures).

An isolated TiDB v8.5.0 container was also started on loopback only, using a
disposable schema. All 53 migrations applied, Hibernate schema validation
passed, the portal started and `/actuator/health` returned `UP`. Four public
site Playwright checks passed against this TiDB-backed application, and four
source-backed grade-appeal/correction browser checks passed. The full isolated
H2/sample-data browser suite passed 106 tests; the service-request test also
verified owner assignment and status changes using accessible controls. The
full Maven suite passed 417 tests (0 failures, errors, or skips), and the
separate MySQL Testcontainers migration test passed (1 test); frontend
validation passed for 31 JavaScript files and all 12 unit tests passed.

These are local disposable-database results, not evidence that migrations
have been applied to the configured TiDB pilot or any Render/institutional
database. No existing or production-like database was accessed or changed.
The current Render test-image deployment is recorded above. It does not change
the production hold: a reviewed backup and data-preserving-copy check against
the intended database, provider and institutional acceptance, and the
remaining production operations gates below are still required.

## Previous test deployment status (17 November 2026)

This deployment was superseded by the 20 November release above. Render had
deployed the immutable image
`docker.io/ciphernelson/mit-portal:sha-3f700083123ad845ad67d580a7eb49c10e496e2e`
for commit `3f700083123ad845ad67d580a7eb49c10e496e2e`. Render reported the
service live; `/actuator/health` returned `UP`, and the sign-in page and campus
background were visually checked. This did not verify a successful
administrator/student sign-in, transactional email receipt, restart recovery,
or the production data/backup gates below. It remains a controlled test
deployment, not production approval.

Before relying on Brevo mail, rotate the API key in Brevo, update the Render
secret directly, then send a controlled test message and verify receipt and
delivery status. Never put the key in source control or chat.

## Historical release status (10 November 2026)

The portal gateway release is live on the Render Free test service at
[`https://makerere-institute-of-technology.onrender.com/`](https://makerere-institute-of-technology.onrender.com/).
Commit `9c212d4` passed GitHub Actions backend, MySQL migration, frontend,
browser, and Docker image gates, and Render deployed the published `latest`
image. Readiness returned `UP`; `/`, `/index.html`, `/admin-login.html`,
`/public/index.html`, `/home.html`, and `/css/home.css` returned HTTP 200.
Student and employee login forms remain at their existing paths.

The Free service uses ephemeral `UPLOAD_DIR=/tmp/uploads`; uploaded files can
be lost on restart or redeploy. Confirm the configured database is isolated
from live/institutional data before any further testing. This release is not
production approval. Remaining production gates include institution-approved
privacy/contact/admissions content; privileged-account MFA and recovery
readiness; durable upload storage; tested, off-site database and upload backups
with a restore rehearsal; verified mail and payment-provider behavior; and
authenticated end-to-end acceptance against the intended database topology.
See the [Render deployment details](./RENDER_DEPLOYMENT.md), [release
checklist](./RELEASE_CHECKLIST.md), and
[privacy, retention, and recovery gates](./PRIVACY_RETENTION_AND_RECOVERY.md).

## Additional source work (10 November 2026)

Academic result publication now sends an in-app grade notification to each
current teacher assigned to a course in the published student snapshot.
Notifications are grouped by teacher, include course codes but no marks, and
are emitted only on the first publication of a result version. The focused
`AcademicReportApprovalPersistenceTest` passes (2 tests, 0 failures). The
teacher status feed is covered by that test and 5 `TeacherControllerFetchTest`
tests, and a source-backed Playwright test verifies escaped output and status-
only columns. Frontend validation passed for 31 JavaScript files, with 12 unit
tests passing. The full Maven suite passed 403 tests with 0 failures, errors,
or skips. This source change is local and is not included in deployed commit
`9c212d4`.

The teacher dashboard now has a status-only feed for pending, blocked,
awaiting-publication, published, and invalidated result states. Blocked and
invalidated states now create deduplicated teacher notifications. The local source
now includes a student grade-appeal lifecycle with teacher consultation,
administrator decisions, an independent correction-authorization boundary,
and student/teacher/admin interfaces. Its backend, frontend, and source-backed
browser checks pass; the update is not deployed.

The earlier 10 November note that Docker and V52 validation were unavailable
is superseded by the 11 November verification update above. The local
disposable MySQL and TiDB databases both accepted all 53 migrations, including
V51-V53, and passed Hibernate schema validation. Data-preserving-copy checks
against the intended database and deployment remain open. Deployment is
intentionally waiting until the remaining updates and release checks are
complete. Provisional result visibility is now
status-only before publication: students see course and workflow status, but
not marks, grade values, or return reasons; the status endpoint returns no
rows after publication. Grade import policy is confirmed as controlled
administrator batch/exception entry while assessment-component grading remains
canonical for routine work; see [role workflow gaps](./ROLE_WORKFLOW_GAPS.md)
and [academic results workflow](./ACADEMIC_RESULTS_WORKFLOW.md).

Legacy administrator grade imports now validate current-policy grades, supplied
GPA values, enrollment, and existing student-course attempts before writing.
They record the administrator as the submitting actor and keep imported records
in the existing pending assessment/approval flow. The new policy keeps imports
available for authorized batch or exceptional operations, not routine teacher
marking; assigned teachers must record and submit component marks before normal
review and approval. The old teacher direct
create/update endpoints now return HTTP 410; the dashboard already uses the
assessment-component APIs. The 22 focused import/admin/teacher controller tests
and full Maven suite (403 tests, 0 failures, 0 errors, or skips) passed after
this retirement. Follow-up focused coverage verifies the pending state,
provenance, admin-only endpoint access, and the admin UI policy guidance; see
[integration gaps](./INTEGRATION_GAPS.md).

Student grade appeals now use Flyway V51 and allow one active appeal per
published grade. Staff records teacher consultation (with or without a written
response) before an authorized administrator decides. An approved appeal does
not alter a grade or replace the separate correction workflow. Local focused
backend tests, all 403 Maven tests, frontend validation/unit tests, and four
source-backed Playwright role-flow tests pass. MySQL 8.0 migration validation
passed; target TiDB validation, data-preserving-copy verification, and
deployment remain open; see the
[academic results workflow](./ACADEMIC_RESULTS_WORKFLOW.md) and
[release checklist](./RELEASE_CHECKLIST.md).

Student pre-publication grade status is implemented locally through a
student-scoped status-only API and a separate Academics panel. Detailed grade
results remain hidden until publication. Targeted backend, frontend, and
isolated browser checks pass; target-database validation and deployment remain
pending; see the [release checklist](./RELEASE_CHECKLIST.md).

Teacher status notifications now cover blocked and invalidated results with
deduplication per teacher, student, state, and result version. Focused backend
tests, the complete Maven suite (406 tests, 0 failures), frontend build/unit
tests (12 passing), and the focused teacher-status browser test passed. V52
target-database validation, full CI, and deployment remain pending; deployment
stays paused until the other release gates are complete.

Students now receive configurable in-app attendance alerts when newly marked
absent or late or when attendance transitions into those states. Teacher
attendance remains authoritative without an added administrator approval
step; the existing student dispute workflow is unchanged. Focused attendance
and preference tests pass, as does frontend validation. Target-environment
acceptance and deployment remain pending.

## Historical release status (8 November 2026)

The notes below record the state at that review and are superseded by the
10 November release status above.

## Current status update (3 November 2026)

The Maven compiler, Docker build/runtime images, and GitHub Actions target Java
25. The current local environment has Java 21 only, so the Maven test run fails
when Java 21 tries to load Java 25 test classes; it must be rerun with JDK 25.
Standard npm automation exposes `npm run build` and `npm test`. On 3 November
2026, syntax validation passed for 30 static JavaScript files and all 10
frontend unit tests passed.

The npm and Docker tool checks also exposed environment restrictions in this
workspace: PowerShell script execution initially blocked npm until commands
were run through `cmd.exe`, and Docker reported that its daemon/configuration
was inaccessible. These checks require a restored Maven cache/network and an
accessible Docker daemon before deployment evidence can be completed.

The last recorded commit is
`9889867` (`Harden admission email response assertions`) from 31 October 2026.
The current worktree contains numerous modified files and untracked source,
tests, and migrations. It is not a clean release snapshot; review and include
the intended changes before publishing or deploying, and do not assume
untracked files are present in a built artifact.

The previously recorded 384-test Maven result remains valid only for the
verified 31 October source state. On 3 November, `mvnw.cmd -q test` ran but
failed because the available Java 21 runtime cannot load Java 25 test classes.
The current source therefore still needs a complete Maven test run under JDK
25. The browser review was also blocked: the browser runner has no installed
Chromium executable, and the integrated browser policy blocks localhost access.
No new Render deployment, external database provisioning, provider sandbox,
email delivery, payment, backup, restore, or campus-user acceptance evidence
was established on 3 November 2026.

## Source and documentation update (31 October 2026)

This source tree contains Flyway migrations V1-V49. The corrected V37-V42
sequence has now been applied successfully to the TiDB pilot after a verified
database backup. A separate disposable MySQL 8.0 database applied V1-V43, and
the application passed Hibernate schema validation. The 31 October full Maven suite passed 384 tests with zero failures, errors,
or skips (`.\mvnw.cmd test`). This source-level run does not replace provider
sandbox testing or establish production-environment acceptance.
Migration V45 persists administrator review acknowledgment against the exact
assessment/result fingerprint and requires the same fingerprint at approval.
The 31 October full backend suite passed 384 tests after reconciliation
reference hardening; all 87 isolated Playwright tests and all 10 frontend unit
tests passed in the latest recorded browser run.

The source includes course-specific assessment components, separate mark
records, weighted-mark calculation with missing marks distinguished from zero,
administrator-only result snapshot approval/publication, linked retake
attempts, administrator-authorized approved-grade corrections, and persisted
administrator review acknowledgment. V44 adds
the supplied five-point grade bands, pass/retake validation, core-course
standing, and degree/diploma award classification. V44 and V45 were validated
on disposable MySQL 8.0 and applied to the TiDB pilot. Retake replacement,
retake credit treatment, and CGPA rounding remain unspecified and are not
guessed. See the [academic results workflow](./ACADEMIC_RESULTS_WORKFLOW.md).

Flutterwave hosted-checkout and server-side verification code is present. Late
verified successes after closure are now visible in a Finance reconciliation
queue; confirmation re-verifies the transaction and is blocked if the amount
would exceed the remaining fee balance. No fee is credited automatically from
the webhook. Live-provider readiness is not established until sandbox flows,
webhook registration/retries, actual settlement reconciliation, and
environment-specific acceptance are completed. See
[payment configuration](./PAYMENT_CONFIGURATION.md).

## Latest local readiness check

Checked on 21 October 2026 after the requested fresh TiDB test setup:

- The TiDB database was reset transactionally after the app and tunnel were
  stopped. 112 rows were deleted across 73 application/setup tables. The
  original `portaladmin` is the only remaining user; students, teachers,
  applicants, courses, campuses, academic setup, and operational records are
  empty. Permission definitions, role mappings, Flyway history, and the
  completed initial-admin bootstrap claim were preserved.
- A current data-only TiDB snapshot was written to the private local backup
  directory at `%LOCALAPPDATA%\MITPortal\backups` and its SHA-256 sidecar was
  verified before deletion. The SQL snapshot contains sensitive data; it is
  not committed to the source repository.
- The retained `portaladmin` password was rotated to a one-time temporary
  credential and `password_change_required` was set. Public API login
  succeeded and returned `passwordChangeRequired=true`. The temporary
  credential was shared directly with the requester, not recorded in this
  document.
- The production-profile app is bound to `127.0.0.1:8080`, uses the configured
  TiDB Cloud database, and is published through a temporary Cloudflare Quick
  Tunnel. The current URL is stored privately at
  `%LOCALAPPDATA%\MITPortal\portal-url.txt`; it changes when the tunnel restarts.
- Public home, admissions information/form, student login, administrator
  login, and readiness routes returned HTTP 200. The scheduled task is enabled
  and running after Windows sign-in.
- No project upload files remained to clear. The full isolated Playwright run
  passed all 79 tests; backend and frontend unit checks also passed in this
  workspace.
- This remains a temporary test route, not a semester-ready production
  service. The Quick Tunnel has no uptime guarantee; institution-controlled
  hosting, campus-network acceptance, approved privacy/retention terms,
  support ownership, restore rehearsal, and semester operations sign-off
  remain unverified. Use only applicant data explicitly approved for testing.

## Pilot status update (26 October 2026)

The public test pilot is **online** at
<https://mins-applications-essentially-rouge.trycloudflare.com>. This is a
temporary Cloudflare Quick Tunnel URL and may change whenever the tunnel
restarts. The production-profile application is bound to `127.0.0.1:8080`;
the public route is provided by the tunnel, not by an inbound port-forward.
The scheduled task `MIT Student Portal Cloudflare TiDB` is enabled and running.

The latest restart verified local `/actuator/health` as `UP`, the public root
and public health routes as HTTP 200, and unauthenticated student grades,
profile, and academic-report APIs as HTTP 401. An unauthenticated request to
`/admin-dashboard.html` redirects to `/unauthorized.html` using an HTTPS
`Location`, confirming the forwarded-header setting is effective. The runner
successfully cleaned up the previous app/tunnel, removed the stale URL, and
published the new URL only after public readiness.

The same public checks were repeated after the Maven run: the root and health
routes returned HTTP 200, the protected student APIs returned HTTP 401, and
the administrator page returned an HTTPS redirect. One intervening Cloudflare
request returned HTTP 530; subsequent `curl.exe` and application-level checks
returned HTTP 200, so the pilot is currently reachable but still has no
availability guarantee.

Before database repair, a verified TiDB Dumpling snapshot was created at
`%LOCALAPPDATA%\MITPortal\backups\database-20261026-114513.zip`. Its SHA-256
is `1DB3E5DF1520298CD4D2E2B324B1719054F3CCAFD4C5DB5D806DA8A0BBE8A141`;
the archive checksum and critical table/history contents were verified. The
failed V37 Flyway history row was repaired only after that backup was
available, then V37-V42 completed successfully. TiDB now reports V42 as the
latest successful migration. Earlier incomplete `mysqldump` attempts are not
backups and must not be used for recovery.

The V37, V38, and V42 migrations separate column creation from indexes and
constraints that reference those columns, avoiding the TiDB multi-clause
`ALTER TABLE` failure. The complete V1-V42 sequence was also applied to a
disposable MySQL 8.0 database, and production-profile startup passed Hibernate
schema validation there. `server.forward-headers-strategy=framework` is
configured for HTTPS-aware redirects behind the tunnel.

The source includes V43 for administrator-authorized correction records and
prior-result snapshots, V44 for the five-point policy, and V45 for assessment
review acknowledgment. V1-V43 were applied successfully to a
disposable MySQL 8.0 database, followed by Hibernate schema validation. On 31
October 2026 the complete V1-V45 sequence was applied successfully to a
fresh disposable MySQL 8.0 container, with all migration records successful and
Hibernate schema validation passing. Migrations V46-V49 were added after that
validation and still require fresh-database execution verification. On 31
October 2026, a fresh verified
TiDB backup was completed and migrations V43-V45 were applied and verified
on the pilot. Live correction-to-republication acceptance and institutional
policy sign-off remain separate gates.

**Validation refresh (7 November 2026):** The current source passed all 394
Java tests, 12 frontend unit tests, JavaScript syntax validation for 30 files,
and 88 isolated Playwright tests. Fresh disposable MySQL 8.0 and local TiDB
v8.5.0 schemas each applied Flyway V1-V49 and passed Hibernate schema
validation. See the [validation results](./VALIDATION_RESULTS_2026-11-07.md).
The TiDB check used single-node in-memory UniStore; it does not replace
distributed-cluster or production-topology acceptance.

This is still a **temporary test pilot, not a production service**. The Quick
Tunnel has no uptime guarantee or stable institution-controlled hostname.
Continue to use only data explicitly approved for testing. Institutional
hosting/privacy/retention approvals, encrypted off-host backups and restore
rehearsal, official grading/retake policy decisions, approval of the
correction/appeal procedure, support ownership, and Flutterwave
sandbox/reconciliation acceptance
remain release gates.

## Historical verification state (through 21 October 2026)

The following entries preserve dated checks and environment limitations. They
are historical evidence and are superseded where they conflict with the
26 October pilot update above.

- On 19 October 2026, the failed TiDB migrations were diagnosed and recovered
  without recreating the database. V34 and V36 now use ordered, separate
  `ALTER TABLE` statements because TiDB rejected adding a column and
  referencing it in the same multi-clause `ALTER`. Flyway validated and applied
  V34-V36; the live schema is at V36.
- Before each repair, a local SQL backup was created and checked for the
  Flyway history and affected tables, with a matching SHA-256 sidecar and
  restricted local permissions. The upload backup also completed. The dump
  was made while the portal was offline; the Docker-based Dumpling backup
  could not run because Docker Desktop's Linux engine was unavailable.
- The production-profile `MIT Student Portal Cloudflare TiDB` Windows logon
  task is enabled for the requested TiDB test. It uses an account-less
  Cloudflare Quick Tunnel and starts only after Windows sign-in. This is not an
  institution-controlled persistent hostname.
- The separate H2-only demo tunnel was stopped; the current public route is
  the TiDB-backed testing app.
- `ops\run-local.ps1` falls back to an in-memory H2 schema when no MySQL server
  is available; Flyway and outbound mail are disabled in that fallback mode.
  This fallback is only for local demo/testing, not a substitute for the
  production database or migration verification.
- At the time of this 21 October 2026 pilot check, the source contained
  migrations V1-V36. The successful MySQL 8 validation covered only V1-V32
  and predates V33-V36; it does not establish MySQL 8 compatibility for V33-V36.
  V34-V36 execution was verified against TiDB Cloud's MySQL-compatible endpoint.
  Migrations V37-V42 were added later; their database compatibility is not
  established by that historical pilot evidence. V1-V43 have since been
  validated on disposable MySQL 8.0 as described above.
- On 17 October 2026, `mvn test` passed 238 backend tests; this standard run
  excludes the MySQL/Testcontainers profile.
- On 17 October 2026, `npm run test:unit` passed 10 tests, all static frontend
  JavaScript files passed `node --check`, and `.\ops\run-e2e.ps1` passed all 74
  browser tests against a loopback-only server using disposable H2 data.
- The browser suite includes regressions for server-driven course categories,
  Settings navigation to real academic/finance records, and searchable academic
  references for timetable, examination, and result workflows. It also checks
  login/password-change form containment and student, teacher, and admin
  dashboard collisions across phone, tablet, and desktop breakpoints.
- The admin exam-list response generic typing was corrected; backend tests and
  the complete browser suite pass with the new protected endpoint.
- The MySQL/Testcontainers test was attempted locally but could not start:
  this machine's Testcontainers configuration forces a Windows named-pipe
  strategy for `//./pipe/docker_engine`, and that pipe is absent. This is an
  environment limitation; the migration test did not reach the application.
- A fresh MySQL 8 database previously applied Flyway V1-V32, passed schema
  validation, and the production-profile app returned `UP` from
  `/actuator/health`.
- The guarded first-administrator bootstrap was exercised against that
  disposable database and the new account completed API login.
- These checks do not verify the user's future Render account, hosted MySQL,
  DNS, secrets, SMTP provider, external backup process, or live user workflows.

## Phased remaining work

### Phase 0 - Production and campus-pilot prerequisites

The current Render target is labeled `Production`. The owner approved direct
CI-gated deployments to this service; this operational decision is separate
from production-readiness and real-data approval.

- [x] Latest manual Production deployment
  [`dep-dcbomumq1p3s73bcl58g`](https://dashboard.render.com/web/srv-dbgdds6tlv9c73dveld0/deploys/dep-dcbomumq1p3s73bcl58g)
  reached Live on digest `sha256:5e89ff5eb7657c3f6932af5649b61aa584258f75115e5e3b97f0d797a2f34d27`;
  readiness returned `UP` (HTTP 200).
- [x] Production auto-deploy is restricted to verified `main` workflow runs,
  targets the pinned service ID/URL, deploys an immutable commit image, waits
  for the exact deployment, and checks readiness. Render auto-deploy remains
  disabled.
- [ ] Provision and verify a dedicated staging database and Render service
  before enabling any staging deployment. No separate staging database is
  ready.
- [ ] Before any future deployment, confirm the intended source/image, CI
  result, database backup, migration compatibility, operator, and rollback
  owner. Do not force-push or replace the active Render image without review.
- [x] The owner confirmed on 7 December 2026 that the active TiDB database is
  an isolated test database and its application account is least-privilege.
  This confirmation has not been independently audited. Before production,
  provision a separately approved MySQL-compatible database; Render's managed
  relational database is PostgreSQL and is not compatible with this app's
  MySQL JDBC driver and MySQL-specific Flyway migrations.
- [x] The owner confirmed the active test database uses a least-privilege
  application account. Independently audit grants, TLS, endpoint exposure, and
  network restrictions before any production use; do not treat this test
  confirmation as production authorization.
- [ ] Decide whether this is a genuinely new empty database or an existing
  installation. For an existing database, stop and prepare a reviewed schema
  adoption/migration plan and verified backup; do not turn on Flyway
  auto-baselining as a shortcut.
- [ ] No new charges are authorized. Do not create a paid Render service,
  persistent disk, external database, or paid backup/monitoring resource
  without a separately approved budget. The Blueprint specifies a paid
  `starter` web service and a 1 GB persistent disk.
- [ ] Identify a deployment owner and an administrator who can receive the
  initial account details and perform the acceptance checks. No operational
  owners have been assigned yet.
- [ ] If enabling admissions bot protection, register the approved test
  hostname and configure `TURNSTILE_ENABLED`, `TURNSTILE_SITE_KEY`, and
  `TURNSTILE_SECRET_KEY` as environment settings; keep Turnstile disabled until
  synthetic end-to-end verification passes.

Do not use real student, finance, or identity data during setup and smoke
testing.

### Campus user pilot gate

The project is not currently cleared for real campus users. The local browser
suite uses disposable H2 data and mocked API responses in several workflows;
it does not establish that the target database, campus network, mail provider,
or real user permissions work. Use this order before inviting even a small
campus pilot:

1. Rerun the isolated browser suite after any regression and record the source
   revision, test count, and result; do not use the
   suite's H2 database for campus user accounts.
2. Name the institutional test owner, campus IT/network contact, data/privacy
   approver, and support contact. Get written approval for pilot scope, dates,
   user roles, any costs, and the test data to be used.
3. Provision a separate, disposable test database and least-privilege
   application user. Apply the complete migration set to that database and
   verify the schema with the target database product/version. Never point
   campus testing at a production or shared student database.
4. Choose an institution-controlled HTTPS hostname and TLS termination
   method. Do not ask users to submit credentials over plain HTTP or use a
   temporary Quick Tunnel as a persistent campus service. Keep the application
   bound to loopback behind the approved ingress; do not expose database ports.
5. Configure exact HTTPS `FRONTEND_URL` and `CORS_ALLOWED_ORIGINS`, secure
   cookies, safe proxy/rate-limit settings, disabled sample data, persistent
   upload storage, and secret-managed credentials. Confirm the firewall and
   campus Wi-Fi profile/segmentation with campus IT before permitting access.
6. Create named test accounts for admin, teacher, and student roles using
   synthetic records only. Verify account recovery and support ownership;
   disable bootstrap credentials after the first admin is provisioned.
7. Rehearse database plus upload backup and restore. Confirm backup owner,
   encryption, retention, capacity alerts, and restore authorization before
   collecting any pilot submissions or files.
8. Run the target-environment acceptance matrix in Phase 2 from a staff
   workstation and at least one campus student device. Verify both permitted
   and denied cross-role/ownership actions. Keep logs and screenshots free of
   secrets and personal records.
9. Obtain sign-off from the institutional pilot owner after recording every
   accepted issue and unresolved failure. Only then decide whether to broaden
   the pilot or authorize real data under institute policy.

#### Campus acceptance matrix

Use synthetic names, records, documents, and inboxes controlled by the pilot
team. Record pass/fail, test role, browser/device, time, and a sanitized
reference to any defect; do not record passwords, tokens, personal records,
or uploaded document contents.

| Role / area | Verify allowed behavior | Verify denied or recovery behavior |
|---|---|---|
| Student | Sign in; review own profile, courses, attendance, grades, fees, messages, and requests; submit an approved test request/document; use supported mobile navigation. | Cannot view another student's records/files or access staff/admin pages; sign out invalidates the session; expired/invalid sessions return to sign-in without losing unrelated data. |
| Teacher | Sign in; view assigned courses/rosters; record attendance and submit grades/materials using test records; verify approval states. | Cannot view or change unassigned classes or student records; cannot access administrator-only functions; failed upload/validation shows an actionable error and does not report success. |
| Administrator | Sign in; configure test academic directory; create/deactivate test accounts; review admissions and requests; inspect audit-relevant state and exports. | Non-admin sessions cannot invoke admin APIs directly; invalid form data is rejected; disabled payment channels cannot accept card/payment data; bootstrap is disabled after initial setup. |
| Shared / operations | Confirm HTTPS certificate, exact-origin behavior, secure auth cookies, health/readiness, upload persistence after app restart, backup freshness, and monitored disk/database capacity. | Untrusted origins and unauthenticated protected endpoints are rejected; restart/restore behavior is known; alerts and support escalation reach their named owners. |
| Email and finance | Use only approved test inboxes and provider sandboxes. Confirm receipt/reset/enrollment messages contain only the intended test-account data. | Do not use a real payment, send a permanent password, or enable a provider whose signed callback and reconciliation path has not been accepted. |

Stop the pilot and notify its owner if there is cross-user data exposure,
unauthorized role access, unexplained data loss, secrets in logs, insecure
transport, failed restore, or any unexpected real payment/email. Preserve only
sanitized diagnostics and follow the institution's incident process.

If the institution explicitly authorizes a short, synthetic-data LAN demo
before HTTPS is available, isolate it to a trusted Private Wi-Fi network,
allowlist the exact host IP, use only the disposable `_test` database, disable
external links and email/payments, and shut it down after the session. Such a
demo is **not** an acceptable substitute for a campus-user pilot over HTTPS.

### Phase 1 - Configure a separate Render staging environment when approved

No separate staging service or database is currently configured. The owner
chose to keep test deployment paused and has not authorized new spending.
Do not execute these provisioning steps until a dedicated MySQL-compatible
test database and any required budget are approved. Do not reuse the existing
Production Render service or database.

1. In Render, create a Blueprint from the connected repository and review
   `render.yaml` before applying it. Confirm the service is Docker-based, uses
   the production Spring profile, binds to `0.0.0.0`, uses Render's `PORT`, and
   has `/actuator/health` as its health check.
2. Enter the database connection values in Render's environment configuration:
   - `DB_URL`: JDBC MySQL URL for the provisioned database, including the TLS
     and timezone options required by that provider.
   - `DB_USER`: dedicated non-root application user.
   - `DB_PASSWORD`: that user's secret, stored only in Render's secret
     environment; never commit or paste it into source files.
3. Set `FRONTEND_URL` to the exact HTTPS origin Render assigns, with no path
   or trailing slash. Set `CORS_ALLOWED_ORIGINS` to the same trusted origin
   (or a comma-separated list of explicitly approved HTTPS origins). These
   values must agree or production startup validation will fail.
4. Keep the generated `JWT_SECRET` and `PAYMENT_WEBHOOK_SECRET` private and
   stable. Do not rotate either casually: changing signing secrets can
   invalidate active sessions or disrupt signed payment callbacks.
5. Keep the production safety settings enabled:
   `COOKIE_SECURE=true`, `SAMPLE_DATA_ENABLED=false`,
   `FLYWAY_BASELINE_ON_MIGRATE=false`, `MFA_ENABLED=true`,
   `MFA_REQUIRED_FOR_ALL=false`, and
   `MFA_REQUIRED_FOR_PRIVILEGED=true`. MFA is mandatory for privileged roles;
   users may enable or disable it for their own accounts. Keep a persistent
   `MFA_ENCRYPTION_KEY` for enrolled users. Preserve the
   Blueprint's proxy setting only behind Render's trusted ingress; do not
   copy forwarded-header trust to a directly reachable server.
6. For a new empty database only, perform the one-time administrator setup:
   temporarily set `INITIAL_ADMIN_BOOTSTRAP_ENABLED=true`,
   `INITIAL_ADMIN_USERNAME`, `INITIAL_ADMIN_EMAIL`, and
   `INITIAL_ADMIN_PASSWORD`. Use a unique username and password; the password
   must be at least 12 characters and no more than 72 UTF-8 bytes. The
   bootstrap is guarded by an atomic database claim and will not seed a
   non-empty users table.
7. Start the deploy and wait for the Render health check to pass. Inspect the
   build and application logs for migration or configuration errors without
   copying secrets or personal data into tickets or chat.
8. After the first administrator can sign in, set
   `INITIAL_ADMIN_BOOTSTRAP_ENABLED=false` and remove the bootstrap username,
   email, and password values from Render. Store the administrator credential
   securely and rotate it according to institutional policy.

The current source contains Flyway migrations through V60, including the
restart-safe Java V57 migration and its narrowly scoped recovery guard.
Validate the complete migration set against the selected database engine
before deployment. Do not enable bootstrap against a populated database or
treat it as an account recovery mechanism.

### Phase 2 - Verify a dedicated staging instance

The current Render service is not an isolated staging target. Complete these
checks only after a dedicated staging database and Render service are
configured and the deployment gate is explicitly enabled.

Use test accounts and synthetic data. Record date, build/revision, migration
version, outcome, and the operator; do not record passwords, tokens, or
student records.

- [ ] Confirm `/actuator/health` reports `UP` after deployment and after a
  service restart.
- [ ] Confirm database connectivity and the expected schema/migration version
  using the approved operator interface. Check the service-status view if it
  is enabled; do not expose diagnostic endpoints publicly to make this check
  easier.
- [ ] Sign in as the newly provisioned administrator; sign out and confirm
  the session is invalidated.
- [ ] Create/use test student and teacher accounts. Verify allowed workflows
  and deny cases: students must not access another student's records, teachers
  must be limited to their assigned classes, and non-admin roles must not
  reach administrator functions.
- [ ] Exercise one representative read/write workflow, then upload and
  download an allowed test file. Restart the service and confirm the uploaded
  file remains available on `/var/data`.
- [ ] Confirm CORS behavior from the approved HTTPS origin, secure-cookie
  behavior, HTTPS redirects/TLS, and that MySQL is not publicly exposed.
- [ ] Confirm logs contain enough operational detail but no passwords,
  authorization tokens, payment secrets, or uploaded file contents.
- [ ] If SMTP is approved and configured, send a test email and verify receipt,
  sender identity, TLS, and provider delivery status. Email remains disabled
  by default in the Blueprint.
- [ ] Capture browser console/network errors and document each accepted or
  unresolved failure. Do not treat mocked Playwright API fixtures as proof
  that the live MySQL-backed deployment works.

Do not import real institutional data until the real-data gates below are
completed and approved.

### Phase 3 - Complete real-data and operational gates

#### Database migrations and recovery

- [ ] Take a verified backup before any migration to an existing database.
- [ ] Review Flyway V31 and V32 against the target schema and the institution's
  database adoption plan. V31 makes report approvals persistent; approvals
  created by the earlier in-memory behavior cannot be recovered, so ask users
  to re-approve those reports where applicable.
- [ ] For an existing installation that needs the course category/code fields,
  review and run `ops/migrate-course-catalog.sql` against the intended
  database before enabling those workflows.
- [ ] Rehearse a coordinated database and uploads restore. The Render disk
  stores uploads only and its snapshots are not a backup of the external
  MySQL database.
- [ ] Define backup encryption, off-host destination, retention, access
  controls, schedule, recovery point/recovery time objectives, and alert owner.
  For the in-app backup status to become configured, the external successful
  backup process must produce its marker, SQL artifact, and matching SHA-256
  sidecar at paths visible to the app. Never create a placeholder marker to
  make the status green.
- [ ] Test a restore into an isolated database and upload path, validate
  representative records/files, and document who can authorize recovery.

#### Monitoring and release operations

- [ ] Configure approved-network scraping for the implemented, authenticated
  `/actuator/prometheus` endpoint; restrict access to the monitoring network.
- [ ] Connect central logs and error reporting with retention, role-based
  access, PII/secret redaction, and an incident owner.
- [ ] Configure and exercise alerts for failed health checks, application
  errors, database connectivity, disk capacity, and missing/stale backups.
- [ ] Define who approves releases, how artifacts and migration versions are
  recorded, and how deployments are paused when a check fails.
- [ ] Test rollback/roll-forward. A previous application image is not a safe
  rollback if it cannot operate with the already-migrated schema. Prefer a
  tested forward fix unless a compatible restore plan is approved.
- [x] GitHub Actions run
  [52081600060](https://github.com/ciphernelson072/mit_portal/actions/runs/52081600060)
  passed the MySQL/Testcontainers migration profile through the current V74
  schema and passed the isolated H2/sample-data Playwright job. The historical
  local Windows Testcontainers endpoint issue remains an environment limitation;
  CI success does not replace real-deployment acceptance.
- [ ] Add MySQL-backed end-to-end coverage for critical real routes: login,
  admission-to-account provisioning, payment attempt/review, report
  approval/download, file upload/download, role/ownership enforcement, and
  notification delivery.

#### Scope and scale decisions

- [x] Production startup is guarded against unsupported replicas:
  `APP_INSTANCE_COUNT` must remain `1`, `RATE_LIMIT_STORE` must remain
  `memory`, and `FILE_STORAGE_ADAPTER` must remain `filesystem`. Keep the
  Render test service on one instance until shared rate-limit and upload
  storage implementations are added and tested.
- [ ] Plan file storage before scaling. Current uploads use a filesystem;
  Render's attached disk is single-instance and prevents horizontal scaling
  and zero-downtime deploys. Evaluate object storage or supported shared
  storage before multi-instance operation.
- [ ] Approve or explicitly exclude each optional integration in
  [INTEGRATION_GAPS.md](./INTEGRATION_GAPS.md): campus SSO, SMS, CAPTCHA/bot
  management, generative AI, LMS/HR/finance/SIS synchronization, and automated
  deployment.
- [ ] Complete a current LAN presentation smoke test only if needed. Use a
  trusted Windows Private Wi-Fi network, exact host Wi-Fi IPv4 binding, and an
  isolated `_test` database. Do not expose the app or MySQL on a Public network.

## Integration readiness summary

The following items are not made operational merely by deploying the app:

| Area | Current state | Required before enabling |
|---|---|---|
| Email transport | SMTP and Brevo HTTPS API transports are implemented; local SMTP has been configured and tested, but institutional production approval/delivery monitoring remains. | Confirm an approved Brevo sender, domain authentication where available, delivery/bounce monitoring, and end-to-end tests in the production environment. |
| Admissions/hiring email | Application receipts, post-enrollment student credentials, and hiring onboarding email are implemented. Student and teacher provisioned accounts require password change. Unrelated grade/announcement notifications and bounce/retry monitoring remain unwired. | Verify production email delivery and forced first-login password change; implement approved bounce/retry monitoring and event-triggered notifications with tests. Never email permanent passwords. |
| Grade/CGPA/announcement email | Grade-result and announcement email paths use profile/contact preferences where applicable; publication now reports in-app, sent, failed, and skipped recipient counts. | Verify target-inbox delivery and approved bounce/retry monitoring; event-triggered CGPA/grade paths remain subject to test-account acceptance. |
| Online payments | Flutterwave hosted checkout, signed webhook verification, and a Finance queue for verified late successes are implemented. Late payment confirmation re-verifies provider details and does not exceed the current fee balance. Other provider channels remain disabled. | Verify Flutterwave sandbox checkout, webhook delivery/retries, settlement matching, refunds, and target-environment behavior before enabling live credentials. Keep other channels unavailable until their provider-specific flows are implemented and tested. |
| Bank transfers | Manual reference/reconciliation path exists. | Document an authorized reconciliation operating procedure or integrate a bank statement source with audit and discrepancy handling. |
| Prometheus | Spring-managed registry and authenticated `/actuator/prometheus` endpoint are implemented and browser-verified; external monitoring is not configured. | Configure approved-network scraping, dashboards, access controls, and exercised alert delivery. |
| MFA | Production configuration requires MFA for administrators and users with active finance permissions; other roles may enroll optionally. Startup rejects disabled privileged enforcement or a missing/invalid persistent 32-byte encryption key. | Verify target-environment key custody, privileged enrollment, sign-in, recovery, disable controls, and session revocation with approved synthetic accounts. |
| Logs/errors | No central export or error-tracking integration is verified. | Select a provider, redact secrets/PII, apply access/retention controls, and test alerting. |
| Backups | Local checksum backup/restore scripts and a synthetic upload restore rehearsal exist; a daily database/upload freshness monitor creates deduplicated administrator alerts. | Encrypted off-host schedules, external alert delivery, retention, and a real MySQL/disposable-database restore rehearsal. The application monitor does not replace provider-managed backups. |
| File storage | Configured filesystem storage; no object/shared-storage adapter found. | Persistent disk for one instance or implement/test shared object storage before scaling. |

Detailed frontend/backend/provider evidence and the optional integration
decisions are maintained in [INTEGRATION_GAPS.md](./INTEGRATION_GAPS.md).

## Stop/go decision

CI-gated deployments to the current Render `Production` service are authorized
and target-pinned. No separate staging service/database exists, and deployment
automation does not authorize a campus pilot. The service is **not approved
for real institutional data** until database adoption and backup/restore
plans, production secrets and access boundaries, operational monitoring, file
durability, and required integrations have been verified in the target
environment and the release owner has approved the evidence.
