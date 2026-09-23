# Milestone 04: Coordinator Lease, Epochs & Recycle on Overrun

## Status
**Completed**

## Objective
Prevent silent state corruption when an operation overruns its lease timeout. Ensure fail-closed invalidation and Sandbox recycling before granting a lease to the next waiting operation.

## Architectural Invariants
1. **Monotonic Epoch**: Coordinator tracks `currentEpoch` monotonically. Heartbeats and releases with a stale epoch are rejected.
2. **Fail-Closed on Overrun**: If a mutation lease expires before release, `needsRecycle = true` is set.
3. **Recycle Before Next Lease**: Before granting the lease to the next queued operation, the Coordinator terminates and recreates the disposable physical Sandbox container, ensuring dirty half-applied state is wiped clean.
4. **Heartbeat Refresh**: Operations exceeding 30s send active heartbeats to extend the lease (up to the absolute deadline).
5. **DO Storage Hygiene**: DO storage state key is deleted when all leases finish and the coordinator transitions to idle. Note: Durable Object transactions in workerd require `transaction.delete(STATE_KEY)` instead of `transaction.deleteAll()`.

## Files Modified / Created
- [`apps/platform/src/sandbox/coordinator-lease.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/sandbox/coordinator-lease.ts)
- [`apps/platform/src/sandbox/coordinator.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/sandbox/coordinator.ts)
- [`apps/platform/src/ide/coordinator-client.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/ide/coordinator-client.ts)
- [`apps/platform/tests/coordinator.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/coordinator.test.ts)
- [`apps/platform/tests/coordinator.runtime.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/coordinator.runtime.test.ts)

## Verification
```bash
corepack pnpm --filter @vibeeasy/platform test tests/coordinator.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime tests/coordinator.runtime.test.ts
```
