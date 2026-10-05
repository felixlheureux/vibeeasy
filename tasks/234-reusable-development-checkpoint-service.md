# Task 234 — Reusable Caller-Identified Development Checkpoint Service

**Priority:** P0  
**Parent:** [233 — Automatic Development Checkpointing and Idle Sandbox Retirement](233-automatic-development-checkpointing.md)  
**Depends on:** [249 — Shared Semantic Status System](249-semantic-status-system.md)  
**Successor:** [235 — Durable Automatic Checkpoint Scheduler](235-durable-automatic-checkpoint-scheduler.md)

## Task-size gate — must pass before implementation

This file is an executable coding-agent task, not an epic.

Verify before coding:

~~~text
[x] one dominant outcome: one reusable checkpoint application service
[x] existing source+D1+PostgreSQL checkpoint protocol is preserved
[x] public workspace.checkpoint behavior remains compatible
[x] no alarm/scheduler implementation
[x] no idle retirement
[x] <=3 implementation milestones
[x] one primary recovery model: caller-identified replay/reconciliation
~~~

If extraction requires redesigning source backup, D1 snapshot storage or ProjectCoordinator semantics, stop and split the newly discovered defect instead of expanding this task.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Current manual checkpoint path:

~~~text
REST/MCP workspace.checkpoint
→ HeadlessIdeService.checkpoint
→ ProjectCoordinator lease
→ runtime.prepareLocalCheckpoint
→ DirectoryBackup source capture/registration/verify
→ D1 snapshot create/verify
→ DevelopmentCheckpointLedger stage/finalize
→ runtime.resumeAfterCheckpoint
~~~

Relevant owners:

~~~text
apps/platform/src/ide/service.ts
apps/platform/src/ide/development-checkpoints.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/ide/project-operation.ts
apps/platform/src/ide/coordinator-client.ts
apps/platform/src/sandbox/ide-runtime.ts
apps/platform/src/sandbox/development-source-backup-service.ts
apps/platform/src/sandbox/development-db-snapshot-service.ts
~~~

## B. Known-good repository pattern

Reuse the current HeadlessIdeService + ProjectCoordinator + narrow runtime/provider capabilities. Extract application semantics; do not move them into a Durable Object alarm, HTTP/MCP adapter or provider runtime.

Reuse current effect reconciliation, immutable source metadata, content-addressed D1 snapshots and checkpoint ledger.

## C. State, race, and retry model

Checkpoint intent identity must be supplied by the caller of the internal checkpoint service.

Conceptually:

~~~text
checkpoint({
  projectId,
  intentId,
  reason,
  message?
})
~~~

The intent ID is internal durable identity, not a public caller-selected provider ID.

Required behavior:

~~~text
first call
→ execute current checkpoint protocol

response lost after source capture
→ same intent reconciles exact source capture

response lost after D1 snapshot
→ immutable snapshot inspection/convergence applies

response lost after stage/finalize
→ same intent inspects existing checkpoint before any new side effect

same intent replay after checkpoint already ready
→ return/reconcile completion
→ never advance current pointer backward
→ never create a second logical intent blindly

different intent
→ normal Project lease serialization
~~~

Do not use error strings as proof of committed state.

## D. Trust and data-boundary model

Manual public APIs continue accepting only existing public checkpoint fields. Internal project UUID, checkpoint intent IDs, backup IDs, snapshot IDs and provider records stay internal.

Automatic system callers added later may invoke this service by trusted internal Project identity only.

Customer source/DB bytes remain behind existing provider/runtime boundaries and never enter task telemetry.

## E. External guarantees vs observations

No new external provider guarantee is introduced. Reuse the already-proven DirectoryBackup/R2/PostgreSQL semantics from completed Tasks 215–228.

If current code differs from historical task evidence, current code wins.

## F. Configuration and constant ownership

Reuse existing checkpointTimeoutMs and current quota/snapshot bounds.

Do not add or increase a timeout to make extraction tests pass.

Checkpoint reason is a small internal semantic enum, not environment configuration.

## G. Applicable contract/developer rules

~~~text
Application semantics
→ new DevelopmentCheckpointService in IDE/application layer
→ both manual and later automatic callers use it

Public contract
→ existing workspace.checkpoint contracts/adapters remain unchanged

Concurrency/recovery
→ ProjectCoordinator + lease.effect + current provider reconciliation

Configuration
→ existing RuntimeConfig/QuotaPolicy owners

Testing
→ real PostgreSQL + existing native/provider checkpoint tests; no mock-only durability claim
~~~

---

## Goal

Move the existing source+D1 checkpoint protocol into one reusable caller-identified application service without changing its durable semantics.

## Why now / dependency

Tasks 242–246 must be complete first so automatic checkpointing inherits coordinator-authoritative lease settlement, fresh post-admission DB/authorization, cancellable bounded admission, and the current Durable Object post-disconnect lifetime behavior. Tasks 247–249 must then be complete so the dashboard cannot wake cold compute while automatic idle retirement is being introduced.

Automatic checkpoint alarms must not duplicate the large protocol currently embedded in HeadlessIdeService.checkpoint. This task creates the one internal operation both manual and automatic paths will call.

It blocks Task 235.

## Required context

Read:

~~~text
AGENTS.md
docs/architecture.md
docs/code-architecture.md
docs/testing.md
tasks/217-r2-native-checkpoint-protocol.md
tasks/228-native-directorybackup-failure-proof.md
apps/platform/src/ide/service.ts
apps/platform/src/ide/development-checkpoints.ts
apps/platform/src/ide/coordinator-client.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/sandbox/ide-runtime.ts
apps/platform/src/sandbox/development-db-snapshot-service.ts
apps/platform/src/sandbox/development-source-backup-service.ts
~~~

## Current implementation / starting map

