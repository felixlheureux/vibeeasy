# Milestone 08: Prepared Workspace Schema & Dependency Fingerprinting

## Status
**Completed**

## Objective
Prevent stale dependency state and redundant `pnpm install` runs across physical Sandbox generations.

## Architectural Invariants
1. **Schema & Compatibility Versioning**:
   - `PREPARED_STATE_SCHEMA_VERSION = 1`
   - `RUNTIME_COMPATIBILITY_VERSION = 1`
   - If marker in `.vibeeasy-prepared.json` has mismatched versions or missing fields, it is invalidated and full rehydration occurs.
2. **Dependency Fingerprint**:
   - SHA-256 hash computed over `package.json`, `pnpm-lock.yaml`, and `pnpm-workspace.yaml`.
   - Stored in `dependency_fingerprint` in `.vibeeasy-prepared.json`.
3. **Re-Evaluation on Mismatch**:
   - Even when container is warm, if `currentFingerprint !== prepared.fingerprint`, `pnpm install` is re-run and the updated fingerprint is written.

## Files Modified / Created
- [`apps/platform/src/sandbox/workspace.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/sandbox/workspace.ts)
- [`apps/platform/src/sandbox/workspace.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/sandbox/workspace.test.ts)

## Verification
```bash
corepack pnpm --filter @vibeeasy/platform test src/sandbox/workspace.test.ts
```
