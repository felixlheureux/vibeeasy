# Task 487 — Protect pending source at retirement and archive boundaries

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [486](486-dashboard-source-save-visibility.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Require a settled source-save boundary before VibeEasy intentionally discards or closes writable development compute.

## Why now / dependency

Execute after 486 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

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

- apps/platform/src/sandbox/project-sandbox.ts — 477's current autosave/runtime/idle dispatcher
- apps/platform/src/sandbox/project-maintenance.ts — last old retirement caller to remove
- apps/platform/src/sandbox/maintenance.ts — private maintenance entrypoint
- apps/platform/src/ide/idle-retirement.ts and automatic-checkpoint.ts — lease and heavy save-before-retire
- apps/platform/src/projects/service.ts — archive/reopen durable admission
- apps/platform/src/sandbox/project-sandbox.ts — retire/destroy/generation lifecycle

**Known-good pattern:** Reuse the existing Project mutation/activity epoch and Task 454 anti-storm classifier. Use 483 flush semantics without creating a release/deployment intent.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Re-read Cloudflare one-alarm/at-least-once behavior and container termination guarantees in current installed SDK. Shutdown callbacks cannot be the sole save mechanism.
- **Configuration:** Reuse 477 source scheduling and 454 retry/terminal policy. Idle timeout remains human/runtime activity policy; no new unbounded keepalive or retry-count literal.
- **Applicable rules → owner → observable proof:** Project archive is business state; runtime effects stay behind narrow capabilities. Preserve diagnostics and scoped ownership through cancellation, cleanup and lost responses.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- Complete retirement transfer into 477's ProjectSandbox dispatcher. Remove the old ProjectMaintenance implementation, callers, exports, active binding/config and generated types now; 503/492 own the remaining provider retirement inventory and execution. No forwarding class or invalid export/binding combination between tasks.

- Idle retirement flushes source-only work, then rechecks activity/writer generation before destroying compute. New work racing the flush prevents retirement; no dev DB export or automatic release is performed.
- A pending/unknown save prevents voluntary destructive retirement; retain the last good save and original failure. Terminal blocked state stops hot retries and remains visible; transient retries use bounded backoff. Provider-caused termination remains possible and is reported honestly.
- Autosave itself does not reset the human-idle clock or keep a cold container alive. Retired/cold Projects have no periodic source scan loop; save/retry/retirement share earliest-due alarm ownership.
- Archive cannot first revoke the active-writer publication predicate then strand pending source. Quiesce new source admission with existing Project coordination, settle/flush admitted work, then atomically commit archive; on unknown outcomes inspect the same intent. Reopen does not wake compute or silently clear save failure evidence.
- Audit explicit stop/destroy/reset routes and cancellation/process cleanup. Only deliberate deletion/reset with scoped authorization may discard pending source; generic error recovery or lease expiry may not.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- apps/platform/src/ide/idle-retirement.ts and automatic-checkpoint.ts retirement
- apps/platform/src/sandbox/project-sandbox.ts and its scheduler; retired project-maintenance.ts/maintenance.ts
- apps/platform/src/projects/service.ts or narrow archive composition
- apps/platform/src/sandbox/project-sandbox.ts lifecycle boundary

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Replace maintenance checkpoint with source flush

**Deliverable and implementation:** Remove automatic-checkpoint/deployment coupling at idle. Capture target and release broad admission for network work, then re-admit and verify unchanged activity/generation before retirement. Keep save work from marking human activity.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Close archive and lifecycle races

**Deliverable and implementation:** Read current archive/reopen and every retire/destroy caller. Ensure archive settles existing saves before becoming inactive, retaining intent/ownership during unknown response. Do not add a user-visible stop/delete feature that does not already exist.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Prove no loss and no retry storm at lifecycle boundaries

**Deliverable and implementation:** Hold upload while new edit arrives, archive while a save is pending, fault save transiently/terminally and replay retirement delivery. Assert no unwanted destroy, stale writer promotion, cold wake or automatic deployment.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Upload fails at idle deadline | Do not voluntarily destroy unsaved work; persist blocker/backoff and useful diagnostics. |
| New edit arrives after flush before destroy | Activity/generation guard rejects retirement and leaves the new work pending. |
| Archive response/commit unknown | Inspect durable archive/flush intent before another effect; preserve existing admission ownership. |
| Provider kills compute despite pending flush | Recover latest saved revision with explicit possible unsaved loss; do not claim graceful retirement. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:worker tests/runtime/workspace-autosave-scheduling.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/project-development-state.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/project-sandbox.runtime.test.ts
```

Use controlled barriers/observable receipts, not fixed sleeps. Prove zero checkpoint/deployment creation during autosave/retirement and no repeated terminal-error alarm storm.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/configuration.md](../docs/configuration.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (replace maintenance checkpoint with source flush) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (close archive and lifecycle races) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (prove no loss and no retry storm at lifecycle boundaries) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

All existing intentional compute lifecycle paths honor source settlement. Do not create a generic shutdown orchestration framework.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.

