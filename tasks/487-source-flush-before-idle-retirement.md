# Task 487 — Protect pending source at idle retirement and compute replacement

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [486](486-dashboard-source-save-visibility.md)
**Open questions:** none

## Goal

Require a settled source-save boundary before VibeEasy intentionally discards or closes writable development compute.

### Why now / dependency

Execute after 486 within parent 471's queue, after 470 and before local-performance Task 324. The research baseline is main `81c8699067ec080c54dd80a96a5bf990e3aff4f0`. Re-read predecessor implementation and fresh main; preserve unrelated completed/in-flight repository work and the diagnostic improvements from 450–470. Tasks describe planned changes, not proof of deployed behavior. No legacy migration, compatibility mode or production rollout is required.

## Scope

Follow the exact queue position and named prerequisites. The request-budget requirements are planned implementation scope; this specification update does not execute or advance the task.

### Scope

#### Expected to change

- apps/platform/src/ide/idle-retirement.ts and automatic-checkpoint.ts retirement
- apps/platform/src/sandbox/project-sandbox.ts and its scheduler; retired project-maintenance.ts/maintenance.ts
- apps/platform/src/sandbox/project-sandbox.ts lifecycle boundary

#### May change if required

Adjacent exports, typed composition, focused tests and the documentation listed below, solely to deliver this outcome. Paths marked new are proposed files to create, not claims that they exist in the audited baseline.

#### Do not change

Unrelated product features, unrelated task acceptance, another agent's in-flight work, production data, auth/account ownership, complete hosted-preview removal under 505, or MCP browser retirement. Do not add legacy readers/dual writes. Delete obsolete code only after its last caller changes.

### Stop condition / non-goals

All existing intentional compute lifecycle paths honor source settlement. Do not create a generic shutdown orchestration framework.

Do not start a broad experimental benchmark, migrate old data, reset non-VibeEasy or production resources, deploy production or expand to another child. A required missing prerequisite becomes a concrete follow-up in the queue, not a silent waiver.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Priority context:** P0 source durability. **Recorded admission:** Planned; executable only at its queue position.
**Parent:** [471](471-background-source-autosave-plan.md). **Predecessor:** [486](486-dashboard-source-save-visibility.md). **Final hosted acceptance:** [490](490-source-autosave-hosted-acceptance.md).

### Required context

Read [493](493-agent-workspace-reliability-plan.md) and completed runtime children 494–500. Their single ProjectSandbox owner and resumable command identities replace the audited lease/effect authority; do not reintroduce it while implementing source saves.

Read parent [471](471-background-source-autosave-plan.md)’s locked decisions/research, the current owners and these relevant docs:

- [docs/code-architecture.md](../docs/code-architecture.md)
- [docs/testing.md](../docs/testing.md)
- [docs/debugging.md](../docs/debugging.md)
- [docs/configuration.md](../docs/configuration.md)
- [docs/architecture.md](../docs/architecture.md)
- [docs/agent-interface.md](../docs/agent-interface.md)

### Current implementation / starting map

- apps/platform/src/sandbox/project-sandbox.ts — 477's current autosave/runtime/idle dispatcher
- apps/platform/src/sandbox/project-maintenance.ts — last old retirement caller to remove
- apps/platform/src/sandbox/maintenance.ts — private maintenance entrypoint
- apps/platform/src/ide/idle-retirement.ts and automatic-checkpoint.ts — lease and heavy save-before-retire
- apps/platform/src/sandbox/project-sandbox.ts — retire/destroy/generation lifecycle

**Known-good pattern:** Reuse the existing Project mutation/activity epoch and Task 454 anti-storm classifier. Use 483 flush semantics without creating a release/deployment intent.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Applicable engineering owners and proof

- **External guarantees:** Re-read Cloudflare one-alarm/at-least-once behavior and container termination guarantees in current installed SDK. Shutdown callbacks cannot be the sole save mechanism.
- **Configuration:** Reuse 477 source scheduling and 454 retry/terminal policy. Idle timeout remains human/runtime activity policy; no new unbounded keepalive or retry-count literal.
- **Applicable rules → owner → observable proof:** Project archival is removed by 515/516; runtime effects stay behind narrow capabilities. Preserve diagnostics and scoped ownership through cancellation, cleanup and lost responses.

### Locked decisions / invariants

- Complete retirement transfer into 477's ProjectSandbox dispatcher. Remove the old ProjectMaintenance implementation, callers, exports, active binding/config and generated types now; 503/492 own the remaining provider retirement inventory and execution. No forwarding class or invalid export/binding combination between tasks.

- Idle retirement flushes source-only work, then rechecks activity/writer generation before destroying compute. New work racing the flush prevents retirement; no dev DB export or automatic release is performed.
- A pending/unknown save prevents voluntary destructive retirement; retain the last good save and original failure. Terminal blocked state stops hot retries and remains visible; transient retries use bounded backoff. Provider-caused termination remains possible and is reported honestly.
- Autosave itself does not reset the human-idle clock or keep a cold container alive. Retired/cold Projects have no periodic source scan loop; save/retry/retirement share earliest-due alarm ownership.
- There is no Project archive/reopen boundary after 515/516. Cover idle retirement and existing explicit compute replacement only; no replacement stop/delete feature or hidden soft deletion.
- Audit explicit stop/destroy/reset routes and cancellation/process cleanup. Only deliberate deletion/reset with scoped authorization may discard pending source; generic error recovery or lease expiry may not.

### Retirement scheduling without endless busy retries

