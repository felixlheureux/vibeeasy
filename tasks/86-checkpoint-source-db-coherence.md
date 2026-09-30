# Task 86 — Checkpoint Source + Development DB Coherence

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: extend `workspace.checkpoint` so one successful logical Project checkpoint durably identifies an exact Git source revision **and** one matching immutable Task-85 local-D1 snapshot, with recoverable partial-outcome state.

```text
- existing Git checkpoint seam + dev-server quiescence + Task-85 snapshot staging/finalization
- <=3 milestones
- one cross-resource partial/unknown outcome reconciliation model
- no restore implementation
```

## Goal

Make a successful standard-Project `workspace.checkpoint` mean: the exact source revision is verified durable on `vibeeasy/dev`, the exact frozen development DB snapshot is verified durable in R2, and PostgreSQL atomically records which pair is the current recoverable development checkpoint—without pretending Git + R2 + PostgreSQL form one distributed transaction.

## Why now / dependency

Depends on Tasks 84–85 and the existing durable Git checkpoint implementation. Task 87 consumes the finalized checkpoint pointer during fresh-Sandbox restore.

## Required context

Read:

```text
tasks/36-development-d1-preview-state.md
tasks/84-local-d1-preview-runtime.md
tasks/85-development-db-snapshot-storage.md
tasks/TEMPLATE.md engineering-quality gate
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
apps/platform/src/ide/service.ts
apps/platform/src/sandbox/workspace.ts
apps/platform/src/sandbox/git.ts
apps/platform/src/sandbox/processes.ts (`PROJECT_DIR = /workspace/project`)
Task-48 checkpoint unknown-outcome/reconciliation principles
```

## Current implementation / starting map

Current source checkpoint already does:

```text
git status
→ git add/commit when dirty
→ resolve exact local HEAD SHA
→ fetch remote vibeeasy/dev + ancestry check
→ fast-forward push exact local HEAD
→ fetch/verify remote SHA == local SHA
```

Preserve the fast-forward/no-force/remote-verification invariants. The current method combines local commit preparation + remote publication; this task may split it behind a narrow internal Git checkpoint port so the exact **local target SHA is known before the irreversible remote push**.

Current `HeadlessIdeService.checkpoint` already holds the `ProjectCoordinator` mutation lease and calls the current combined `WorkspaceRuntime.checkpoint` path. Preserve `HeadlessIdeService` as the authoritative application orchestration boundary and preserve one Project lease across quiesce → local source prepare → DB snapshot staging → remote source publication → durable metadata finalization → dev-server recovery.

Do not move R2/PostgreSQL checkpoint semantics into `GitManager` or the generated application. Split the existing runtime checkpoint seam only as far as necessary to expose provider-neutral workspace operations (quiesce/resume, prepare exact local source, publish exact prepared source, local-D1 export). If that makes `WorkspaceRuntime` materially incoherent, introduce one narrow IDE-owned checkpoint runtime capability rather than turning `WorkspaceRuntime` into a Git+D1+R2 transaction API.

## Core coherence model — locked

There is no distributed transaction across local D1, GitHub, R2, and PostgreSQL. Implement a staged protocol with durable reconciliation points:

```text
1. acquire existing Project mutation lease
2. prepare/hydrate `/workspace/project`; capture whether generated-application dev server was running
3. quiesce local generated-application DB writers (at minimum stop the canonical dev server and verify it is stopped)
4. prepare Project source locally:
      - stage/commit current working tree
      - resolve exact immutable local commit SHA
      - DO NOT push yet
5. export the now-quiesced local D1 logically
6. upload/verify immutable Task-85 snapshot
7. persist a durable staged checkpoint record containing:
      Project ownership
      exact target source SHA
      snapshot ID/checksum
      state=staged
8. publish source:
      - re-check remote ancestry
      - fast-forward push exactly target SHA
      - verify remote vibeeasy/dev == target SHA
9. atomically finalize in PostgreSQL:
      staged checkpoint → ready
      Project/current-development-checkpoint pointer → this checkpoint
10. restart/ensure dev server if it was running before
11. return public checkpoint success
```

Equivalent ordering is allowed only if it preserves the same safety properties and is justified in the completion report.

## Locked decisions / invariants

