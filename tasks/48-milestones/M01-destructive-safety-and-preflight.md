# Milestone 01: Destructive Safety, Preflight Verification & Contract Versioning

## Status
**Completed**

## Objective
Enforce multiple independent layers of defense against accidental mutation or teardown of production cloud infrastructure, and establish contract version handshake during preflight.

## Architectural Invariants
1. **Destructive Safety in Depth**: An environment must explicitly set `destructiveTestsAllowed: true` in configuration to allow test teardown or mutation. Production environment has `destructiveTestsAllowed: false`.
2. **Safe Target Protection**: Tests reject targeting production URLs (`*.vibeeasy.com` without `-dev`/`-preview`/`-test`).
3. **Runtime Fixture Assertion**: `PostgresFixture`, `GitHubRepositoryFixture`, and `CloudflareFixture` check `destructiveTestsAllowed` before running deletions/resets.
4. **Contract Versioning**: `CONTROL_PLANE_CONTRACT_VERSION = 1` exported from `@vibeeasy/protocol`.
5. **Truthful Readiness**: `/ready` endpoint on both Auth and Platform workers executes a real database ping (`SELECT 1`) and verifies contract version before returning 200.

## Files Modified / Created
- [`config/environments.d.ts`](file:///Users/felix/Workspace/vibeeasy/platform/config/environments.d.ts)
- [`config/environments.js`](file:///Users/felix/Workspace/vibeeasy/platform/config/environments.js)
- [`packages/protocol/src/version.ts`](file:///Users/felix/Workspace/vibeeasy/platform/packages/protocol/src/version.ts)
- [`packages/protocol/src/index.ts`](file:///Users/felix/Workspace/vibeeasy/platform/packages/protocol/src/index.ts)
- [`apps/auth/src/index.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/auth/src/index.ts)
- [`apps/platform/src/http/api.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/http/api.ts)
- [`tests/cloud/config.ts`](file:///Users/felix/Workspace/vibeeasy/platform/tests/cloud/config.ts)
- [`tests/cloud/preflight.ts`](file:///Users/felix/Workspace/vibeeasy/platform/tests/cloud/preflight.ts)
- [`tests/cloud/providers/cloudflare.ts`](file:///Users/felix/Workspace/vibeeasy/platform/tests/cloud/providers/cloudflare.ts)
- [`tests/cloud/providers/github.ts`](file:///Users/felix/Workspace/vibeeasy/platform/tests/cloud/providers/github.ts)
- [`tests/cloud/providers/postgres.ts`](file:///Users/felix/Workspace/vibeeasy/platform/tests/cloud/providers/postgres.ts)
- [`apps/platform/tests/preflight.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/preflight.test.ts)
- [`apps/platform/tests/cloud-fixtures.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/cloud-fixtures.test.ts)

## Verification
```bash
corepack pnpm --filter @vibeeasy/platform test tests/preflight.test.ts tests/cloud-fixtures.test.ts
```
