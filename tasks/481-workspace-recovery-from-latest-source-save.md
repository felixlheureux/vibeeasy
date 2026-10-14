# Task 481 — Recover working files from the latest completed source save

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [480](480-disposable-development-database-recovery.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Make a fresh development container recover the latest completed autosave without overwriting uncertain live work.

## Why now / dependency

Execute after 480 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Required context

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), the locked decisions/research in [471](471-background-source-autosave-plan.md), the current owners below, and:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/agent-interface.md](../docs/agent-interface.md)
- [docs/project-vocabulary.md](../docs/project-vocabulary.md)

## Current implementation / starting map

- apps/platform/src/ide/workspace-source.ts — currentCheckpoint and template resolution
- apps/platform/src/ide/development-checkpoints.ts — currentForHydration / resolveForRestore
- apps/platform/src/sandbox/workspace.ts — ensure/source hydration/prepared markers
- apps/platform/src/sandbox/project-sandbox.ts — restoreSource and physical generation
- apps/platform/src/sandbox/source-continuity.ts — uncovered-work and bootstrap evidence

**Known-good pattern:** Reuse existing absent-root admission, pinned filesystem paths and Project generation probes. Reuse 472 manifest validation, 474 object reads and 475 exact revision selection.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Read R2 strong consistency and immutable read ordering from 471; verify installed SDK physical-generation semantics from current adapter/types. Do not infer source absence from process lists or DO eviction.
- **Configuration:** Reuse capture/source quotas and existing bounded preparation clocks. Do not increase ensure deadlines to conceal deadlocks; record any genuinely distinct restore bound in RuntimeConfig.
- **Applicable rules → owner → observable proof:** Generation/ownership checks are correctness invariants. Public status remains a later contracts concern; provider object keys and credentials never enter tool results.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- This task supplies verified source materialization; [501](501-source-preserving-workspace-recovery.md), next in the queue, reconciles command/lifecycle failure and intentional replacement. Preserve 497's source-only preparation and 498's independent observations. Hydration must not require dependencies, dev/semantic roles or local DB success.

- Only authoritative absence/replacement of the physical source generation authorizes fresh restore. Failed observations or a cold-looking status do not permit destructive overwrite.
- Select the latest completed autosave from PostgreSQL, hold its reader/reference ownership through materialization, verify every object/hash/size/mode, then publish the prepared marker. A corrupt/missing saved object never triggers fallback to template or an old checkpoint.
- Reconcile an unsettled uploaded save before writer-epoch handoff when possible; fence old attempts before accepting a replacement writer. Work known to be newer but not durable is reported as possibly lost, not silently declared saved.
- A pending-loss fact must not permanently prevent opening verified recoverable source on a genuinely fresh generation. Preserve incident evidence and the latest durable revision; use template bootstrap only when no saved source has ever existed.
- Restore excludes dependencies and local Git history. Initialize a local baseline without hooks/filters and without inventing durable history; package install and dev DB migration failures remain separate from source restore.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- apps/platform/src/ide/workspace-source.ts and runtime.ts
- apps/platform/src/sandbox/workspace.ts, project-sandbox.ts and source-continuity.ts
- apps/platform/src/development-source/restore.ts (new narrow verified materializer, reusable by 482)
- apps/platform/src/development-source/ledger.ts — writer handoff/reconciliation

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Select and fence the recovery target

**Deliverable and implementation:** Replace checkpoint-pair selection with latest-source ledger selection, pending-attempt reconciliation and writer handoff. Distinguish never-saved bootstrap, known saved revision, pending loss and corrupt durable source explicitly.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Materialize a verified tree

**Deliverable and implementation:** Build a bounded manifest materializer using the native safe file path owner. Restore into an owned absent staging/root, verify complete contents and final revision identity before admission. Incomplete restore remains marked incomplete and cannot be a success on retry.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Prove interrupted and concurrent recovery

**Deliverable and implementation:** Test live unknown state does not overwrite, fresh generation restores the exact autosave, interrupted restore retries safely, late old publication is fenced, and dependency/DB failures do not erase source evidence.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Live generation/source continuity observation fails | Return actionable inspect-first evidence; do not delete, rehydrate or use template. |
| Fresh generation plus known unsaved changes lost | Recover the latest complete save and retain an explicit pending-loss warning. |
| Manifest/blob absent or corrupt | Keep recovery incomplete with revision/object category and cause; never downgrade to older source. |
| Response lost after prepared marker commits | Inspect marker/revision/generation and resume the same restore, not a new destructive operation. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/sandbox-hydration.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/checkpoint-continuity.runtime.test.ts tests/runtime/native/source-recovery.runtime.test.ts
```

Use real native bytes for overwrite prevention, checksum failure, rename/delete/empty/binary/executable fidelity and interrupted restore. In 490 destroy compute after a confirmed autosave without making a checkpoint.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/project-vocabulary.md](../docs/project-vocabulary.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (select and fence the recovery target) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (materialize a verified tree) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (prove interrupted and concurrent recovery) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

Fresh source recovery and non-overwrite behavior are proven; do not change release input or 505's hosted-preview removal.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.

