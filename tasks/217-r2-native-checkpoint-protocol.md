# Task 217 — DirectoryBackup Source + D1 Checkpoint Protocol

**Priority:** P0  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** [215](215-directorybackup-source-persistence.md), [216](216-directorybackup-source-runtime.md)

## Task-size gate — must pass before implementation

One application-service outcome:

```text
workspace.checkpoint finalizes one PostgreSQL checkpoint
pairing one verified DirectoryBackup source record
with one verified R2 D1 snapshot
without any GitHub publication
```

This task may evolve checkpoint schema/application orchestration, but must not own Project creation/template bootstrap or final GitHub cleanup.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Read:

```text
apps/platform/src/ide/service.ts
apps/platform/src/ide/development-checkpoints.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/sandbox/git.ts or its Task-216 local replacement
apps/platform/src/development-db-snapshots/service.ts
Task-215 source backup metadata/provider seam
Task-216 capture/restore runtime
packages/db/src/schema/development-checkpoints.ts
packages/db/src/schema/projects.ts
tasks/86-checkpoint-source-db-coherence.md
tasks/156-development-checkpoint-durability-hardening.md
```

HeadlessIdeService remains the sole cross-resource checkpoint orchestrator.

## B. Known-good pattern

Reuse the existing staged checkpoint protocol:

```text
ProjectCoordinator lease
quiesce
prepare exact local source revision
capture durable source backup
capture durable DB snapshot
stage exact pair
verify pair
atomic PostgreSQL finalization
resume runtime
```

Replace the GitHub publication leg completely.

Do not introduce a generic saga/transaction engine.

## C. State, race and retry model

New successful invariant:

```text
current Project checkpoint
→ exact ready source_backup row
→ exact DirectoryBackupRecord
→ exact R2 source object
+
→ exact ready development_db_snapshot row
→ exact verified R2 SQL object
```

Only the PostgreSQL Project current-checkpoint pointer is mutable authority.

Required behavior:

```text
same source revision + changed DB
→ new checkpoint may reuse or create equivalent source backup according to chosen policy
→ checkpoint identity remains distinct

source backup succeeds, DB snapshot fails
→ source backup may remain unreferenced
→ current pointer unchanged

DB snapshot succeeds, source backup fails
→ DB artifact may remain unreferenced
→ current pointer unchanged

both durable, finalization response lost
→ inspect staged/current metadata and converge

runtime restart fails after finalization
→ checkpoint remains durable/current
→ workspace.ensure is recovery action
```

## D. Trust/data boundary

Backup records, hashes, provider backup UUIDs and R2 identities are internal.

Public `workspace.checkpoint` remains provider-neutral.

Never expose archive paths/source bodies/provider error dumps.

## E. External guarantees

Use the official DirectoryBackup guarantees established in Tasks 215–216:

```text
completed record returned only for completed backup
record carries size + SHA-256 + format
restore verifies exact object integrity
restore atomically replaces target
backup consistency requires quiesced writers
backup/restore do not retry automatically
```

No GitHub guarantee participates in checkpoint correctness.

## F. Configuration ownership

One absolute checkpoint deadline remains owned by existing RuntimeConfig operations policy.

DirectoryBackup accepts AbortSignal but sets no timeout itself. Derive its signal from the existing checkpoint deadline; do not add an unrelated backup timeout.

D1 snapshot limits remain current quota owners.

Source backup policy/retention comes from Tasks 215–216.

## G. Applicable rules

```text
application service owns cross-resource semantics
ProjectCoordinator lease remains held
no provider call inside PostgreSQL transaction
unknown durable outcome requires inspection, not replay
public checkpoint result remains provider-neutral
```

---

## Goal

Replace GitHub source publication in `workspace.checkpoint` with a verified DirectoryBackup source backup paired atomically with the verified R2 D1 snapshot.

## Current implementation / target map

Current:

```text
quiesce dev server
prepare local Git commit
D1 export + R2 snapshot
stage checkpoint(sourceSha,snapshotId)
GitHub fetch/push/fetch verify
finalize checkpoint
resume
```

Target:

```text
quiesce controlled source/DB writers
prepare local Git commit
verify HEAD + clean
DirectoryBackup source capture
verify HEAD + clean again
persist/reconcile source backup metadata
D1 export + verify R2 snapshot
stage checkpoint(sourceBackupId,dbSnapshotId)
verify exact source backup + DB snapshot
finalize current pointer
resume
```

No GitHub operation.

## Source consistency requirements

Because DirectoryBackup may capture mixed versions if files change during backup:

```text
checkpoint lease blocks VibeEasy source mutations
dev server must be quiesced for D1 coherence
any VibeEasy-controlled process that can mutate Project source must be stopped/quiesced
Git HEAD/status verified before backup
Git HEAD/status verified after backup
```

If post-backup validation differs, the source backup is not eligible for checkpoint finalization.

Do not falsely claim arbitrary user-started background daemons are impossible. If an uncontrolled process can still mutate source, either detect resulting dirty state or classify the checkpoint attempt uncertain/unavailable according to actual evidence.

