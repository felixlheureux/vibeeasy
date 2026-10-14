# Task 483 — Make checkpoint flush and pin a saved source revision

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [482](482-deployment-build-from-saved-source-revision.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Turn checkpoint into a durable source barrier followed by the existing unique deployment intent.

## Why now / dependency

Execute after 482 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Required context

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), the locked decisions/research in [471](471-background-source-autosave-plan.md), the current owners below, and:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/agent-interface.md](../docs/agent-interface.md)

## Current implementation / starting map

- apps/platform/src/ide/development-checkpoint-service.ts — current quiesce/backup/snapshot orchestration
- apps/platform/src/ide/development-checkpoints.ts — stage/finalize and deployment declaration
- apps/platform/src/deployments/intent.ts — unique checkpoint intent and post-commit handoff
- apps/platform/src/sandbox/workspace.ts — prepareLocalCheckpoint and local application shutdown
- apps/platform/src/ide/automatic-checkpoint.ts — old maintenance caller (retired by 487)

**Known-good pattern:** Reuse existing authorized Project admission, checkpoint/deployment identity and post-commit Workflow delivery reconciliation. No new caller-generated retry token or separate publishing queue.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Use PostgreSQL atomic transaction/constraint semantics and existing Workflow handoff protocol. R2 upload completion alone cannot commit the checkpoint.
- **Configuration:** Reuse checkpoint operation/deadline owner; classify bounded source capture versus upload clocks. No arbitrary longer MCP timeout or infinite polling.
- **Applicable rules → owner → observable proof:** Maintain canonical public checkpoint schema until 485 updates producers/consumers together. Source-save failures preserve detailed original causes from 450–470.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- Checkpoint selects a bounded target under source mutation admission, waits for that revision's publication, and atomically records its immutable reference plus deployment intent. Subsequent edits remain pending and cannot change the pinned release.
- Never hold runtime mutation admission or a SQL transaction over remote uploads. Existing foreground mutation may need to settle before target capture; continuing changes yield an explicit busy/capture failure, not an old revision presented as current.
- No dev/semantic role shutdown, container snapshot, Git commit or development SQL export is required merely to pin source. An unchanged source revision is reused without another blob upload.
- Cold workspace may pin latest saved source without waking only when no newer pending/unknown work needs reconciliation. A save failure cannot trigger deployment of a stale fallback or alter current production.
- Lost pin/commit/handoff response is reconciled through the same durable intent. Success means source pin committed; deployment status/handoff remains separately truthful.

**Atomic consumer handoff:** activate 482's revision-based builder at the same canonical composition boundary that starts creating revision-pinned checkpoints; include the checkpoint source-reference schema/constraints and current producer updates. Delete the now-unused old selector, rather than carrying a fallback to a DirectoryBackup checkpoint. Existing development data may be reset at 489; no old-row converter is required.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- apps/platform/src/ide/development-checkpoint-service.ts and development-checkpoints.ts
- apps/platform/src/development-source/save-service.ts — bounded flush/target capture
- apps/platform/src/deployments/intent.ts — revision pin input only
- apps/platform/src/sandbox/workspace.ts and ide/runtime.ts — remove quiescing checkpoint path

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Add the source flush boundary

**Deliverable and implementation:** Implement one flush operation on the autosave service that captures/selects a target and awaits publication within existing bounded operation ownership. Reuse in-flight matching work, allow later mutations after capture, and surface pending/unknown outcomes with operation/request correlation.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Replace heavy checkpoint orchestration

**Deliverable and implementation:** Remove source archive/Git and development SQL steps from the canonical service. Pin sourceRevisionId plus 479 applicability and unique deployment intent in one short transaction; preserve authorized retry and Workflow handoff semantics.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Prove races and stale-source rejection

**Deliverable and implementation:** Exercise checkpoint concurrent with later edits, duplicate/lost responses, upload/publish failure, no-op checkpoint, cold known-safe pin and cold unknown-pending rejection. Verify a running local application remains running across capture/upload.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Save fails before publication | No successful checkpoint/deployment intent for incomplete source; expose actual save phase and retain older saved data. |
| SQL pin commit outcome unknown | Inspect the same checkpoint/intent before retrying; do not create duplicate deployment. |
| Workflow delivery fails after committed pin | Report committed checkpoint with pending delivery using existing reconciliation; do not falsely say source was not saved. |
| Foreground mutation remains unresolved | Return inspect-first/busy evidence; do not cancel it or release its mutation ownership to force checkpoint. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/git-checkpoint.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:unit src/sandbox/checkpoint-quiescence.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/source-checkpoint.integration.test.ts
```

Rename obsolete Git/quiescence test owners only with an assertion mapping; preserve unique intent and unknown-result cases. Provider independence of R1 build and local application continuity is accepted in 490.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (add the source flush boundary) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (replace heavy checkpoint orchestration) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (prove races and stale-source rejection) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

Checkpoint is flush/pin/declare and no longer performs heavy backup orchestration. Public save status and automatic retirement are later tasks.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.