Apply the [planned request-budget policy](../docs/configuration.md#planned-workspace-request-budgets) without raising existing retirement/retry defaults. Fold activity recording into the runtime-owned operation and remove the standalone markMutableActivity callback/service hop when its final caller transfers. A busy retirement waits on the existing execution/save transition or its finite owning deadline; do not self-reschedule every 30 seconds indefinitely while nothing can progress. If ownership/settlement is unavailable, retain an explicit blocker and bounded classified reconciliation; never interpret a request budget as permission to destroy unsaved compute. On exact cold/retired settlement with no pending work, disarm application alarms. Internal status/save traffic does not extend human idle. Preserve 527's primary plus receipt-inspection causes. Supply finite-busy, terminal failure and cold-zero evidence to [529](529-workspace-request-budget-acceptance.md).

### Implementation choices delegated to the agent

Choose small helper names/file splits and repository-consistent test placement. Revalidate supported pinned APIs. These choices may not change the parent architecture, source semantics, failure rules or scope. No distributed filesystem, Git service, generic job framework or provider migration.

## Behavior and acceptance

- [ ] AC1: Voluntary retirement/replacement flushes pending source, rechecks activity and generation, and refuses destructive retirement on unresolved saving; autosave never creates a release or keeps cold compute awake. Every locked decision and named milestone remains required.
- [ ] AC2: Milestone 2's concrete deliverable (close activity and lifecycle races) is implemented through the canonical owners and proven.
- [ ] AC3: Milestone 3's concrete deliverable (prove no loss and no retry storm at lifecycle boundaries) is implemented through the canonical owners and proven.
- [ ] AC4: Every locked invariant and failure-table row has a named assertion/observation, actual result and candidate in the parent acceptance ledger; no unknown/unrun result is called success.
- [ ] AC5: Configuration/trust ownership, original error fidelity and all unaffected behavior are preserved; removed assertions have explicit replacement or authorized supersession evidence.
- [ ] AC6: Required focused/final checks and documentation are current, with exact commands, remaining external limitations and owned cleanup reported.

- [ ] AC8: Retirement has no periodic no-progress busy loop or separate maintenance RPC; cold settled Projects stop scheduling while pending/unknown source remains protected.

| Request-budget scenario / AC8 | Required result | Proof boundary |
| --- | --- | --- |
| Hold a writer through the idle deadline, then settle; repeat with failed save and unknown retirement receipt | Retirement has no periodic no-progress busy loop or separate maintenance RPC; cold settled Projects stop scheduling while pending/unknown source remains protected. | 487 real DO/native lifecycle fixtures, 527 cause assertions; 529 integrates |

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery model

| Condition | Required behavior |
| --- | --- |
| Upload fails at idle deadline | Do not voluntarily destroy unsaved work; persist blocker/backoff and useful diagnostics. |
| New edit arrives after flush before destroy | Activity/generation guard rejects retirement and leaves the new work pending. |
| Destroy response unknown or owner restarted | Inspect exact generation/retirement intent; never assume destruction or reset surviving source. |
| Retirement call fails and receipt inspection also fails | Preserve both causes through the replacement caller boundary, carrying [527](527-retirement-reconciliation-cause-preservation.md)'s regression forward. A confirmed receipt returns its exact outcome; absent/unavailable evidence never authorizes replay or destruction. |
| Provider kills compute despite pending flush | Recover latest saved revision with explicit possible unsaved loss; do not claim graceful retirement. |

Preserve original cause, phase and request/operation correlation; cleanup or telemetry failure must not replace the primary failure. Latest completed source stays usable unless its own integrity verification fails. An observation error is not absence, rollback or proof of non-execution.

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Replace maintenance checkpoint with source flush

**Deliverable and implementation:** Remove automatic-checkpoint/deployment coupling at idle. Capture target and release broad admission for network work, then re-admit and verify unchanged activity/generation before retirement. Keep save work from marking human activity.

### Milestone 2 — Close activity and lifecycle races

**Deliverable and implementation:** Read every retire/destroy/replacement caller. Preserve admitted source and exact generation/activity ownership through unknown responses and owner restart. Reuse 501 recovery rather than adding a second lifecycle owner; do not add a user-visible stop/delete feature.

### Milestone 3 — Prove no loss and no retry storm at lifecycle boundaries

**Deliverable and implementation:** Hold upload while new edit arrives, request compute replacement while a save is pending, fault save transiently/terminally and replay retirement delivery. Assert no unwanted destroy, stale writer promotion, cold wake or automatic deployment.

## Removal and documentation

### Documentation impact

Update [configuration.md](../docs/configuration.md#planned-workspace-request-budgets) with the implemented field names, defaults, units, validation and consumers for this task. The section is a planned contract until its owners implement it.

- [docs/architecture.md](../docs/architecture.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/configuration.md](../docs/configuration.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.
- [docs/agent-interface.md](../docs/agent-interface.md) — reconcile the exact behavior/owner changed in this task in the same implementation change; do not advertise later children as implemented.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root, use the package's actual runner. New test paths below are intended owners to create under that runner; inspect discovery/config before adding them. If a test is renamed, move its assertions and record the exact final selector rather than claiming the old command passed.

```bash
corepack pnpm --filter @vibeeasy/platform test:worker tests/runtime/workspace-autosave-scheduling.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/project-development-state.integration.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/project-sandbox.runtime.test.ts
```

Use controlled barriers/observable receipts, not fixed sleeps. Prove zero checkpoint/deployment creation during autosave/retirement and no repeated terminal-error alarm storm.

Real native/PG/Worker tiers require documented prerequisites. Inspect actual CI triggers; local/manual results do not prove automatic CI. Task 490 owns fresh integrated hosted acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`487-source-flush-before-idle-retirement`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 471’s case ledger with candidate-matched AC evidence, exact external limitations and cleanup; do not claim pending children as implemented.
