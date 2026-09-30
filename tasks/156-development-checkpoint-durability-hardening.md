# Task 156 — Development Checkpoint Durability Hardening

**Priority:** P0 — required before Task 87

**Status:** Completed. The full PostgreSQL integration suite, Cloudflare runtime suite, and repository gate passed. Real-cloud checkpoint acceptance remains with Task 87.

## Task-size gate — must pass before implementation

One outcome: close the remaining Task-86 durability/recovery gaps before restore consumes development checkpoints as authoritative state.

```text
- checkpoint publication/finalization path
- one end-to-end deadline
- private provider-cause preservation
- schema cleanup
- restart-recovery semantics
- no restore implementation
```

## Goal

Make a successful `workspace.checkpoint` have one mechanically provable invariant:

> the exact expected Git SHA is durably observed on remote `vibeeasy/dev`, the exact immutable DB snapshot is verified, PostgreSQL points at that pair atomically, and every ambiguous phase retains enough state/cause to reconcile safely.

## Findings owned by this task

Fix all of:

```text
1. fail-open Git publication when FETCH_HEAD cannot be resolved;
2. no single absolute deadline across the whole checkpoint operation;
3. R2 upload failure cause discarded after reconciliation;
4. redundant development_db_snapshots.source_sha association;
5. restart-after-durable-checkpoint retry semantics are ambiguous;
6. make final remote Git verification invariant uniform and explicit.
```

## Required context

Read:

```text
tasks/36-development-d1-preview-state.md
tasks/86-checkpoint-source-db-coherence.md
tasks/87-development-db-restore-and-cloud-acceptance.md
tasks/147-private-observability-simplification.md
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
docs/testing.md

apps/platform/src/ide/service.ts
apps/platform/src/ide/development-checkpoints.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/sandbox/workspace.ts
apps/platform/src/sandbox/git.ts
apps/platform/src/development-db-snapshots/service.ts
packages/db/src/schema/development-db-snapshots.ts
packages/db/src/schema/development-checkpoints.ts
packages/db/src/schema/projects.ts
apps/platform/tests/integration/git-checkpoint.integration.test.ts
```

## Locked decisions / invariants

```text
- HeadlessIdeService remains the cross-resource checkpoint orchestrator;
- ProjectCoordinator lease remains held across checkpoint coherence sequence;
- one checkpoint operation owns one absolute OperationDeadline;
- child phases may have phase ceilings, but all consume remaining global budget;
- no provider call occurs inside a PostgreSQL transaction;
- Git publication success requires a valid 40-hex remote SHA observation;
- final observed remote vibeeasy/dev must equal expectedSha before finalization;
- inability to resolve FETCH_HEAD is failure/unknown, never success;
- snapshot upload reconciliation preserves the original provider exception privately when object verification still fails;
- public errors remain safe/provider-neutral;
- development_db_snapshots owns DB artifact identity only;
- development_checkpoints owns source SHA + snapshot association;
- remove/stop using redundant snapshot.source_sha unless a concrete independent invariant requires it;
- a durable checkpoint remains durable if dev-server restart fails;
- recovery guidance for restart failure is workspace.ensure, not blindly repeating checkpoint;
- a repeated checkpoint may converge to an already finalized pair without falsifying preview readiness;
- no rollback of durable checkpoint because ephemeral runtime restart failed.
```

## Implementation decisions still open

```text
- exact CheckpointOperationDeadline plumbing shape;
- exact phase headroom allocation;
- whether final Git verification always performs a fresh fetch even if first fetched SHA already equals expected;
- exact migration to remove development_db_snapshots.source_sha;
- exact public next_action/error mapping for "checkpoint durable, runtime unavailable";
- exact API/result behavior if checkpoint is already durable but preview remains stopped.
```

Prefer uniform invariants over clever phase-specific exceptions.

## Engineering proof obligations

Prove:

```text
- fetch succeeds + rev-parse FETCH_HEAD fails cannot return checkpoint success;
- success always implies observed remote branch SHA == expectedSha;
- Git divergence remains fail-closed/no-force;
- all quiesce/source/snapshot/R2/stage/publish/finalize/resume work consumes one absolute deadline;
- no new irreversible phase starts without required remaining headroom;
- deadline expiry after irreversible provider action maps to truthful unknown outcome;
- original R2 failure survives privately if reconciliation cannot verify the object;
- successful R2 commit + lost response still converges through HEAD;
- snapshot schema has one source-association authority: development_checkpoints;
- stale checkpoint finalization remains fenced by sequence;
- previous ready checkpoint remains current until new pair fully finalizes;
- durable finalization + restart failure keeps current checkpoint and gives correct recovery instruction;
- retry/recovery cannot create duplicate semantic checkpoint identities unnecessarily.
```

