# Task 454 — Bound Maintenance Retries Without Losing Pending Work

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 453; consumes 451–452 cause preservation. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Stop maintenance from repeatedly executing non-progressing checkpoint work while preserving its durable pending intent. One durable alarm scheduling state machine across ProjectMaintenance, its checkpoint result boundary and existing policy. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** ProjectMaintenance durable state/alarm → AutomaticDevelopmentCheckpointService through WORKSPACE_MAINTENANCE → checkpoint service. Reuse current pending intent/dirty-coverage transactions, not a second job system.

**State, trust and configuration:** Pending checkpoint intent and uncovered generation remain durable. A scheduled alarm is not proof of successful work. Duplicate delivery/DO eviction and activity racing with completion must preserve one admitted intent. Scheduling limits belong in the existing maintenance RuntimeConfig/QuotaPolicy owner after docs/configuration.md classification; no per-environment magic values.

**Applicable rule → owner → proof:** Durable retry correctness → `sandbox/project-maintenance.ts` state and `packages/config/src/policy.ts` maintenance policy → real workerd alarms retain pending work, bounded scheduling and truthful blocked/reconciling evidence after restart. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Stop maintenance from repeatedly executing non-progressing checkpoint work while preserving its durable pending intent. The current 30-second catch/reschedule can repeat a permanent source fence indefinitely; richer Sentry messages alone do not fix that behavior. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`configuration.md`](../docs/configuration.md), [`beta-defect-runbook.md`](../docs/beta-defect-runbook.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/sandbox/project-maintenance.ts` — MaintenanceState/PendingCheckpoint, activity handlers and alarm.
- `packages/config/src/policy.ts` — current maintenance alarmRetryDelayMs and its typed owner.
- `apps/platform/src/ide/automatic-checkpoint.ts` — AutomaticDevelopmentCheckpointService and checkpoint/defer/retire outcomes.
- `apps/platform/tests/runtime/project-maintenance.runtime.test.ts` — actual alarm and durable-state proof.

**Confirmed gap at the planning baseline:** Initial project/config/storage work occurs before the capture try. Catch retains pending work but schedules every failure after a fixed delay; there is no persisted attempt/blocker policy distinguishing busy, transient, permanent or unknown outcomes. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- A blocked state retains intent, dirty coverage, first/last failure references and the reason/action required to resume. Never clear pending work just to stop events.
- Classify using owned internal outcome/state, not provider message regex or public retry strings. Unknown external effect must reconcile exact evidence before any new mutation.
- Transient recovery remains automatic with bounded backoff and a finite escalation budget; terminal/source-preservation blockers stop checkpoint execution pending validated resolution. Ordinary busy deferral is not a defect.
- Persist attempt accounting across eviction and duplicate alarms; new activity alone must not clear a source-continuity fence or create a fresh retry budget for the same unresolved intent.
- No manual operation is automatically replayed, no workspace destroyed, no source restored over extant work, no migration of pending state that drops evidence.

**Expected to change:** project-maintenance.ts and the existing maintenance policy owner. **May change:** the narrow automatic-checkpoint result classification or operator-readable diagnostic projection needed by the same state machine. **Do not change:** new queue/service/dashboard control, checkpoint capture redesign, blanket event suppression, timeout increase or customer Project repair. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Cloudflare Alarms docs distinguish bounded retries of a thrown alarm from explicit rescheduling; delivery is at least once and only one alarm is scheduled per DO. Check current storage transaction/alarm atomicity and alarmInfo semantics against the pinned runtime. Record how a failed state write/setAlarm falls back to provider retry without replaying unknown checkpoint work. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Define durable failure and scheduling transitions

1. Write the transition table before code: success, busy/deferred, known transient pre-effect failure, source/lifecycle blocker, unknown effect needing exact observation, and scheduling/storage failure. For each record pending intent, attempt/count, next action/alarm and capture policy.
2. Add the smallest durable state extension with backward-compatible reading of existing pending intents. Retain first/last bounded diagnostic references, last phase and next eligible action; do not store unbounded exception graphs in DO state.
3. Use the existing canonical maintenance policy for backoff/cap/budget. Set concrete conservative values with reasoning; timeout tuning is not the remedy. Exhausted/unclassified failures escalate to an observable blocked state, not endless fast retry.
4. Name the existing validated state-change/operator path that can safely resume each blocker. If no safe resume exists, document the exact read-only inspection and explicit operator action required; do not add a guessed public reset button.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Apply transitions to the entire alarm lifecycle

1. Move accountable failure capture over initialization/storage/config work as far as available context allows; minimal pre-context fallback retains the original and cannot mask it.
2. Update scheduling transactionally with intent/coverage guards. A secondary scheduling failure must preserve the primary and still surface to Cloudflare; logging success does not mark work complete.
3. Exercise duplicates, eviction, activity/completion races, old-state migration and failed scheduling in real workerd. Prove blocked alarms do not rerun checkpoint work and a genuinely resolved blocker can progress safely.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 454-A | Same source fence on repeated alarm delivery | First failure remains visible, durable blocked state retains dirty intent, no further checkpoint execution until verified resolution. |
| 454-B | Known transient failure then recovery | Persisted bounded backoff/budget, one intent, eventual normal checkpoint; no fixed hot loop. |
| 454-C | Effect outcome unknown; observation also fails | Exact read-only reconciliation or blocked state; no repeated mutation/retirement. |
| 454-D | DO eviction/duplicate alarm/old state shape | Attempt and blocker policy survive; no budget reset or pending-work loss. |
| 454-E | New activity races with save completion/retirement | Newer dirty coverage remains; no stale completion or new activity clears unresolved fence. |
| 454-F | Initial storage/config or reschedule transaction fails | Original plus secondary cause captured as available; Cloudflare failure remains observable; no false success. |
| 454-G | Valid resolved blocker, normal busy deferral and archived/missing Project | Safe resume is demonstrated; busy is quiet; lifecycle terminal state does not repeatedly checkpoint or discard unexplained pending source. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.runtime.config.ts tests/runtime/project-maintenance.runtime.test.ts
corepack pnpm --filter @vibeeasy/config test
```

Use the existing workerd alarm harness and controllable clock, not real 30-second sleeps. Tests must count checkpoint invocations and inspect persisted state, not merely assert fewer logs. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 observes an actual owned synthetic alarm entering blocked/backoff state, retrieves its cause/state/action and verifies no further checkpoint execution over the scheduled observation window; no customer intent is altered. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

Update `docs/architecture.md`, `docs/configuration.md` and `docs/beta-defect-runbook.md` with the implemented transition/resume contract, policy owner and operator lookup. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] A documented durable transition policy distinguishes busy, transient, blocked and unknown effects; concrete policy values have one owner.
- [ ] Permanent/unclassified exhausted work cannot hot-loop; pending intent and uncovered source remain intact.
- [ ] Duplicate delivery, eviction, old-state migration and activity races cannot bypass the policy.
- [ ] Unknown effects reconcile before retry; only validated resolution resumes blocked checkpoint execution.
- [ ] Failures before the previous try and secondary scheduling failures preserve causes without false delivery/success claims.
- [ ] Runtime tests prove actual scheduling/work counts and safe resume, not just event reduction.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

