# Milestone 14: Real-Cloud Acceptance Suite Execution

## Status
**Completed — all real-cloud acceptance tests passing (2026-09-24).**

Physical container replacement across two full destruction/recovery cycles is proven using authoritative Linux kernel boot IDs (`/proc/sys/kernel/random/boot_id`), `/tmp/vibeeasy-generation-sentinel` file loss, live HTTP preview readiness, and git durability verification. Wrangler/dashboard telemetry polling was decoupled from pass/fail gates and preserved solely for non-blocking diagnostics.

## Objective
Verify the end-to-end distributed system against real Cloudflare, Neon PostgreSQL, and GitHub services using the safe cloud acceptance harness.

## Prerequisites
- Milestones 00 through 13 completed.
- Target environment has `destructiveTestsAllowed: true`.
- Preflight checks pass via `tests/cloud/preflight.ts`.

## Execution commands
The wrappers load Doppler's `platform/test` configuration. The configured `test` environment targets the development Workers.

```bash
corepack pnpm cloud:preflight
corepack pnpm test:cloud golden
corepack pnpm test:cloud
corepack pnpm check
```

## Suite
- `tests/cloud/auth-boundary.cloud.test.ts`: auth readiness, cross-origin OAuth token issuance, discovery, and platform MCP/REST actor resolution.
- `tests/cloud/golden.cloud.test.ts`: OAuth/MCP, concurrent ensure, real preview/HMR, command execution, checkpoint persistence, and two explicit physical destruction/recovery cycles.

## Implemented Architecture
- **Authoritative Runtime Identity:** Probes Linux kernel boot ID (`/proc/sys/kernel/random/boot_id`) and `CLOUDFLARE_DEPLOYMENT_ID` (when present) directly inside the running Sandbox microVM, alongside 200 OK live preview validation.
- **Ephemeral Sentinel:** Writes unique `/tmp/vibeeasy-generation-sentinel` before destruction and verifies absence (`test ! -e /tmp/...`) after recovery.
- **Authoritative Destruction:** Calls SDK `sandbox.destroy()` directly via the private platform operator service binding without blocking on delayed dashboard/Wrangler telemetry updates.
- **Replacement Assertions:** Proves runtime identity change (`replacement.bootId !== prior.bootId`), sentinel absence, durable git checkpoint survival, and dirty edit loss across two complete cycles.
- **Diagnostics:** Wrangler `instances` observations are captured as non-blocking diagnostics (`CLOUD_PLACEMENT` / `CLOUD_DESTROY` / `CLOUD_CLEANUP`) and dumped on failure without gating test execution.

## Real-Cloud Execution Results (2026-09-24)

1. **Preflight:**
   - Auth release: `bb836297467f9a068c27499995b6924b61bfcfba`
   - Platform release: `bb836297467f9a068c27499995b6924b61bfcfba`
   - Contract version: 1

2. **Focused Golden Lifecycle (`corepack pnpm test:cloud golden`):**
   - **Passed** (170.7s).
   - OAuth flow & MCP authorization succeeded.
   - Managed GitHub repository created idempotently.
   - Concurrent `workspace.ensure` converged safely to ready.
   - Live Playwright preview loaded `VIBEEASY_E2E_INITIAL`.
   - Runtime A captured, Sentinel A written, HMR verified with `baselineMarker`.
   - `workspace.checkpoint` committed & pushed to GitHub `vibeeasy/dev`.
   - Authoritative destruction executed via private operator.
   - Recovery 1: `workspace.ensure` restored runtime, preview reachable with `baselineMarker`.
   - Runtime B captured: `bootId` changed (`runtimeB.bootId !== runtimeA.bootId`), Sentinel A absent, checkpointed source survived.
   - Ephemeral dirty edit applied via HMR (`dirtyMarker`), Sentinel B written.
   - Authoritative destruction executed.
   - Recovery 2: `workspace.ensure` restored runtime, preview reachable with `baselineMarker`.
   - Runtime C captured: `bootId` changed (`runtimeC.bootId !== runtimeB.bootId`), Sentinel B absent, `baselineMarker` present, `dirtyMarker` absent.
   - Teardown cleaned all resources cleanly.

3. **Full Suite (`corepack pnpm test:cloud`):**
   - **2 passed (2 test files)**:
     - `tests/cloud/golden.cloud.test.ts`: passed (147.3s)
     - `tests/cloud/auth-boundary.cloud.test.ts`: passed (6.7s)

4. **Repository Validation (`corepack pnpm check`):**
   - Full type check: passed across all packages.
   - Biome linter/formatter: 0 errors.
   - Documentation & secrets scan: passed with 0 errors.
   - Unit & integration test suites (including PostgreSQL Testcontainers): all passed.

