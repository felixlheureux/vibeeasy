# Task 476 — Run one background source save through capture and publication

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [475](475-source-revision-publication-ledger.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Coordinate a save attempt without holding a mutation lease across R2 transfer.

## Why now / dependency

Execute after 475 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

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

- apps/platform/src/ide/development-checkpoint-service.ts — old orchestrator to replace, not call from autosave
- apps/platform/src/sandbox/maintenance.ts — admitted DB scope/private background entrypoint pattern
- apps/platform/src/ide/project-operation.ts and sandbox/project-sandbox.ts — 496's runtime operation/admission boundary
- Tasks 473–475 capture/store/ledger ports

**Known-good pattern:** Reuse scoped DB capabilities, native-origin/terminal correlation and authoritative Project ownership. One save service serves alarms and checkpoint flush; no separate fast/slow save implementation.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Recheck the installed native/RPC cancellation and stream ownership rules; do not assume request completion cancels or completes native upload. Background ownership uses 477, not a bare waitUntil promise.
- **Configuration:** Reuse source quotas, transfer limit and operation deadlines; no timeout increase to hide blocked capture/upload.
- **Applicable rules → owner → observable proof:** Original failure propagates to existing diagnostics; public-safe projection is 485. REST/MCP/UI never compose this sequence independently.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- Claim → capture → upload changed blobs → manifest → fenced publish; only published is saved. Empty/no-change captures do not create needless new revisions.
- Native staging, transfer and publication have independent observed outcomes; exact attempt identity survives lost responses. Reuse same immutable capture when valid, never replay arbitrary user commands.
- New edits during upload remain pending. Publication covers only captured generation, not whatever dirty counter exists when upload finishes.
- The transfer is independent of the initiating HTTP request and foreground mutation lease. Background reads do not hydrate cold compute or stop local application processes.
- Cleanup is attributed and secondary. A cleanup or diagnostic sink failure cannot erase a completed save or replace its initiating failure. Save failure remains inspectable without a working container.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- apps/platform/src/development-source/save-service.ts (new canonical application service)
- apps/platform/src/sandbox/source-save-composition.ts (new narrow composition)
- apps/platform/src/sandbox/maintenance.ts — private save operation

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Compose one attempt

**Deliverable and implementation:** Add narrow capture/store/ledger dependencies and an explicit result union for saved/no-change/pending/failed/unknown. Authorize through trusted internal Project identity and active lifecycle. Make one inspect/reconcile path usable after eviction.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Separate capture from transfer

**Deliverable and implementation:** Open the captured streams using generation-bound capabilities after source admission releases. Keep backpressure and bounds; do not keep request-scoped DB connections across scheduling waits. Persist enough receipt identity to inspect R2/SQL after response loss without a generic saga framework.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Preserve actual failure evidence

**Deliverable and implementation:** Map phases capture/upload/manifest/publication/cleanup through existing errors. Distinguish no local capture, remote upload completed and business publication completed. Emit one terminal failure plus native origin as appropriate, with operation/Project/revision correlation and redacted useful cause.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Process/container lost after earlier revision saved | Keep earlier source available; reconcile any uploaded manifest; expose unsaved coverage rather than restart/overwrite. |
| New edit during transfer | Finish old immutable save, leave dirty and schedule next; never advertise full latest coverage. |
| R2 succeeded then SQL failed | Inspect same attempt and publish once if still eligible; no orphan mistaken for canonical source. |
| Cleanup fails after publication | Saved status stays true with separate cleanup evidence; no duplicate save to compensate. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:unit src/development-source/save-service.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/source-save-service.integration.test.ts
```

Use narrow owned runtime/store fault ports with real ledger integration. Assert a concurrent edit can complete while the upload is held, and both causal error and save state survive failures.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (compose one attempt) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (separate capture from transfer) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (preserve actual failure evidence) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

One attempt and its reconciliation work through the service; do not add periodic schedules or optional DB capture.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.

