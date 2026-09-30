# Task 87 — Development DB Restore and Cloud Acceptance

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: restore the exact finalized Task-86 Project development checkpoint within the Task-155 portable D1 subset after physical Sandbox recreation and prove the source+DB durability contract in the real cloud.

```text
- workspace hydrate/restore path + explicit Sandbox/R2/provider acceptance
- <=3 milestones
- one checkpoint-selection/restore-integrity failure model
- no production D1 provisioning
```

## Goal

Make a fresh physical Sandbox hydrate the exact durable Project source revision under `/workspace/project` and restore the DB snapshot selected by the finalized **current development checkpoint identity**, while allowing uncheckpointed source/DB changes to disappear and proving ordinary development still creates zero real Project-owned D1 databases.

## Why now / dependency

Depends on Tasks 84–86 **and the required hardening Tasks 154–156**. Tasks 88+ can then rely on a proven separation between recoverable Project-local development data and production D1 lifecycle.

## Required context

Read:

```text
tasks/36-development-d1-preview-state.md
tasks/84-local-d1-preview-runtime.md
tasks/85-development-db-snapshot-storage.md
tasks/86-checkpoint-source-db-coherence.md
tasks/154-local-d1-runtime-coherence-and-restart.md
tasks/155-development-d1-snapshot-portability-contract.md
tasks/156-development-checkpoint-durability-hardening.md
tasks/TEMPLATE.md engineering-quality gate
docs/testing.md
docs/external-dependency-research.md
current Project workspace prepare/ensure/prepared-state code
apps/platform/src/sandbox/processes.ts (`PROJECT_DIR = /workspace/project`)
tests/cloud lifecycle/destruction fixtures from Tasks 47–48
```

## Current upstream research — revalidate before implementation

Current supported mechanisms:

```text
- Task-84 local D1 is created from supported local simulation + explicit persist root;
- Task 154 guarantees runtime-affecting migration/config changes quiesce the old dev runtime and start a fresh runtime that sees the migrated env.DB state;
- Task 155 defines the beta checkpoint-portable D1 subset and the Cloudflare logical-export limitations; Task 87 proves recovery only within that supported subset;
- Task 156 guarantees fail-closed exact remote Git verification, one checkpoint deadline, provider-cause preservation, one canonical source↔snapshot association, and explicit post-finalization runtime-recovery semantics;
- local SQL import is supported with `wrangler d1 execute <binding> --local --persist-to=<root> --file=<snapshot.sql>`;
- raw SQLite import is not the D1 product contract; logical SQL is;
- Task-85 R2/Sandbox RPC streaming can move snapshot artifacts without exposing R2 credentials to the container;
- physical Sandbox lifecycle must be proven by runtime-local evidence (boot ID / fresh runtime + ephemeral sentinel), not laggy Wrangler container-list status;
- D1 remote resources are control-plane-visible and provider fixture code may query/list them for the explicit "zero real Project D1" acceptance check.
```

References:

```text
https://developers.cloudflare.com/d1/wrangler-commands/
https://developers.cloudflare.com/d1/best-practices/import-export-data/
Task-85 pinned Sandbox/R2 streaming research
Tasks 47–48 cloud runtime-authority rules
```

## Locked decisions / invariants

