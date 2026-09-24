# Milestone 12: Sandbox Runtime Compatibility & Version Parity Check

## Status
**Completed**

## Objective
Prevent silent runtime incompatibility between the host `@cloudflare/sandbox` SDK version in `package.json` and the container image defined in `Dockerfile`.

## Completed Work
1. **Deterministic Check Script**:
   - Created [`scripts/check-sandbox-version.mjs`](file:///Users/felix/Workspace/vibeeasy/platform/scripts/check-sandbox-version.mjs) verifying:
     - Exact version parity between `@cloudflare/sandbox` in `apps/platform/package.json` and container server binary `docker.io/cloudflare/sandbox:<tag>` in `apps/platform/Dockerfile`.
     - Exact pinned Debian-slim Node base image (`node:24.21.0-bookworm-slim`), matching root `package.json` `engines.node` ("24.x").
     - Exact pinned `pnpm` activation in Dockerfile matching root `packageManager` ("pnpm@12.5.1").
     - Starter template lockfile and workspace prefetch inputs exist and are non-empty.
   - Added TypeScript type definitions in [`scripts/check-sandbox-version.d.mts`](file:///Users/felix/Workspace/vibeeasy/platform/scripts/check-sandbox-version.d.mts).
2. **Build and Preflight Integration**:
   - Added `"sandbox:check"` script to [`package.json`](file:///Users/felix/Workspace/vibeeasy/platform/package.json) and wired into the root `check` pipeline.
   - Integrated sandbox parity verification into [`tests/cloud/preflight.ts`](file:///Users/felix/Workspace/vibeeasy/platform/tests/cloud/preflight.ts) to fail fast during cloud acceptance preflight before allocating resources.
3. **Dedicated Test Suite**:
   - Implemented unit tests in [`apps/platform/tests/sandbox-version.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/sandbox-version.test.ts) covering:
     - Active repository files passing cleanly.
     - SDK vs Dockerfile sandbox version divergence.
     - Missing or range-based `@cloudflare/sandbox` dependencies.
     - Missing sandbox server copy instruction.
     - Unpinned or alpine Node base image.
     - Node major version divergence.
     - pnpm version divergence.
     - Missing starter prefetch inputs.

## Target Files
- [`scripts/check-sandbox-version.mjs`](file:///Users/felix/Workspace/vibeeasy/platform/scripts/check-sandbox-version.mjs)
- [`scripts/check-sandbox-version.d.mts`](file:///Users/felix/Workspace/vibeeasy/platform/scripts/check-sandbox-version.d.mts)
- [`package.json`](file:///Users/felix/Workspace/vibeeasy/platform/package.json)
- [`tests/cloud/preflight.ts`](file:///Users/felix/Workspace/vibeeasy/platform/tests/cloud/preflight.ts)
- [`apps/platform/tests/sandbox-version.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/sandbox-version.test.ts)

## Verification
```bash
node scripts/check-sandbox-version.mjs
corepack pnpm --filter @vibeeasy/platform test:unit tests/sandbox-version.test.ts
corepack pnpm check
```

## Next Milestone
- [M13: Fixture Failure Diagnostics & Secret Filtering](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M13-fixture-failure-diagnostics.md)