```text
- one successful public checkpoint points to one exact Project source SHA + one exact immutable DB snapshot;
- the DB snapshot is taken while normal generated-application DB writes are quiesced;
- source tree under `/workspace/project` is committed locally before snapshot finalization so the intended exact target SHA is known before remote publication;
- snapshot object is durable/verified and staged metadata exists before Git push;
- Git remote push remains fast-forward-only and exact-SHA verified;
- current checkpoint pointer is updated only after both remote Git durability and R2 snapshot integrity are proven;
- Postgres finalization of checkpoint state + current Project pointer is one local transaction;
- no DB transaction is open while exporting/uploading/pushing/fetching providers;
- source push success + Postgres finalization failure remains explicitly reconcilable from the staged row + exact source SHA + immutable snapshot;
- R2 snapshot success + Git push failure leaves a staged/orphan object/row, never current; retry/Task-106 cleanup can reconcile it;
- source commit/push failure never points current checkpoint at the staged snapshot;
- response loss after complete finalization can be recognized as already ready/current on retry when state has not changed;
- if source or DB state changes after a completed checkpoint, a later invocation is a new checkpoint intent even when source SHA happens to remain unchanged;
- multiple DB snapshots may legitimately pair with the same source SHA over time; restore uses the finalized **current checkpoint identity**, not "latest object for SHA" guessed from timestamps;
- no snapshot/provider/Git SHA is required in the ordinary public checkpoint result unless an existing product contract intentionally exposes a provider-neutral revision token;
- customer SQL/source data never enters telemetry/errors.
```

## Implementation decisions still open

```text
- exact internal checkpoint metadata schema/table vs extending Task-85 metadata plus Project pointer;
- exact narrow application/runtime split that keeps `HeadlessIdeService` in charge of cross-resource semantics without unnecessarily replacing the otherwise-correct `WorkspaceRuntime` abstraction;
- exact internal Git split (`prepareLocalCheckpoint` / `publishPreparedCheckpoint` or equivalent);
- how the staged row records an operation generation/id to reject stale finalization;
- exact canonical error mapping for staged/incomplete checkpoint;
- whether dev server restart happens in a finally/recovery helper and how restart failure is reported after durability is already complete.
```

## Scope

### Expected to change

```text
internal Git checkpoint helper split in sandbox/git.ts/workspace.ts
workspace checkpoint application/runtime orchestration
Task-85 snapshot/checkpoint metadata + current Project pointer
canonical checkpoint error/result only if needed
focused quiescence/partial-outcome/concurrency/retry tests
```

### Do not change in this task

```text
workspace.ensure restore
production D1
snapshot retention cleanup
project lifecycle
public Git/SHA plumbing
```

## External research questions

Revalidate only the provider mechanics used by the staged protocol:

```text
1. Does `wrangler d1 export --local` provide a consistent logical export while it runs, and what concurrent-query behavior does current D1 document? (Current D1 export docs say export blocks other DB requests; VibeEasy still quiesces dev writes explicitly.)
2. What exact current Sandbox process stop/readiness behavior proves the canonical generated-application dev server is no longer serving DB writes?
3. What Git operations can prepare a local commit SHA without publishing, then safely fast-forward push exactly that SHA and verify remote state?
4. What Task-85 R2 metadata/checksum state is sufficient to reconcile an ambiguous upload before source publication?
```

Do not invent a two-phase-commit abstraction. This is a small domain-specific saga/staged operation with explicit durable states.

## Engineering proof obligations

Prove:

```text
- checkpoint blocks/serializes new VibeEasy Project workspace mutations for the whole logical operation;
- canonical generated-application dev server is stopped before local DB export and is not restarted before durable pair finalization/failure handling decides the outcome;
- exact local source SHA is known before R2 snapshot is associated/staged;
- Git push is not attempted when DB export/upload/verification/staged metadata failed;
- current checkpoint pointer is not changed when Git push/remote verification failed;
- Git push succeeds + final DB transaction fails → retry can inspect remote exact SHA + staged snapshot and finalize without another force push/wrong pairing;
- staged snapshot + Git push fails/diverges → staged state never becomes current and retry does not overwrite/delete previous ready checkpoint;
- Project current checkpoint update is generation-safe so an old retry cannot overwrite a newer completed checkpoint;
- response loss after finalization + unchanged state converges to the same ready checkpoint;
- previous ready checkpoint remains recoverable until the new one is fully ready/current;
- restart failure after durability finalization is reported as runtime readiness failure, not by rolling back/falsifying the durable checkpoint;
- telemetry records IDs/state/error codes only, never SQL/source bodies.
```

# Implementation playbook

## Milestone 1 — local source prepare + DB quiesce/snapshot staging

### Deliverable

Checkpoint can stop the generated-application dev server, prepare an exact local Git commit SHA from `/workspace/project` without remote push, export/upload/verify DB snapshot, and persist a staged checkpoint row tying that snapshot to the exact target SHA.

### Implementation direction

Keep cross-resource orchestration in the IDE/application layer. Split the current Sandbox Git checkpoint implementation only as much as needed:

