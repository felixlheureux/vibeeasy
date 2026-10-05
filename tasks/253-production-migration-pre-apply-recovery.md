# Task 253 — Production Migration Pre-Apply Recovery

**Status:** Complete — 2026-10-05; no deployment or production cutover.

**Priority:** P0
**Follow-up to:** [89 — Exact-Checkpoint Production D1 Migrations](89-exact-source-d1-migrations.md)
**Blocks:** [92 — Durable Deployment Workflow and Step Orchestration](92-durable-deployment-workflow-orchestration.md)

## Task-size gate — must pass before implementation

This file is an executable coding-agent task, not a parent plan.

~~~text
[x] one dominant outcome: safely resume an exact migration run only when provider apply was never durably admitted
[x] reuse the existing per-deployment ProductionMigrationRunner durable admission receipt
[x] no migration-policy/provider redesign
[x] no generic reconciliation framework or operator UI
[x] <=2 milestones
[x] one pre-apply interruption / admitted-apply replay model
[x] one reviewable PR-sized diff
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
deployment exact source/checkpoint
→ ProductionMigrationService.migrate(deploymentId)
→ production_migration_runs exact provenance + non-ready Project fence
→ ProductionMigrationRunner keyed by deploymentId
→ durable runner apply-started receipt
→ pinned official cf migration apply by exact D1 UUID
→ official d1_migrations ledger
→ production_migration_runs ready/blocked truth
~~~

Task 89 already owns exact source selection, migration compatibility, provider identity, checksum provenance and D1-ledger reconciliation. Preserve that path.

### Concrete current gap

The current service permits SQL execution only for the PostgreSQL insert winner:

~~~text
insert production_migration_runs(status=applying)
→ winner
→ winner calls executor.apply(...)
~~~

A control-plane interruption can occur after that PostgreSQL insert commits but before the first ProductionMigrationRunner.apply() RPC is admitted.

On retry:

~~~text
prior run exists
→ insert is not the winner
→ service does not call executor.apply(...)
→ official ledger is still incomplete/empty
→ run becomes blocked
~~~

In that state no D1 migration apply was necessarily admitted, yet the durable PostgreSQL claim alone prevents the exact same deployment from reaching the runner. This is safe against duplicate SQL but loses a recoverable execution window and is incompatible with Task 92's intentional Workflow phase re-entry model.

The runner already has the stronger admission boundary: ProductionMigrationRunner.apply() persists a durable apply-started receipt containing exact provider ID + manifest digest before starting provider work. Reuse that boundary rather than adding another idempotency system.

## B. Known-good repository pattern

Reuse:

~~~text
ProductionMigrationService
→ PostgreSQL provenance/fence + inspect-first D1 ledger

ProductionMigrationRunner
→ per-deployment Durable Object
→ durable storage receipt before provider-side apply
→ same exact provider/database + manifest identity on replay

DirectoryBackup/checkpoint code
→ durable admission/effect evidence kept distinct from public retry guidance
~~~

Do not create a second migration table, generic operation token, generic saga framework or caller-generated idempotency key.

## C. State, race, and retry model

Authoritative evidence is intentionally split:

~~~text
PostgreSQL production_migration_runs
= exact Project/deployment/checkpoint/backup/provider/manifest provenance
+ one non-ready migration fence per Project

ProductionMigrationRunner durable apply receipt
= whether this exact deployment/provider/manifest crossed the apply-admission boundary

official D1 d1_migrations ledger
= observed provider-side applied migration-file truth
~~~

Required retry semantics:

~~~text
retry exact migration run
→ revalidate exact source/provenance/provider identity
→ inspect official D1 ledger
→ if already complete: converge ready without apply
→ if incomplete: invoke one admission-safe runner operation for the same exact deployment/provider/manifest

runner has no matching durable apply receipt
→ this invocation may become the first admitted apply

runner has matching durable apply receipt
→ do not start provider apply again
→ caller must inspect/reconcile D1 ledger

runner receipt conflicts with exact provider/manifest identity
→ fail closed
~~~

Do not implement:

~~~text
service: read "apply started?" from runner
→ service: if false call apply
~~~

That would recreate a check-then-act race across RPCs. The runner must atomically own the admission decision at its durable boundary.

Concurrent duplicate/retried callers must converge through the same deployment-named runner. Only one may cross first apply admission.

A partial or unavailable provider ledger after apply admission remains blocked/reconciling. This task must not weaken Task 89's conservative unknown-outcome behavior.

## D. Trust and data-boundary model

