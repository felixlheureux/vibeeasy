# Task 475 — Publish saved revisions with one fenced PostgreSQL transaction

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [474](474-r2-source-revision-store.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Make the latest saved source an atomic Project-owned reference that stale writers and lost responses cannot corrupt.

## Why now / dependency

Execute after 474 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Required context

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), the locked decisions/research in [471](471-background-source-autosave-plan.md), the current owners below, and:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)

## Current implementation / starting map

- packages/db/src/schema/projects.ts, development-source-backups.ts, development-checkpoints.ts — current pointer/ownership constraints
- apps/platform/src/ide/development-checkpoints.ts — Project row lock and inspect-after-unknown patterns
- apps/platform/src/development-source-backups/service.ts — artifact ownership
- apps/platform/src/sandbox/project-sandbox.ts — 496's runtime-owned admission and physical-generation fence

**Known-good pattern:** Reuse real Project row locks, composite ownership FKs, unique operation identity and scoped DB lifetime. No DB transaction remains open over native or R2 work.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Revalidate pinned Drizzle transaction/error semantics and PostgreSQL row-lock/constraint behavior. Record generated migration/schema alignment on a fresh dev database; old-row conversion is out of scope.
- **Configuration:** Epoch/sequence/fencing and digest format are correctness invariants; no retry-timeout tuning or environment switches.
- **Applicable rules → owner → observable proof:** Keep internal UUID/provider identity out of public DTOs. Publish only through the application ledger; status readers are observation-only.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- PostgreSQL is the only current saved-source pointer. R2 contents are immutable; DO dirty/scheduling state is not alternate business truth.
- Persist one attempt identity, writer epoch/generation, sequence, captured coverage and status before side effects. Publication checks active Project, current writer epoch, complete manifest identity and monotonic sequence under the Project lock.
- Ready revision plus current-pointer update commits atomically; checkpoint/deployment references cannot point across Projects or to incomplete revisions.
- Same-attempt retries inspect the durable row and return its actual state; a timed-out DB commit is not assumed rolled back. A late older save cannot regress the pointer or clear newer dirty coverage.
- Reconcile a prior generation's complete uploaded attempt before deciding what to restore/assigning a successor writer epoch. Missing staging after physical loss is explicit pending-work loss, not permission to claim it saved.

**Reference ownership prerequisite:** include minimal exact-revision pin/release admission in the ledger for hydration, build and download readers as well as permanent checkpoint references. These readers need safe ownership before 488 implements deletion. Do not make lease expiration by itself prove a remote reader or upload settled.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- packages/db/src/schema/source-revisions.ts (new) and projects.ts/index.ts
- apps/platform/src/development-source/ledger.ts (new)
- packages/db/migrations/ — generated schema changes for clean development initialization

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Add the smallest ledger schema

**Deliverable and implementation:** Use Project-scoped attempt/revision identities and constraints; store the manifest digest/key descriptor and counts rather than every file's contents in SQL. Add latestSavedSourceRevisionId and writer epoch only where the authority needs them. Generate normal schema SQL; no old-data translator/backfill or legacy reader.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Implement claim, publish and inspect

**Deliverable and implementation:** Claim short-lived logical save ownership; publish exact immutable manifest under fenced row lock. Distinguish published, superseded, unfinished and blocked outcomes. Define a guarded generation handoff that cannot promote obsolete captured files after a new writer starts.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Prove actual SQL races

**Deliverable and implementation:** Real PostgreSQL cases: duplicate claim/publication, response lost after commit, concurrent newer publication, old-generation callback, cross-Project FK and archived Project. Verify no provider callback executes inside a transaction.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| SQL commit outcome unknown | Freshly inspect attempt/revision/head; return known saved identity or explicit unknown, never create another save/checkpoint to hide uncertainty. |
| Old generation or superseded attempt | May retain orphan/historical evidence, but cannot move current head. |
| R2 upload incomplete | No ready revision/head update; retain previous completed revision. |
| Archive/replacement races publication | Project lock and epoch/status checks decide eligibility; no timestamp-only guard. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/source-revisions.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/migrations.integration.test.ts
```

Use Testcontainers PostgreSQL, including constraints and actual concurrent transactions. Do not mock Drizzle and call it publication proof.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/code-architecture.md](../docs/code-architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (add the smallest ledger schema) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (implement claim, publish and inspect) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (prove actual sql races) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

Claim/publication/inspection and ownership fences are proven; leave scheduling, checkpoint release intent and cleanup to their owners.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.