HeadlessIdeService.checkpoint currently owns orchestration, telemetry and public result mapping in one method. It generates the source operation ID internally, so a future alarm cannot durably persist/replay one whole checkpoint intent from outside that method.

## Locked decisions / invariants

~~~text
- one checkpoint implementation
- application service owns checkpoint semantics
- manual workspace.checkpoint becomes a thin authorized adapter
- source backup remains DirectoryBackup
- D1 snapshot remains current immutable R2 service
- PostgreSQL current pointer remains final authority
- ProjectCoordinator lease remains the mutation serializer
- unknown outcomes remain inspect-first
- automatic scheduler is not implemented here
- public checkpoint request/result contract remains compatible
~~~

## Implementation decisions still open

~~~text
- exact service/factory filename
- whether checkpoint intent uses the existing source operation UUID directly or a narrow internal intent type
- exact ledger query/helper needed to recognize an already-completed/superseded intent safely
- exact internal reason enum names
~~~

Do not add a new checkpoint table unless current schema truly cannot reconcile a caller-owned intent through existing source-backup/checkpoint relations; prove that before schema work.

## Scope

This task includes:

~~~text
checkpoint service extraction
caller-owned intent identity
whole-intent reconciliation
manual HeadlessIdeService delegation
focused durability/regression proof
~~~

### Expected to change

~~~text
apps/platform/src/ide/service.ts
new/narrow apps/platform/src/ide/development-checkpoint-service.ts or equivalent
apps/platform/src/ide/development-checkpoints.ts
checkpoint service/unit/integration tests
HTTP/MCP tests only where manual delegation needs regression proof
~~~

### May change if required

~~~text
apps/platform/src/sandbox/development-db-snapshot-service.ts
apps/platform/src/sandbox/development-source-backup-service.ts
packages/db schema/migration only if existing relations cannot safely represent intent identity
docs/code-architecture.md
~~~

### Do not change in this task

~~~text
ProjectSandbox alarm
new maintenance Durable Object
automatic checkpoint timings
SANDBOX_SLEEP_AFTER
idle compute destruction
Container snapshots
completed task records
~~~

## External research questions

No new external/provider behavior is introduced by this task.

Before coding, re-check only the exact current repository implementation and the completed DirectoryBackup/R2 checkpoint evidence from Tasks 217 and 228. If current pinned provider behavior differs materially from those completed proofs, stop and report a narrow follow-up rather than expanding this extraction task.

---

# Engineering proof obligations

Happy path:

~~~text
manual checkpoint
→ authorization
→ reusable service
→ exact current source+D1 checkpoint
→ same public result
~~~

Replay/lost response:

~~~text
same intent after completed source capture
→ inspect/reconcile

same intent after ready checkpoint but lost service response
→ returns completion without creating another logical checkpoint

old completed intent after a newer checkpoint
→ never moves PostgreSQL current pointer backward
~~~

Failure:

~~~text
unknown native/provider effect
→ remains fenced/inspect-first

known terminal failure
→ no false ready pointer

resume failure after finalized checkpoint
→ preserves current existing canonical error semantics
~~~

## Implementation playbook

### Milestone 1 — extract one checkpoint application service

Move protocol ownership from HeadlessIdeService into the new internal service/factory. Keep the exact quiesce/capture/snapshot/stage/finalize/resume ordering.

Gate:

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration
~~~

### Milestone 2 — caller-identified reconciliation

Accept an internal intent ID, use it through the existing source-backup/reconciliation path, and add the minimum checkpoint-ledger observation needed to recognize completed intent replay without pointer rollback.

Gate: focused lost-response/replay tests pass against real PostgreSQL/provider seams.

### Milestone 3 — manual adapter regression + full gate

HeadlessIdeService.checkpoint performs authorization/public telemetry/result mapping and delegates the durable operation.

~~~bash
corepack pnpm check
~~~

# Cross-cutting implementation rules

~~~text
- no second checkpoint protocol
- no provider calls inside PostgreSQL transactions
- no public provider/intent IDs
- no blind replay after unknown outcome
- no timeout increase
- no scheduler/retirement work
~~~

# Failure / recovery cases to implement

~~~text
source capture committed, response lost
D1 snapshot upload committed, response lost
checkpoint stage/finalize committed, response lost
service return lost after checkpoint ready
same old intent observed after newer ready checkpoint
runtime resume fails after durable finalize
~~~

Each case must state retry, inspect/reconcile or terminal behavior explicitly.

# Tests

Use existing real PostgreSQL integration and native/provider checkpoint fixtures where the provider behavior is material.

Do not replace the current native proof with service mocks.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:native
corepack pnpm check
git diff --check
~~~

A focused pass does not waive a newly red native aggregate.

# Documentation impact

Update code architecture only if ownership moves materially enough that current checkpoint documentation is stale. Do not document automatic scheduling yet.

# Acceptance criteria

- [ ] one reusable application service owns the current checkpoint protocol;
- [ ] manual workspace.checkpoint delegates to it with unchanged public behavior;
- [ ] internal caller supplies durable intent identity;
- [ ] same-intent lost-response replay reconciles rather than blindly duplicating;
- [ ] old intent replay cannot move current checkpoint backward;
- [ ] existing source+D1 verification/quiescence/fencing remains intact;
- [ ] focused/native/full deterministic validation passes;
- [ ] docs impact is handled.

# Stop condition

Stop when the existing checkpoint operation is reusable and caller-identified.

Do not add alarms, activity tracking or idle retirement.

# Non-goals

~~~text
- No automatic scheduler
- No maintenance DO
- No idle compute retirement
- No Container snapshots
- No public API changes
- No checkpoint frequency policy
~~~

# Completion report

Report exactly:

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Intent/reconciliation model:
Manual adapter result:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
