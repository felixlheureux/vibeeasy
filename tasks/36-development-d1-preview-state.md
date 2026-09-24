# Task 36 — Recoverable Local D1 Preview State — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original Task 36 combined local D1 runtime configuration, migration convergence, snapshot format/storage, checkpoint orchestration, restore semantics, transfer security, retention/bounds, MCP guidance, and real-cloud acceptance. These are separate executable outcomes.

## Goal

Give development preview the canonical `DB` binding through local D1 simulation with **zero real D1 provisioning**, and make checkpointed development DB state recoverable together with the exact durable source revision after physical Sandbox recreation.

## Locked product invariants

```text
- generated application code uses the same logical `env.DB` contract in development and production;
- ordinary development/preview/checkpoint provisions zero real Cloudflare D1 databases;
- local D1 uses supported Cloudflare/Wrangler development mechanisms, not private Miniflare file-layout assumptions;
- checkpoint is the explicit durability boundary for supported source + development DB state;
- durable DB snapshot is logical/export-based rather than copied private SQLite state;
- snapshot storage is private platform-owned infrastructure and never a customer-facing R2 capability;
- snapshot data/credentials never enter logs/public errors/customer code;
- restored snapshot must match the exact durable source revision;
- corrupt/missing expected snapshot fails safely rather than silently resetting user data;
- uncheckpointed source/DB changes may disappear after physical compute destruction;
- development snapshot rows are never implicitly copied into production.
```

## Executable child tasks

1. [`84-local-d1-preview-runtime.md`](84-local-d1-preview-runtime.md) — supported local `DB` binding, isolated persistence, and ensure-time migration convergence.
2. [`85-development-db-snapshot-storage.md`](85-development-db-snapshot-storage.md) — logical SQL snapshot format, private object storage, metadata, integrity, and Task-78 bounds.
3. [`86-checkpoint-source-db-coherence.md`](86-checkpoint-source-db-coherence.md) — make source + matching DB snapshot one coherent checkpoint with partial/unknown-outcome recovery.
4. [`87-development-db-restore-and-cloud-acceptance.md`](87-development-db-restore-and-cloud-acceptance.md) — fresh-Sandbox restore + real no-production-D1 acceptance + final MCP durability guidance update.

## Parent completion condition

Task 36 is complete when Tasks 84–87 are complete and a real physical Sandbox recreation restores checkpointed source + local DB state while dirty changes disappear and no real app D1 exists before production deployment.

Do not implement this parent directly.