# Task 234 — Reusable Caller-Identified Development Checkpoint Service

**Status:** Complete — 2026-10-05; implementation, native and deterministic gates passed.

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

- [x] one reusable application service owns the current checkpoint protocol;
- [x] manual workspace.checkpoint delegates to it with unchanged public behavior;
- [x] internal caller supplies durable intent identity;
- [x] same-intent lost-response replay reconciles rather than blindly duplicating;
- [x] old intent replay cannot move current checkpoint backward;
- [x] existing source+D1 verification/quiescence/fencing remains intact;
- [x] focused/native/full deterministic validation passes;
- [x] docs impact is handled.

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

## Completion evidence — 2026-10-05

Implemented:
- `DevelopmentCheckpointService` owns the single source + D1 checkpoint protocol. Its internal caller supplies an intent UUID, `manual`/`automatic` reason and optional message. The existing source-operation/backup UUID is the intent identity; existing checkpoint references provide whole-intent observation, with no new schema/table.
- The admitted manual operation authorizes, generates a fresh intent, delegates and retains public telemetry/result/error mapping. HeadlessIdeService retains the fresh pre/post-admission DB and authorization boundary.

Engineering evidence:
- Authoritative path reused: HeadlessIdeService admission → AdmittedIdeOperations manual adapter → DevelopmentCheckpointService → existing runtime/source/snapshot capabilities and DevelopmentCheckpointLedger.
- Invariants/atomicity/concurrency model: one Project lease encloses observation, quiescence, capture, verification, staging, finalization and resume. Only existing PostgreSQL finalization changes current-pair truth. No provider call is made inside a DB transaction. Existing lease effects and native receipt reconciliation remain intact.
- Config/constant ownership: the existing RuntimeConfig checkpoint budget, phase deadlines and QuotaPolicy snapshot bounds are unchanged. Reasons are internal semantic values; no environment variable is added.
- Applicable contract/frontend/developer rules and proof: public REST/MCP fields/results remain unchanged; authorization occurs before provider access; source/DB/provider records remain internal; real PostgreSQL and native DirectoryBackup/D1 prove durability. AX retains its assertions and now supplies the new ledger observation capability.
- Shortcuts explicitly avoided: no second protocol, new checkpoint table, provider fallback, blind unknown-effect replay, timeout increase, retry, scheduling change or mocked replacement for native acceptance.

Research:
- Rechecked the current runtime, coordinator, source metadata/receipts, snapshot service, checkpoint ledger and completed Task-217/228 evidence. This is an internal extraction using the pinned existing provider behavior; no new external guarantee/API or upstream research was needed.

Intent/reconciliation model:
- Ready history is observed before compute: return the intent's recorded SHA and canonical branch without source capture, DB export, stage/finalize, runtime restart or pointer mutation. An older completed intent returns its older revision while a newer checkpoint remains current.
- Current staged history reuses its exact source/snapshot pair, re-verifies and finalizes through the existing sequence fence. A superseded or ambiguous staged history stays `workspace.outcome_unknown`; it cannot rewind the pointer.
- Registered source metadata or a completed native receipt prevents recapture. Pending/retiring receipts remain inspect-first; failed receipts are terminal unavailable. A changed local revision cannot be paired with a prior captured intent.
- Before staging, the existing content-addressed DB export/upload/inspection converges immutable artifacts; no separate DB intent protocol is introduced. Whole-service snapshot-response loss may re-export, while the same SQL bytes reuse the same row/object. Unknown provider/native effects retain their coordinator fence; caller-identified replay does not bypass admission or establish settlement by itself.

Manual adapter result:
- Existing public checkpoint request/result, failure mapping and telemetry are preserved. Successful calls still return `commit_sha` and `branch`; finalization followed by resume failure still raises `workspace.checkpoint_runtime_unavailable`, with the checkpoint durable/current and `workspace.ensure` as runtime recovery.

