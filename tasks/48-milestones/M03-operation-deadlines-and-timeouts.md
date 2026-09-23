# Milestone 03: Operation Deadlines & Timeout Hierarchy

## Status
**Completed**

## Objective
Establish deterministic wall-clock operation deadlines with suboperation budget caps, avoiding lease overruns and client hangs.

## Architectural Invariants
1. **Absolute Wall-Clock Deadline**: `OperationDeadline` anchors an operation to an immutable absolute deadline timestamp (default 120s max).
2. **Headroom Checks**: Before launching an expensive suboperation (e.g. `pnpm install`, git clone), the code checks `deadline.ensureHeadroom(minimumRemainingMs)` and throws `execution.timeout` if headroom is depleted.
3. **Suboperation Caps**:
   - `PNPM_INSTALL_CAP_MS = 180_000` (capped by remaining deadline)
   - `DEV_SERVER_READY_CAP_MS = 30_000`
   - `GIT_HYDRATE_CAP_MS = 60_000`
   - `EXEC_DEFAULT_CAP_MS = 60_000`
4. **Client Transport Timeout**: MCP client timeout in `tests/cloud/mcp.ts` increased to 150s to guarantee Platform returns structured error response before transport disconnects.

## Files Modified / Created
- [`apps/platform/src/sandbox/deadlines.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/sandbox/deadlines.ts)
- [`apps/platform/src/sandbox/workspace.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/sandbox/workspace.ts)
- [`apps/platform/src/sandbox/processes.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/sandbox/processes.ts)
- [`apps/platform/src/sandbox/ide-runtime.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/sandbox/ide-runtime.ts)
- [`tests/cloud/mcp.ts`](file:///Users/felix/Workspace/vibeeasy/platform/tests/cloud/mcp.ts)
- [`apps/platform/tests/deadlines.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/deadlines.test.ts)

## Verification
```bash
corepack pnpm --filter @vibeeasy/platform test tests/deadlines.test.ts
```
