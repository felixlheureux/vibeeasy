# Task 454 — Bound Maintenance Retries Without Losing Pending Work

**Status:** Complete locally — 2026-10-14. Hosted acceptance remains with 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 453; consumes 451–452 cause preservation. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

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

- [x] A documented durable transition policy distinguishes busy, transient, blocked and unknown effects; concrete policy values have one owner.
- [x] Permanent/unclassified exhausted work cannot hot-loop; pending intent and uncovered source remain intact.
- [x] Duplicate delivery, eviction, old-state migration and activity races cannot bypass the policy.
- [x] Unknown effects reconcile before retry; only validated resolution resumes blocked checkpoint execution.
- [x] Failures before the previous try and secondary scheduling failures preserve causes without false delivery/success claims.
- [x] Runtime tests prove actual scheduling/work counts and safe resume, not just event reduction.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Pre-implementation record — 2026-10-14

Sizing: one scheduling state machine, existing maintenance/checkpoint boundary and
policy; two coupled milestones. No provider capture redesign or new job system.
Authoritative path: ProjectMaintenance → WORKSPACE_MAINTENANCE →
AutomaticDevelopmentCheckpointService → DevelopmentCheckpointService. Reuse
transactional epochs/intent guards and native origin/caller diagnostic capture.
PostgreSQL remains source/checkpoint truth; maintenance state owns scheduling only.
Activity and verified-completion callbacks race with the alarm RPC; all updates
retain exact intent and captured epoch. No customer output classifies a retry.

| Transition | Pending/coverage | Attempt accounting | Alarm/action | Capture |
| --- | --- | --- | --- | --- |
| Verified success | Cover captured epoch only; retain newer dirtiness | Finish this intent | Existing idle/retirement deadline | None |
| Settled busy/deferred | Retain intent and coverage | Does not spend transient budget | Existing idle/busy delay | Quiet |
| Proven pre-checkpoint failure | Retain exact intent | Persist failure count | Exponential 30s base, 5min cap; block at 5 failures | Original cause and first/last IDs |
| Source/lifecycle failure | Retain intent and all dirty evidence | Persist failure | Block; no alarm | Original cause/code/phase |
| Unclassified/unknown effect, lost RPC or crash | Retain intent and dirty evidence | In-flight marker persists before RPC | Block for exact read-only operator inspection; never replay | Original cause or missing-response evidence |
| Storage/config/scheduling failure | Transaction rolls back; no success claim | No new mutation without durable admission | Throw for Cloudflare retry; in-flight marker prevents replay | Primary plus secondary scheduling cause |
| Legacy pending without attempt evidence | Preserve complete legacy intent | Do not assume non-execution | Block for inspection | Migration reason |

Policy owner: RuntimeConfig.maintenance in packages/config/src/policy.ts. Five
transient failures bound an outage burst; 30/60/120/240 second retries allow brief
pre-effect outages to heal. The 5-minute cap bounds future policy changes without
changing operation deadlines. No timeout change is justified or planned.
Blocked work has no generic safe automatic reset: operator must inspect the exact
intent in PostgreSQL, source artifacts, coordinator and native receipts. New
activity or an unarchived Project cannot settle an old effect. If authorized
provider tooling cannot validate and atomically repair that exact intent, leave it
blocked. No public reset or guessed repair capability is introduced. Settled busy
and known pre-effect backoff resume automatically through the existing path.

