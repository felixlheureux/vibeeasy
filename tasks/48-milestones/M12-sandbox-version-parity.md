# Milestone 12: Sandbox Runtime Compatibility & Version Parity Check

## Status
**Pending**

## Objective
Prevent silent runtime incompatibility between the host `@cloudflare/sandbox` SDK version in `package.json` and the container image defined in `Dockerfile`.

## Scope
1. Implement a build-time or preflight check script `scripts/check-sandbox-version.mjs`.
2. Inspect `@cloudflare/sandbox` dependency version in `apps/platform/package.json`.
3. Inspect container image base or sandbox version in `Dockerfile`.
4. Fail fast with an actionable error message if versions diverge or compatibility constraints are violated.
5. Add a test in `apps/platform/tests/` or root test suite verifying that the script detects mismatches.

## Target Files
- [`scripts/check-sandbox-version.mjs`](file:///Users/felix/Workspace/vibeeasy/platform/scripts/check-sandbox-version.mjs)
- [`package.json`](file:///Users/felix/Workspace/vibeeasy/platform/package.json)
- [`apps/platform/tests/sandbox-version.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/sandbox-version.test.ts)

## Next-Agent Instructions
1. Inspect the Dockerfile(s) and `apps/platform/package.json` to determine how the container image version is referenced.
2. Create `scripts/check-sandbox-version.mjs` to compare versions.
3. Wire into `pnpm check` or add as a Vitest unit test.
4. Run:
   ```bash
   node scripts/check-sandbox-version.mjs
   corepack pnpm test
   ```
