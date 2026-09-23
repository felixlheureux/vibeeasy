# Milestone 05: File Mutex, Inspect-and-Converge & Cache Invalidation

## Status
**Completed**

## Objective
Prevent unnecessary disk/container writes during no-op file updates and eagerly invalidate dependency caches when manifest files are modified.

## Architectural Invariants
1. **Inspect-and-Converge**: Before writing a file, `writeWorkspaceFile` inspects existing content. If the file exists and content matches byte-for-byte, the disk write is skipped, avoiding unnecessary HMR triggers and disk I/O.
2. **Eager Cache Invalidation**: When `package.json`, `pnpm-lock.yaml`, or `pnpm-workspace.yaml` is modified or deleted, `.vibeeasy-prepared.json` is eagerly invalidated so subsequent commands re-evaluate dependency state.

## Files Modified / Created
- [`apps/platform/src/sandbox/files.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/src/sandbox/files.ts)
- [`apps/platform/tests/recovery.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/recovery.test.ts)

## Verification
```bash
corepack pnpm --filter @vibeeasy/platform test tests/recovery.test.ts
```
