# Milestone 07: Idempotency Record Expiration & Cleanup

## Status
**Completed**

## Objective
Prevent unbounded growth of idempotency records and allow safe reuse of idempotency keys after TTL expiration.

## Completed Work
- `apps/platform/src/apps/service.ts`: `AppsService.create` checks `prior.expiresAt <= new Date()`. If expired, it safely deletes the expired idempotency key record and continues with fresh app creation.
- `apps/platform/tests/apps.integration.test.ts`: Integration test verifies that creating an app with an expired idempotency key cleanly reclaims the key, deletes/replaces the expired record, and creates a new app with an unexpired active idempotency record.

## Target Files
- [`apps/platform/src/apps/service.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/apps/service.ts)
- [`apps/platform/tests/apps.integration.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/apps.integration.test.ts)

## Verification
```bash
corepack pnpm --filter @vibeeasy/platform test tests/apps.integration.test.ts
```

## Next Milestone
- [M10: App Provisioning Fault Matrix Testing](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M10-fault-matrix-testing.md)