# Implementation playbook

## Milestone 1 — Git publication fail-closed invariant

### Deliverable

`publishPreparedCheckpoint(expectedSha)` has one clear success rule:

```text
remote vibeeasy/dev observed == expectedSha
```

Any failed/malformed `FETCH_HEAD` resolution fails.

Prefer a final verification fetch/read regardless of whether the first fetch already matched if that materially simplifies proof.

### Validate before continuing

Tests inject:

```text
fetch success + rev-parse failure
malformed SHA
remote already exact
fast-forward push
diverged remote
push response loss
verification mismatch
```

## Milestone 2 — one checkpoint deadline + cause preservation

### Deliverable

Create one absolute checkpoint deadline at the application boundary and pass remaining-budget capability through:

```text
quiesce
prepare source
snapshot export
R2 transfer/verify
Postgres stage
Git publication/verify
Postgres finalize
runtime resume
```

Each provider operation keeps its own maximum ceiling but may not outlive the enclosing checkpoint budget.

Preserve provider exceptions in private cause chains after reconciliation failure.

### Validate before continuing

Tests prove:

```text
budget exhaustion prevents starting next expensive phase
ambiguous side effect remains outcome_unknown
R2 lost response + committed object reconciles
R2 definite/unknown failure + absent object preserves original cause
resume failure does not rewrite durable checkpoint state
```

## Milestone 3 — schema/recovery cleanup

### Deliverable

Remove or formally deprecate the redundant `development_db_snapshots.source_sha` column so:

```text
snapshot row = immutable DB artifact
checkpoint row = source SHA + snapshot pair
project pointer = current checkpoint
```

Define restart-after-finalization recovery:

```text
checkpoint durable
+ dev restart fails
→ return workspace unavailable with ensure/recovery guidance
→ do not roll back checkpoint
→ next recovery action restores runtime independently
```

### Validate before completion

Integration tests cover DB-only checkpoint at same SHA, restart failure, subsequent ensure/recovery, and repeated checkpoint convergence.

## Prohibited shortcuts

```text
- treat missing FETCH_HEAD as "remote probably unchanged";
- introduce force push;
- reset global deadline per checkpoint phase;
- swallow provider causes after failed reconciliation;
- duplicate source association in snapshot and checkpoint metadata;
- roll back ready checkpoint on runtime restart failure;
- make checkpoint retry automatically repeat remote side effects without inspection.
```

## Failure / recovery cases

```text
FETCH_HEAD unreadable
remote divergence
push response lost
snapshot PUT response lost
snapshot object missing after failed PUT
Postgres stage response lost
Postgres finalize response lost
deadline expires between phases
deadline expires after provider may have committed
dev server restart fails after durable finalization
```

## Tests

```text
remote SHA fail-closed
uniform final remote verification
global deadline/headroom
R2 cause-chain preservation
stale finalization fence
previous-current preservation
snapshot source_sha schema cleanup
durable-checkpoint + restart-failure recovery
same source SHA + new DB snapshot identity
```

## Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check
```

## Documentation impact

Update architecture/configuration docs if checkpoint deadline ownership or recovery semantics change. Update schema/migration docs through canonical Drizzle migration workflow.

## Acceptance criteria

- [x] checkpoint publication cannot succeed without a valid exact remote SHA observation;
- [x] one absolute deadline governs the complete checkpoint operation;
- [x] provider causes survive privately through failed reconciliation;
- [x] snapshot metadata has no redundant source association;
- [x] durable checkpoint remains current across restart failure;
- [x] recovery guidance after restart failure is explicit and non-destructive;
- [x] staged/current fencing remains correct;
- [x] deterministic repository gate is green.

## Stop condition

Stop when Task 86 state is safe for Task 87 to treat as authoritative restore metadata. Do not implement restore.

## Non-goals

```text
- No restore.
- No retention cleanup.
- No production D1.
- No new generic transaction/orchestration framework.
```

## Completion report

Report exactly:

```text
Implemented:
Git durability invariant:
Checkpoint deadline model:
R2 reconciliation/cause evidence:
Schema cleanup:
Restart recovery semantics:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
```
