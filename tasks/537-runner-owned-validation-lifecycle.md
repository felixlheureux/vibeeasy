# Task 537 — Let the runner own validation, repair handoff and dashboard progress

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [536](536-early-local-validation-and-closeout.md)
**Open questions:** none

## Goal

Move final local validation execution and result ownership from repeated model polling into the existing task runner. The agent implements and repairs; the runner executes the agreed local checks once for a stable candidate, records actual results, resumes the same task with failures or closeout instructions, and exposes progress/recovery in the dashboard.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | Existing Python runner orchestration, Codex turn handoff and SQLite journal; one small local validation owner if needed |
| Necessary adjacent changes | Existing dashboard run/activity projection and templates, local fake-Codex/process tests, verification declaration in template/docs |
| Excluded work | New service/database/broker; alternate scheduler/cache; product workspace command redesign; broad dashboard redesign; model/permission changes; cloud validation |
| Environment / publication | Local VM, owned test subprocesses/fixtures and Git; no deployment, real cloud acceptance or paid model calls required by automated tests |

This is one lifecycle across runner, its persisted state and its dashboard projection. Keep the implementation within these coupled boundaries. Continue to use Turbo for the check graph and the existing journal for run ownership.

## Starting map and required context

- Read [AGENTS.md](../AGENTS.md), [docs map](../docs/README.md), [queue](README.md), [runner](../docs/vibeeasy-task-runner.md), [dashboard](../runner-dashboard/README.md), [cadence/closeout](../docs/testing.md#validation-cadence-and-closeout) and 536.
- Inspect `scripts/vibeeasy-run.py` SCHEMA/compose_prompt/execute/verify_delivery/run_queue; `scripts/runner_codex.py` AppServer and execute_turn; `scripts/runner_journal.py` run/attempt/session/message ownership and OS identity.
- The current runner trusts `local_checks_passed` but independently verifies Git state and remote containment. Replace that trust for managed local gates with actual runner-owned exits/reports; model prose is context only.
- Inspect `runner-dashboard/runtime.py`, `app.py`, existing run/activity templates, `scripts/test-vibeeasy-run.py`, `scripts/test-runner-queue.py` and `runner-dashboard/tests/test_dashboard.py`.
- Record branch/base/target/predecessor and unrelated changes. Preserve current Start/Continue/Resume/Run my instructions, Stop now/after task and operator instruction precedence; no SSH-only recovery.

## Decisions and invariants

| Concern | Locked answer / owner / proof |
| --- | --- |
| State | Keep one durable task attempt. Add internal phases implementing → validating → repairing or closing → delivery; task Markdown stays in_progress until owned criteria pass. A ready-for-validation turn is an internal handoff, not complete, blocked or a new queue assignment. |
| Check plan | Bind the agreed local verification plan before final execution. Reuse repository script/graph identities and exact selectors, plus explicitly required local native/runner gates. A small typed declaration may extend Task contract 2 for machine use; do not scrape arbitrary shell blocks or copy the Turbo dependency graph. Default complete gate cannot be dropped by an agent result. Failed required entries remain required after repair. |
| Commands | Execute structured argv through the existing local command owners, not model-written shell strings. Validate plan identity, selectors and bounds; zero cases fail. Unknown/custom required checks retain honest pending status until supported/executed; no blanket success from the default gate alone. Preserve docs-only gate classification and instruction-run mode. |
| Evidence | Store candidate/input identity, plan/command, toolchain/config identity, timestamps, actual exit/signal, discovered cases where available and bounded report/log references. Use existing Turbo summaries/Vitest reports. Include changed/untracked source, tests, non-import fixtures, lock/config and relevant nonsecret environment; never use Git HEAD alone or “same filename” as freshness. |
| Fixed candidate | The coding turn yields before validation. No formatter/autofix or agent edits during the run. Compare candidate inputs at start/end; unexpected writes invalidate acceptance and return to repair. Preserve generated-output ownership. A duplicate validation request for the same live attempt/plan attaches to it; it never starts a second heavyweight run. |
| Closeout | Bind successful code evidence to its inputs, then resume the agent for record/queue/commit work. Verify permitted evidence/status/queue changes and required metadata checks. Changed acceptance, executable prompts, source/config/fixtures or unknown changes invalidate affected evidence; do not ignore all Markdown. Existing valid completion commits can finish publication without rerunning tests or creating empty commits. |
| Repair and recovery | A test failure automatically resumes the same task/conversation with bounded actionable diagnostics and the failed command; routine fixes need no permission. Apply existing no-progress rules, not an arbitrary “first failure blocks” rule. On interruption inspect the exact owned PID/start identity and durable terminal record; reuse a live run, or mark missing evidence interrupted and allow dashboard continuation. Never infer pass from quiet logs or process absence. |
| Resources and controls | One checkout owner and one heavyweight validation job; retain current Turbo/fixture caps. No SQL transaction across process waiting. Stop now settles only the owned process tree; Stop after task includes validation/closeout. Messages arriving between turns are retained for the next correct turn with truthful delivery state, never silently sent to an ended turn. |
| Bounds/config | Reuse existing private-file protections and named log/message limits. Put any new watchdog, excerpt or retention limit in one documented runner-owned configuration/constant with validated units/range and consumer tests; do not add product RuntimeConfig fields, raise test deadlines or scatter environment knobs. |

Keep Python runner code in Python; new maintained JS/TS code follows the checked-source policy. Research installed Codex App Server help/generated protocol and existing integration before changing thread/turn methods; no assumed new API parameters. Official [Turbo summaries](https://turborepo.dev/docs/reference/run) and [Vitest reporters](https://v4.vitest.dev/guide/reporters) support machine-owned results. Reports supplement actual exit/plan completeness; they cannot convert failed, canceled or stale work into success.

**Implementation choices delegated to the agent:** small record schema, structured local-plan representation, phase names and existing-template placement. No generic workflow engine, new approval screen or alternate compatibility completion path. Apply the [design review](../docs/task-authoring.md#design-review-evidence).

**No open questions at completion.** Required failures remain visible with exact evidence; ordinary validation failure is repair work rather than an operator blocker.

## Behavior and acceptance

- [ ] AC1: A coding handoff starts one runner-owned local validation; actual commands/results determine acceptance, and fabricated model success cannot authorize completion.
- [ ] AC2: Failure resumes the same assigned task with the relevant diagnostics and plan; successful repair advances automatically without an operator prompt or repeated log-polling model turns.
- [ ] AC3: Metadata-only closeout and no-op formatting retain the successful code receipt; changed source/config/fixtures, missing required proof or edits during validation prevent stale acceptance.
- [ ] AC4: Duplicate starts, runner interruption, stale PID, missing result and reconnect cannot duplicate live checks or invent success; existing dashboard controls can recover without SSH/manual lock deletion.
- [ ] AC5: Dashboard shows actual phase, elapsed time, active check, passed/failed/reused or pending status and log/report access; test failure, interruption and operator hold are distinct.
- [ ] AC6: Stop now/after task, instructions received between turns, task/session identity and Git publication retries preserve current behavior and owned cleanup.
- [ ] AC7: Focused lifecycle, local dashboard interaction and one final complete gate pass; metrics distinguish coding turns, validation time, repair cycles and full-gate invocations without claiming model-time savings from fake fixtures.

| Scenario / criterion | Expected result | Proof owner |
| --- | --- | --- |
| Fake Codex yields; real local validation child passes/fails (AC1/AC2) | Exactly one job; actual result; repair/closeout turn on the same task | scripts/test-vibeeasy-run.py plus current App Server fixture |
| Fabricated success or omitted required local entry (AC1/AC3) | Cannot complete/push as accepted | Runner plan/result negative cases |
| Code stable, then record/queue edits; separately source/config edit (AC3) | Metadata checks only in first case; stale evidence rejected in second | Candidate/closeout fixture with invocation counters |
| Kill supervisor, retain child; reconnect; stale/reused PID (AC4) | Correct identity inspected, no duplicate job or fabricated pass | Real local child/process fixture |
| Validate → fail → repair → pass → deliver; Stop and prompt in each phase (AC5/AC6) | Truthful controls/status on desktop/mobile; no manual repair | Existing dashboard local browser fixture and Python tests |
| Existing completion commit, remote push retry (AC6) | Finish delivery using valid evidence; no repeat implementation/test run solely for push | Existing disposable-Git regression |

## Implementation plan

### Milestone 1 — Establish one persisted validation owner

Add the smallest phase/record and structured local-plan handoff to the current runner. Reuse journal/OS process ownership, execute the existing check commands, persist reports and compare input identity. Prove false success, duplicate launch, source drift and cancellation with focused local fixtures.

### Milestone 2 — Connect automatic repair, closeout and dashboard recovery

Resume the current task's session with bounded failure or closeout evidence. Project the same journal state through existing dashboard views; preserve operator instructions/stop modes and unfinished assignment recovery. Delete the model-boolean-only managed acceptance path, reconcile docs/template and review the complete lifecycle.

### Milestone 3 — Validate the operator journey and delivery

Exercise the real local child/fake-Codex lifecycle through dashboard controls, including interruption and metadata closeout. Run the required final gate once on stable code, record metrics, then metadata checks and Git delivery. Automated fixtures need no paid model/cloud call; do not claim they certify live account access.

## Removal and documentation

Remove managed completion based solely on `local_checks_passed`, repeated final-gate polling instructions and duplicate validator ownership. Retain historical logs as evidence, not as an active legacy acceptance route. Preserve all local native/task-specific gates, Git containment checks and current recovery actions. Update [runner docs](../docs/vibeeasy-task-runner.md), [dashboard docs](../runner-dashboard/README.md), [testing](../docs/testing.md), [template](TEMPLATE.md) and [task authoring](../docs/task-authoring.md) together. Normalize any newly required declaration only on remaining unassigned local tasks; completed/in-flight tasks and all cloud task bodies stay untouched.

## Verification

| Gate | Exact command / prerequisites | Evidence |
| --- | --- | --- |
| Runner/queue lifecycle | `python3 -B scripts/test-vibeeasy-run.py`; `python3 -B scripts/test-runner-queue.py` | Actual local child exits, identity, plan, handoff and Git fixture cases; no model API |
| Dashboard | Documented venv setup, then `runner-dashboard/.venv/bin/python -B -m pytest -q runner-dashboard/tests` | Nonzero existing/new control and rendering cases |
| Local interaction | `runner-dashboard/.venv/bin/python -B -m pytest -q runner-dashboard/tests/test_dashboard.py -k 'browser_stopped_recovery or browser_session_choice'`; extend these retained browser fixtures for validation phases; installed Playwright Chromium required | Desktop/mobile flow, Stop/Continue and preserved instructions; no real SSH/systemd/provider requirement |
| Final deterministic | `corepack pnpm check --force --summarize` after all code/formatting fixes | One complete stable candidate; Python/dashboard gates remain separately recorded |
| Closeout | `corepack pnpm docs:check`; queue `--check`; `git diff --check`; read-only formatting as applicable | Valid code evidence retained after record/queue edits |
| External acceptance | None introduced; existing VM/live-account and cloud evidence remains separately owned | Local simulation is accurately labeled |

## Completion and delivery

Follow [completion and Git delivery](../docs/task-authoring.md#completion-and-git-delivery). Preserve concurrent work; record criteria and actual verification; update queue only after owned acceptance. Commit with exact subject `537-runner-owned-validation-lifecycle`, push to the established authorized target and verify remote containment. Use the [closeout policy](../docs/testing.md#validation-cadence-and-closeout); required failures remain incomplete. No deployment is authorized. Stop after this task unless continuation is already authorized.

## Completion record

Not started. Fill during execution with concise evidence:

- Starting state: branch / base / target / predecessor / unrelated changes.
- Implemented: AC → behavior, authoritative owner and retained assertion map.
- Design/research: concrete owner/caller/checked-runtime review; installed pins / official mechanism / consequence; resolved choices and deviations.
- Verification: exact commands/selectors / candidate identity / actual exit and case results / fresh versus reused proof.
- Cost: time to first actionable failure, selected/full invocation counts, validation wall time and model turns waiting where measurable; no unsupported percentage.
- Closeout: permitted metadata edits, unchanged validation inputs and exact metadata checks; reason for any additional full run.
- Removal/docs: obsolete paths/rules removed, current owner docs reconciled.
- Open questions: none at completion; otherwise exact blocker/owner/next action.
- Cleanup/delivery: owned resources settled, debug residues accounted for, SHA/target/verified remote result in final report.
- Follow-ups: independent optional improvements only; no required proof deferred.
