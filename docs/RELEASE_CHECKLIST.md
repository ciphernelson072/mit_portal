# Release Checklist

Use [REMAINING_WORK_AND_DEPLOYMENT.md](./REMAINING_WORK_AND_DEPLOYMENT.md) as
the phased runbook for closing these items and deploying to Render. This
checklist records evidence; do not mark an item complete until verified in the
actual target environment.

## UNEB admissions recovery acceptance (pending)

The UNEB admissions entry changes are merged to `main` at
`56cdc3e`; they are not confirmed deployed because the subsequent Render
deployment failed when the TiDB free quota was exhausted. The free-tier
recovery workflow is described in
[RENDER_DEPLOYMENT.md](./RENDER_DEPLOYMENT.md). Do not mark any acceptance item
below complete until the recovery deployment is Live.

- [ ] Confirm the recovery workflow's verification job passed and the Render
  deployment for the current `main` commit reports Live on its immutable
  `sha-<commit>` image.
- [ ] Confirm `/actuator/health/readiness` returns HTTP 200 with
  `{"status":"UP"}` and the public `/admissions.html` route loads.
- [ ] With an authorized synthetic admissions reviewer account, submit a
  synthetic UCE application with a clearly fictitious index and examination
  details plus a dummy result-slip file. Confirm its application status,
  qualification route/review state, and uploaded evidence appear in the
  admissions queue and the evidence link is accessible to the reviewer.
- [ ] Repeat with a synthetic UACE application and dummy result-slip file.
  Keep both applications synthetic; do not use real applicant identifiers or
  examination documents.
- [ ] Because the seeded thresholds are provisional and lack institutional
  approval, confirm the application remains `MANUAL_REVIEW` and ineligible
  unless the institution has separately recorded an approved policy. Do not
  use the provisional UCE/UACE pass counts as an admissions decision.
- [ ] Verify acceptance/enrollment remains blocked for these unapproved
  manual-review applications. Do not override them to eligible solely to
  complete a smoke test.
- [ ] Record only sanitized results, commit/image identifiers, and status
  evidence. Keep the Render Free instance synthetic-data-only; its uploads are
  ephemeral.

## Historical Render test deployment and acceptance (23 December 2026)

- [x] On 23 December 2026, the Java project test suite passed in the active
  `mit_portal-main` workspace after the backup checksum and reconciliation
  failure-surfacing fixes were applied. No shell/Maven result count was
  available from the runner, but there were no test failures or errors.
