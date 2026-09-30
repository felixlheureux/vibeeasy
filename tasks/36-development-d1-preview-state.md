# Task 36 — Recoverable Local D1 Preview State — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original Task 36 combined local D1 runtime configuration, migration convergence, snapshot format/storage, checkpoint orchestration, restore semantics, transfer security, retention/bounds, MCP guidance, and real-cloud acceptance. These are separate executable outcomes.

## Goal

Give each Project's development preview the canonical `DB` binding through supported local D1 simulation with **zero real D1 provisioning**, and make checkpointed development DB state recoverable together with the exact durable Project source revision after physical Sandbox recreation.

## Locked product invariants

```text
- generated application code uses the same logical `env.DB` contract in development and production;
- ordinary development/preview/checkpoint provisions zero real Cloudflare D1 databases;
- local D1 uses current supported Cloudflare/Wrangler local binding/persistence/migration/export/import mechanisms (`--local`/supported persist root as verified), never private Miniflare/.wrangler file-layout copying;
- each Project owns isolated development DB/runtime state rooted from the canonical Project workspace model; generated application code does not own provider credentials/IDs;
- GitHub `vibeeasy/dev` remains the only durable development **source** truth for beta; Phase H adds durability for local D1 state only and must not recreate the removed generic workspace/template filesystem snapshot subsystem;
- committed migrations converge before a Project workspace is reported ready;
- checkpoint is the explicit durability boundary for supported Project source + development DB state;
- durable DB snapshot is a logical SQL export, not a copied SQLite/Miniflare file;
- checkpoint recovery is exact only within the documented beta checkpoint-portable D1 subset: virtual tables/FTS are rejected before snapshot creation, and exact integer round-trip outside JavaScript's safe range is not promised;
- a coherent DB snapshot requires the local DB to be quiesced/stably snapshotted; an actively mutating generated-application DB cannot be called "the DB at checkpoint" without a real consistency boundary;
- snapshot bytes stream through bounded platform-owned transfer to private object storage where practical; do not buffer arbitrary SQL into Worker memory;
- immutable snapshot object identity uses application-computed checksum/size/content identity; provider ETag semantics are not assumed to be canonical content hashes;
- source + DB are not one distributed transaction; checkpoint uses an explicit staged/finalized protocol and truthful partial/unknown-outcome reconciliation;
- preferred coherence ordering is conceptually: acquire the existing Project lease → quiesce generated-application DB writers → prepare exact local Git commit → export/upload/verify snapshot tied to that SHA → persist staged checkpoint metadata → push/verify the exact SHA remotely → atomically finalize the Postgres checkpoint pointer to that source+snapshot pair;
- no older known-good checkpoint/snapshot pointer is replaced until the new exact source + snapshot durability is proven;
- snapshot storage is private platform-owned infrastructure and never a customer-facing R2 capability;
- any R2 bucket/binding introduced here is dedicated to development-DB snapshots and is distinct from the deleted workspace-backup bucket/config from Tasks 135–138; do not revive `BACKUP_BUCKET`, workspace snapshot tables, template publication, or source-tree restore paths;
- snapshot data/credentials never enter logs/public errors/customer code;
- restored snapshot must match the exact durable Project source revision and pass checksum/size integrity before import;
- corrupt/missing expected snapshot fails safely rather than silently resetting user data;
- uncheckpointed source/DB changes may disappear after physical compute destruction;
- development snapshot rows are never implicitly copied into production;
- Task 106 retention protects the current/only-known-good snapshot and uses R2's real consistency model rather than sleeps.
```

## Executable child tasks

1. [`84-local-d1-preview-runtime.md`](84-local-d1-preview-runtime.md) — supported local `DB` binding/persistence root and ensure-time migration convergence with zero remote D1.
2. [`85-development-db-snapshot-storage.md`](85-development-db-snapshot-storage.md) — logical SQL export, bounded streamed private object storage, immutable checksum/metadata, and exact import/retrieval primitive.
3. [`86-checkpoint-source-db-coherence.md`](86-checkpoint-source-db-coherence.md) — quiesce/stage/finalize source + matching DB snapshot against one exact Git SHA with partial/unknown-outcome recovery.
4. [`154-local-d1-runtime-coherence-and-restart.md`](154-local-d1-runtime-coherence-and-restart.md) — harden migration/runtime coherence before restore relies on local D1 state.
5. [`155-development-d1-snapshot-portability-contract.md`](155-development-d1-snapshot-portability-contract.md) — define/enforce the beta logical-snapshot portability subset and Cloudflare export limitations.
6. [`156-development-checkpoint-durability-hardening.md`](156-development-checkpoint-durability-hardening.md) — close remaining checkpoint publication/deadline/reconciliation/schema/restart gaps.
7. [`87-development-db-restore-and-cloud-acceptance.md`](87-development-db-restore-and-cloud-acceptance.md) — fresh-Sandbox exact source+supported-snapshot restore + dirty-state loss + real zero-production-D1 acceptance + final MCP durability guidance.

## Parent completion condition

Task 36 is complete when Tasks 84–86, Tasks 154–156, and Task 87 are complete and real physical Sandbox recreation restores the **same finalized exact Project source SHA + matching logical DB snapshot within the documented beta checkpoint-portable D1 subset**, dirty/uncheckpointed state disappears as documented, and provider assertions prove zero real Project-owned D1 resource exists before production deployment.

Do not implement this parent directly.