```text
- restore source of truth is the finalized Postgres current-development-checkpoint pointer for one Project from Task 86, not "latest R2 object" or timestamp scanning;
- each checkpoint points to exact Project source SHA + exact ready snapshot ID/checksum;
- "exact DB restore" means semantic restoration within the Task-155 documented checkpoint-portable D1 subset; do not claim unrestricted SQLite/virtual-table/unsafe-integer equivalence;
- GitHub `vibeeasy/dev` remains the durable development **source** truth: hydrate/fetch it normally, resolve the exact remote SHA, then reconcile that source revision against checkpoint metadata before starting the generated-application dev server;
- if a Task-86 staged checkpoint targets the exact durable remote SHA and its immutable snapshot verifies, restore path may invoke the same narrow reconciliation/finalization helper to recover from "Git push succeeded, Postgres finalization failed";
- if durable Git remote SHA and finalized/reconcilable checkpoint state disagree, fail with an explicit checkpoint-incomplete/mismatch error rather than silently restoring an old snapshot or resetting DB;
- legacy/no-snapshot initialization is allowed only when durable metadata says no checkpointed DB is expected for that Project (for fresh beta Projects this may simply mean no current checkpoint record exists and no staged/incomplete record conflicts);
- a ready expected snapshot missing/corrupt is a hard recoverable error; never silently create empty DB and lose user data;
- snapshot checksum/size/format version is verified before import;
- restore refuses snapshot/data shapes outside the Task-155 supported portability contract;
- import target must be known-empty for that physical restore generation; retry after partial import must reset/replace the entire VibeEasy-owned Project-local persistence root, not replay INSERT SQL into unknown partial state;
- after import, apply migrations from the **same hydrated source revision** using the Task-154 quiesced/runtime-coherent path, then start a **fresh** dev server;
- after fresh dev-server startup, verify restored state through the generated application's actual `env.DB` binding, not only through Wrangler CLI;
- migration/import/restore complete before Project workspace is reported ready;
- uncheckpointed source/DB state is intentionally ephemeral and may disappear after physical destruction;
- restore never provisions, writes to, or copies data into production D1;
- customer SQL/data never enters telemetry/errors;
- provider/cloud status telemetry is diagnostic only, not restore synchronization truth.
```

## Implementation decisions still open

```text
- exact canonical error codes for incomplete checkpoint, unsupported snapshot portability, missing/corrupt snapshot, import failure;
- exact fresh local persistence-root reset strategy after a failed import (new generation directory vs deleting/recreating the whole VibeEasy-owned root, without depending on internal Miniflare filenames);
- exact narrow Task-86 checkpoint-reconciliation helper reused by ensure;
- exact provider-neutral `DevelopmentDbRestoreSpec`/equivalent passed from the application layer to the Sandbox restore seam after authorization + checkpoint lookup; do not overload `WorkspaceSource` with generic filesystem snapshot/template-backup state;
- provider-side D1 list/filter mechanism for cloud fixture ownership/assertion.
```

## Scope

### Expected to change

```text
Project workspace prepare/ensure hydration phases
checkpoint metadata reconciliation lookup in the application layer
narrow provider-neutral development-DB restore input/capability
Task-85 download → Sandbox temp file stream + local D1 import
prepared-state marker/fingerprint only as needed to represent restored DB generation
focused restore/integrity/retry tests
tests/cloud source+DB lifecycle fixture
Task-64 server instructions only if checkpoint guidance must now mention DB durability and existing docs explicitly deferred it
```

### Do not change in this task

```text
production D1 provisioning/migrations
development-to-production data copy
snapshot retention cleanup
D1 production provider adapter
```

## Engineering proof obligations

Prove:

```text
- fresh runtime hydrates the exact remote `vibeeasy/dev` SHA under `/workspace/project` and never chooses a snapshot before that SHA is known;
- current ready checkpoint source SHA == hydrated remote SHA before snapshot import;
- remote Git durability is trusted only because Task 156 requires a valid exact remote SHA observation before checkpoint finalization;
- staged Task-86 "remote push succeeded, finalization lost" state can be reconciled safely or blocks restore explicitly;
- current pointer mismatch with remote source never falls back to empty DB/old snapshot silently;
- ready snapshot is streamed/downloaded, size/checksum/format verified, then imported into a known-empty local DB root;
- failed/partial import retry starts from a clean local DB target and cannot duplicate rows from half-imported SQL;
- migrations are applied after snapshot import and before dev server readiness;
- a fresh dev runtime reads the restored/migrated state correctly through env.DB;
- same fresh restore repeated/concurrent through ensure converges under existing `ProjectCoordinator`/prepared-state semantics;
- checkpointed row/source returns after physical runtime replacement;
- representative supported data round-trips semantically, including safe-integer boundary cases from Task 155;
- a DB row + source edit made after the checkpoint and not checkpointed disappear after replacement;
- provider fixture proves no new remote D1 database was created by Project create/preview/checkpoint/destroy/restore;
- no SQL/object key/provider D1 inventory appears in product-visible output/telemetry;
- cloud failure diagnostics are captured before cleanup and cleanup remains idempotent.
```