- [x] PR
  [#51](https://github.com/ciphernelson072/mit_portal/pull/51) merged the
  operations fixes into `main` at commit
  `f32f22dc9703cca9e61a69724e3b6f181f8522ba`.
- [x] GitHub Actions run
  [264](https://github.com/ciphernelson072/mit_portal/actions/runs/51408984739)
  passed verification, image publication, Render deployment, and readiness.
  Render reports digest `1eed1fa58cdf622665d96b3c332bfcdbc2528ec5d83ef080deca29366e5b5fab`
  Live; `/actuator/health/readiness` returned `{"status":"UP"}`.

- [x] GitHub Actions run
  [261](https://github.com/ciphernelson072/mit_portal/actions/runs/51052820985)
  passed verification, image publication, deployment to the pinned Render Free
  test service, and readiness verification for merge commit
  `c9728b12e7685f8102fd0df0176a43a43f53e13d`.
- [x] PR
  [#50](https://github.com/ciphernelson072/mit_portal/pull/50), which allows
  Security Administrators through the staff-login role check and routes them
  to the restricted recovery portal, was merged. The served login script
  contains this role-routing fix.
- [x] `/actuator/health/readiness` returned `{"status":"UP"}` after deployment.
- [x] The live Users page showed three active Security Administrator accounts
  and no pending role requests. The owner reports completing account and MFA
  workflow testing on 22 December; detailed case-by-case evidence was not
  independently captured in this session.
- [ ] Independently verify the live `MFA_REQUIRED_FOR_PRIVILEGED` setting and
  encryption-key operation. The owner reports the current setting is `false`
  and `MFA_ENCRYPTION_KEY` is configured; these values were not independently
  inspected, and key presence does not prove it is persistent or operational.
- [ ] Before enabling privileged-role MFA, enroll and test every active
  privileged account and confirm a tested recovery route if enforcement is
  reconsidered. The owner requests that MFA remain optional for now; no
  environment setting was changed.
- [ ] Complete email delivery acceptance. The dashboard still reports delivery
  as not tested; a user-reported setup-email receipt is useful evidence but
  does not verify all transactional and notification-email paths.
- [ ] Configure and verify real database and upload backups. The live dashboard
  reported both backup status markers as not configured; this is missing
  application-visible evidence, not proof that no external backup exists.
  The owner reports no off-site storage provider is selected and no recurring
  spending is approved; do not provision one without institutional approval.
- [ ] Keep this Free service synthetic-data-only. Uploads use ephemeral storage;
  separate staging and approved Production services/databases, durable uploads,
  backup/restore, monitoring, and institutional sign-off remain outstanding.

## Historical Render deployment status (18 December 2026)

- [x] GitHub Actions run
  [247](https://github.com/ciphernelson072/mit_portal/actions/runs/50332709800)
  passed verification, MySQL migration validation, browser E2E, image
  publication, Render deployment, and readiness verification for merge commit
  `4d49cf61dfc429d3c6b4f5f483ab508caf3d0b31`.
- [x] Render reports the commit's deployment Live. Post-deployment public
  checks returned HTTP 200 from `/api/v1/health`, `/actuator/health`,
  `/actuator/health/readiness` (`UP`), and `/`.
- [x] Unauthenticated requests for `/admin-dashboard.html`,
  `/teacher-dashboard.html`, and `/security-admin-recovery.html` redirected to
  `/unauthorized.html?reason=login` (HTTP 302); no protected dashboard content
  was returned.
- [ ] The two-person MFA recovery implementation is pending review and is not
  included in merge commit `4d49cf6` or the live image. Do not treat the
  feature as deployed or use it for account recovery until its code and
  migration are reviewed, merged, deployed, and accepted with approved
  synthetic accounts.

- [x] GitHub Actions run
  [239](https://github.com/ciphernelson072/mit_portal/actions/runs/49483307598)
  passed verification and deployed commit `02b0a56` to the pinned Production
  service. Render reported the deployment Live and
  `/actuator/health/readiness` returned `UP` (HTTP 200).
- [x] GitHub Actions run
  [241](https://github.com/ciphernelson072/mit_portal/actions/runs/49489626847)
  passed verification, Docker publication, and Render deployment for commit
  `cd25d96`; Render readiness remained `UP`.
- [x] Live identifier-enabled login, public admissions subroutes, and readiness
  were smoke-checked with no real institutional data.
- [x] First-administrator bootstrap now marks the initial account for a required
  password change before it can use portal services.
- [x] CI-gated automatic deployment verifies and publishes an immutable image,
  then deploys it to the currently pinned Render service and checks readiness.
  That service is Free and is test-only; the job is labeled as a test target,
  but its GitHub variables and secrets retain `RENDER_PRODUCTION_*` names.
- [x] Render's independent auto-deploy remains disabled. The GitHub workflow
  is the only automated deployment path.
- [ ] Provision a separate paid Production service with persistent storage and
  a separate database, then retarget and verify the workflow's service ID, URL,
  GitHub environment, secrets, deploy hook, and readiness checks. The root
  `render.yaml` is a blueprint only; it does not provision this service.
- [x] Dashboard verification (18 December 2026, before run 247): the active
  service ran the `52ea373` image and readiness was `UP`, but
  `MFA_REQUIRED_FOR_PRIVILEGED=false` while repository templates specified
  `true`. The owner chose to defer changing the live setting until approved
  test-account MFA enrollment and recovery acceptance are complete. Run 247
  deployed the documentation-only merge and did not change this runtime setting.
- [ ] Provision a separate staging service/database before enabling staging
  deployments. No separate staging database exists.
- [ ] Real institutional data and campus-pilot use remain unapproved pending
  the remaining security, data, backup, monitoring, and operational gates.

## Historical scoped-RBAC and migration release (2 December 2026)

- [x] GitHub Actions run
  [169](https://github.com/ciphernelson072/mit_portal/actions/runs/46757448751)
  passed verification and image publication for commit
  `c80ec51be9413e47f14b467749dd7273a5a745a2`.
- [x] The clean Docker MySQL migration suite passed 7/7 tests. Render deployment
  `dep-dc7sen3m8hqs73dg0m80` reports `Deploy succeeded`; its image digest
  `sha256:aa4d51d6d5138fcda64b11e651b23b1a1bffd9516b5815199479636eb5ed4d2e`
  matches the `latest` and commit-specific Docker Hub tags.
- [x] Render logs report 69 migrations validated and schema version 69 up to
  date. `/actuator/health/readiness` returned HTTP 200 with status `UP`.
- [x] The served Users JavaScript returned HTTP 200 and contains the managed
  lifecycle UI. Authenticated live user workflows remain unverified.
- [ ] Confirm TiDB audit-log controls. V67 skips MySQL trigger DDL on TiDB;
  MySQL trigger acceptance tests do not establish database-level append-only
  enforcement on this TiDB test deployment.
- [ ] Verify approved synthetic-account login, admin Users workflows, database
  least-privilege grants, and external audit retention before production use.

## Historical MFA release and deployment (26 November 2026)

- [x] GitHub Actions run
  [141](https://github.com/ciphernelson072/mit_portal/actions/runs/45782376626)
  passed backend, MySQL migration, frontend, browser E2E, image-build, and
  image-publication checks for commit
  `4a3f1c1b63ab664704268e61774b15d9ac76a501`.
- [x] Render deployment `dep-dc3utlt6e07s73dm37vg` is Live on image
  `docker.io/ciphernelson/mit-portal:sha-4a3f1c1b63ab664704268e61774b15d9ac76a501`.
- [x] Public `/actuator/health` returned HTTP 200 with status `UP`; Render's
  deployment log recorded `/actuator/health/readiness` returning HTTP 200.
  Public assets show service-worker cache v40 and the CSRF-token invalidation
  after state-changing requests.
- [x] The administrator reports the login/MFA flow now works; the supplied
  screenshot shows admin-dashboard access. The earlier failed MFA request was
  not captured with a filter-level trace, so the exact cause of the 403 is not
  confirmed and account enrollment status was not independently inspected.
- [x] Follow-up inspection of the active dashboard showed the metrics and
  recent registrations rendered and the pending-actions panel reported no
  pending items. The supplied screenshot captured the page while requests were
  still processing.
- [ ] Recheck dashboard loading after a Render Free idle/cold start to detect
  any intermittent delay or failure state.
- [ ] Review the Render private MFA configuration, email delivery, database
  isolation, and account recovery with approved synthetic accounts before any
  production or campus-user use.

## Security hardening release (23 November 2026)

This is the historical pre-deployment checkpoint. The 24 November record
below supersedes its pending-image and permissive-CSP status.

- [x] Local source hardening implemented for file signatures, cookie-backed
  CSRF, strict CSP, and fail-closed privileged MFA. Focused Java tests passed
  (121 tests); frontend tests passed (26 tests); JavaScript validation passed
  for 41 static files.
- [x] Live Render service returned HTTP 200 for `/` and `/admin-login.html`
  after cold start.
- [ ] Publish and deploy the reviewed image. The active image still serves the
  legacy permissive CSP; verify `script-src-attr 'none'` and
  `style-src-attr 'none'`, absence of `'unsafe-inline'`/jsDelivr, and no inline
  markup after deployment.
- [ ] Verify the active Render secret environment contains the persistent MFA
  encryption key without exposing its value; test privileged enrollment,
  sign-in, and recovery with synthetic accounts.

See [Security hardening and release checks](./SECURITY_HARDENING.md) for the
verification procedure and current Render evidence.

## Historical MFA account-security UI correction (24 November 2026)

The pending items in this historical section describe the status at that
checkpoint; see the current release evidence above for subsequent deployment
and user-reported verification.

- [x] Traced the screenshot to shared button CSS overriding the HTML `hidden`
  state, causing unavailable MFA actions to appear.
- [x] Added a scoped hidden-state CSS rule, regression assertion, and
  service-worker cache version bump to v39. Client-side checks prevent verify
  before setup and disable while MFA status is false; backend verification
  before setup returns HTTP 409 with a clear message.
- [x] Focused backend tests passed (96 tests), frontend unit tests passed
  (29/29), JavaScript syntax validation passed (41 files), and
  `git diff --check` passed.
- [x] GitHub Actions run
  [134](https://github.com/ciphernelson072/mit_portal/actions/runs/45484000672)
  passed all backend, migration, frontend, E2E, Docker build, and image-publish
  steps for commit `05874d1e450c44e6dabcdbcb3132be0ef1e8c6be`.
- [x] Deployed image
  `docker.io/ciphernelson/mit-portal:sha-a418a654694006fdadb432cb06ce25161455a8ab`;
  Render deployment `dep-dc3117h5efls739467gg` reports `Deploy succeeded | Live`.
- [x] Public account-security HTML, stylesheet, profile-security script, and
  service worker were checked; the protected page redirects unauthenticated
  requests to the login-required response. CSS contains the hidden-state fix
  and service-worker cache is v39. On 25 November 2026, public `/actuator/health`
  and `/actuator/health/readiness` returned HTTP 200 with status `UP`.
- [ ] With an approved synthetic account, verify account-security display and
  optional MFA enrollment/sign-in/recovery. On 25 November, sign-in succeeded
  and setup returned a QR, but verification returned HTTP 403; MFA is not
  confirmed enabled.
- [ ] Deploy the 25 November unauthenticated-session 401 correction, then
  replace the pending setup key and complete verification/sign-in acceptance.

The backend's 403 response remains in place for policy-enforced MFA disable
requests and actions outside the restricted enrollment allowlist.

## Historical MFA verification stale-session 403 correction (25 November 2026)

The pending items in this historical section were superseded by the 26
November CI run, image publication, and Render deployment recorded above.
The expired-token explanation below was a hypothesis, not a confirmed
root-cause finding; the original failing request was not captured.

- [x] Updated the exception handler to return 401 for anonymous or
  unauthenticated access while preserving 403 for authenticated access denials.
- [x] All 90 `SecurityIntegrationTest` tests pass, including the dedicated
  unauthenticated MFA verification and valid-token MFA-policy checks.
- [x] CI, image publication, and Render deployment subsequently completed as
  recorded in the current-release section above.
- [x] The administrator subsequently reported that login/MFA works; this is
  user-reported acceptance, not independent account-state verification.

## Verification records

### Render automation and migration-recovery release (20 November 2026)

- [x] GitHub Actions run
  [44744430275](https://github.com/ciphernelson072/mit_portal/actions/runs/44744430275)
  passed the release checks, including backend, MySQL migration, frontend,
  browser, and image-build validation.
- [x] Render deployed immutable image
  `docker.io/ciphernelson/mit-portal:sha-682553db36256d08a93362e22b069776c8c2a096`
  for commit `682553db36256d08a93362e22b069776c8c2a096`, deployment
  `dep-dc04tdqjnfac738vi3sg`.
- [x] `/actuator/health` and `/actuator/health/readiness` reported `UP`.
  `/portal-login.html`, `/admin-login.html`, `/admissions.html`, and
  `/public/admissions.html` returned HTTP 200.
- [x] The release includes the automation, single-session enforcement,
  admission-document, fee-approval, and email-retry changes. The V57 recovery
  fix handles the exact failed/missing-failed migration-history state; the
  successful deployment followed a failed attempt that had rolled back.
- [x] Refreshed source-backed illustrative student, teacher, administrator,
  mobile, and admissions screenshots on 20 November under `docs/screenshots/`
  and in the presentation pack. They contain synthetic values, not live or
  authenticated account data.
- [x] Added optional Cloudflare Turnstile server-side verification for public
  admissions submission and status lookup; the integration defaults off.
- [ ] Configure free-plan test keys for an approved test domain and validate
  success, rejection, expiry, action mismatch, and provider outage before
  enabling admissions bot protection.
- [ ] Verify authenticated student, teacher, and administrator workflows,
  including course auto-assignment and session revocation, on approved test
  accounts in the target service.
- [ ] Verify inbox delivery, retry/exhaustion reporting, database migration
  history, and upload/restart behavior in the target service.
- [ ] Complete the production data, backup/restore, durable-storage, and
  institutional acceptance gates in
  [REMAINING_WORK_AND_DEPLOYMENT.md](./REMAINING_WORK_AND_DEPLOYMENT.md).

### Render Brevo and campus-login image deployment (17 November 2026)

- [x] Render deployed
  `docker.io/ciphernelson/mit-portal:sha-3f700083123ad845ad67d580a7eb49c10e496e2e`
  for commit `3f700083123ad845ad67d580a7eb49c10e496e2e`; Render reported the
  service live ([deployment details](https://dashboard.render.com/web/srv-dbgdds6tlv9c73dveld0/deploys/dep-dbuctc2fngtc73cdiumg)).
- [x] `/actuator/health` returned HTTP 200 with status `UP`.
- [x] Visually checked that the sign-in page displays the campus background.
- [ ] Verify a successful test-account sign-in and sign-out.
- [ ] Rotate the Brevo API key in Brevo and update the Render secret, then
  verify a controlled test email is received. Deployment and health checks do
  not prove mail delivery.
- [ ] Complete the production data, backup/restore, durable-storage, and
  institutional acceptance gates in
  [REMAINING_WORK_AND_DEPLOYMENT.md](./REMAINING_WORK_AND_DEPLOYMENT.md).

### Disposable MySQL and TiDB schema validation (11 November 2026)

- [x] Docker Desktop 29.8.2 responded to `docker info`.
- [x] MySQL 8.0 Testcontainers integration applied all 53 Flyway migrations
  through V53 and passed Hibernate schema validation: 1 test, 0 failures,
  errors, or skips.
- [x] Disposable TiDB v8.5.0 accepted all 53 migrations; the portal started
  with Hibernate schema validation enabled and `/actuator/health` returned
  `UP`. The TiDB container was local and loopback-only.
- [x] Four public-site Playwright checks passed against the TiDB-backed app;
  four source-backed grade-appeal/correction browser checks passed.
- [x] Full isolated H2/sample-data browser regression passed: 106 tests,
  including student service-request ownership/status updates, public pages,
  student/teacher/admin flows, and responsive checks. The disposable H2
  server used a separate loopback port and was stopped after testing.
- [x] Full Maven suite passed: 429 tests, 0 failures, errors, or skips; the
  separate MySQL migration test passed (1 test). Frontend validation passed
  for 31 JavaScript files and all 12 unit tests.
- [ ] Apply no migration to the configured TiDB pilot or Render database until
  its identity, backup, schema-adoption plan, and a data-preserving-copy
  rehearsal are reviewed. The disposable TiDB result is not target-data
  acceptance.

### Render portal gateway release (10 November 2026)

- [x] Commit `9c212d4` passed GitHub Actions backend, MySQL migration,
  frontend, browser, and Docker image gates; the published `latest` image was
  deployed to Render.
- [x] Render readiness returned `UP`; `/`, `/index.html`, `/admin-login.html`,
  `/public/index.html`, `/home.html`, and `/css/home.css` returned HTTP 200.
- [x] Confirmed the live Free test service uses ephemeral `/tmp/uploads`;
  production persistence and backup/restore remain open gates.
- [ ] Confirm the active Render database is isolated from live/institutional
  data before further testing.
- [ ] Complete privileged-account MFA/recovery, durable uploads, off-site
  backup and restore rehearsal, institution-approved public content, verified
  provider behavior, and target-topology user acceptance before production.

At the time of this 10 November record, sitemap and documentation changes
after `9c212d4` were not part of that image. See the 20 November record above
for the current deployed image.

### Teacher result-publication notification (10 November 2026)

- [x] On first publication, notify each current teacher assigned to a course in
  the approved student-result snapshot; aggregate multiple course codes per
  teacher and do not include marks in the notification.
- [x] Re-publishing the same snapshot does not create duplicate teacher or
  student notifications.
- [x] Focused backend coverage passed: 2 `AcademicReportApprovalPersistenceTest`
  tests and 5 `TeacherControllerFetchTest` tests, with 0 failures or errors.
- [x] Full Maven suite passed after student status and teacher notification
  changes: 406 tests, 0 failures, 0 errors, or skips.
- [x] Add a teacher result-status feed for pending, blocked, awaiting publication,
  published, and invalidated results; scope course labels to assigned courses
  and omit marks/report details.
- [x] Notify assigned teachers for blocked and invalidated states without
  exposing marks or return reasons; repeated status-feed reads do not duplicate
  notifications for the same result version.
- [x] Focused backend coverage passed: 2 `AcademicReportApprovalPersistenceTest`
  and 5 `TeacherControllerFetchTest` tests, with 0 failures or errors.
- [x] Validate V52 and current V53 on disposable MySQL 8.0 and TiDB v8.5.0,
  including Hibernate schema validation. See the 11 November record above;
  the configured pilot/production database remains untouched.
- [x] Source-backed Playwright test confirms status display, safe HTML escaping,
  and status-only table columns.
- [ ] Run full CI and deploy this source update before marking it live.

### Student grade-appeal workflow (local source)

- [x] Restrict student appeals to their own approved grade in currently
  published official results; prevent duplicate active appeals for a grade.
- [x] Add an audited lifecycle: staff requests teacher consultation, the
  assigned teacher may respond in writing, staff may record consultation
  without a written response, and an authorized administrator records the
  decision.
- [x] Keep appeal approval separate from grade correction authorization; no
  marks are included in appeal list DTOs.
- [x] Add student, teacher, and admin UI flows, including escaped user content
  and the admin panel under Grades.
- [x] Focused `AcademicReportApprovalPersistenceTest`: 2 tests, 0 failures,
  errors, or skips; covers unpublished/other-student denial, duplicate active
  appeal, consultation, decision gating, and both teacher-response paths.
- [x] Source-backed Playwright coverage passed: student appeal submission and
  status, student correction-state visibility/escaping, teacher response, and
  administrator consultation/decision (4 tests).
- [x] Frontend build and unit tests passed: 31 JavaScript files validated and
  all 12 unit tests passed.
- [x] Full Maven suite passed: 403 tests, 0 failures, errors, or skips.
- [x] MySQL 8.0 Testcontainers integration passed: Flyway validated and applied
  all 51 migrations, including V51, and the application context passed
  Hibernate schema validation.
- [x] `GradeApprovalWorkflowTest`: 8 tests passed; the rejection test asserts
  exact grade-category notification recipients and message content for the
  submitting teacher and student.
- [x] V51 passed disposable MySQL 8.0 and TiDB v8.5.0 migration and Hibernate
  schema validation. This does not replace validation on the intended
  data-preserving database copy, which remains a release gate.
- [ ] Run full CI and deploy this source update before marking it live.

### Student pre-publication grade status (local source)

- [x] Add an authenticated, student-scoped status endpoint that returns only
  course code, course name, and workflow status, and returns no rows after
  official publication.
- [x] Keep published grade details on the existing publication-gated endpoint;
  omit marks, grade values, GPA, and return reasons from the status DTO.
- [x] Add student UI labels for pending, approved-awaiting-publication, and
  returned grades; safely escape course text and hide the panel after publication.
- [x] Focused backend validation passed: 10 `AcademicRecordServiceTest` and
  82 `SecurityIntegrationTest` tests, with 0 failures or errors.
- [x] `StudentControllerTest`: 4 tests passed, including authenticated
  pre-publication status delivery and an empty response after publication.
- [x] Frontend build and unit tests passed: 31 JavaScript files validated and
  all 12 unit tests passed.
- [x] Full Maven suite passed: 406 tests, 0 failures, 0 errors, or skips.
- [x] Isolated browser validation passed for the provisional status view and
  the existing published grade-appeal flow: 2 tests, 0 failures.
- [ ] Run full CI and validate on the supported target database before
  deployment.
- [ ] Deploy this source update only after the remaining release gates are met.

### Student absent/late attendance alerts (local source)

- [x] Send an in-app `ATTENDANCE` notification when a teacher first records a
  student absent or late, or changes an existing record into either state.
- [x] Avoid duplicate notices on unchanged roster resubmissions; notification
  text contains course/date only, not teacher remarks.
- [x] Keep teacher-submitted attendance authoritative with no added
  administrator approval step; retain the existing student dispute workflow.
- [x] Add an attendance-alert preference, visible by default and preserved for
  existing four-category settings.
- [x] Increment the service-worker cache version so installed clients refresh
  the dashboard notification categories and preference UI.
- [x] `AttendanceApprovalServiceTest` and `PreferencePolicyServiceTest` passed.
- [x] Source-backed Playwright checks profile preference defaults and dashboard
  filtering for the new `ATTENDANCE` notification category.
- [x] Full Maven suite passed: 406 tests, 0 failures, errors, or skips;
  frontend build and all 12 JavaScript unit tests passed.
- [ ] Run full CI and verify the new notification category in the target
  database/deployment before marking live.

### Announcement notification preferences (local source)

- [x] Store newly published announcement alerts under their own `ANNOUNCEMENT`
  category rather than the general system category.
- [x] Add an independent profile preference and preserve existing notification
  category indexes; older four- and five-value settings default announcements
  to visible.
- [x] Keep the in-app visibility preference separate from optional email
  delivery, which remains governed by the explicit email opt-in.
- [x] Increment the service-worker cache to v28 so installed clients refresh
  the announcement preference and categorized dashboard notification assets.
- [x] Cover category filtering and legacy preference compatibility in backend
  tests; profile save/reload and dashboard filtering are covered in Playwright.
- [x] Focused backend tests passed: 5 `PreferencePolicyServiceTest`, 1
  `NotificationServiceTest`, and 2 `AnnouncementEmailPreferenceTest` tests.
- [x] Frontend unit tests passed: 12 tests; focused Playwright preference flows
  passed: 2 tests.
- [ ] Verify announcement role targeting and email delivery in the target
  environment; programme/course targeting and recipient delivery summaries
  remain unsupported.

### Service-request ownership and history (local source)

- [x] Allow service-request managers to assign, reassign, or unassign a request
  to an active administrator; reject inactive or non-administrator assignees.
- [x] Record request creation, status changes, and owner changes in an
  append-only event timeline with actor identity and timestamp.
- [x] Show current owner, last-update time, and event history in the admin
  request queue/detail view. Status updates that do not change the status do
  not create duplicate history entries or notifications.
- [x] Preserve legacy requests without fabricating historical status events;
  their prior last-update timestamp is explicitly reported as untracked.
- [x] V53 passed disposable MySQL 8.0 and TiDB v8.5.0 migration and Hibernate
  schema validation. Verify the admin ownership/history workflow and migration
  on the reviewed intended-database copy before deployment.
- [x] Teacher-hiring email points to the current portal login and teacher
  dashboard routes, identifies the password as one-time, and requires a
  password change. Admin feedback reports email delivery state without
  returning the temporary password; focused backend and browser checks pass.
- [x] Service-request, attendance-dispute, grade-appeal, grade-correction, and
  staff-leave alerts use the shared retryable email queue when a recipient has
  enabled email notifications. Grade-result and announcement messages retain
  profile-contact delivery without duplicate account-email queue messages.
- [ ] Verify request, leave, appeal, and dispute notification delivery with
  synthetic recipients in the approved test service. Provider acceptance does
  not establish inbox delivery; confirm retries and final delivery status.
- [ ] Verify password-reset, email-verification, admission, hiring, announcement,
  grade, and administrator campaign delivery in the approved target environment.
  Provider acceptance is not evidence of inbox delivery; record bounce,
  retry/reconciliation, and monitoring behavior.
- [x] Administrator campaigns continue after an individual send failure and
  report partial results. The browser marks partial delivery as an error and
  retains only failed recipients when every failed username maps to the
  submitted selection; otherwise, it clears the selection and requires a fresh
  recipient list before retry, preventing accidental duplicate sends.
- [x] Partial-campaign browser regression passed: 1 test, 0 failures; partial
  delivery is visibly reported and only the failed recipient remains selected
  for retry.
- [x] Stale/unmatched campaign failure names clear all recipient selections and
  require a fresh recipient-list load before retry; browser regression passed.
- [x] Password-reset and verification resend endpoints preserve their generic
  response when the mail provider fails; `SecurityIntegrationTest` also verifies
  failed delivery leaves no reset or verification token persisted.
- [x] Frontend build validated 31 JavaScript files and all 12 frontend unit
  tests passed after the email recovery and partial-campaign updates.

### Legacy administrator grade-import safeguards (10 November 2026)

- [x] Preflight the full file before creating records; reject repeated rows,
  existing student-course attempts, unrecognized grade values, mismatched
  optional GPA values, and students not enrolled in the course.
- [x] Record the authenticated administrator as the grade submitter and audit
  actor for file and single-grade imports.
- [x] Keep imported grades pending for assessment marks and normal approval.
- [x] Retire teacher direct grade create/update routes with HTTP 410 and a clear
  migration message; current dashboard uses component-based grading APIs.
- [x] Keep admin file/single-grade imports as an operational path for authorized
  batch or exceptional entry, not routine teacher marking. The admin interface
  states the assigned-teacher component-mark verification and normal approval
  requirements.
- [x] Focused import/admin/teacher controller tests passed: 22 tests,
  0 failures, 0 errors, or skips.
- [x] Follow-up coverage passed: 11 `GradeImportServiceTest`, 9
  `AcademicRecordServiceTest`, and the focused administrator-only import/review
  access integration test; all passed with no failures or errors.
- [x] Full Maven suite passed after retiring the legacy teacher routes:
  403 tests, 0 failures, 0 errors, or skips.
- [ ] Run full CI and deploy this source update before marking it live.

### Historical login redirect record (8 November 2026)

At that review, the service-worker cache was v23; stale ADMIN and STUDENT
localStorage role hints no longer redirected login pages; related browser
regressions were added; and local Maven, frontend, and Playwright checks passed.
The deployment and CI items listed as pending at the time were completed by the
10 November release record above.

### Current source verification (7 November 2026)

- [x] `.\mvnw.cmd -q test`: 394 tests passed; 0 failures, errors, or skips.
- [x] Fresh disposable MySQL 8.0 and local TiDB v8.5.0 each applied Flyway
  V1-V49 and passed Hibernate schema validation.
- [x] `npm run test:unit`: 12 frontend tests passed; `npm run build` validated
  30 JavaScript files.
- [x] Isolated H2/sample-data browser run: all 88 Playwright tests passed.
- [x] Current-source application packaging succeeded.
- [x] Full commands, versions, first-run browser test correction, and TiDB
  topology limits are recorded in the
  [validation results](./VALIDATION_RESULTS_2026-11-07.md).

### Current source verification (31 October 2026)

- [x] Final `mvn test` passed; 384 tests with 0 failures, 0 errors, and
  0 skipped (31 Oct 2026). MySQL/Testcontainers integration tests are excluded;
  while V44/V45 migration compatibility is covered separately by disposable
  MySQL and TiDB target-engine validation.
- [x] `.\mvnw -q -DskipTests compile` completed successfully.
- [x] Focused permission, assessment-calculation, grade-approval, academic
  report persistence, security integration, and version-bound administrator
  review acknowledgment tests passed.
- [x] Current isolated Playwright run passed all 87 tests against a disposable
  H2 database and loopback-only server. This exercises UI behavior but does not
  establish MySQL/TiDB migration compatibility or live provider acceptance.
- [x] `.\ops\run-e2e.ps1 -Port 18089` passed all 87 isolated Playwright tests on
  31 October 2026 against the repository's disposable H2/sample-data server.
- [x] `npm run test:unit` passed all 10 frontend unit tests; static JavaScript
  files and updated browser specs passed `node --check`.
- [x] Flyway V1-V43 applied to a disposable MySQL 8.0 database; production
  application startup completed Hibernate schema validation. This was a
  manual loopback-only validation; the Testcontainers profile remains blocked
  by a Docker client/daemon API-version mismatch.
- [x] Flyway V1-V45 applied successfully to a fresh disposable MySQL 8.0
  container on 31 October 2026: all 45 migration records succeeded, the
  application reached its started state with Hibernate validation enabled,
  and the V44/V45 columns were present. This loopback-only evidence does not
  replace TiDB or production acceptance.
- [x] TiDB Cloud pilot applied and verified Flyway V43-V45 on 31 October 2026
  after a fresh `database-20261031-091347.zip` backup. The production-profile
  application started, `/actuator/health` returned HTTP 200, and the V44/V45
  database columns were present. Live correction-to-republication acceptance
  and institutional policy sign-off remain separate gates.
- [x] Administrator-authorized result-correction API and admin dashboard
  action implemented; backend tests and focused grade-review/correction
  Playwright tests passed. Target TiDB rollout and authenticated teacher
  correction-to-republication acceptance remain pending.
- [x] Administrator assessment review is now stored with reviewer, timestamp,
  and result-state fingerprint. Approval rejects unreviewed or changed result
  states; teacher/student role checks and complete role-based browser flows pass.
- [ ] The latest source-level test run is not a substitute for current browser,
  provider-sandbox, production-database, backup/restore, or live operational
  acceptance.
- [x] Validate V44 and V45 on disposable MySQL 8.0.
- [x] Validate V44 and V45 on the TiDB pilot after
  a fresh verified backup, then test the complete correction-to-reapproval,
  assessment-review, and publication path there; see
  [academic results workflow](./ACADEMIC_RESULTS_WORKFLOW.md).

- [x] 22 Oct 2026 pilot smoke check: production-profile app connected to TiDB
  with TLS identity verification; Flyway validated all 36 migrations and
  reported the `mit_student_portal` schema up to date. Local and temporary
  HTTPS tunnel health endpoints returned `UP`; the public landing page and
  admin/student login pages loaded. Direct unauthenticated requests to the
  student and teacher dashboards redirected to Access restricted. This did
  not exercise authenticated role workflows or external email delivery.
- [x] 22 Oct 2026 manual restart procedure verified: the current-user launcher
  created a fresh Quick Tunnel, updated only the ignored pilot origin settings,
  and started the app against the current TiDB schema. Local readiness and the
  public homepage/readiness endpoints returned `UP`/HTTP 200. The URL is
  written to `%LOCALAPPDATA%\MITPortal\portal-url.txt`; it changes on each
  Quick Tunnel restart.
- [x] `mvnw.cmd test -q` completed successfully in this workspace.
- [x] `npm run test:unit` - 10 passed.
- [x] `node --check` - all 28 static frontend JavaScript files passed.
- [x] `.\ops\run-e2e.ps1 -Port 18089` - all 79 isolated browser tests passed.
- [x] Temporary HTTPS test tunnel to the production-profile TiDB app; public
  home, admissions, student login, administrator login, and readiness routes
  returned HTTP 200. The retained `portaladmin` authenticated successfully.
- [x] TiDB reset verified: only the original admin remains; applicant,
  student, teacher, campus, course, and transactional data are empty.
  Pre-reset data-only snapshot SHA-256 verified in the private local backup
  directory.
- [x] Rotated the retained admin password to a temporary one-time credential
  and required a password change at next login.
- [x] Production-profile Windows logon task enabled for the requested test
  access. It runs after sign-in and uses a temporary, non-guaranteed Quick
  Tunnel; it is not a semester-ready deployment.
- [ ] Campus readiness is not established: no institution-controlled
  hostname, campus-network acceptance, restore rehearsal, or semester
  operations sign-off has been verified.
- [ ] Complete campus UAT, supported-browser/accessibility acceptance, and named
  support ownership. Chromium/Brave viewport evidence does not establish
  Firefox/Safari, assistive-technology, keyboard-only, managed-network, or
  low-bandwidth acceptance. See
  [Campus and support acceptance](./CAMPUS_AND_SUPPORT_ACCEPTANCE.md).

## Automated verification

- [x] Previous production Docker image build ran `mvn verify` with 219 backend tests passing at that time; the Docker build context includes `src/test`. Current workspace test totals are recorded below.
- [x] Fresh production-profile Docker startup applied Flyway migrations V1-V32 to MySQL 8.0, passed Hibernate schema validation, and returned `UP` from `/actuator/health`.
- [x] One-time initial administrator bootstrap was exercised against that fresh database and the created administrator completed an API login; test credentials and database were disposable.
- [x] `mvn test` - 238 tests, 0 failures, 0 errors (MySQL/Testcontainers test excluded; 17 Oct 2026).
- [x] MySQL/Testcontainers test attempted on 17 Oct 2026 but blocked before test execution: local Testcontainers configuration forces the Npipe strategy for missing `//./pipe/docker_engine`. No migration assertion ran; rerun in GitHub Actions or after correcting the local Docker/Testcontainers environment.
- [x] The MySQL/Testcontainers profile passed in GitHub Actions run
  [52081600060](https://github.com/ciphernelson072/mit_portal/actions/runs/52081600060)
  against the current V74-based source, including Flyway migration and Hibernate
  schema validation. This validates the CI runner; the historical local Windows
  Docker/Npipe issue remains an environment limitation if local container
  execution is needed.
- [x] `npm install`
- [x] `npx playwright install` - browser available for local acceptance testing
- [x] `npm run test:e2e -- --workers=1` - 52 passed against a loopback-only server using a disposable in-memory H2 database and test-only configuration; no shared Laragon data was used.
- [x] `npm run test:e2e -- --workers=1` - 63 passed in Brave Browser (12 Oct 2026) against a loopback-only server using a disposable in-memory H2 database and test-only sample accounts. This includes admin, teacher, student, public-site, file-download, and responsive workflows; external email delivery and the shared MySQL database were not used.
- [x] `.\ops\run-e2e.ps1` - all 79 isolated browser tests passed (21 Oct 2026) against a disposable H2/sample-data server on a separate loopback port. This includes real UI-to-API message sending, verifies `/actuator/prometheus` requires authentication, covers admin course categories/Settings/academic reference selectors, and checks login/password-change form containment plus student/teacher/admin dashboard collisions across mobile, tablet, and desktop viewports, and confirms the current role dashboards and admissions/public-site coverage; it does not verify TiDB/MySQL workflows or external monitoring.
- [x] Manual Brave review of all admin dashboard sections and linked Messages, File Management, and Operations workspaces; all student dashboard module destinations; teacher dashboard and linked workspaces; and notification/profile/theme/message controls (13 Oct 2026). Cross-role attempts to open admin-only and teacher-only pages redirected to Access restricted. Empty-demo states were rendered for missing student programme/transport-pass data, and MFA controls stayed hidden while disabled; these are not production MySQL or SMTP acceptance evidence.
- [x] `npm run test:unit` - 10 frontend unit tests passed (17 Oct 2026); all static frontend JavaScript files also passed `node --check`.
- [x] GitHub Actions run
  [52081600060](https://github.com/ciphernelson072/mit_portal/actions/runs/52081600060)
  passed the Playwright E2E job against its isolated H2/sample-data server.
  This does not replace live deployment acceptance.
- [x] Focused public admissions browser test verifies application submission and explains administrator approval/enrollment before portal login creation (1 passed).
- [x] Admission submission and enrollment service tests passed (13 tests).
- [x] `mvn -DskipTests package` - deployable JAR built successfully.
- [x] Confirm the profile does not advertise MFA when MFA is disabled (browser regression verified).
- [ ] MFA enablement remains gated by policy and secret/key readiness. The
  deployment needs `MFA_ENCRYPTION_KEY`, encrypted key backup/recovery controls,
  and a tested loss-of-authenticator support procedure. The application issues
  hashed, one-time recovery codes and includes a dedicated
  `SECURITY_ADMIN` two-person recovery workflow.
  [x] Focused source tests verify independent approval, rejection,
  secret/code/session revocation, re-enrollment state, role isolation, and
  audit evidence.
  [ ] Live privileged-MFA enrollment and two-person recovery acceptance remain
  pending with separate approved synthetic accounts and a persistent
  `MFA_ENCRYPTION_KEY`.
  See [MFA_RECOVERY.md](./MFA_RECOVERY.md).

## Production configuration

- [ ] For the local-Java/TiDB pilot, apply every Flyway migration to a new,
  disposable TiDB Cloud database with TLS identity verification, then exercise
  critical MySQL-specific queries and workflows. TiDB compatibility is not
  established by a successful MySQL test run.
- [x] Initial TiDB Starter smoke test: all 32 Flyway migrations applied with
  TLS identity verification on the fresh `mit_student_portal` database
  (14 Oct 2026). Broader MySQL-specific workflow acceptance, backup/restore,
  and operational checks remain open.
- [ ] Verify the named Cloudflare Tunnel hostname routes only to the
  loopback-bound Java service; confirm secure cookies, exact-origin CORS, and
  forwarded-client rate limits from external student devices.
- [ ] Record the TiDB Starter quota, database access-list owner/update process,
  backup/restore procedure, and response to quota exhaustion before inviting
  pilot users.
- [x] Production startup guardrails were strengthened in `ProductionConfigurationValidator` to fail fast on unsafe production values (JWT secret length, DB credentials, frontend HTTPS requirement, CORS allow-list validation, upload path validation, and secure-cookie enforcement).
- [x] Production startup now rejects non-HTTPS frontend/CORS origins, requires the canonical frontend origin in the CORS allow-list, and always requires secure cookies.
- [ ] `DB_URL` points to the production database.
- [ ] `DB_USER` is a dedicated non-root user.
- [ ] `DB_PASSWORD` is stored in a secret manager.
- [ ] `JWT_SECRET` is at least 32 random characters and unique to this deployment.
- [ ] `FRONTEND_URL` uses HTTPS.
- [ ] `CORS_ALLOWED_ORIGINS` contains only trusted HTTPS origins.
- [ ] `UPLOAD_DIR` is persistent and writable by the application. The active
  Render service is Free and uses `/tmp/uploads`, so uploads are ephemeral.
- [ ] `COOKIE_SECURE=true`.
- [ ] `PAYMENT_WEBHOOK_SECRET` is a private random secret; Compose has no signing-key fallback.
- [ ] The application is reachable remotely only through a TLS-terminating reverse proxy.
- [ ] Demo/sample credentials are disabled or changed.
- [ ] MySQL port is not publicly exposed.
- [ ] Deployment is single-instance or a trusted gateway enforces shared login/admissions rate limits.

## Product and platform integrations

See the full UI/backend/provider inventory in [INTEGRATION_GAPS.md](./INTEGRATION_GAPS.md).

- [ ] Verify approved production email delivery and account lifecycle: application receipts contain no credentials, admission credentials are sent only after acceptance/enrollment, and provisioned student and teacher accounts require a password change before portal access. Teacher hiring now sends temporary sign-in details when mail delivery is configured and never returns credentials through the API response.
- [ ] Obtain approved privacy/retention policy sign-off and publish the privacy
  officer/contact, purpose, legal basis, retention schedule, legal holds,
  data-subject rights, deletion boundaries, and third-party inventory. The
  privacy page currently identifies this as an unapproved launch gap. See
  [Privacy, retention, hosting, and recovery gates](./PRIVACY_RETENTION_AND_RECOVERY.md).
- [ ] Flutterwave provider code is present, but keep live payments disabled until
  sandbox checkout, webhook/retry, settlement reconciliation, and target
  environment acceptance are complete. Late verified successes after attempt
  closure are persisted in a Finance review queue and re-verified before manual
  confirmation; webhook receipt alone does not credit the fee. Keep other online channels disabled
  until their provider-specific flows are implemented and tested. Confirm the
  bank-transfer reconciliation operating procedure. Focused Flutterwave
  tests cover late-event idempotency, provider mismatch rejection, and manual
  re-verification. Live sandbox acceptance remains blocked until matching test
  credentials and HTTPS webhook configuration are supplied.
- [ ] Do not use legacy teacher grade update/delete endpoints to correct
  approved results until the controlled correction workflow is implemented and
  tested.
- [x] Added the Spring-managed Prometheus registry and exposed `/actuator/prometheus`; isolated browser acceptance verified anonymous access is rejected and an authenticated administrator can scrape metrics (14 Oct 2026).
- [ ] Configure monitoring-network scraping, central logs, error reporting, and
  tested alerts for the selected deployment. [Operations monitoring and recovery runbook](./OPERATIONS_MONITORING_RUNBOOK.md)
  defines the required target, alert, redaction, backup, and restore rehearsal
  evidence.
- [ ] Decide persistent/shared file storage and off-host scheduled backup
  integrations for the actual topology. Local database/upload scripts pass
  checksum and restore paths, but production scheduling, off-host copies,
  missed-backup alerting remain required. The upload-only restore rehearsal
  passed with synthetic files on 18 Dec 2026, including hash comparison and
  rejection of an unsafe archive path. A real disposable-database plus upload
  restore rehearsal must be run against the actual target database/backup.
- [ ] Add full-stack MySQL-backed tests for critical UI-to-controller/service/database flows; mocked Playwright API fixtures alone do not provide this evidence.
- [ ] Decide whether SSO, SMS, CAPTCHA/bot management, generative AI, LMS/HR/finance/SIS synchronization, and automated deployment are in launch scope; document approved exclusions or implementation evidence. Deployment automation also requires protected branches, migration/rollback gates, backup-before-migration, post-deploy smoke tests, and named rollback owners.

## Operational verification

- [x] Fresh Docker Compose startup succeeds from an empty database volume.
- [x] Database backup created with `ops/backup-mysql.ps1` and restored in a disposable database.
- [x] Upload directory archived with `ops/backup-uploads.ps1` and restored to a disposable path.
- [x] `BACKUP_STATUS_FILE` and `UPLOAD_BACKUP_STATUS_FILE` point to their respective success markers in the Compose app configuration.
- [x] Health endpoint responds successfully (`/actuator/health` returned `UP`).
- [x] Windows launcher now defaults to loopback, rejects `0.0.0.0`, refuses LAN binding unless the selected local IPv4 belongs to a Windows Private network profile and `DB_URL` targets a local `_test` database, and no longer runs direct root SQL or drops `sis_db`; LAN acceptance still requires the actual trusted-network browser test.
- [x] Exercise `ops/reset-wifi-test-data.ps1` end-to-end against a newly created disposable local `_test` database: all 30 Flyway migrations succeeded, exactly one active ADMIN remained, student and teacher tables were empty, and the bootstrap JVM exited; the verification-only schema and DB account were then removed. The isolated uploads path was absent before and after the test.
- [ ] Logs and alerts are connected.
- [ ] Metrics/Prometheus access is restricted to the monitoring network and alerts are exercised.
- [ ] Rollback procedure has been tested in the target production-like
  environment, including schema-compatible application rollback and a
  coordinated database/upload restore, measured recovery targets, health checks,
  and the approved data-loss window.
- [x] Flyway migrations are the schema strategy; existing production databases still require a reviewed baseline/adoption plan before deployment.
- [x] Flyway V31 persists official academic-report approvals; review the migration and deployment backup/adoption plan before applying it to an existing production database.
- [x] Flyway V32 adds a transactional, one-time initial-admin bootstrap claim; enable it only for a new empty database and disable/remove bootstrap credentials immediately afterward.
- [x] Applied and validated V44 and V45 against a fresh disposable MySQL 8.0
  database with Hibernate mapping validation. Applied and verified V43-V45 on
  the TiDB pilot after a fresh backup. Live academic workflow acceptance and
  institutional policy sign-off remain separate gates.
- [x] Implement the supplied five-point mark bands, 50% pass threshold, retake
  flag, NP/PP rules, and degree/diploma classification in policy version
  `UG_5_POINT_V1`.
- [ ] Confirm policy publication/sign-off with the institute and define CGPA
  rounding, retake replacement, retake credit treatment, and attempt limits
  before treating CGPA involving retakes as final. Focused calculation tests
  now verify fail-closed retake handling and document the current provisional
  two-decimal HALF_UP calculation; these tests do not constitute policy approval.
- [ ] Existing databases have run `ops/migrate-course-catalog.sql` before enabling course categories/codes.

## Browser acceptance

- [x] Student, teacher, and administrator login API smoke tests.
- [ ] Current LAN presentation smoke test from a trusted Private Wi-Fi network (the prior `11.11.0.248` result is historical and must not be treated as current evidence; the Wi-Fi profile was Public at last check, so no LAN test was attempted).
- [x] Browser-validate teacher roster, grades, published assignments, course materials, and present/absent attendance approval (focused Playwright workflows use test fixtures, with teacher ownership also checked against the isolated H2 API).
- [x] Browser-validate admin user creation/status, student admission, teacher hiring, course creation, grade approval/rejection, fee creation/payment review, student request status/details, and admissions approval/enrollment (API fixtures are test-only; admissions acceptance explicitly precedes student login creation).
- [x] Public admissions desktop layout uses the available page width and has no horizontal overflow at 390px; focused browser regression passes.
- [x] Mobile layouts at 360px, 768px, and 1440px widths have no horizontal overflow.
- [x] No browser console errors or failed network requests in the automated Chromium page matrix.

## Evidence still required before final submission

- [ ] Verify production secrets, database access, proxy/TLS boundaries, private monitoring, persistent uploads, and sample-data disablement against the actual deployment environment.
- [ ] Publish `ready-project-2026-10-21` to
  `ciphernelson072/mit_portal` and connect the repository to Render. The
  local `origin` is configured, but GitHub authentication is required to push.
  The remote `main` has unrelated history; publish a separate branch and use a
  reviewed pull request rather than force-pushing.
- [ ] Verify V31 and any required course-catalog migration against the intended database after a reviewed backup and schema adoption plan.
- [ ] Verify Flyway V32 and the first-admin bootstrap against the intended Render database before importing production data.
- [ ] Ask users to re-approve any reports approved by the pre-V31 in-memory implementation; those old approvals cannot be recovered from the database.

- [x] Capture test-data screenshots under `docs/screenshots/` for student, teacher, admin, public admissions, and mobile views (isolated H2 demo data; admissions uses a test-only programme/year fixture).
- [ ] Record the LAN URL and host IPv4 address used for the presentation, along with confirmation that the Wi-Fi profile was Private.