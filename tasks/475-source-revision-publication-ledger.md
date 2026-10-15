# Task 475 — Publish saved revisions with one fenced PostgreSQL transaction

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [474](474-r2-source-revision-store.md)
**Open questions:** none

## Goal

Make the latest saved source an atomic Project-owned reference that stale writers and lost responses cannot corrupt.

### Why now / dependency

Execute after 474 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope

#### Expected to change

- packages/db/src/schema/source-revisions.ts (new) and projects.ts/index.ts
- apps/platform/src/development-source/ledger.ts (new)
- packages/db/migrations/ — generated schema changes for clean development initialization

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

Claim/publication/inspection and ownership fences are proven; leave scheduling, checkpoint release intent and cleanup to their owners.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [474](474-r2-source-revision-store.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)

### Current implementation / starting map

- packages/db/src/schema/projects.ts, development-source-backups.ts, development-checkpoints.ts — current pointer/ownership constraints
- apps/platform/src/ide/development-checkpoints.ts — Project row lock and inspect-after-unknown patterns
- apps/platform/src/development-source-backups/service.ts — artifact ownership
- apps/platform/src/sandbox/project-sandbox.ts — 496's runtime-owned admission and physical-generation fence

**Known-good pattern:** Reuse real Project row locks, composite ownership FKs, unique operation identity and scoped DB lifetime. No DB transaction remains open over native or R2 work.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Revalidate pinned Drizzle transaction/error semantics and PostgreSQL row-lock/constraint behavior. Record generated migration/schema alignment on a fresh dev database; old-row conversion is out of scope.
- **Configuration:** Epoch/sequence/fencing and digest format are correctness invariants; no retry-timeout tuning or environment switches.
- **Applicable rules → owner → observable proof:** Keep internal UUID/provider identity out of public DTOs. Publish only through the application ledger; status readers are observation-only.

### Locked decisions / invariants

- PostgreSQL is the only current saved-source pointer. R2 contents are immutable; DO dirty/scheduling state is not alternate business truth.
- Persist one attempt identity, writer epoch/generation, sequence, captured coverage and status before side effects. Publication checks active Project, current writer epoch, complete manifest identity and monotonic sequence under the Project lock.
- Ready revision plus current-pointer update commits atomically; checkpoint/deployment references cannot point across Projects or to incomplete revisions.
- Same-attempt retries inspect the durable row and return its actual state; a timed-out DB commit is not assumed rolled back. A late older save cannot regress the pointer or clear newer dirty coverage.
- Reconcile a prior generation's complete uploaded attempt before deciding what to restore/assigning a successor writer epoch. Missing staging after physical loss is explicit pending-work loss, not permission to claim it saved.

**Reference ownership prerequisite:** include minimal exact-revision pin/release admission in the ledger for hydration, build and download readers as well as permanent checkpoint references. These readers need safe ownership before 488 implements deletion. Do not make lease expiration by itself prove a remote reader or upload settled.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [ ] AC1: One PostgreSQL transaction publishes the ready revision and Project head; stale writers cannot regress it, and a lost commit response converges by inspecting the same durable attempt. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (implement claim, publish and inspect) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (prove actual sql races) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| SQL commit outcome unknown | Freshly inspect attempt/revision/head; return known saved identity or explicit unknown, never create another save/checkpoint to hide uncertainty. |
| Old generation or superseded attempt | May retain orphan/historical evidence, but cannot move current head. |
| R2 upload incomplete | No ready revision/head update; retain previous completed revision. |
| Archive/replacement races publication | Project lock and epoch/status checks decide eligibility; no timestamp-only guard. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Add the smallest ledger schema

**Deliverable and implementation:** Use Project-scoped attempt/revision identities and constraints; store the manifest digest/key descriptor and counts rather than every file's contents in SQL. Add latestSavedSourceRevisionId and writer epoch only where the authority needs them. Generate normal schema SQL; no old-data translator/backfill or legacy reader.

### Milestone 2 — Implement claim, publish and inspect

**Deliverable and implementation:** Claim short-lived logical save ownership; publish exact immutable manifest under fenced row lock. Distinguish published, superseded, unfinished and blocked outcomes. Define a guarded generation handoff that cannot promote obsolete captured files after a new writer starts.

### Milestone 3 — Prove actual SQL races

**Deliverable and implementation:** Real PostgreSQL cases: duplicate claim/publication, response lost after commit, concurrent newer publication, old-generation callback, cross-Project FK, revoked membership and stale/unauthorized publication. Verify no provider callback executes inside a transaction.

## Removal and documentation

### Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/code-architecture.md](../docs/code-architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/source-revisions.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/migrations.integration.test.ts
```

Use Testcontainers PostgreSQL, including constraints and actual concurrent transactions. Do not mock Drizzle and call it publication proof.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`475-source-revision-publication-ledger`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.

