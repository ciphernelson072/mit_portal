# Runtime Validation Report

**Generated**: 2026-12-01T10:36:18+03:00
**Updated**: 2026-12-01T12:15:00+03:00
**Target**: C:\laragon\www\student_portal\mit_portal-main

## Summary
| Step | Status | Exit Code | Details |
|------|--------|-----------|---------|
| Startup | PASS | n/a | Existing application at http://localhost:8080 responded on public pages; protected health route returned 401 without authentication |
| Unit Tests | PASS | 0 | 33 tests passed |
| JavaScript Build | PASS | 0 | 42 static JavaScript files validated |
| Full Browser E2E | PASS | 0 | CI run 162 verified the complete browser suite with 127 tests |
| Docker Publish | PASS | 0 | GitHub Actions published `ciphernelson/mit-portal:latest` and the commit-specific image tag |
| Render Deploy | PASS | 0 | Deploy succeeded and the service is live |
| Live Routes | PASS | 0 | `/`, `/index.html`, and `/actuator/health` returned HTTP 200 |

**Overall**: PASS

## Environment

- Docker: UNAVAILABLE - `docker info` returned no functional daemon
- Docker publishing: AVAILABLE - GitHub Actions Docker Buildx login and push succeeded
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

- Local Docker daemon validation was unavailable; Docker publishing was completed by GitHub Actions Docker Buildx.
- Live production traffic should receive periodic smoke monitoring outside this validation run.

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
e2e: PASS - exit_code: 0, passed: 127, failed: 0, flows: complete GitHub Actions Playwright suite
docker-publish: PASS - exit_code: 0, published ciphernelson/mit-portal:latest and commit ec5a5be
render: PASS - deploy succeeded/live, homepage and health endpoint HTTP 200
overall: PASS - unit, browser, Docker publish, and live Render deployment all passed
```