## Schema transition

Existing checkpoint rows contain legacy `source_sha`.

Preferred migration:

```text
add nullable source_backup_id FK temporarily
new checkpoints MUST populate source_backup_id
legacy source_sha remains migration-only
Tasks 219–220 migrate retained Projects
Task 221 removes legacy source_sha and makes source_backup_id final/not-null
```

Git commit SHA remains on the source-backup metadata row for source-history verification.

Do not maintain two permanent restore authorities.

## Scope

### Expected to change

```text
apps/platform/src/ide/service.ts
apps/platform/src/ide/development-checkpoints.ts
apps/platform/src/ide/runtime.ts
checkpoint composition
packages/db/src/schema/development-checkpoints.ts
new migration
checkpoint integration/native tests
```

### May change

```text
internal checkpoint/source types
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
```

### Do not change

```text
ProjectsService creation
template bootstrap
normal cold hydration selection
GitHub client/config/dependencies
legacy Project migration execution
```

---

# Engineering proof obligations

Prove:

```text
successful checkpoint
→ zero GitHub provider/network operations

source backup + DB snapshot exact pair
→ current only after both verified

source backup ready + DB failure
→ current unchanged

DB ready + source backup failure
→ current unchanged

source changes during backup
→ backup never becomes current checkpoint source

backup completed but RPC result lost
→ Task-215 operation record reconciles exact backup without blind second backup

stage/finalize response loss
→ exact inspection converges

concurrent/stale checkpoint attempt
→ sequence fence prevents older attempt replacing newer pointer

DB-only change
→ distinct checkpoint even if Git commit unchanged

restart failure after ready
→ durable pair remains current

DirectoryBackup provider error/abort
→ no false success
```

---

# Implementation playbook

## Milestone 1 — checkpoint schema/ledger transition

Add `source_backup_id` FK while retaining legacy `source_sha` temporarily.

Update ledger stage/inspect/finalize so new checkpoint rows identify:

```text
Project
source backup
DB snapshot
sequence
status
```

Validate both referenced artifacts belong to the same Project and are ready before finalization.

## Milestone 2 — application orchestration cutover

Replace remote publication with:

```text
runtime.prepare local Git checkpoint
source backup capture/reconcile
DB snapshot create/verify
ledger.stage
source backup verify
DB snapshot verify
ledger.finalize
runtime resume
```

Keep one absolute deadline.

If the backup provider returns only after completion but the RPC response is lost, inspect the durable operation record from Task 215 before deciding whether another backup is safe.

## Milestone 3 — failure/reconciliation proof

Inject:

```text
backup completed + RPC lost
backup transfer failure
source changed during backup
source ready then DB failure
DB ready then source failure
stage response loss
finalize response loss
restart failure
stale concurrent finalization
```

Prove current pointer truth after each.

---

# Cross-cutting implementation rules

```text
- no GitHub in checkpoint path
- no custom source archive/upload code
- no provider calls in DB transactions
- no source bodies/archives in telemetry
- previous ready checkpoint survives partial new attempt
- DirectoryBackup record fields are treated as provider integrity data, not user input
```

# Failure / recovery cases

Classify each as:

```text
safe retry
inspect/reconcile first
terminal unavailable
durable complete + runtime unavailable
```

Do not use generic retries.

# Tests

Focused unit/integration/native tests, then:

```bash
corepack pnpm check
corepack pnpm test:native
```

Add a regression that fails if `workspace.checkpoint` reaches GitHub provider/seam.

DirectoryBackup-specific provider proof must be real at the Worker/native test boundary; mocks alone are insufficient.

# Documentation impact

Update checkpoint durability docs to state:

```text
source = DirectoryBackup/R2
development DB = verified R2 snapshot
current pair = PostgreSQL
GitHub = no checkpoint authority
```

Mark legacy `source_sha` as temporary migration state until Task 221.

# Acceptance criteria

- [ ] new checkpoint rows reference a ready source backup and ready DB snapshot;
- [ ] successful checkpoint performs zero GitHub calls;
- [ ] current pointer advances only after both artifacts verify;
- [ ] source consistency is checked before/after DirectoryBackup;
- [ ] completed-but-response-lost backup is reconciled without blind duplicate capture;
- [ ] partial/unknown outcomes remain reconcilable;
- [ ] stale attempt cannot replace newer checkpoint;
- [ ] same source may pair with newer DB snapshot/checkpoint;
- [ ] restart failure preserves durable checkpoint;
- [ ] public result remains provider-neutral;
- [ ] focused/native/full deterministic tests pass.

# Stop condition

Stop when all newly created checkpoints are DirectoryBackup + R2 D1 based. Do not migrate cold hydration or Project creation yet.

# Non-goals

```text
no legacy Project migration
no GitHub config/dependency removal
no completed-backup retention GC
no Project creation changes
```

# Completion report

Use the full task template report and include:

```text
Old checkpoint state machine:
New checkpoint state machine:
DirectoryBackup consistency proof:
Lost-RPC reconciliation:
Source/DB pair atomicity:
Legacy schema remaining:
```