~~~text
trusted internal control data:
- Project/deployment/checkpoint IDs
- exact provider account/database UUID
- migration manifest digest
- durable runner admission receipt

untrusted/customer data:
- migration SQL/source bytes before Task-89 validation
- provider error/output bodies

public-safe output:
- unchanged existing deployment failure surface

secret/internal-only:
- provider UUID/account
- migration control credentials
- runner receipt
~~~

No new public contract or provider identity exposure is allowed.

## E. External guarantees vs observations

Before coding, re-check current Cloudflare/pinned runtime behavior that matters to this exact boundary:

~~~text
- Durable Object storage durability/consistency across eviction/restart
- RPC invocation/error semantics relevant to whether admission may have happened
- Cloudflare Workflow step retry/re-entry semantics used by Task 92
- pinned Sandbox/container supervision behavior only if the runner admission result depends on it
~~~

Distinguish documented guarantees, pinned implementation behavior and observed tests. An RPC exception/timeout by itself must never be treated as proof that the runner method did not execute.

## F. Configuration and constant ownership

No timeout, migration-size/count limit, retry-count, provider coordinate or environment-variable change is expected.

If implementation or tests expose a timeout failure, follow docs/testing.md timeout investigation policy. Do not increase an existing clock merely to complete this task.

Keep existing owners:

~~~text
migration bundle bounds → MIGRATION_LIMITS
deployment/migration deadline → existing RuntimeConfig owner
provider credentials/account → existing typed environment/configuration
runner identity → exact deployment ID composition
~~~

## G. Applicable contract/developer rules

~~~text
migration product provenance/fence
→ production_migration_runs
→ real PostgreSQL integration proof

provider-apply admission/replay fence
→ ProductionMigrationRunner durable storage
→ actual runtime/DO restart or equivalent durable-runtime proof

provider completion/effect truth
→ official d1_migrations ledger
→ existing Task-89 inspect-first tests/provider proof

Workflow re-entry contract
→ Task 92 consumes the safe migration phase
→ no Workflow implementation in this task

public boundary
→ unchanged provider-neutral deployment errors/results
→ architecture/public-contract checks remain green
~~~

## Goal

Allow an exact production migration retry to recover from a control-plane interruption that occurred after the PostgreSQL migration-run claim committed but before D1 apply was durably admitted, without ever replaying SQL after apply admission.

## Why now / dependency

Task 89 is complete and must remain closed. Its current implementation correctly fences ambiguous/partial provider execution, but it does not distinguish a persisted PostgreSQL run from a provider apply that was actually admitted.

Task 92 intentionally allows Cloudflare Workflow retries/restarts to re-enter a migration phase. Before that orchestration consumes Task 89, the migration domain must safely distinguish:

~~~text
run persisted, apply never admitted
vs.
apply admitted, outcome may be unknown
~~~

Task 109 explicitly consumes Task-89 migration reconciliation rather than owning it, so deferring this distinction to generic deployment reconciliation would put the invariant in the wrong domain.

Tasks 250 and 91 are complete. This task completes the migration re-entry prerequisite before Task 92.

## Required context

Read before editing:

~~~text
AGENTS.md
docs/README.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
tasks/TEMPLATE.md
tasks/89-exact-source-d1-migrations.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/109-deployment-outcome-reconciliation.md
apps/platform/src/deployments/production-migrations.ts
apps/platform/src/deployments/production-migrations-composition.ts
apps/platform/src/sandbox/production-migration-runner.ts
apps/platform/tests/integration/production-migrations.integration.test.ts
apps/platform/tests/runtime/native/production-migrations.runtime.test.ts
packages/db/src/schema/production-migrations.ts
~~~

## Current implementation / starting map

~~~text
apps/platform/src/deployments/production-migrations.ts
- owns exact source/provenance, PostgreSQL run/fence, ledger inspection and readiness
- today gates executor.apply(...) on the local winner returned by run insertion

apps/platform/src/sandbox/production-migration-runner.ts
- one runner identity per deployment
- today persists durable apply-started before starting provider apply
- rejects a later apply after that durable receipt exists

apps/platform/src/deployments/production-migrations-composition.ts
- composes the per-deployment runner and separate observer

apps/platform/tests/integration/production-migrations.integration.test.ts
- already proves lost successful acknowledgement, partial ledger fencing,
  duplicate delivery and later inspection convergence
- does not currently prove interruption after run insertion but before first runner apply admission
~~~

Current problem:

~~~text
PostgreSQL run existence currently serves both as:
1. durable exact migration provenance/fence; and
2. an implicit "only first invocation may attempt apply" gate.