Tests:
- Platform unit suite: **443/443**, 50 files, passed (`/tmp/task234-unit.log`).
- Platform PostgreSQL integration suite: **209/209**, 23 files, passed (`/tmp/task234-integration.log`); the final full gate revalidated the strengthened distinct-revision replay assertion. Checkpoint file now has **37** cases, including 12 new replay/recovery cases.
- Native aggregate: **52/52**, two uncached successful tasks, **11m34.748s**, retry zero (`/tmp/task234-native.log`); Turbo summary `.turbo/runs/3KHa8AWanOOOXy1howNcAi5wxRV.json`.
- Final `corepack pnpm check`: **1,149 tests / 26 successful tasks**, zero cache hits, **58.971s**, exit 0 (`/tmp/task234-check-final.log`). Includes configured typechecks, integration/runtime suites, architecture, lint, docs, configuration, starter D1 and Sandbox parity checks.
- Focused AX regression: **16/16**, including all **13 baseline scenarios** (`/tmp/task234-ax.log`). Source typecheck and focused integration-file typecheck passed. Final docs and whitespace checks passed after closeout.
- Initial full gate: **24 successful / 25 executed tasks**, four root AX failures, preserved in `/tmp/task234-check.log`. The explicit AX ledger fixture lacked `inspectIntent`, producing internal errors before checkpointing. Adding that observation to the fixture fixed all four without modifying assertions or production behavior. Native code was unchanged by this fixture-only correction.
- Initial sandboxed PostgreSQL preflight could not access Docker; the escalated supported invocation passed. Exploratory temporary typecheck configurations for native/support files encountered missing ambient context and Auth binding/URL type mismatches; they were discarded, with no repository type-policy change. The targeted integration-file check supplies only its Vitest DB context, and configured production/full typechecks passed.

Failure/recovery evidence:
- Real PostgreSQL cases prove completed capture reconciliation, pending/retiring/failed receipt handling, lost registration/stage/finalization responses, next-call staged/ready replay, superseded staged rejection, distinct-revision old-ready replay, changed-source rejection and ready completion after resume failure.
- A real snapshot application service plus PostgreSQL and a narrow object-store seam proves committed upload-response loss is inspected, subsequent snapshot-service-response loss leaves no false checkpoint pointer, and the same-intent continuation exports twice but uploads once and finalizes the original immutable snapshot row.
- Existing failure assertions preserve the previous current pair, no false ready result and no runtime restart after unknown work.

Provider/cloud/AX evidence:
- Actual native DirectoryBackup/R2/local D1 checkpoint path passed. Its new completed-intent replay after physical destruction returns the original result, leaves exactly one logical checkpoint and confirms compute remains cold. Existing native capture/lost-return, integrity, restore, quiescence, HMR, cleanup and fencing suites all passed.
- Image unchanged: `sha256:3af1bd4755793657b74fc0ddd756838def0cb475b30bc437aaaa23934df10c7a`. Foundation **46/46**, DB/fencing **6/6**; receipt-owned cleanup verified **95 + 14 Docker creations, zero residue**.
- No hosted/cloud acceptance, deployment or reset was performed. Deterministic AX passed through the unchanged public MCP path.

Docs impact:
- Updated `docs/code-architecture.md` and `docs/architecture.md` for service ownership and caller-identified observation/reconciliation. No configuration, public contract, testing-policy or automatic scheduling semantics changed.

Deviations from task:
- The task's starting map predates Task 244's split: the protocol actually lived in `admitted-operations.ts`, rather than `service.ts`. Extraction therefore changes that DB-scoped class; the fresh-admission HeadlessIdeService wrapper stays intact. The AX fixture needed the additional ledger observation method. No scope expansion or provider redesign was required.

Follow-ups intentionally not done:
- Task 235 scheduler/activity epochs and Task 236 idle retirement remain unimplemented. No alarms, maintenance DO, policy timings, Container snapshots, production deployment or runtime-plumbing simplification were added. Task 235 is next.