Research (checked before code): Cloudflare official
[alarms](https://developers.cloudflare.com/durable-objects/api/alarms/),
[SQLite storage transactions](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#transaction),
and [release notes](https://developers.cloudflare.com/durable-objects/release-notes/).
Documented: one alarm, at-least-once delivery, six thrown-handler retries;
alarmInfo counts provider delivery retries, not application attempts. State and
alarm operations commit/abort in the storage transaction. deleteAlarm does not
cancel running work or guarantee suppression of provider retries. Therefore every
delivery checks persisted policy, not alarmInfo or alarm absence. A failed
admission transaction cannot invoke checkpoint; a failed completion transaction
leaves in-flight evidence, so the next delivery blocks rather than replaying.
Pinned: @cloudflare/vitest-plugin 1.3.6, Wrangler 4.147.0, Miniflare
5.20261001.0-alpha, compatibility date 2026-09-21; lockfile workerd versions include
1.20260921.1/1.20260930.2/1.20261001.1. No relevant release-note exception overrides
the documented transaction/alarm contract. Local workerd proof is an observation,
not hosted provider acceptance (470).

Docs impact: architecture.md + configuration.md + beta-defect-runbook.md.

### Focused evidence and final-gate preflight

First runtime attempt could not start: sandbox denied loopback listen and Wrangler
log-file access (zero tests, not passed). Same command with approved local-runtime
permissions discovered the suite. Initial fixtures exposed two test-only mistakes:
forbidden causes on lifecycle errors and a storage-method spy instead of the
transaction alarm method. Corrected the injection, retained actual production
transaction execution; no test deadline or assertion was weakened. The resulting
33 workerd cases passed; affected real-PostgreSQL checkpoint suite passed 73 cases.
Config suite passed 39 cases. An added configuration-initialization case and
Project correlation now await the clean final focused rerun.

Final gate question: does this scheduling/result change preserve all deterministic
repository behavior, generated runtime types and architectural contracts? New
evidence: focused workerd rollback/blocking/retry proof and actual PostgreSQL
checkpoint success/failure proof passed; docs describe the implemented policy.
Cheaper focused tests cannot establish unaffected adapter/type/config consumers.
Target: current local checkout, complete `corepack pnpm check`, no deployment or
real-cloud mutation. Cost: normal deterministic repository graph with local
containers/workerd/builds; existing fixture teardown owns all resources. Temporary
captured test logs are outside the checkout and will be removed after recording
bounded evidence. Full-gate failures return to their focused owner.

### Case ledger — local implementation candidate

Candidate: base `f96b6d6881be5552384eca8fdafad02c3b662dad` plus this Task454
working-tree change; no deployment. Runtime command **R** is
`corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.runtime.config.ts tests/runtime/project-maintenance.runtime.test.ts`.
Integration command **I** is
`corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/git-checkpoint.integration.test.ts`.
Both run the existing real owner suites, not a new harness.

| Case | Actual boundary / exact selected case within R or I | Retained evidence and outcome | Result |
| --- | --- | --- | --- |
| 454-A | ProjectMaintenance.alarm; R `454-A/G: workspace.source_continuity_unknown` and `workspace.recovery_required` | One checkpoint call; exact intent/dirty epoch, first diagnostic ID and owned reason survive eviction/activity/three duplicate deliveries; no alarm and no replay | Passed |
| 454-B | AutomaticDevelopmentCheckpointService.checkpoint + ProjectMaintenance; I `automatic pre-effect database failure is retryable without entering checkpoint capture`; R `454-B/D` and `454-B/E` | Real DB suite proves no capture on failed scope opening; runtime persists 30/60/120 second deadlines through eviction, then completes same intent; separate case blocks at fifth failure, preserving first ID and all newer dirtiness | Passed |
| 454-C | ProjectMaintenance.alarm; R `454-C` cases, I `automatic capture failure cannot be classified as pre-effect retryable` | Lost capture + failed exact observation retain both original causes, redact secret canary, one capture and one event; uncertain clean retirement and persisted retirement veto block without another destruction or save | Passed |
| 454-D | Durable SQLite admission; R `454-D: legacy`, `454-D: in_flight`, `454-B/D` | Legacy max_age/retire=false intent remains byte-field equivalent; in-flight attempts survive eviction, watchdog blocks; duplicate delivery cannot reset budget | Passed |
| 454-E | Existing activity/coverage transactions; R `new activity during_checkpoint`, `new activity after_coverage`, target-epoch case and `454-B/E` | Newer activity denies retirement and stays dirty; completed source covers captured epoch only; activity cannot clear unresolved fence/budget | Passed |
| 454-F | Initialization and real workerd transaction completion; R `454-F` cases plus `keeps maintenance primary and failed reschedule evidence` | Initial config/storage causes and root/phase emitted before any checkpoint; repaired pre-admission failure proceeds safely. Transaction alarm failure rolls back put/coverage. Primary and secondary failure both captured and thrown as AggregateError; durable admission prevents replay | Passed |
| 454-G | Existing idle eligibility and lifecycle checks; R `454-G: a settled busy veto`, four `454-A/G` cases and clean cold/retired cases; I fresh active Project test | Busy is quiet, spends no budget and safely progresses same intent after eviction/resolution; archived/missing retain pending source and block; no guessed automatic source-fence reset | Passed |

Additional R evidence: actual WorkspaceMaintenance entrypoint preserves origin
frames/root and typed pre-effect result; Sentry SDK rejection still settles on
DO lifetime without clearing intent; isolated Project correlation and sanitized
causal evidence remain. R discovered **34 passing tests**, I **73 passing tests**,
config owner **39 passing tests / 9 files**; no skips/zero selection counted.
The configuration owner includes invalid cap/budget rejection. `tsc --noEmit`,
`check:architecture` (309 source files), `docs:check` and `git diff --check` passed.
Full deterministic gate result is recorded below when settled.

Bounded synthetic output example, actual R boundary: the first pre-effect failure
emitted `platform.error`, phase `maintenance.checkpoint_pre_effect`, operation
`01a13cfb-8588-7673-a004-1c1c5f34e91b`, error
`8b683747-edea-4fcb-ba85-62327eed7de2`, message
`distinct_pre_effect_database_failure`, original test/ProjectMaintenance frames,
`exception.evidence.incomplete=false`. Three injected failures emitted three
occurrences for one intent and then one normal completion. Before this change,
the catch always scheduled another 30-second RPC; after it, the actual workerd
state asserts persisted backoff/attempts, and the exhausted sibling fixture
asserts blocked status, retained dirty generation and no alarm/no extra calls.
The unknown aggregate fixture asserts one emitted occurrence, both causal
messages and no secret canary; duplicate delivery emits no second occurrence.
DO state stores bounded references and owned labels only, never raw exception
graphs/messages/customer output; graphs remain in existing bounded diagnostic
sinks and can explicitly report partial evidence.

Engineering evidence: one Project-scoped durable scheduling owner and existing
checkpoint/lease path; state/alarm transaction before effects, exact intent guard
on completion, source-preserving unknown handling. No new queue, public API,
reset endpoint, provider message regex, public retry-string classifier, timeout
increase, customer repair or checkpoint replay shortcut. Policy is committed once
in RuntimeConfig.maintenance. Diagnostic lifecycle wrapping is only at the
boundary where routine denial becomes a retained-source operator blocker; the
original remains its cause and owned reason.

Research: official sources/consequences are in the pre-implementation record.
Provider/cloud/AX evidence: actual local workerd and PostgreSQL only. Hosted
Sentry retrieval, matching release and scheduled observation window remain 470;
no new agent-facing API/AX contract or cloud rollout was performed.
Docs impact: updated architecture.md, configuration.md and beta-defect-runbook.md
for actual durable transitions, policy ownership and inspection/resume limits.
Deviation: no safe generic blocked-resume operation exists; following the task's
explicit fallback, the runbook requires exact validated operator repair and keeps
unverifiable state blocked. Normal resolved busy/pre-effect cases progress through
the existing validated path. Unarchive/activity alone cannot resolve old effects.
Follow-ups intentionally not done: 455–469, hosted470, suspended513 and all source
redesign tasks. Do not replay uncertain customer work to produce hosted evidence.

### Final acceptance and cleanup

Implemented: both milestones and cases454-A–G are complete locally under the
inspection-only blocked-resume fallback described above. Fresh
`corepack pnpm check` passed: **32 successful / 32 total, 0 cached**, 3m54.06s;
this includes the full deterministic runtime/integration/static/type/build graph.
The focused 34-case maintenance runtime suite also passed on the final code;
73 checkpoint integration cases and 39 configuration cases passed. CI was not
triggered and no cloud rollout/hosted ingestion is claimed.

Debug residues: removed temporary captured test logs from `/private/tmp` after
preserving the bounded failure and acceptance evidence here. No probes, bypasses,
scratch scripts, timeout overrides or provider resources were introduced. Existing
fixture teardown owns local test resources; normal ignored build/test outputs are
tool-owned, not investigation artifacts. Tracked/untracked diff review contains
only the intended implementation/tests/docs/task-queue change; no unowned cleanup
was performed. The final post-cleanup focused/doc checks are recorded below.

Post-cleanup verification: focused R passed **34/34** (6.44s total, no skips);
final docs check passed (13 active docs/467 task docs), Biome checked all seven
changed TypeScript files without fixes, and final diff whitespace check passed.
The final runtime log was removed after recording this summary. Queue now selects
455; 454's matching hosted evidence remains with470 and suspended513 is unchanged.
