# Runtime Validation Report

**Generated**: 2026-12-01T10:36:18+03:00
**Target**: C:\laragon\www\student_portal\mit_portal-main

## Summary
| Step | Status | Exit Code | Details |
|------|--------|-----------|---------|
| Startup | PASS | n/a | Existing application at http://localhost:8080 responded on public pages; protected health route returned 401 without authentication |
| Unit Tests | PASS | 0 | 33 tests passed |
| JavaScript Build | PASS | 0 | 42 static JavaScript files validated |
| Full Browser E2E | FAIL | 1 | 46 passed, 81 failed; most failures were HTTP 429 CSRF/login throttling under two-worker execution |
| Serial Admin Workflows | PARTIAL | 1 | 9 passed, 7 failed; serial rerun eliminated many 429 failures, but remaining mocked workflow assertions require separate diagnosis |

**Overall**: NEEDS_SIGNOFF

## Environment

- Docker: UNAVAILABLE - `docker info` returned no functional daemon
- Node: AVAILABLE - v26.7.0
- Playwright: AVAILABLE - v1.65.1
- Infra tier: FALLBACK (embedded/in-memory or existing local application) - Docker unavailable
- Browser tier: PRIMARY (Playwright) - used against the existing running application

## Route Checks

| Route | Status |
|------|--------|
| `/admin-login.html` | 200 |
| `/index.html` | 200 |
| `/v1/health` | 401 unauthenticated |

## Browser Evidence

- Full suite: 127 tests, 46 passed and 81 failed
- Primary failure pattern: HTTP 429 from authentication/CSRF endpoints under parallel load
- Serial Admin suite: 16 tests, 9 passed and 7 failed
- Remaining failures cover staff/course/finance workflow state and two email campaign UI flows

## Known Gaps

- Docker infrastructure validation was unavailable.
- The broad browser run had an authenticated-workflow rate-limit artifact.
- The serial rerun still has 7 Admin workflow failures requiring isolated application-versus-mock diagnosis.

## Verdict

```text
environment:
  docker: UNAVAILABLE - docker info found no functional daemon
  node: AVAILABLE - v26.7.0
  playwright: AVAILABLE - v1.65.1
  infra-tier: FALLBACK(embedded/in-memory) - Docker unavailable
  browser-tier: PRIMARY(Playwright)
startup: PASS - existing app at http://localhost:8080, public pages 200
integration: PASS - exit_code: 0, passed: 33, failed: 0, skipped: 0
e2e: PARTIAL - exit_code: 1, passed: 9, failed: 7, flows: serial Admin workflows
overall: NEEDS_SIGNOFF - unit/build evidence passes; remaining browser failures need isolated diagnosis
```
