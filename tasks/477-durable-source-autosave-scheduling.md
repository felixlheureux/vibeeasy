# Task 477 — Schedule coalesced saves without cold wakes or retry storms

**Priority:** P0 source durability. **Status:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [476](476-background-source-save-service.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

## Task-size gate — before implementation

This child owns one outcome below, with at most three milestones and one failure model. Aim for one reviewable diff and approximately 30–90 minutes of focused human-equivalent work. The listed core owners are a starting map, not permission to expand scope. Re-run the size gate against current code: if more than roughly 8–10 core files, independent outcomes or a separately shippable prerequisite are required, split a new numbered child and update the parent/queue before coding. Do not hide new behavior in final cleanup or leave a broken gate for a later task.

## Goal

Use the ProjectSandbox-owned alarm to drive durable, bounded source autosave alongside runtime and idle deadlines.

## Why now / dependency

Execute after 476 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Required context

Read [AGENTS.md](../AGENTS.md), [task-authoring.md](../docs/task-authoring.md), [TEMPLATE.md](TEMPLATE.md), the locked decisions/research in [471](471-background-source-autosave-plan.md), the current owners below, and:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)

## Current implementation / starting map

- apps/platform/src/sandbox/project-sandbox.ts — sole runtime owner after 496; existing alarm/work deadlines
- apps/platform/src/sandbox/project-maintenance.ts — old due/activity/alarm semantics to transfer, not the new autosave owner
- apps/platform/src/sandbox/maintenance.ts — binding-only WorkspaceMaintenance
- packages/config/src/environments.ts — RuntimeConfig maintenance timing
- Task 454's current implementation — required failure-dependent scheduling predecessor

**Known-good pattern:** Extend the container-owning ProjectSandbox and its existing atomic storage/alarm seam. Preserve 454's classified retry/capture behavior. Do not create another DO, queue or long-lived daemon.

## Engineering-quality gate and proof obligations

- **Authoritative path:** trace the starting owners through their actual callers, persistence and effect boundary. Use the existing path; do not create a transport-local alternate behavior.
- **State/race/retry:** identify the exact atomic claim/publication or read admission, durable attempt/reference, concurrent writer/reader and ambiguous response. The invariants and failure table below are mandatory cases, not optional suggestions.
- **Trust:** authorized Project identity and platform configuration are control data. Container file inventories, file bytes, config and returned streams are untrusted. Validate at the consuming boundary; keep provider keys/credentials internal, safe correlation public and actual causes in the existing diagnostics.
- **External guarantees:** Read current DO alarms/storage lifetime guarantees and Workers waitUntil limitation in 471. One alarm per object and at-least-once delivery are requirements; do not infer permanent timers or shutdown hooks.
- **Configuration:** RuntimeConfig owns debounce/max postponement/reconcile/backoff; reuse existing error policy and counters. No new env variable per knob.
- **Applicable rules → owner → observable proof:** Keep original causal diagnostic evidence and anti-storm classification from 454; no generic 'unexpected defect' event per retry.
- **Timeout rule:** a failing clock requires the unchanged focused reproduction, phase/elapsed time, actual awaited invariant, normal-scheduling comparison, pinned version and cause classification from docs/testing.md. Unknown cause is not permission to increase a timeout. No sleeps or blind replay to get a green test.

## Locked decisions / invariants

- Inventory existing ProjectSandbox alarms/work holds before editing. Use one earliest-deadline function for current native work, autosave reconciliation and idle work; no independent setAlarm caller may overwrite an earlier deadline. Transfer retirement in 487 and delete old maintenance code/config when its last caller leaves. No dual autosave scheduling during intermediate implementation.

- Persist dirty coverage/attempt and due time. A single alarm chooses earliest save/reconciliation/retirement deadline; no competing setAlarm calls that overwrite earlier work.
- Initial defaults: 2-second debounce, 15-second maximum postponement while dirty, bounded 15-second reconciliation when active writers exist. These are targets, not guaranteed provider execution times.
- No active compute means no periodic scan, wake, ensure, preview start or checkpoint retry loop. Schedule only real pending work; known cold loss remains visible.
- At-least-once alarm delivery reuses the same attempt; claimed/unknown work is reconciled before retry. Recoverable failures get bounded backoff; unsupported path/quota/terminal blockers stop automatic hot-loop retries until relevant change or explicit recovery.
- Separate user activity/idle timers from internal save activity. Autosave cannot keep the workspace alive forever or postpone retirement by touching last-user-activity.

