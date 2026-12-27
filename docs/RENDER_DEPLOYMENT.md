# Render deployment for testing

## Deployment incident and free-tier recovery (26-27 December 2026)

Render deployment `dep-dcnqe056e07s738q600g` for merge commit
`56cdc3e` failed during startup because the TiDB Cloud Starter cluster had
exhausted its free usage quota. Render's logs identify the denied database
connection during Flyway startup. The dashboard showed a prior image as Live;
the replacement image was not deployed, and readiness probes later timed out.
Do not treat the UNEB admission changes as deployed until the intended image is
Live and readiness returns `UP`.

TiDB documents that MySQL-compatible Starter quota restrictions lift when
usage resets at the start of a new month. The CI workflow therefore runs one
free-tier recovery check at 02:30 UTC on the first day of each month. After
normal verification, it compares the current Live image with `main`; if they
differ, it makes one deployment attempt without changing spending limits. If
that attempt fails, it does not retry again that month. Push and manual
deployments are skipped while readiness is down. No paid resources or spending
limit increases are configured by this automation.

## Latest test deployment (23 December 2026)

GitHub Actions run
[264](https://github.com/ciphernelson072/mit_portal/actions/runs/51408984739)
passed verification, Docker image publication, Render Free test deployment,
and readiness checks for merge commit
`f32f22dc9703cca9e61a69724e3b6f181f8522ba` (PR
[#51](https://github.com/ciphernelson072/mit_portal/pull/51)).
The deployed image digest is `1eed1fa58cdf622665d96b3c332bfcdbc2528ec5d83ef080deca29366e5b5fab`
and Render reports it Live as tag `sha-f32f22dc9703cca9e61a69724e3b6f181f8522ba`.
`/actuator/health/readiness` returned `{"status":"UP"}` after deployment.

This release includes streaming backup checksum reads and aggregated
required-course reconciliation failure reporting.

## Previous test deployment (22 December 2026)

GitHub Actions run
[261](https://github.com/ciphernelson072/mit_portal/actions/runs/51052820985)
passed verification, image publication, deployment, and readiness checks for
merge commit `c9728b12e7685f8102fd0df0176a43a43f53e13d`. The deployment job
reported the immutable image Live and `/actuator/health/readiness` returned
`{"status":"UP"}`.

PR
[#50](https://github.com/ciphernelson072/mit_portal/pull/50) fixed the legacy
admin-login role allowlist so `SECURITY_ADMIN` can reach
`security-admin-recovery.html`; the live JavaScript was checked for the fix.
The authenticated Users page showed three active Security Administrator
accounts and no pending requests. The owner reports completing account and MFA
workflow testing on 22 December, but a sanitized test matrix with individual
results was not recorded here.

The dashboard still reports email delivery as not tested and database/upload
backup status as not configured. One setup-email receipt was reported by the
owner, but this does not verify all email paths or establish off-host backup
and restore. The service remains the Free, synthetic-data-only test target;
uploads use ephemeral `/tmp/uploads`. Do not use it for real institutional
records.

The owner reports that `MFA_REQUIRED_FOR_PRIVILEGED=false` and
`MFA_ENCRYPTION_KEY` is configured in the current Render environment. These
values were not independently inspected; confirm key persistence and successful
encryption/decryption before relying on MFA. The owner requested keeping MFA
optional, and no environment setting was changed. If that policy is revisited,
first verify working enrollment for every privileged account and test the
recovery route.

The owner reports that no off-site storage provider has been selected and no
recurring storage budget is approved. Repository backup scripts can export the
TiDB database and archive a configured local upload directory, but they do not
provide an off-site destination or back up Render's ephemeral upload directory
as currently deployed.

## Historical release status (15 December 2026)

GitHub Actions run
[239](https://github.com/ciphernelson072/mit_portal/actions/runs/49483307598)
passed backend, migration, frontend, browser, Docker, and Production deployment
verification for commit `02b0a56`. Render deployed the commit-specific image,
reported the deployment Live, and
`/actuator/health/readiness` returned `{"status":"UP"}`. The live
`/portal-login.html` page exposes the username/account-ID sign-in and public
admissions subroutes returned HTTP 200.

GitHub Actions run
[241](https://github.com/ciphernelson072/mit_portal/actions/runs/49489626847)
passed verification and Docker publication, then Render deployment for commit
`cd25d96` completed successfully and readiness remained `UP`.

GitHub Actions run
[245](https://github.com/ciphernelson072/mit_portal/actions/runs/49498827592)
passed verification, Docker publication, Render Live deployment, and readiness
for commit `52ea373`, which enables privileged-role MFA enforcement in the
Render Blueprint settings. Verify the active Render environment's
`MFA_REQUIRED_FOR_PRIVILEGED=true` value explicitly before privileged account
acceptance; CI verifies the repository template, not secrets or dashboard state.

## Point-in-time runtime configuration verification (18 December 2026; recheck current values)

The Render dashboard showed the service running the `52ea373` image before
GitHub Actions run 247 deployed the documentation-only merge commit `4d49cf6`,
which is currently Live; readiness remains `UP`. The active service is on the
Free plan. Its environment has
`MFA_ENABLED=true` and `MFA_REQUIRED_FOR_ALL=false`, while
`MFA_REQUIRED_FOR_PRIVILEGED=false` despite both repository templates specifying
`true`. The owner chose to defer changing the live value until approved
test-account enrollment and recovery-code sign-in are verified, and an
authorized, audited locked-account recovery workflow is implemented and tested.
`UPLOAD_DIR=/tmp/uploads`; uploads are ephemeral and the persistent storage
gate is not met. No secret values were inspected.

The owner has chosen to keep the current Free service test-only. The workflow
deploys main-branch commits to this pinned service after CI passes; its job and
concurrency group now identify it as a test target. Existing GitHub environment
variables and secrets still use `RENDER_PRODUCTION_*` names, however. Do not
treat this workflow or service as a production deployment, and do not store
real institutional data on it. Before go-live, provision a separate paid
Production service and database, then retarget and verify the workflow's
service ID, URL, environment settings, deploy hook, and readiness checks. The
existing `render.yaml` defines a Starter service with a 1 GB persistent disk;
it is a blueprint, not evidence that the paid service has been provisioned.

The existing GitHub environment is named `render-test`, but the configured
deployment settings remain Production-specific. Keep the current Free service
isolated from real student and institutional data. It uses
`UPLOAD_DIR=/tmp/uploads`; uploads are ephemeral.

## Latest test deployment (7 December 2026)

Render reports deployment
[`dep-dcbc3t0jo6nc73e4oo8g`](https://dashboard.render.com/web/srv-dbgdds6tlv9c73dveld0/deploys/dep-dcbc3t0jo6nc73e4oo8g)
successful and Live on immutable image
`docker.io/ciphernelson/mit-portal:sha-0ed0eeef5feef32da7971ccb6ede4923a012a4b5`
for commit `0ed0eeef5feef32da7971ccb6ede4923a012a4b5`. The public
`/actuator/health/readiness` endpoint returned `{"status":"UP"}`.

GitHub Actions run
[177](https://github.com/ciphernelson072/mit_portal/actions/runs/47839967847)
passed backend tests, MySQL migration validation, frontend checks, browser E2E,
and image publication. Its deployment job triggered this exact Render
deployment, waited for it to become Live, and passed the readiness probe. The
`render-test` GitHub environment is restricted to `main` and has its required
secrets and service variables configured. The Render API key is scoped to read
deployment information only; the existing deploy hook triggers deployment.
This confirms automatic deployment to the controlled test service, not
approval for a production service or real institutional data.

The Render dashboard labels this service's project environment `Production`,
while this runbook historically treated the free service as a controlled test
deployment. The 8 December release status above records the confirmed
environment mismatch and the owner's decision to enable direct Production
deployments only after CI passes. Keep the service isolated from real student
data. Earlier manual deployment
[`dep-dcbb1butlv9c73f3c16g`](https://dashboard.render.com/web/srv-dbgdds6tlv9c73dveld0/deploys/dep-dcbb1butlv9c73f3c16g)
followed GitHub Actions run 175, whose deployment job failed before the
environment settings were added.

## Historical test deployment (2 December 2026)

On 2 December 2026, Render reported deployment
[`dep-dc7sen3m8hqs73dg0m80`](https://dashboard.render.com/web/srv-dbgdds6tlv9c73dveld0/deploys/dep-dc7sen3m8hqs73dg0m80)
successful and Live on the `latest` image. The image digest was
`sha256:aa4d51d6d5138fcda64b11e651b23b1a1bffd9516b5815199479636eb5ed4d2e`,
matching Docker Hub tags `latest` and
`sha-c80ec51be9413e47f14b467749dd7273a5a745a2` for commit
`c80ec51be9413e47f14b467749dd7273a5a745a2`. GitHub Actions run
[169](https://github.com/ciphernelson072/mit_portal/actions/runs/46757448751)
passed verification and image publication. The clean Docker MySQL migration
suite passed all 7 tests. Render logs report Flyway validated all 69 migrations
and schema version 69 was up to date; `/actuator/health/readiness` returned
HTTP 200 with status `UP`. The deployed Users JavaScript returned HTTP 200 and
contains the managed-lifecycle UI. Authenticated live account flows were not
re-tested.

The Render JDBC endpoint identifies TiDB Cloud. V67 uses a vendor-aware Java
migration and skips MySQL trigger DDL on TiDB, which does not support those
triggers. MySQL integration tests verify both append-only audit triggers; they
do not establish database-level append-only enforcement on this TiDB
deployment. Treat database permissions and external audit retention as
separate operational controls. This remains a test deployment, not production
approval.

## Previous test deployment (26 November 2026)

On 26 November 2026, Render reported deployment
[`dep-dc3utlt6e07s73dm37vg`](https://dashboard.render.com/web/srv-dbgdds6tlv9c73dveld0/deploys/dep-dc3utlt6e07s73dm37vg)
live for image/commit
`sha-4a3f1c1b63ab664704268e61774b15d9ac76a501` (`Deploy succeeded | Live`).
The image digest shown by Render was
`sha256:726de8b63be037c0d42e74edd6706e2048c4ca4c97d1eecf3990eba99aee5935`.
GitHub Actions run
[141](https://github.com/ciphernelson072/mit_portal/actions/runs/45782376626)
passed backend, MySQL migration, frontend unit, JavaScript validation, browser
E2E, image-build, and publication checks. Public `/actuator/health` returned
HTTP 200 with status `UP`; Render's deployment logs recorded
`/actuator/health/readiness` returning HTTP 200. The public service worker
reports cache v40, and the served `js/auth.js` contains the state-changing
request CSRF-token invalidation. The administrator reports the login/MFA flow
now works, with a screenshot showing access to the admin dashboard. The
specific rejecting filter for the earlier 403 was not captured; the client
refresh and cache changes are a deployed mitigation, not proof of the exact
original cause. The MFA account's enrollment state was not independently
inspected. End-to-end email delivery was not tested. The public service is
[`https://makerere-institute-of-technology.onrender.com/`](https://makerere-institute-of-technology.onrender.com/).
This is a test deployment, not production approval.

The 23 November observation of the previous image's permissive CSP is
historical and was superseded by the earlier release. The account-security
hidden-button fix, verify/disable UI guards, and backend
verify-before-setup response passed focused tests and GitHub Actions runs
[134](https://github.com/ciphernelson072/mit_portal/actions/runs/45484000672)
and [135](https://github.com/ciphernelson072/mit_portal/actions/runs/45487818308).
The 24 November image
`docker.io/ciphernelson/mit-portal:sha-a418a654694006fdadb432cb06ce25161455a8ab`
was superseded by the 25 November image
`docker.io/ciphernelson/mit-portal:sha-e9c590abf6072214ea734a7659ae81f66799ea7b`.
See [MFA recovery](./MFA_RECOVERY.md).

The active Free service uses `UPLOAD_DIR=/tmp/uploads`; uploads are ephemeral
and may be lost on restart or redeploy. The Free Blueprint now uses the same
path. Verify the service is connected to an isolated test database before
creating accounts or entering data. Never use real student records in this
environment.

The root `render.yaml` Blueprint is for a paid Starter service with a persistent
uploads disk. For public student testing on Render Free, select
[`render.free.yaml`](../render.free.yaml) as the Blueprint file instead. This
free service has no persistent disk, may sleep when idle, and must use a
separate, empty MySQL-compatible test database/schema with its own least-privilege
account. Never point it at the shared/live TiDB database or load real student
records. The free Blueprint keeps sample accounts and first-admin bootstrap
disabled; create only the test accounts you need after deployment.
Because the database starts empty, provision one named test administrator for
the initial deployment by temporarily setting `INITIAL_ADMIN_BOOTSTRAP_ENABLED`
to `true` and providing unique `INITIAL_ADMIN_USERNAME`,
`INITIAL_ADMIN_EMAIL`, and `INITIAL_ADMIN_PASSWORD` values in Render's private
environment settings. The password must be at least 12 characters. After the
first healthy startup, set the bootstrap flag to `false` and remove the three
bootstrap values. Use that administrator account to create the student test
accounts yourself; do not turn on `SAMPLE_DATA_ENABLED`.

For a newly created service from `render.free.yaml`, the Blueprint uses
Brevo's HTTPS transactional email API, avoiding Render Free's blocked outbound
SMTP ports. Configure `BREVO_API_KEY` and a sender address verified in Brevo
in Render's private environment. This describes the template; verify the active
image-based service's environment in the Render dashboard. Configure the exact
service HTTPS origin in both `FRONTEND_URL` and `CORS_ALLOWED_ORIGINS`. The
Blueprint requests automatic deployment after connected GitHub checks pass.
Connect the intended branch to GitHub Actions CI before enabling student access.

## Image-based Render service and release flow

The Render service consumes a prebuilt Docker Hub image rather than building
the Git branch directly. On pushes to `main`, GitHub Actions runs the
verification gates and publishes `latest` and an immutable `sha-<commit>`
image tag. After verification and image publication succeed, the test
deployment job deploys the immutable commit-specific image to the pinned Free
test service, waits for that exact deployment to become live, and confirms
`/actuator/health/readiness` reports `UP`. Pull requests and non-`main`
branches do not publish or deploy an image. A manual workflow dispatch is
also restricted to `main`.

The existing GitHub Actions environment is named `render-test` and is
restricted to `main`. Its variables and secrets retain `RENDER_PRODUCTION_*`
names for compatibility, but currently target the Free test service:

| Environment setting | Type | Value |
|---|---|---|
| `RENDER_PRODUCTION_DEPLOY_ENABLED` | Variable | `true` to enable test-service deployment after CI passes |
| `RENDER_PRODUCTION_DEPLOY_HOOK_URL` | Secret | Deploy Hook URL for the pinned Free test service |
| `RENDER_API_KEY` | Secret | Read-only Render API key used to retrieve deployment status |
| `RENDER_PRODUCTION_SERVICE_ID` | Variable | Pinned Free test service ID |
| `RENDER_PRODUCTION_SERVICE_URL` | Variable | Pinned Free test HTTPS origin, without a path |

Keep both credentials in GitHub's environment secrets, never in the
repository or chat. The deploy hook is used only to request deployment; the
API key is used by CI to poll the returned deployment ID. The workflow rejects
service IDs and URLs that do not match the pinned test target. Missing
settings or failed deployment/readiness checks fail visibly; image publication
alone is not a successful release.

A Git push alone is not deployment evidence. Confirm the GitHub workflow's
deployment job and readiness check before reporting a release as live.

The public-admissions Turnstile integration is opt-in. For an approved test
domain, configure `TURNSTILE_ENABLED=true`, the public `TURNSTILE_SITE_KEY`,
and the private `TURNSTILE_SECRET_KEY` in Render's environment settings. Keep
the feature disabled until the keys and domain are verified with synthetic
submissions; never put the secret in source, screenshots, or browser code.
Cloudflare Turnstile offers a free plan, but provider keys, domain ownership,
and live verification have not been accepted for this test service.

The GitHub Actions repository secrets `DOCKERHUB_USERNAME` and
`DOCKERHUB_TOKEN` must be configured; never put registry tokens in workflow
files or chat. The Render hook deploys the immutable commit-specific tag, so
the release is not dependent on when the mutable `latest` reference is
refreshed. Do not claim that a Git push updated the service until the exact
Render deployment and readiness checks pass.

The CI workflow runs backend, MySQL migration, frontend, and browser tests and
builds the same Docker image used by Render. For local release verification,
run `.\scripts\render-release.ps1` from PowerShell with Node.js and Docker
Desktop available. The Docker build supplies Java 25 and runs Maven verification,
so a local Java installation is not needed. To trigger a deployment after
pushing a clean, verified commit, set `RENDER_DEPLOY_HOOK_URL` and
`RENDER_SERVICE_URL` in the PowerShell environment and add `-Deploy`; the script
waits for the service health endpoint. The script does not create external
databases or generate Render/Brevo credentials.

Render deploys the immutable image published by GitHub Actions; it does not
build uncommitted source. A push to another branch does not publish or deploy
an image to the test service.

After a frontend authentication or service-worker change, verify the deployed
release commit and public login flows. The service worker uses a versioned cache;
increment `CACHE_NAME` when a release must invalidate previously cached assets.
For a copyable environment-variable starting point, use the root
`.env.render.example` with Render's **Add from .env** control. Replace every
`REPLACE_WITH_...` value with deployment-specific values before applying it;
do not use the local `.env` or an exported environment file. Keep credentials
and generated secrets in Render's secret environment fields. The example uses
the Blueprint's persistent upload disk at `/var/data/uploads`. Do not change
this to an ephemeral path if uploaded files must survive restarts or deploys.

The Free Blueprint uses Brevo over HTTPS for verification, password reset,
notifications, and admin test emails. Set `MAIL_PROVIDER=brevo`,
`MAIL_ENABLED=true`, `BREVO_API_KEY`, and `MAIL_FROM_EMAIL` to a sender address
verified in Brevo. Store the API key only in Render's secret environment. The
admin system status reports provider configuration and the time of its latest
accepted test email.
For a phased list of all remaining work, post-deploy acceptance, and real-data
gates, follow [REMAINING_WORK_AND_DEPLOYMENT.md](./REMAINING_WORK_AND_DEPLOYMENT.md).

## Required MySQL database

This application currently requires MySQL: it uses the MySQL JDBC driver and
MySQL-specific Flyway migrations. Render's managed relational database is
PostgreSQL, which is not compatible with this application. Create or select a
separate, reachable MySQL-compatible database before deploying. Set:

- `DB_URL` to its JDBC URL, for example
  `jdbc:mysql://HOST:3306/DATABASE?useSSL=true&requireSSL=true&serverTimezone=UTC`
  (use the database provider's required TLS parameters).
- `DB_USER` and `DB_PASSWORD` to a dedicated, least-privilege application
  account. Do not use the database root account.

Allow the Render service to reach that database. If the provider uses network
allowlists, configure them using the current outbound IP information shown by
Render for this service. Back up the database at the database provider or with
a separate scheduled job, and verify restoration before using real student
data. The included persistent disk is for uploads; it is not a database backup.

## Required first-deploy URLs and secrets

Set `FRONTEND_URL` to the exact HTTPS origin Render assigns to this service,
such as `https://mit-student-portal.onrender.com`. Set
`CORS_ALLOWED_ORIGINS` to the same origin, with no path or trailing slash.
The production validator requires both values to be valid HTTPS origins and
requires the CORS list to contain the frontend origin. If Render assigns a
different hostname, update both environment variables before the first
successful deploy.

Render generates `JWT_SECRET` and `PAYMENT_WEBHOOK_SECRET` through the
Blueprint. Keep those values private and stable after deployment. The
production profile rejects placeholder or short values, root database users,
sample data, and Flyway auto-baselining.

## First administrator on a new database

An empty production database has no demo or default accounts. To create the
first administrator, set these service environment variables in Render for one
deployment:

- `INITIAL_ADMIN_BOOTSTRAP_ENABLED=true`
- `INITIAL_ADMIN_USERNAME` to a unique 3-64 character username.
- `INITIAL_ADMIN_EMAIL` to the administrator's reachable email.
- `INITIAL_ADMIN_PASSWORD` to a unique password of at least 12 characters.

The application creates the account only if the one-time database bootstrap
claim is unused and the users table is empty. The claim and account are saved
in the same transaction; a database that already contains accounts is never
seeded. After the first successful startup, remove the username, email, and
password variables and set `INITIAL_ADMIN_BOOTSTRAP_ENABLED=false`. The
database claim prevents the initial-account operation from running again even
if the variables are accidentally restored later. Never enable sample/demo
accounts in production.

## Persistent uploads and deployment behavior

The Blueprint uses a paid `starter` web instance with a 1 GB persistent disk
mounted at `/var/data`; uploads are stored under `/var/data/uploads`. This
keeps uploaded files across restarts and deploys. Render disks are only
available on paid services, are attached to one instance, and prevent
zero-downtime deploys and horizontal scaling. Increase the disk size if uploads
grow, and plan a move to object storage before scaling the application.

The production profile binds to `0.0.0.0` and uses Render's injected `PORT`.
The health check uses `/actuator/health`. Docker builds run Maven `verify`
before producing the runtime image, so a failed backend test blocks deployment.
The Blueprint enables forwarded client-IP handling for the auth rate limiter
because Render web services receive public traffic through Render's proxy and
are not directly reachable from the public internet. The filter uses the final
valid IP in `X-Forwarded-For`; do not enable this setting for a server that can
also be reached directly by untrusted clients.

Local launches bound to loopback trust only loopback proxy peers by default,
which allows the Playwright suite to use distinct forwarded test-client
addresses. Other local bind addresses keep forwarded headers untrusted unless
`AUTH_TRUSTED_PROXY_IPS` is explicitly set.

## Email and backup status

The Free Blueprint uses Brevo over HTTPS: set `MAIL_PROVIDER=brevo`,
`MAIL_ENABLED=true`, `BREVO_API_KEY`, and `MAIL_FROM_EMAIL` to a verified
Brevo sender. Store the API key only in Render's secret environment. Render
Free blocks outbound SMTP ports 25, 465, and 587, so configure Brevo's API,
not SMTP. Confirm delivery with an administrator test email; API acceptance
does not guarantee inbox delivery.

Database backup status will remain `Not configured` until an external,
successful backup process writes a marker, SQL artifact, and matching SHA-256
sidecar at paths visible to the app. The Render uploads disk and its daily
snapshots do not back up the external MySQL database. Do not add a placeholder
marker to make the status green.

## Testing deployment gates

Before using the deployment with real data:

1. Confirm the external MySQL database is empty or has been reviewed for a
   compatible migration path. New installations apply Flyway migrations from
   V1 onward; `FLYWAY_BASELINE_ON_MIGRATE` must stay `false` in production.
2. Deploy and wait for `/actuator/health` to report healthy.
3. Confirm the system-status API reports database connectivity and perform an
   administrator login, student login, role-boundary checks, and one upload and
   download using test accounts/data.
4. Configure the selected mail provider and send an administrator test email
   if email delivery is in scope.
5. Establish database and upload backup/restore procedures before importing
   real student, finance, or identity data.

This Blueprint does not establish that the external MySQL database, SMTP
account, backup schedule, or production data restore have been provisioned or
verified. Automated deployment to the Free test service is not equivalent to
approval for a campus pilot or real institutional data.
