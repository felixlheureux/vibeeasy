# Task 478 — Connect real source mutations and commands to background saves

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [477](477-durable-source-autosave-scheduling.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Cover every file-writing path without blocking normal edits on remote uploads.

## Why now / dependency

Execute after 477 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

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

- apps/platform/src/ide/service.ts — HeadlessIdeService.admitted currently marks all preparation activity mutable
- apps/platform/src/ide/admitted-operations.ts — write/edit/exec/checkpoint/semantic operations
- apps/platform/src/sandbox/project-sandbox.ts — writeSource, runCommand, startRole, fetch and native effects
- apps/platform/src/sandbox/operations.ts and native-admission.ts — admission and observation boundaries

**Known-good pattern:** Keep exact-edit optimistic matching, source path containment, native command supervision and no-replay semantics. Split source dirtiness from general Project activity instead of removing activity tracking.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Recheck native execution/observation lanes, SDK stream lifetime and Node background watcher caveats. File-watch events are hints; do not add another daemon just to avoid reading current mutation owners.
- **Configuration:** Reuse operation bounds and 477 scheduling. No longer test/exec timeout as a persistence fix.
- **Applicable rules → owner → observable proof:** REST/MCP remain adapters over one service; local success and remote durability are different schema semantics surfaced by 485.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- Hook 494–499's durable execution identities at launch, observed completion, timeout and cancellation. A lost client response does not lose the save trigger. Pure source reads remain source-only under 497; never reinstall dependencies to mark source dirty.

- Persist pending intent before possible mutation, then notify observed completion/change. Failure to schedule after a completed mutation must not falsely report 'write never happened' or invite replay.
- Cover whole-file write, exact edit, shell writes/deletes/renames/generation, package lock changes, uploads and source-producing background/semantic processes. Periodic reconciliation covers writes not visible to the tool hook. Include initial template hydration, imports, restores followed by user changes, failed package installs and source-generating install hooks. A newly bootstrapped Project must acquire its first complete saved revision without requiring a manual checkpoint; restoring an already saved revision is not a new edit by itself.
- A successful edit means local edit applied; saved status separately reports remote coverage. Upload never blocks edit/exec response and autosave never stops local application processes or creates a release.
- A long foreground exec cannot prevent saving previously completed edits. Use 473's narrow read/capture lane while source mutation admission stays with exec; no admission stealing or broad process freeze.
- An exec timeout, nonzero exit or unknown outcome may have changed files. Schedule/retain observation and save useful bytes when possible without rerunning the command or interpreting process absence as non-execution.

**Sequential handoff:** this child proves published remote bytes during the held-open command. Full automatic recovery after physical destruction is implemented in 481 and accepted in 490; do not make 478 depend on an unimplemented hydrator or claim an old checkpoint restore proves the new path.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- apps/platform/src/ide/service.ts and admitted-operations.ts
- apps/platform/src/sandbox/project-sandbox.ts / operations.ts
- apps/platform/src/sandbox/source-capture.ts and ProjectSandbox-owned autosave wiring

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Create the mutation coverage inventory

**Deliverable and implementation:** List every current public/native writing route and its before/after hook plus fallback scan. Distinguish pure read/status from preparation that runs package tools, and runtime database activity from source changes. Update callsites through the authoritative service/runtime, not transport-specific hooks.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Wire nonblocking dirtiness and capture

**Deliverable and implementation:** Publish cheap durable scheduling metadata around uncertain effects. Coalesce completions and background activity. Make read-only capture admission generation-bound and independent of foreground command duration while retaining confinement, bounds and exact-edit semantics.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Prove the user incident shape

**Deliverable and implementation:** Complete a source edit, then hold a later test/build command open and observe that revision published before command completion. Verify those prior bytes through the R2 reader after the command is interrupted; full workspace recovery belongs to 481/490. Add generated new asset, deletion, rename, partial-failure command and a background writer case.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Tool write succeeds but post-hook fails | Report local mutation outcome accurately, preserve earlier pending intent and a separate autosave error; never retry the write blindly. |
| Command fails after modifying source | Changes remain candidates for autosave; failure is not a rollback. |
| Status/read/local application activity with no source change | No needless blob upload/new revision; internal activity does not extend user-idle forever. |
| Constant source writer races capture | Save only valid captures, keep pending/busy status; no false atomic multi-file claim or starvation hidden as saved. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/source-autosave.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/ide-admission.integration.test.ts tests/integration/ide-edit.integration.test.ts
```

Native long-command and actual source mutation tests are mandatory. Record the exact final command and assertion owner; a scheduler mock is not proof that capture can progress while native exec owns its mutation admission.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/testing.md](../docs/testing.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (create the mutation coverage inventory) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (wire nonblocking dirtiness and capture) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (prove the user incident shape) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

All current source-writing paths are accounted for with long-command/nonblocking proof; do not restore hosted preview or redesign arbitrary command execution.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.