Those are not the same fact. The runner already owns the stronger durable apply-admission fact.
~~~

## Locked decisions / invariants

~~~text
- Task 89 remains completed; do not rewrite its historical completion evidence
- exact checkpoint/DirectoryBackup source remains the only migration source
- exact persisted provider UUID remains authoritative
- existing checksum/manifest provenance and official D1 ledger rules remain unchanged
- existing SQLite-enforced beta migration compatibility policy remains unchanged
- production_migration_runs remains the PostgreSQL provenance + Project fence
- same deployment always resolves the same ProductionMigrationRunner identity
- durable runner receipt is the apply-admission/replay fence
- D1 ledger is still required to prove provider-side completion
- no provider SQL replay after durable apply admission
- no check-then-act receipt probe across separate service/runner calls
- partial/unknown ledger after admission remains blocked/reconciling
- provenance/identity drift fails before new provider work
- no new public API, public provider field or configuration knob
- no timeout increase
~~~

## Implementation decisions still open

~~~text
- exact narrow executor/runner result type for "admitted now" versus "already admitted; inspect"
- whether existing apply() becomes admission-safe or a small atomic admit-or-observe method is clearer
- exact internal error/result classification for a conflicting durable runner receipt
- exact runtime fixture mechanism used to prove receipt persistence across runner restart/eviction
~~~

Do not decide these by adding a generic execution abstraction. Use the smallest shape that keeps the admission decision atomic inside the existing runner.

## Scope

### Expected to change

~~~text
apps/platform/src/deployments/production-migrations.ts
apps/platform/src/sandbox/production-migration-runner.ts
apps/platform/src/deployments/production-migrations-composition.ts if the narrow port changes
apps/platform/tests/integration/production-migrations.integration.test.ts
apps/platform/tests/runtime/native/production-migrations.runtime.test.ts or the existing owning runtime lane
~~~

### May change if required

~~~text
apps/platform/src/deployments/migration-errors.ts
docs/architecture.md
docs/testing.md
~~~

### Do not change in this task

~~~text
packages/db production-migration schema unless current proof demonstrates it is actually necessary
migration file format/bounds/SQLite compatibility policy
pinned official cf version or runner migration mechanism
Task-90 binding capability
WfP candidate publication/activation
Task-250/Task-92 Workflow implementation
provider timeout/retry policy
completed Task-89 completion record
public REST/MCP contracts
~~~

## External research questions

Before coding answer only what affects the recovery boundary:

1. Does current Durable Object storage still provide the persistence/consistency needed for the runner receipt across eviction/restart?
2. For current/pinned RPC semantics, which failures leave runner admission outcome unknown rather than proving non-execution?
3. Can Task-92 Workflow retries re-enter a phase callback after interruption, requiring this domain method to be safely re-entrant?
4. Does any pinned Sandbox/container behavior alter the point at which provider apply must be considered admitted?

If the current runtime cannot establish the needed admission distinction safely, fail closed and record that limitation. Do not manufacture certainty from a transport error.

# Engineering proof obligations

Define these before implementation and preserve the existing Task-89 proofs.

### A. Interruption before runner admission

~~~text
production_migration_runs row commits
→ control-plane continuation is lost before first runner apply admission
→ retry revalidates exact provenance + ledger
→ exact same runner admits one apply
→ full ledger converges run to ready
~~~

### B. Concurrent/retried pre-admission callers

~~~text
same exact migration run is re-entered concurrently
→ same runner identity
→ only one durable first apply admission
→ provider apply executes at most once
~~~

### C. Lost response after durable apply admission

~~~text
runner persists matching admission receipt
→ apply may execute/complete
→ response is lost
→ retry does not issue another provider apply
→ full ledger may converge ready through inspection
~~~

### D. Partial/unknown provider effect

~~~text
matching durable admission receipt exists
+ ledger is partial or inspection remains insufficient
→ no SQL replay
→ run remains blocked/reconciling truthfully
~~~

### E. Provenance or identity drift before admission

~~~text
checkpoint/backup/provider/manifest/known-ledger mismatch
→ fail closed
→ runner/provider apply not admitted
~~~

### F. Runner restart/eviction

~~~text
matching durable apply receipt is written
→ runner instance restarts/evicts
→ next exact invocation still observes admission
→ no second provider apply
~~~

### G. Completion truth remains ledger-based

~~~text
absence/presence of runner receipt alone never marks migration ready
→ only complete official D1 ledger + exact checksum/provenance can do so
~~~

# Implementation playbook

## Milestone 1 — make apply admission atomic and explicit at the runner

