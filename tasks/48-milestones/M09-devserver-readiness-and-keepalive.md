# Milestone 09: Dev-Server HTTP Readiness & KeepAlive Removal

## Status
**Completed**

## Objective
Ensure dev-server readiness is truthfully verified via an HTTP probe, and remove per-request `withKeepAlive` wrappers that conflict with coordinator lease lifecycle.

## Architectural Invariants
1. **HTTP Probe Readiness**: `startDevServer` in `processes.ts` waits for port readiness with `{ mode: "http", status: { min: 200, max: 499 } }`. A simple TCP socket open is insufficient to guarantee the dev-server HTTP pipeline is accepting traffic.
2. **KeepAlive Removal**: Removed per-request `withKeepAlive` wrappers from `ide-runtime.ts`. Sandbox container lifetime is governed by coordinator leases; `withKeepAlive` artificially prolonged idle containers without lease protection.
3. **Consistent Operation Deadlines**: All operations (`readFile`, `writeFile`, `listFiles`, `exec`, `checkpoint`, `ensure`) consistently propagate `OperationDeadline` into `prepare`.

## Files Modified
- [`apps/platform/src/sandbox/processes.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/sandbox/processes.ts)
- [`apps/platform/src/sandbox/ide-runtime.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/sandbox/ide-runtime.ts)
- [`apps/platform/tests/apps.integration.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/apps.integration.test.ts)
- [`apps/platform/tests/sandbox-hydration.integration.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/sandbox-hydration.integration.test.ts)

## Verification
```bash
corepack pnpm --filter @vibeeasy/platform test tests/sandbox-hydration.integration.test.ts tests/apps.integration.test.ts
```
