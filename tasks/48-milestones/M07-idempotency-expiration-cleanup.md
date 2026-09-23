# Milestone 07: Idempotency Record Expiration & Cleanup

## Status
**In Progress** (Service implementation complete in `AppsService`; tests to be completed)

## Objective
Prevent unbounded growth of idempotency records and allow safe reuse of idempotency keys after TTL expiration.

## Current State
- `apps/platform/src/apps/service.ts`: `AppsService.create` checks `prior.expiresAt <= new Date()`. If expired, it safely deletes the expired idempotency key record and continues with fresh app creation.
- Pending: Integration test in `apps/platform/tests/apps.integration.test.ts` verifying that creating an app with an expired idempotency key cleanly reclaims the key and creates a new app.

## Target Files
- [`apps/platform/src/apps/service.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/apps/service.ts)
- [`apps/platform/tests/apps.integration.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/apps.integration.test.ts)

## Next-Agent Instructions
1. Open `apps/platform/tests/apps.integration.test.ts`.
2. Add a test case:
   - Insert an expired idempotency key record (`expiresAt: new Date(Date.now() - 1000)`).
   - Call `AppsService.create` with that idempotency key.
   - Assert creation succeeds and returns a new app.
   - Verify the previous record was removed or replaced.
3. Run:
   ```bash
   corepack pnpm --filter @vibeeasy/platform test tests/apps.integration.test.ts
   ```