Use the existing per-deployment durable runner receipt as the single apply-admission decision.

The service must be able to invoke the exact runner safely on re-entry without first performing a separate remote "did apply start?" check.

Required behavior:

~~~text
no matching receipt
→ atomically persist exact admission receipt
→ begin provider apply

matching receipt
→ do not begin provider apply again
→ return/throw a bounded internal outcome that tells the service to inspect

conflicting receipt
→ fail closed
~~~

Do not broaden the runner into a generic durable-operation service.

## Milestone 2 — safe service re-entry + recovery proof

Remove the assumption that only the PostgreSQL insert winner may ever reach the admission-safe runner.

Preserve all current pre-apply provenance/ledger checks, then allow an exact prior run to reach the atomic runner admission boundary when the ledger is incomplete.

Add deterministic failure injection for the exact gap:

~~~text
run claim committed
→ continuation lost before first runner call
→ retry
~~~

Also prove durable receipt replay protection across the actual runtime boundary and preserve existing lost-success/partial-ledger/concurrency tests.

# Cross-cutting implementation rules

~~~text
- no SQL replay after durable runner admission
- no service-side check-then-act receipt probing
- no new migration idempotency table/token
- no caller-generated idempotency key
- no provider call inside PostgreSQL transaction
- no provider/body/credential leakage
- no weakening official-ledger/checksum validation
- no arbitrary sleep
- no timeout increase
~~~

# Failure / recovery cases to implement

~~~text
control-plane loss after run insert, before runner RPC
two retries race to first runner admission
runner admission commits, RPC response lost
runner restarts after admission receipt
receipt exists + empty/partial ledger
receipt identity/manifest mismatch
ledger inspection unavailable after admission
provenance changes before a retry reaches admission
~~~

# Tests

Use the lowest-cost highest-fidelity boundary that proves each invariant.

Required:

~~~text
real PostgreSQL integration:
- persisted run + simulated continuation loss before executor call
- duplicate/concurrent re-entry
- provenance/ledger mismatch remains fail-closed

actual runner runtime/DO storage proof:
- receipt survives restart/eviction or equivalent real durable-runtime lifecycle
- duplicate admission cannot start provider apply twice

existing provider/D1 suite:
- preserve current Task-89 provider contract proof
- rerun real D1 only if implementation changes a provider assumption; do not invent a new cloud mutation merely to populate this task
~~~

A mock-only test of apply-started is not sufficient proof of durable replay protection.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration production-migrations
corepack pnpm --filter @vibeeasy/platform test:runtime:migrations
corepack pnpm check
corepack pnpm docs:check
git diff --check
~~~

If the repository's current focused selector differs, use the current owning test command rather than adding a duplicate script solely for this task.

# Documentation impact

If the current architecture/testing docs do not already make the distinction explicit, document:

~~~text
PostgreSQL migration run
= exact provenance + Project migration fence

runner durable apply receipt
= provider-apply admission/replay fence

official D1 migration ledger
= provider effect/completion evidence
~~~

Do not rewrite Task 89's completion record.

# Acceptance criteria

- [x] an exact run interrupted after PostgreSQL claim but before runner admission can safely resume;
- [x] concurrent/retried callers can cross first apply admission only once;
- [x] a durable matching runner receipt prevents all later provider apply replay;
- [x] partial/unknown ledger after admission remains blocked/reconciling;
- [x] provenance/provider/manifest mismatch prevents new admission;
- [x] runner admission receipt survives the relevant runtime restart/eviction boundary;
- [x] migration readiness still requires complete official ledger + exact provenance;
- [x] no new public contract/configuration/timeout is introduced;
- [x] focused and full deterministic gates pass.

# Stop condition

Stop when the Task-89 migration phase is safe to re-enter from Task-92 Workflow retry/restart using the same exact deployment/provider identities.

Do not implement Workflow orchestration, candidate publication, activation or generic deployment reconciliation.

# Non-goals

~~~text
- No manual migration-unblock UI/API
- No destructive migration support or rollback
- No replacement of pinned official cf migration tooling
- No generic saga/idempotency framework
- No Task-109 deployment reconciler work
- No Task-92 Workflow implementation
~~~

# Completion report

Report exactly:

~~~text
Implemented:
Engineering evidence:
- pre-apply recovery:
- durable admission/replay fence:
- provenance/ledger preservation:
Research:
Runtime proof:
Tests:
Failure/recovery evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~

## Completion evidence — 2026-10-05

