# Task 488 — Bound autosave storage without deleting referenced source

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [487](487-source-flush-before-idle-retirement.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Reclaim expired source revisions and unreachable blobs while preserving every recoverable or in-use source tree.

## Why now / dependency

Execute after 487 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Required context

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), the locked decisions/research in [471](471-background-source-autosave-plan.md), the current owners below, and:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/resource-naming.md](../docs/resource-naming.md)

## Current implementation / starting map

- apps/platform/src/development-source/ledger.ts and r2-store.ts — introduced in 474–475
- apps/platform/src/sandbox/project-maintenance.ts — bounded existing maintenance owner
- packages/db/src/schema/source-revisions.ts — revision/attempt/reference state
- packages/config/src/policy.ts — product history/storage allocations
- apps/platform/src/projects/source-archive.ts and deployments/builder.ts — reader/reference admission

**Known-good pattern:** Reuse Project-scoped transactions, save attempt identity and existing maintenance alarm. Implement bounded mark/delete batches with explicit claims, not an always-on global GC service.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Read Restic read/write/delete ordering and R2 list/delete consistency in 471. Borrow reachability and exclusive deletion, not a packfile/chunk/index subsystem. Verify R2 delete batch bounds from current Workers API.
- **Configuration:** QuotaPolicy owns retained revision count/age and source storage allocation; RuntimeConfig owns batch size/scheduling. Correctness fencing is not a TTL knob.
- **Applicable rules → owner → observable proof:** Untrusted manifests must validate before reachability use; provider keys remain Project-scoped and server-generated. Preserve cleanup's secondary-error precedence.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- Always retain latest completed source, every checkpoint/deployment reference, and unsettled save/read/materialization references. Retained revision manifests protect every file blob they reference, including unchanged files shared across revisions.
- Default recent autosave retention is a code-owned bounded count/age policy chosen explicitly before coding; keep it separate from referenced checkpoints. No bucket lifecycle expiration on shared live blobs.
- GC cannot race a publication or reader admission through check-then-delete. Prefer cleanup only for a cold/inactive writer under a Project cleanup claim; enforce revision read pins/serialization and drain unsettled attempt ownership before deletion. A time-based grace period alone is not correctness.
- List only trusted Project prefixes with pagination and bounded work. Mark eligible rows first, delete immutable owned objects, then settle metadata; retries converge after unknown delete. Never delete another Project, credentials, current production artifacts or in-flight objects.
- Keep pending/orphan uploaded objects until attempts are settled and late writes cannot publish; reconcile late arrivals in a later sweep. Explicit Project reset uses the same ownership safeguards rather than whole-bucket deletion.

**Initial allocation decision:** retain the latest revision unconditionally plus at most 19 other recent unpinned autosave revisions, with a 24-hour maximum age for those other unpinned revisions. Checkpoint/deployment references and unsettled attempts/readers remain protected regardless of age/count. This is a modest starting product allocation in QuotaPolicy, not a hard deletion deadline or provider guarantee; report when protected references prevent reclamation.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- apps/platform/src/development-source/retention.ts (new narrow service)
- apps/platform/src/development-source/ledger.ts and r2-store.ts
- packages/db/src/schema/source-revisions.ts if reference/cleanup claim is not yet present
- apps/platform/src/sandbox/project-maintenance.ts / maintenance.ts bounded cleanup wiring
- packages/config/src/policy.ts

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Define reference and retention admission

**Deliverable and implementation:** List all source readers/writers and durable refs. Choose the minimal Project cleanup claim/reader pin model that atomically excludes unsafe deletion. Set a modest retained-history allocation with rationale in QuotaPolicy; record checkpoint/deployment refs as unconditional roots.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Delete bounded unreachable data

**Deliverable and implementation:** Compute manifest reachability within bounded pages/batches for one Project. Delete expired unreferenced manifests and unreferenced file blobs only after protected refs/attempts settle. Persist progress and actual deletion outcomes so interruptions do not imply success.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Prove cleanup races and cost bounds

**Deliverable and implementation:** Exercise concurrent save publication, download/build read, checkpoint pin, writer restart, paginated listing and response-lost delete. Verify retained-byte/R2-operation counters and no idle hot loop or bucket-wide scan.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| GC sees unsettled upload or reader | Defer deletion; preserve refs and return a bounded next action. |
| Deletion response lost | Inspect/retry the immutable deletion under the same claim; do not remove metadata early. |
| R2 listing/read fails midway | Retain durable progress/cause and stop the batch; absence from a partial page is never unreachability. |
| Writer starts during cleanup | Admission fencing prevents unsafe overlap; do not delete a newly reused blob based on stale reachability. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/source-retention.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:worker tests/runtime/source-retention.runtime.test.ts
```

Real PostgreSQL concurrent transactions prove admission/reference exclusion; Workers/R2 runtime proves pagination/delete/late-stream boundaries. Count operations for no-op and one changed file; no performance benchmark campaign.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/configuration.md](../docs/configuration.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/resource-naming.md](../docs/resource-naming.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (define reference and retention admission) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (delete bounded unreachable data) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (prove cleanup races and cost bounds) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

Storage growth is bounded under the retained-source policy and referenced files survive all races. Do not build a history UI, global dedupe or distributed storage service.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.