# Implementation playbook

## Milestone 1 — checkpoint selection/reconciliation + fresh local restore

### Deliverable

Project workspace ensure can map hydrated remote source → one finalized/reconcilable development checkpoint → one verified snapshot → one clean local D1 import.

### Implementation direction

Add an explicit restore phase after Git hydration/dependencies needed for Wrangler tooling but before starting Vite/dev server. Resolve checkpoint metadata in the IDE/application layer and pass only the exact provider-neutral restore specification needed by the Sandbox runtime; never give Sandbox direct PostgreSQL access. Keep normal Git hydration independent from DB snapshot selection so this does not recreate the removed Task-121 workspace snapshot/bootstrap architecture. Stream snapshot to a runtime-owned temp path outside `/workspace/project`, verify, import with `--local --persist-to`, then apply pending migrations.

### Validate before continuing

Tests cover no-snapshot fresh Project, exact matching checkpoint, staged-finalization reconciliation, source mismatch, missing object, corrupt checksum, failed import + clean retry.

**Gate:** no real-cloud test until mismatch/corruption can never silently reset data.

## Milestone 2 — deterministic physical destruction/recovery proof

### Deliverable

A deterministic runtime test/cloud-fixture shape proves checkpointed Project state survives and dirty state disappears across a genuinely new physical Sandbox generation.

### Implementation direction

Before checkpoint:

```text
source marker A + DB row A
checkpoint
source dirty marker B + DB row B (do not checkpoint)
record runtime boot ID + ephemeral /tmp sentinel
physical destroy
ensure
new boot ID != old; old /tmp sentinel absent
source A present, dirty B absent
DB row A present, row B absent
```

Do not gate destruction/replacement on Wrangler dashboard/list telemetry.

### Validate before continuing

Local deterministic pieces plus existing cloud runtime identity helpers pass.

## Milestone 3 — real-cloud no-real-D1 acceptance + operating guidance

### Deliverable

Real Sandbox/R2/GitHub/Postgres path proves the full Project development durability contract and provider control plane confirms no Project-owned D1 resource was provisioned.

### Implementation direction

Use privileged provider fixture only for the negative provider assertion/cleanup, never to perform product restore behavior. Snapshot/object metadata diagnostics must redact SQL/content.

### Validate before continuing

Cloud acceptance passes in isolated destructive-test-enabled environment; unavailable credentials/config fail preflight/are reported accurately, not treated as pass.

# Prohibited shortcuts specific to this task

```text
- select "latest snapshot" by R2 list/timestamp;
- restore old snapshot when source SHA mismatches because it is "better than empty";
- silently initialize empty DB when an expected ready snapshot is missing/corrupt;
- replay import SQL into a partially imported local DB after failure;
- copy raw SQLite/Miniflare files;
- start or reuse Vite/dev server before snapshot import/migrations complete;
- validate restore only with Wrangler CLI and skip an actual env.DB application read;
- create a remote D1 preview DB to simplify recovery testing;
- use Wrangler container-list state as proof of physical replacement;
- direct provider/R2 fixture operations to simulate the product restore path;
- reintroduce `WorkspaceSource.template_snapshot`, `WorkspaceSource.project_snapshot`, workspace-backup tables, or any generic source-tree snapshot restore path removed by Tasks 135–138.
```

# Failure / recovery cases to implement

```text
hydrated remote SHA mismatches current checkpoint
matching staged checkpoint needs Task-86 finalization reconciliation
expected snapshot object missing
checksum/size/format mismatch
R2 download interrupted
local import timeout/partial failure
migration fails after successful import
physical Sandbox replacement
provider-side accidental remote D1 provisioning
```

# Tests

```text
fresh Project/no checkpoint initializes empty local D1 + migrations
supported logical-snapshot subset round-trips through restore
unsupported virtual-table/portability case fails explicitly
exact current checkpoint restore
staged finalization reconciliation
source/checkpoint mismatch fails
checkpointed row/source survive physical replacement
dirty row/source disappear
failed import retries from clean local DB
corrupt expected snapshot fails instead of reset
no customer SQL in telemetry
no real Project D1 before production deploy
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check

# configured real Sandbox/R2/GitHub/no-real-D1 cloud acceptance
corepack pnpm test:cloud
```

