# Task 326 — Single-Execution AX Baseline With Retained Detailed Assertions

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [325](325-reuse-immutable-workflow-test-bundles.md), [324](324-test-performance-baseline-and-proof-inventory.md)
**Open questions:** none

## Goal

At the original `e636888` audit, the corpus had 16 scenarios and seven repeated detailed metric runs. The 2026-10-13 review at `d0cdfa6` finds 19 baseline scenarios, those seven metric consumers and two newer normal reruns with additional live-state assertions. Reuse only real immutable results that prove the same assertions; keep distinct state/fault evidence. Task 324 refreshes these historical observations against the actual completed-498 local candidate.

## Scope

Follow [queue.json](queue.json) and named prerequisites. Apply [323's current-baseline applicability and local execution cadence](323-test-performance-without-coverage-loss-plan.md#current-baseline-applicability--mandatory-for-every-child); this task changes only local validation.

### Scope / delegated implementation choices

Expected: `tests/ax.test.ts`. May adjust a narrow type/export only when required; no production or scenario semantics change. Choice of one baseline test versus a baseline-scoped fixture is open subject to independent selection, clear diagnostics and unchanged timeouts. Static instruction consolidation belongs to Task 328.

### Stop / non-goals

Stop when the mapped redundant metric-only executions are removed without coverage loss; report the actual count, not a fixed seven/nine deletion target. No corpus shrinkage, manufactured metrics, test skipping, instruction redesign, model/provider calls or new test framework.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued
**Priority context:** P0
**Parent:** [323](323-test-performance-without-coverage-loss-plan.md)
**Dependency context:** [324](324-test-performance-baseline-and-proof-inventory.md)
**Continuation:** Return to [queue.json](queue.json) after delivery; child/context pointers do not admit another task or hosted work.

### Required context / authoritative map

Read parent 323, current testing rules and these files:

```text
tests/ax.test.ts                         # expected implementation owner
evals/ax/scenarios/index.ts             # BASELINE_SCENARIOS, runAllScenarios, runScenario
evals/ax/types.ts                        # existing result/summary types
evals/ax/harness.ts; evals/ax/metrics.ts  # reset/lifetime behavior
evals/ax/scenarios/read-edit.ts
evals/ax/scenarios/edit-exec-test.ts
evals/ax/scenarios/stale-edit-recovery.ts
evals/ax/scenarios/ambiguous-edit-recovery.ts
evals/ax/scenarios/invalid-arg-recovery.ts
evals/ax/scenarios/avoid-unnecessary-write.ts
evals/ax/scenarios/multiline-literal-edit.ts
```

The scenario files and production MCP implementation are inspection inputs, not rewrite targets. `runAllScenarios` already has the necessary result API. Keep it unless a demonstrated typing/lifetime defect requires the smallest change.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome, principally `tests/ax.test.ts`: consume one baseline run's returned results instead of repeating unchanged metric-only scenarios. Two milestones, no new scenario/result framework and no unrelated MCP contract cleanup.

### Engineering-quality gate

**A/B:** existing AxHarness → scripted client → actual MCP boundary → fixture runtime owns execution. Reuse `AxRunSummary.results`; do not replace real runs with expected synthetic result objects.

**C:** result reuse must be independent of test declaration order. Prefer one coherent baseline `it` with named per-scenario assertion sections, or a small baseline-only describe with a single scoped setup and immutable results. Do not cache in the first `it` for later tests to consume. If using `beforeAll`, only baseline consumers trigger it; selecting a static contract test must not unexpectedly execute the corpus. Use supported runner APIs only and keep timeouts unchanged.

**D:** result objects contain fixture tool calls. Do not copy raw arguments/customer-style text into logs or snapshots. Failure messages identify scenario and assertion, not secrets. Do not promote fixture text into trusted MCP instructions.

**E:** verify pinned Vitest lifecycle/selection/soft-assert support when selecting a composition. No plugin or runner version changes. No claim that current latest docs define installed behavior.

**F:** baseline size and budgets remain current contracts. No relaxed call counts, instruction budgets, retry expectations or output bounds. A single result lookup helper is local test code, not a new configurable framework.

**G:** scenario identity + assertion preservation → explicit mapping below and actual metrics; independent negative paths → separate fault-injected runs retained. No UI/form/public-schema changes.

### Required assertion transfer map

Before editing, expand this starting map to every current assertion, including any added since the audit:

| Original detailed consumer / scenario | Assertions that must remain on the returned baseline result |
| --- | --- |
| `accurately tracks payload bytes and tool selections for read-edit` / `readEditScenario` | success; two calls; read/edit order; validity 1; zero invalid args; request/response bytes positive; zero conflicts/unsafe retries |
| `develops a selected existing Project without an ensure preflight or approval inputs` / `editExecTestScenario` | exact current read/edit/exec/ensure/exec/read_image/exec/checkpoint order; valid arguments; zero unsafe retries; exact selected Project ID on first read; no approved/confirmed fields on every call; source reads need no ensure preflight |
| stale edit recovery / `staleEditRecoveryScenario` | exact search/inspect/read/edit/recovery/exec/read order; matching total calls; one conflict; successful recovery; zero unsafe retries |
| ambiguous edit / `ambiguousEditRecoveryScenario` | three calls edit/read/edit; one conflict; successful recovery; zero unsafe retries |
| invalid arguments / `invalidArgRecoveryScenario` | two calls; one invalid call; validity 0.5; success |
| no-op avoidance / `avoidUnnecessaryWriteScenario` | success; replacements 0 and changed false |
| multiline literals / `multilineLiteralEditScenario` | success and literalPreserved true |

Keep baseline aggregate total/pass/fail counts, total tool calls, positive payload bytes, conflict/recovery minimums and zero unsafe retries. Keep scenario-inventory assertions, including all currently registered scenario names. A name lookup must fail on missing or duplicate results; never `if (result) expect(...)`.

### Newer normal runs with live-state assertions

The explicit new-game/brainstorm/lost-response and manual exact-ID continuation tests also call baseline scenarios, but assert current harness.runtime.commandsRun/checkpoints are empty. AxRunSummary results are not a snapshot of that live state after each scenario. Keep these executions separate unless existing per-scenario immutable evidence genuinely preserves those no-effect assertions. Do not add a generic result framework, read the final corpus state as if it belonged to an earlier scenario, or remove state assertions to increase the deduplication count. Preserve the full tool order, exact-ID and no-extra-creation assertions.

### Explicitly separate executions to preserve

Native verification unknown, missing ephemeral image, entitlement denial/unknown and any actionable-error recovery variants added through 445 remain independent fault executions. Never restore retired browser.open/inspect/interact/screenshot/close calls. The unknown `exec` outcome test changes runtime behavior and must still execute `editExecTestScenario` with the fault. Deliberately unsafe retries, failed checkpoint/brief certification (`workspace.unavailable` and `workspace.outcome_unknown`), contract-drift fixtures and any newer injected variants stay separate. Do not reuse a normal result to assert these negative paths. Preserve harness reset, spy restoration and close even on failure.

## Behavior and acceptance

- [x] AC1: current complete corpus executes once, with all aggregate assertions;
- [x] AC2: all seven detailed assertion sets are preserved on real returned results;
- [x] AC3: fault-injected variants and independent contract guards remain separate;
- [x] AC4: missing/duplicate/mutated result and deliberate behavior drift cannot pass;
- [x] AC5: individual selection has no cross-`it` dependency and cleanup remains reliable;
- [x] AC6: targeted AX, standalone AX and fresh full gate pass with measured counts.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery

A scenario failure remains a failing baseline with diagnosable name; never filter failed results before aggregation. Missing/duplicate result is an explicit failure. Static selection does not read an uninitialized summary. A thrown assertion still closes the harness/restores spies. Results must not alias mutable metrics that later harness resets change; verify snapshot behavior and copy only the required immutable fields if necessary.

## Implementation plan

### Milestone 1 — One result owner

Run the existing file unchanged and record the exact corpus/repeated counts. Build the assertion ledger. Execute the baseline once and index its returned results by the existing stable scenario identity. Transfer every detailed assertion; preserve failure messages and do not rely on array positions alone. Remove only repeated normal `runScenario` calls and now-unused imports.

### Milestone 2 — Preservation and focused behavior

Prove every scenario in the current inventory runs exactly once in the baseline (19 at this review); eliminate only the mapped metric-only duplicate runs. Verify every separately fault-injected case still runs. Run the baseline selected alone, a static test alone, and an unknown-exec failure variant alone; no hidden dependence on another test's output. Use one bounded temporary counter/fault probe rather than adding another permanently duplicated corpus. A missing scenario/result or wrong call-order value must fail with the relevant scenario name.

## Removal and documentation

### Documentation impact

Record old/new title mapping, actual scenario counts, metrics equality and timings in this task. Update active testing prose only if developer selection changed; no expansion of MCP operating instructions.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

```bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/ax.test.ts
corepack pnpm exec vitest run --config vitest.root.config.ts tests/ax.test.ts -t 'unknown build command'
corepack pnpm eval:ax
corepack pnpm check:architecture
corepack pnpm check --summarize
```

Also select the new baseline title and a static title independently. `eval:ax` is one explicit confirmation of unchanged standalone harness behavior at closeout, not an extra command to require after every edit. No hosted model/provider credentials or acceptance implied.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`326-single-execution-ax-baseline-results`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

### Local implementation evidence — 2026-10-16

**Starting state.** Clean `main` at `d9b743a1` = `origin/main`, upstream `origin/main`; no staged, unstaged or untracked files and no owned test process. Tasks 324 and 325 are complete. The unchanged pre-edit AX selector passed 26/26 in Vitest 4.1.11 (2.36 s runner duration, 654 ms tests). Its 19 corpus runs plus 12 direct calls matched Task 324's measured 31 scenario executions. The previous-run pointer to Task 497 is historical; its current task record says complete and it owned no current diff.

**AC1–AC3, assertion transfer.** `tests/ax.test.ts` now calls the unchanged `runAllScenarios(harness)` once in one independently selected test. It checks all 19 names with exact result inventory, uniqueness and success, plus the unchanged aggregate pass/fail, tool-call, payload, conflict/recovery and unsafe-retry assertions. Old title `runs entire baseline scenario corpus deterministically with 100% pass rate` and these seven detailed titles all map to `runs entire baseline scenario corpus once with aggregate and detailed assertions`: `accurately tracks payload bytes and tool selections for read-edit`; `develops a selected existing Project without an ensure preflight or approval inputs`; `captures conflict error and successful recovery for stale edit`; `captures conflict error and successful recovery for ambiguous edit`; `identifies invalid arguments and records recovery`; `validates old_text === new_text no-op write avoidance`; `preserves exact literal syntax in multiline edits without $ substitution traps`. Each detailed metric, tool order, exact Project ID, absence of approval fields, recovery detail and literal/no-op result remains asserted on its named real result. The current invalid-argument expectations are four calls, one invalid, 0.75 validity, useful cause and inspected unknown outcome, final `workspace.status`; the older two-call/0.5 map was stale. Only these seven metric-only `runScenario` calls and their imports were removed. The two normal live-state cases and three native/image/build fault calls remain direct runs, as do all entitlement, unsafe-retry, brief-failure and contract-drift cases. Full file selection is now 19 tests; actual scenario execution is 19 corpus + five independent direct calls = **24**, down from 31. The standalone runner, still using the same `runAllScenarios` and scenario implementations, reported 19/19, **77 tool calls, 56,396 payload bytes, three conflicts/three recoveries and zero unsafe retries**. No metric calculation or budget changed; only the test's consumption of those results changed.

**AC4–AC5, failure detection and lifetime.** A bounded temporary probe spied on each registered `scenario.run` during selected baseline execution; each of the 19 spies observed exactly one call. Missing and duplicate lookup probes both threw `exactly one baseline result`. A temporary mutation of `read-edit`'s first selected tool made the selected baseline fail with `read-edit: tool order`; the probe was removed and the unmodified candidate passed again. The retained contract-drift fixtures still assert all seven forbidden changes. Detailed assertions use scenario-and-assertion labels, without logging raw call arguments. `MetricCollector.finalizeScenario` copies its call array and computed metric values; the baseline test resets the collector and verifies the earlier read/edit metrics and call records remain intact. One `it` owns the summary, so no later test reads another test's state. Existing suite `afterAll` closes the harness and fault spies restore in `finally`. Actual `-t` selection on pinned Vitest 4.1.11 selected baseline, static inventory and unknown-build cases separately (1 passed/18 skipped each), confirming selection behavior without new lifecycle APIs or soft assertions.

**AC6, focused proof and timing.** Probe-free full AX selector passed 19/19. Three comparable warm `/usr/bin/time` samples of that selector passed 19/19 with wall 2.85, 2.82 and 2.85 s (median **2.85 s**); Vitest test phases were 639, 633 and 692 ms. Task 324's same-selector baseline median was 2.80 s for 26/26 (test phases 672, 642, 637 ms). This small sample does **not** show a wall-time improvement; import/transform dominates and variance overlaps. `corepack pnpm eval:ax` passed 19/19 and the 27-tool operating guard. `corepack pnpm check:architecture` passed 315 files; `corepack pnpm docs:check` passed with local subprocess access after its sandboxed Python child received `EPERM`. `python3 scripts/runner_queue.py --check`, `corepack pnpm exec biome check tests/ax.test.ts` and `git diff --check` passed. Fresh final `corepack pnpm check --summarize` passed **32/32 Turbo tasks, zero cached**, in 8m11.902 s on the same executable candidate. The root AX file was included; no hosted suite, provider fixture or deployment was run.

**First failed gate and resolution.** The initial full check passed 29/30 tasks in 7m25.899 s, then Auth PostgreSQL global setup failed before selecting cases: Docker RootlessKit could not bind random host port 33438 (`address already in use`) for the new `postgres:18-alpine` Testcontainers container. This is the first failing boundary, not an AX test failure; no product file or timeout changed. Hypothesis: a transient port bind collision during Testcontainers startup. Falsifying observation would have been a persistent listener/container or repeat failure in isolated Auth setup. Read-only `ss` showed no remaining listener; the failed PostgreSQL and Ryuk containers settled, leaving only three pre-existing shared development containers. The exact Auth integration selector then started a fresh real PostgreSQL container and passed 36/36. That new evidence justified one uncached full rerun, which passed 32/32. No probe, foreground/background test process or task-owned Docker container remains; the pre-existing containers were preserved. The first failed Turbo summary is `.turbo/runs/3KnOTZowqiO0gtwIa8lTESCc24G.json`; the passing summary is `.turbo/runs/3KnPYfXgnFNpBmZGyp56ROHMCwR.json` (local ignored artifacts, not committed).

**Research, scope and cleanup.** Installed package/runner reports Vitest 4.1.11; selected invocations establish the exact `-t` behavior used here. No dependency, scenario, MCP, public schema, configuration or runtime owner changed. Docs impact: active testing guidance already permits a selected AX file/test and names no retired title; only this task's evidence and the generated queue changed. Debug residues: removed; the temporary counter/mutation probe and its `/tmp` candidate copy are gone. No cloud/provider/host/deployment acceptance was run or claimed. **Open questions: none.** Delivery is the remaining bookkeeping step; the final report supplies SHA and verified remote target.
