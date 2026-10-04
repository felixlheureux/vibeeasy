# Task 217 — R2-Native Source + D1 Checkpoint Protocol

**Priority:** P0  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** [215](215-r2-source-artifact-persistence.md), [216](216-local-git-bundle-runtime.md)

## Task-size gate — must pass before implementation

One application-service outcome:

~~~text
workspace.checkpoint finalizes one PostgreSQL checkpoint
pairing a verified R2 source artifact with a verified R2 D1 snapshot
without any GitHub publication
~~~

This task may evolve checkpoint schema/application orchestration, but must not own Project creation/template bootstrap or removal of GitHub code/config.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Read:

~~~text
apps/platform/src/ide/service.ts
apps/platform/src/ide/development-checkpoints.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/sandbox/git.ts
apps/platform/src/development-db-snapshots/service.ts
apps/platform/src/development-source-artifacts/service.ts
packages/db/src/schema/development-checkpoints.ts
packages/db/src/schema/projects.ts
tasks/86-checkpoint-source-db-coherence.md
tasks/156-development-checkpoint-durability-hardening.md
~~~

HeadlessIdeService remains the sole cross-resource checkpoint orchestrator.

## B. Known-good pattern

Reuse the existing staged checkpoint protocol:

~~~text
Project lease
quiesce
prepare exact local source
create/verify immutable DB artifact
durable staged metadata
external durability
atomic PostgreSQL finalization
resume
~~~

Replace the GitHub publication leg with verified source-artifact creation.

Do not introduce a generic saga engine.

## C. State/race/retry model

New successful invariant:

~~~text
current Project checkpoint
→ exact ready source_artifact row
→ exact verified R2 Git bundle
+
→ exact ready development_db_snapshot row
→ exact verified R2 SQL object
~~~

Only PostgreSQL current checkpoint pointer is mutable authority.

Required behavior:

~~~text
same source commit + changed DB
→ new checkpoint may reuse/converge source artifact but has distinct checkpoint/DB snapshot

source upload succeeds, DB snapshot fails
→ source artifact may remain orphan/unreferenced; current pointer unchanged

DB snapshot succeeds, source upload fails
→ DB artifact may remain orphan; current pointer unchanged

both objects ready, finalization response lost
→ inspect staged/current metadata and converge without recreating irreversible work

runtime restart fails after finalization
→ checkpoint remains durable/current; ensure is recovery action
~~~

## D. Trust boundary

Checkpoint metadata/artifact IDs are internal. Public workspace.checkpoint remains provider-neutral.

Do not expose R2 key, SHA-256, Git SHA or snapshot provider details unless an existing internal/cloud acceptance path requires them outside public MCP/REST.

## E. External guarantees

Use Task 215 R2 guarantees and Task 216 Git bundle guarantees. No GitHub guarantee is part of correctness.

## F. Configuration ownership

One checkpoint absolute deadline remains owned by existing operations RuntimeConfig.

Do not lengthen it simply because GitHub is removed.

Source artifact quota comes from Task 215.

## G. Applicable rules

~~~text
application service owns cross-resource semantics
ProjectCoordinator lease remains held
no provider calls in DB transactions
unknown durable outcome requires inspection, not replay
public checkpoint result remains provider-neutral
~~~

---

## Goal

Replace GitHub source publication in workspace.checkpoint with a verified immutable R2 source artifact paired atomically with the verified R2 D1 snapshot.

## Why now / dependency

This is the core durability cutover. Until this task lands, GitHub remains on every checkpoint critical path.

## Current implementation / starting map

Current sequence:

~~~text
quiesce
prepare local Git commit
D1 export + R2 snapshot
stage checkpoint(sourceSha,snapshotId)
GitHub fetch/push/fetch verify
finalize checkpoint
resume
~~~

Target:

~~~text
quiesce
prepare local Git commit + self-contained bundle
verify/store source artifact in R2
D1 export + verify/store snapshot in R2
stage checkpoint(sourceArtifactId,dbSnapshotId)
verify both exact artifacts
finalize current pointer
resume
~~~

Ordering between source/DB artifact creation may be chosen for clarity. No concurrency optimization is required.

## Locked decisions / invariants

~~~text
- no GitHub call/fetch/push during checkpoint
- current pointer changes only after both artifacts verified ready
- checkpoint identity is not Git SHA
- source artifact records Git commit metadata
- previous ready checkpoint remains current until new finalization
- stale finalization cannot replace newer checkpoint
- response loss after finalization is reconcilable
- restart failure cannot roll back durable checkpoint
- provider calls remain outside DB transactions
~~~