## Implementation decisions still open

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Scope

### Expected to change

- apps/platform/src/sandbox/project-sandbox.ts and directly extracted scheduler helpers
- apps/platform/src/sandbox/project-maintenance.ts (remove transferred scheduling only)
- apps/platform/src/sandbox/maintenance.ts
- packages/config/src/environments.ts and projections/tests

### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, human-only active-workspace preview rules, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

## Implementation playbook

### Milestone 1 — Separate scheduler state and earliest-due calculation

**Deliverable and implementation:** Replace checkpoint-only counters with source dirty/captured/published coverage plus pending save reference. Preserve idle state and one alarm; record deadlines in storage transaction. Add pure due calculation tests and real DO scheduling tests.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the smallest meaningful owner-level regression for this changed boundary and its rejection case; confirm canonical ownership before wiring effects.

### Milestone 2 — Drive the one save service

**Deliverable and implementation:** Call 476 from the ProjectSandbox-owned private alarm dispatcher, arm reconciliation before ambiguous remote work, settle by exact attempt, and coalesce later activity. Do not treat runtime status observation failure as cold/success. Cold observation does not authorize destruction.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** exercise the actual changed effect/read path plus one race or unknown outcome from the failure table; do not use mock-only results as provider proof.

### Milestone 3 — Prove recovery and cost bounds

**Deliverable and implementation:** Duplicate alarm, DO eviction, missed wake, long downstream outage, terminal blocker and no-op scan retain last save and avoid churn. Distinguish application retry state from alarmInfo.retryCount. Expose useful scheduled/attempt/last-success evidence through the existing diagnostic seam.

**Touch points:** use the corresponding owners in Expected to change; record actual functions/exports in the completion evidence. **Validate before continuing:** run the complete focused case set below and reconcile each retained/superseded assertion against the parent ledger.

## Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Alarm delivered twice or after DO restart | Inspect persisted attempt and converge; no duplicate revisions/deployments. |
| Continuous edits | Maximum postponement wins over trailing debounce; old upload cannot starve the next save. |
| Terminal save failure or absent compute | Stop hot retry/scan loop, retain blocked/pending evidence; no implicit cold start. |
| Save and idle due together | One earliest-due dispatcher executes the correct source-before-retirement ordering. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:worker tests/runtime/workspace-autosave-scheduling.runtime.test.ts
corepack pnpm --filter @vibeeasy/config test
```

Use workerd DO alarms and controlled time/provider fault ports, not sleeps. Record logical alarm count for a bounded failure sequence; no new benchmark campaign.

Run focused proof during implementation, then affected typechecks/architecture/docs checks. Follow the required complete deterministic gate for the final candidate, not after every edit. Real native/PG/Worker tiers require their documented Docker/database/runtime prerequisites. CI triggers must be inspected; a local result or manual workflow_dispatch is not automatic CI proof. Task 490 owns the fresh integrated hosted run.

## Documentation impact

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/configuration.md](../docs/configuration.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/debugging.md](../docs/debugging.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

## Acceptance criteria

- [ ] Milestone 1's concrete deliverable (separate scheduler state and earliest-due calculation) is implemented through the canonical owners and proven.
- [ ] Milestone 2's concrete deliverable (drive the one save service) is implemented through the canonical owners and proven.
- [ ] Milestone 3's concrete deliverable (prove recovery and cost bounds) is implemented through the canonical owners and proven.
- [ ] Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

## Stop condition / non-goals

One durable scheduler drives save work and shares the alarm correctly with retirement; mutation callsites are 478 and retirement execution is 487.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Completion report

Record: **Implemented; Engineering evidence** (actual path, atomic/race/trust invariants, config/rule ownership and rejected shortcuts); **Research** (official/pinned source and concrete consequence); **Tests** (exact command/candidate/result); **Failure/recovery evidence** (duplicate, race, lost response and cleanup cases actually exercised); **Provider/cloud/AX** (real result or explicitly unrun); **Docs impact; Deviations; Follow-ups; Debug residues** (removed, intentionally retained with reason, or unresolved with safe next action). Update the parent case ledger and queue without falsifying test results; remove obsolete feature documentation and repair links as required by 471.
