# Task 477 — Schedule coalesced saves without cold wakes or retry storms

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [476](476-background-source-save-service.md)
**Open questions:** none

## Goal

Use the ProjectSandbox-owned alarm to drive durable, bounded source autosave alongside runtime and idle deadlines.

### Why now / dependency

Execute after 476 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. The request-budget requirements are planned implementation scope; this specification update does not execute or advance the task.

### Scope

#### Expected to change

- apps/platform/src/sandbox/project-sandbox.ts and directly extracted scheduler helpers
- apps/platform/src/sandbox/project-maintenance.ts (remove transferred scheduling only)
- apps/platform/src/sandbox/maintenance.ts
- packages/config/src/environments.ts and projections/tests

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

One durable scheduler drives save work and shares the alarm correctly with retirement; mutation callsites are 478 and retirement execution is 487.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [476](476-background-source-save-service.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)

### Current implementation / starting map

- apps/platform/src/sandbox/project-sandbox.ts — sole runtime owner after 496; existing alarm/work deadlines
- apps/platform/src/sandbox/project-maintenance.ts — old due/activity/alarm semantics to transfer, not the new autosave owner
- apps/platform/src/sandbox/maintenance.ts — binding-only WorkspaceMaintenance
- packages/config/src/environments.ts — RuntimeConfig maintenance timing
- Task 454's current implementation — required failure-dependent scheduling predecessor

**Known-good pattern:** Extend the container-owning ProjectSandbox and its existing atomic storage/alarm seam. Preserve 454's classified retry/capture behavior. Do not create another DO, queue or long-lived daemon.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Read current DO alarms/storage lifetime guarantees and Workers waitUntil limitation in 471. One alarm per object and at-least-once delivery are requirements; do not infer permanent timers or shutdown hooks.
- **Configuration:** RuntimeConfig owns debounce/max postponement/reconcile/backoff; reuse existing error policy and counters. No new env variable per knob.
- **Applicable rules → owner → observable proof:** Keep original causal diagnostic evidence and anti-storm classification from 454; no generic 'unexpected defect' event per retry.

### Locked decisions / invariants

- Inventory existing ProjectSandbox alarms/work holds before editing. Use one earliest-deadline function for current native work, autosave reconciliation and idle work; no independent setAlarm caller may overwrite an earlier deadline. Transfer retirement in 487 and delete old maintenance code/config when its last caller leaves. No dual autosave scheduling during intermediate implementation.

- Persist dirty coverage/attempt and due time. A single alarm chooses earliest save/reconciliation/retirement deadline; no competing setAlarm calls that overwrite earlier work.
- Initial defaults: 2-second debounce, 15-second maximum postponement while dirty, bounded 15-second reconciliation when active writers exist. These are targets, not guaranteed provider execution times.
- No active compute means no periodic scan, wake, ensure, app start or checkpoint retry loop. Schedule only real pending work; known cold loss remains visible.
- At-least-once alarm delivery reuses the same attempt; claimed/unknown work is reconciled before retry. Recoverable failures get bounded backoff; unsupported path/quota/terminal blockers stop automatic hot-loop retries until relevant change or explicit recovery.
- Separate user activity/idle timers from internal save activity. Autosave cannot keep the workspace alive forever or postpone retirement by touching last-user-activity.

### Resource pressure and honest save age

Use one bounded capture/upload attempt and coalesce dirty notifications; avoid a backlog proportional to edits or an unbounded scan/retry loop. Define disk/staging/log allocations and CPU/time budgets in the existing policy owners. Under resource or provider failure, retain last completed revision/time, pending coverage and classified cause; report growing save age. The normal maximum postponement is not a guaranteed recovery window during outages or continuous instability. Prove a previous completed edit can save during a later long command, and CPU/output/disk pressure yields either progress or an explicit bounded blocker without permanently locking reads/repair.

### Request-bounded scheduling and explicit policy

Implement the save timing/retry rows in the [planned request-budget policy](../docs/configuration.md#planned-workspace-request-budgets); retain the existing defaults and 454's failure classification. Coalesce dirty/activity updates within the owning ProjectSandbox operation; a timer callback must not round-trip through the old maintenance DO. Maintain one earliest-due alarm for real save/reconciliation/retirement/native-work deadlines. A warm but clean workspace without active writers does not justify scanning. When all work settles, remove application scheduling; retain required finite native-work/SDK deadlines and identify their distinct owner. Unchanged retry/blocked state and duplicate delivery cannot reset failure budgets, create another save attempt or multiply self-scheduled alarms. Count logical scheduling and actual deliveries separately, including platform retries; do not suppress the original failure merely to avoid a retry. Use controlled time and default/non-default config; [529](529-workspace-request-budget-acceptance.md) owns combined request proof.

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [ ] AC1: One durable earliest-due scheduler coalesces real pending saves and bounded retries without cold wakes, competing alarms or internal activity postponing human-idle retirement. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (drive the one save service) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (prove recovery and cost bounds) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

- [ ] AC8: Coalesced dirty work, bounded transient retries and terminal/cold settlement follow typed policy; no redundant maintenance RPC or recurring clean/cold scan remains.

| Request-budget scenario / AC8 | Required result | Proof boundary |
| --- | --- | --- |
| Burst edits, clean warm state, active writer, repeated transient failure, duplicate alarm and cold settlement | Coalesced dirty work, bounded transient retries and terminal/cold settlement follow typed policy; no redundant maintenance RPC or recurring clean/cold scan remains. | 477 real DO alarm fixture plus pure due-policy tests; 529 integrates and 504 observes hosted |

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Alarm delivered twice or after DO restart | Inspect persisted attempt and converge; no duplicate revisions/deployments. |
| Continuous edits | Maximum postponement wins over trailing debounce; old upload cannot starve the next save. |
| Terminal save failure or absent compute | Stop hot retry/scan loop, retain blocked/pending evidence; no implicit cold start. |
| Save and idle due together | One earliest-due dispatcher executes the correct source-before-retirement ordering. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Separate scheduler state and earliest-due calculation

**Deliverable and implementation:** Replace checkpoint-only counters with source dirty/captured/published coverage plus pending save reference. Preserve idle state and one alarm; record deadlines in storage transaction. Add pure due calculation tests and real DO scheduling tests.

### Milestone 2 — Drive the one save service

**Deliverable and implementation:** Call 476 from the ProjectSandbox-owned private alarm dispatcher, arm reconciliation before ambiguous remote work, settle by exact attempt, and coalesce later activity. Do not treat runtime status observation failure as cold/success. Cold observation does not authorize destruction.

### Milestone 3 — Prove recovery and cost bounds

**Deliverable and implementation:** Duplicate alarm, DO eviction, missed wake, long downstream outage, terminal blocker and no-op scan retain last save and avoid churn. Distinguish application retry state from alarmInfo.retryCount. Expose useful scheduled/attempt/last-success evidence through the existing diagnostic seam.

## Removal and documentation

### Documentation impact

Update [configuration.md](../docs/configuration.md#planned-workspace-request-budgets) with the implemented field names, defaults, units, validation and consumers for this task. The section is a planned contract until its owners implement it.

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/configuration.md](../docs/configuration.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/debugging.md](../docs/debugging.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:worker tests/runtime/workspace-autosave-scheduling.runtime.test.ts
corepack pnpm --filter @vibeeasy/config test
```

Use workerd DO alarms and controlled time/provider fault ports, not sleeps. Record logical alarm count for a bounded failure sequence; no new benchmark campaign.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`477-durable-source-autosave-scheduling`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.