## Migration/schema constraint

Existing development_checkpoints rows currently contain source_sha and no source_artifact_id.

Do not destroy retained legacy checkpoint metadata in this task merely to simplify the schema.

Preferred transition:

~~~text
add nullable source_artifact_id for migration
new checkpoints MUST populate source_artifact_id
legacy source_sha remains read-only migration metadata temporarily
Task 219/220 migrates retained legacy Projects
Task 221 removes source_sha and makes source_artifact_id structurally final
~~~

Enforce new-row correctness in application/service tests during the transition.

Do not introduce permanent dual-authority restore semantics.

## Scope

### Expected to change

~~~text
apps/platform/src/ide/service.ts
apps/platform/src/ide/development-checkpoints.ts
apps/platform/src/ide/runtime.ts
checkpoint composition
packages/db/src/schema/development-checkpoints.ts
new migration
integration/checkpoint runtime tests
~~~

### May change

~~~text
canonical internal types
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
~~~

### Do not change

~~~text
ProjectsService creation
template bootstrap
cold hydration fallback
GitHub client/config/dependencies
cloud legacy migration
~~~

---

# Engineering proof obligations

Prove:

~~~text
no GitHub call on success
no GitHub call on failure

source + DB exact pair only becomes current after both verified

source artifact ready + DB failure
→ current unchanged

DB ready + source failure
→ current unchanged

stage/finalize lost response
→ exact inspection converges

concurrent/stale checkpoint attempt
→ sequence fence prevents replacing newer pointer

DB-only change
→ distinct checkpoint even when Git commit/source artifact reusable

restart failure after ready
→ durable pair stays current

unknown bundle creation/store
→ no success and no blind replay
~~~

---

# Implementation playbook

## Milestone 1 — checkpoint schema/ledger transition

Add source_artifact_id FK while retaining legacy source_sha temporarily.

Update ledger stage/inspect/finalize paths for new checkpoints.

A new staged checkpoint must identify exact source artifact + DB snapshot.

Validate stale sequencing and previous-current preservation.

## Milestone 2 — application orchestration cutover

Replace publishPreparedCheckpoint with:

~~~text
runtime.prepare local checkpoint bundle
sourceArtifacts.create/verify
dbSnapshots.create/verify
ledger.stage pair
verify both again as required
ledger.finalize
resume
~~~

Remove GitHub remote publication from the HeadlessIdeService checkpoint path.

Keep one absolute deadline.

## Milestone 3 — failure/reconciliation proof

Inject every durable boundary:

~~~text
source store lost response
source ready then DB failure
DB ready then source failure
stage response loss
finalize response loss
restart failure
stale concurrent finalization
~~~

Prove current pointer truth.

---

# Cross-cutting implementation rules

~~~text
- no GitHub in checkpoint path
- no generic transaction framework
- no provider calls in DB transaction
- no artifact/source bodies in telemetry
- previous ready checkpoint survives partial new attempt
~~~

# Failure / recovery cases

List above; each must be classified safe retry, inspect-first, or durable-complete/runtime-unavailable.

# Tests

Focused unit/integration/native where bundle generation is involved, then:

~~~bash
corepack pnpm check
~~~

Add a regression that fails if workspace.checkpoint reaches the GitHub provider seam.

# Documentation impact

Update active architecture/checkpoint docs to state that source + D1 checkpoint durability is R2 + PostgreSQL. Explicitly mark legacy source_sha as temporary migration state until Task 221.

# Acceptance criteria

- [ ] new checkpoint rows reference a ready source artifact and ready DB snapshot;
- [ ] successful checkpoint performs zero GitHub network/provider operations;
- [ ] current pointer advances only after both artifacts verify;
- [ ] partial/unknown outcomes remain reconcilable;
- [ ] stale attempt cannot replace newer checkpoint;
- [ ] same source can pair with a newer DB snapshot/checkpoint;
- [ ] restart failure preserves durable checkpoint;
- [ ] public contract remains provider-neutral;
- [ ] focused and full deterministic tests pass.

# Stop condition

Stop when new checkpoints are fully R2-native. Do not change cold Project bootstrap/hydration yet.

# Non-goals

~~~text
no legacy Project migration
no Project creation changes
no GitHub config/dependency removal
no source retention GC
~~~

# Completion report

Use the full template report and include the exact old/new checkpoint state machine.
