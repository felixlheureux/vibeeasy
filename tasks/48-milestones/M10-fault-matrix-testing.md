# Milestone 10: App Provisioning Fault Matrix Testing

## Status
**Completed**

## Objective
Verify robust recovery and consistent failure classification across the entire app provisioning sequence when dependencies fail (GitHub API down/429 rate limit, downstream failures) and when operations are retried or run concurrently.

## Completed Work
- Added dedicated `apps provisioning fault matrix` test suite in [`apps/platform/tests/apps.integration.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/apps.integration.test.ts):
  1. **Partial Provisioning State & Guard**:
     - Verified that when GitHub repository creation fails, the unlinked app row and pending idempotency key are recorded in Postgres, but no orphaned repository is linked.
     - Verified that headless IDE operations (`ide.ensure`) reject usage of the unprovisioned app with `app.provisioning` (HTTP 409, retry: backoff).
     - Verified that retrying `AppsService.create` with the same idempotency key cleanly recovers: calls `ensureRepository` with the exact same deterministic `appId`, inserts the repository record, sets `statusCode: 201`, and allows subsequent IDE operations to succeed.
  2. **Provider Rate Limiting (429) Classification**:
     - Verified that downstream rate limits (HTTP 429) map via `normalizeError` to canonical `provider.rate_limited` with HTTP 503 and `retry: "backoff"`.
     - Verified that once rate limits clear, retrying with the same idempotency key converges to success.
  3. **Concurrent Same-Key Requests**:
     - Verified that concurrent `AppsService.create` calls with the same key and payload converge safely without deadlocks or duplicate key violations, returning the identical `AppResource` and linking a single repository record.

## Target Files
- [`apps/platform/tests/apps.integration.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/apps.integration.test.ts)
- [`apps/platform/src/apps/service.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/apps/service.ts)

## Verification
```bash
corepack pnpm --filter @vibeeasy/platform test tests/apps.integration.test.ts
```

## Next Milestone
- [M11: Request-Scoped PostgreSQL Client Lifecycle](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M11-request-scoped-db-client.md)