```text
prepareLocalCheckpoint()
  → verify branch/status
  → add/commit if needed
  → return exact localHeadSha

publishPreparedCheckpoint(expectedSha)
  → ensure HEAD still == expectedSha
  → fetch/ancestry check
  → push exact SHA/branch
  → fetch/verify remote exact SHA
```

Do not expose these phases publicly and do not let Git helpers know about R2/PostgreSQL snapshot state. Before DB export, stop the canonical dev server using existing exact process identity and verify it is absent. Keep the Project lease held.

### Validate before continuing

Failure injection proves no Git push occurs if export/upload/staged metadata fails and no DB export begins while canonical dev server remains active.

**Gate:** do not add remote publication until staged pair is durable.

## Milestone 2 — exact remote publication + atomic finalization/reconciliation

### Deliverable

Staged checkpoint publishes exactly its source SHA, verifies remote durability, then atomically becomes ready/current in Postgres.

### Implementation direction

Use compare/generation conditions in final DB update so a stale staged attempt cannot replace a newer current Project checkpoint. On retry, inspect staged/ready state + remote dev SHA + snapshot integrity before deciding which step remains.

### Validate before continuing

Tests cover every provider/local failure boundary and response-loss replay.

## Milestone 3 — public semantics + dev-server recovery

### Deliverable

`workspace.checkpoint` returns success only after durable pair finalization and restores normal generated-application dev-server readiness when appropriate.

### Implementation direction

If final durability succeeded but restart fails, keep the checkpoint durable and return/throw a runtime readiness error consistent with product semantics; never mark durable pair failed/deleted because compute restart failed.

### Validate before continuing

Repeated unchanged checkpoint is harmless/convergent; DB-only state change can create a new current checkpoint even when source SHA is unchanged.

# Prohibited shortcuts specific to this task

```text
- source push first, then start DB snapshot with no durable staged snapshot;
- claim Git + R2 + PostgreSQL are atomic;
- keep dev server accepting generated-application DB writes during export/checkpoint;
- identify checkpoint only by source SHA when DB-only checkpoints can share the same SHA;
- choose "latest snapshot for SHA" by timestamp at restore time;
- delete previous ready snapshot before new pair finalizes;
- hold PostgreSQL transaction open across R2/Git/Sandbox network operations;
- put R2/checkpoint-metadata behavior inside `GitManager` or generated application code;
- invent a generic saga/transaction framework for this one staged checkpoint protocol;
- blind retry Git push/R2 upload after unknown outcome without inspecting exact durable state;
- restart dev server and allow DB writes between snapshot staging and source/pointer finalization.
```

# Failure / recovery cases to implement

```text
dev server cannot quiesce
local Git commit/HEAD preparation fails
DB export fails/oversize
R2 upload/verification fails or outcome unknown
staged metadata write fails (no Git push)
remote Git diverges before push
Git push succeeds but remote verification response fails
Git remote exact SHA durable but Postgres finalization fails
finalization succeeds but client response is lost
newer checkpoint completes before old retry attempts finalization
dev server restart fails after durability success
```

# Tests

```text
exact Project source/snapshot/checkpoint identity pairing
quiesce before export
no Git push before staged snapshot durability
partial outcome never reported complete
remote-push/finalization reconciliation
stale-attempt generation protection
lost-response retry converges
previous current checkpoint preserved until new ready
same source SHA can have a newer DB checkpoint identity
provider/storage identities remain private
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check

# configured Git/R2/Sandbox partial-outcome cloud/provider fixture when available
```

# Documentation impact

Update checkpoint durability docs only after the staged Project source+DB pair/current-pointer contract is implemented.

# Acceptance criteria

- [x] successful checkpoint is one finalized checkpoint identity containing exact durable Project source + immutable DB snapshot;
- [x] generated-application DB writes are quiesced for snapshot/pair finalization;
- [x] DB snapshot is durable/staged before exact source is remotely published;
- [x] current Project pointer changes only after remote Git + R2 integrity are proven;
- [x] partial/unknown outcomes remain reconcilable and never false-success;
- [x] stale finalization cannot replace a newer checkpoint;
- [x] public contract stays provider-neutral and `corepack pnpm check` is green.

# Stop condition

Stop when Project checkpoint durability is coherent and recoverable; do not implement fresh-Sandbox restore.

# Non-goals

```text
- No restore/ensure changes.
- No production data copy.
- No retention cleanup.
- No generic distributed transaction/saga framework.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- staged operation order:
- DB quiescence proof:
- exact Git SHA + snapshot pairing:
- partial/unknown reconciliation:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