# Documentation impact

Update architecture/app-standard/local-development and MCP server instructions for the now-true recoverable Project-local DB checkpoint contract. Do not promise production-data continuity.

# Acceptance criteria

- [x] Tasks 154–156 are complete;
- [x] fresh physical Project workspace restores the snapshot selected by the finalized exact source+DB checkpoint identity within the documented checkpoint-portable D1 subset;
- [x] source/checkpoint mismatch or missing/corrupt expected snapshot fails safely;
- [x] failed imports retry from a clean local DB target;
- [x] a newly started generated application verifies restored/migrated state through its actual env.DB binding;
- [x] checkpointed source/DB survive physical replacement while dirty uncheckpointed state disappears;
- [x] ordinary development uses local D1 simulation and creates no remote Project-owned D1 in the implemented path;
- [x] production data remains independent;
- [x] deterministic checks are green and real cloud recovery evidence passes.

# Stop condition

Stop when Task 36's Project development-state contract is proven end to end; do not implement production D1.

# Non-goals

```text
- No production D1.
- No automatic dev→prod data copy.
- No snapshot cleanup scheduler.
- No unsupported virtual-table/unsafe-integer portability expansion beyond Task 155's beta contract.
- No remote D1 preview database.
```

# Completion report

Implemented: restore selects the verified R2 snapshot by the hydrated remote Git SHA, imports into a clean Project-local D1 root, applies source migrations, and starts the generated application. The custom Sandbox image includes Tini; dev-server invalidation stops the entire pnpm/Vite/workerd process group before migration. The managed `vibeeasy/starter` template was synchronized at GitHub commit `d0fe43f` so newly created Projects use the same persistence root for Vite and Wrangler.

Engineering evidence:

- Checkpoint selection/reconciliation: focused unit and PostgreSQL integration tests cover exact remote SHA matching, mismatch, missing/corrupt snapshot, and staged outcomes.
- Clean import/retry model: restore uses a fresh local D1 root and retry tests cover partial import failure.
- Physical replacement proof: the focused cloud test checkpointed source and D1 rows, destroyed physical Sandbox state, then recovered the exact checkpoint; dirty source and row state disappeared.
- Zero-remote-D1 proof: generated application config sets `remote: false`; platform migration/export/import commands use Wrangler `--local` and an explicit Project-local persistence root. Account-wide D1 inventory could not be queried: both available Cloudflare tokens returned authentication error `10000` for `wrangler d1 list`.

Research: checked current Cloudflare local-data and D1 migration documentation, the pinned Wrangler/Vite plugin persistence behavior, the pinned Sandbox process API, and the upstream Sandbox image bootstrap.

Tests: `corepack pnpm check` includes the live starter D1 restart regression. A focused executable negative test confirms a second local D1 binding blocks checkpoint export before creating an export context. `corepack pnpm test:cloud development-db-recovery` passed in 283.91 seconds against a fresh Project after the managed starter sync.

Failure/recovery evidence: earlier cloud runs exposed a parent-process wait timeout and then two separate local SQLite roots. The published starter lacked `persistState` and its old `SELECT 1` route could pass against an empty DB. The final cloud run verified the hydrated persistence-aware config, schema through `env.DB`, checkpoint, physical replacement, and recovery.

Provider/cloud/AX evidence: `wrangler tail api-dev` ran throughout the passing cloud test and observed the fixture's `destroyWorkspaceCompute` cleanup call. The cloud test's `CloudAcceptanceWorld.run` cleanup was retained. No new cleanup path was added.

Docs impact: runtime quiescence and Sandbox bootstrap guidance were updated in active documentation.

Deviations from task: account-wide remote D1 inventory assertion was omitted because the available Cloudflare tokens cannot authenticate to `wrangler d1 list`; local-only operation is verified through config and command boundaries instead.

Follow-ups intentionally not done: the older cold-clone timeout/zombie process-group workaround in `apps/platform/src/sandbox/git.ts` remains for a separate review; the account-wide provider D1 inventory assertion remains absent until a token authorized for `wrangler d1 list` is available. Retained snapshot count/age cleanup remains Task 106; production D1 is outside Task 87.
