# Milestone 10: App Provisioning Fault Matrix Testing

## Status
**Pending**

## Objective
Verify robust recovery and consistent failure classification across the entire app provisioning sequence when dependencies fail (GitHub API down/403/422, Postgres transient error, template fetch failure).

## Target Scope
Add focused fault-injection integration tests in `apps/platform/tests/apps.integration.test.ts`:
1. **GitHub Provisioning Failure**:
   - Mock GitHub repository creation failure (e.g. 500 error or rate limit).
   - Verify `AppsService.create` cleans up or aborts without creating orphaned records.
   - Verify error classification maps to `app.provisioning_failed`.
2. **Template Failure**:
   - Mock starter template fetch failure.
   - Verify transaction rollback and appropriate error code.
3. **Partial Provisioning State Recovery**:
   - Re-attempting `AppsService.create` with same key after failure initiates clean retry.

## Target Files
- [`apps/platform/tests/apps.integration.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/apps.integration.test.ts)
- [`apps/platform/src/apps/service.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/apps/service.ts)

## Next-Agent Instructions
1. Review `apps/platform/tests/apps.integration.test.ts` existing app creation test cases.
2. Implement fault injection test suite for the failure scenarios described above.
3. Run:
   ```bash
   corepack pnpm --filter @vibeeasy/platform test tests/apps.integration.test.ts
   ```