Implemented:
- Exact prior runs can reach the existing deployment-named runner after fresh PostgreSQL provenance and official-ledger validation. An insert loser reloads the committed exact run even when its earlier observation saw no row; the unique non-ready Project fence remains unchanged.
- The existing `apply-started` receipt binds provider UUID and manifest digest. The runner's synchronous busy admission plus default storage input gates serialize its read/write decision; `storage.sync()` confirms disk durability before compute/provider work. Matching receipts return the bounded internal `already_admitted` outcome; mismatches fail closed. Neither outcome proves migration readiness.
- No schema, public contract, provider CLI, credential, configuration, timeout or Workflow change.

Engineering evidence:
- Pre-apply recovery: real PostgreSQL fixtures persist an applying run with no executor admission, then recover it; a dispatch rejection before admission also recovers from blocked state through the same atomic runner operation.
- Durable admission/replay fence: concurrent persisted retries and callers that both initially saw no run execute one provider apply. Lost responses and empty/partial ledgers never authorize another apply.
- Provenance/ledger preservation: checkpoint, backup, provider, manifest and foreign-ledger drift reject before admission. Existing checksum/order/source/account checks, cross-release fencing and ledger-based lost-success convergence remain green.

Research:
- Checked pinned Sandbox 1.0.0, Wrangler 4.147.0, Miniflare 5.20261001.0-alpha, Workers Vitest plugin 1.3.6, the September 21 compatibility date and the existing pending-I/O eviction protection flag. Provider tooling remains cf beta.12.
- Current [SQLite storage documentation](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/) and [storage input/output gate documentation](https://developers.cloudflare.com/durable-objects/api/legacy-kv-storage-api/) support strongly consistent receipt state and disk synchronization. No allowConcurrency/allowUnconfirmed opt-out is introduced.
- Checked [RPC lifecycle](https://developers.cloudflare.com/workers/runtime-apis/rpc/lifecycle/), [DO error handling](https://developers.cloudflare.com/durable-objects/best-practices/error-handling/), [DO release notes](https://developers.cloudflare.com/durable-objects/release-notes/) and [Workflow retry rules](https://developers.cloudflare.com/workflows/build/rules-of-workflows/). Callback re-entry requires domain idempotency; RPC rejection never proves non-execution. Admission precedes container startup, so supervision failure remains conservatively admitted.

Runtime proof:
- Actual workerd SQLite receipt storage, explicit runner eviction and production apply admission method prove one first admission, lost-response persistence, exact matching replay and conflicting provider/manifest rejection. Only compute/provider execution is substituted for these cases; this is not remote D1 effect proof.
- The existing offline native DirectoryBackup/exact-source/corrupt-integrity case remains intact. Receipt-owned Docker cleanup verified three owned creations and zero residue.

Tests:
- Focused PostgreSQL migration integration: 25/25 passed.
- Explicit native migration lane: 4/4 passed, zero unhandled errors and verified cleanup.
- Full deterministic repository gate, docs and diff checks: final results recorded below.
- Real D1 suite not rerun: no provider CLI, SQL, ledger-query or remote execution assumption changed; Task 89's real-provider evidence is preserved.

Failure/recovery evidence:
- Initial sandboxed Docker tests failed preflight on socket access. Authorized local execution passed; no infrastructure/data reset was performed.
- The first native run passed all four assertions but failed the suite due to two uncaught remote rejection reports from new RPC conflict assertions. Capturing those expected failures inside `runInDurableObject`, following the existing corrupt-source assertion pattern, preserved the actual production method and eviction checks and eliminated the unhandled reports. Cleanup succeeded on both runs. No timeout or retry policy changed.

Docs impact: updated `docs/architecture.md` and `docs/testing.md` to distinguish PostgreSQL provenance/Project fencing, runner admission and official-ledger completion. Queue and parent sequencing updated; completed Task 89 evidence unchanged.

Deviations from task: none; runtime admission proof substitutes the narrow provider/compute boundary while using actual durable runtime storage and eviction as required.

Follow-ups intentionally not done: Task 92 Workflow phases, publication, activation, generic reconciliation, operator UI and cloud deployment.

Final validation:
- `corepack pnpm check --summarize`: all 26 tasks passed; 1,333 deterministic tests, zero cache hits, 80.0 seconds.
- `corepack pnpm --filter @vibeeasy/platform test:integration production-migrations`: 25/25 passed.
- `corepack pnpm --filter @vibeeasy/platform test:runtime:migrations`: 4/4 passed, receipt-owned cleanup verified zero residue.
- `corepack pnpm docs:check` and `git diff --check`: passed after completion updates.
