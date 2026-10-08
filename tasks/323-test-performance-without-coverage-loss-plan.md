# Task 323 — Test Performance Without Coverage Loss

**Type:** Parent Plan / Engineering Productivity + Acceptance — execute children, not this file.
**Status:** Queued after Sentry integration by human direction on 2026-10-08. Task 324 is the first executable in this workstream once Tasks 111–113 are complete.
**Priority:** P0 within the post-Sentry test-improvement queue; do not start this workstream before Sentry integration is complete.
**Queue prerequisite:** completed [111](111-sentry-defect-capture-and-source-maps.md), [112](112-control-panel-observability-and-privacy.md) and [113](113-beta-observability-alerts-and-runbook.md). This sequencing applies to every child; technical dependencies below remain unchanged.
**Source baseline:** `main` at `e636888079a775d8f020659ca69d287fc3329ef3`.

## Human outcome and authority

Make validation faster **without reducing test coverage**. The approved work is eliminating redundant execution, avoiding unnecessary fixture setup, repairing focused-run isolation, and making scheduling/cache decisions demonstrably safe. It is not permission to remove security cases, weaken assertions, skip failing tests, or rename a smaller selection to the full gate.

The source-level audit supplied in the conversation was selective, not an assertion-by-assertion certification of every repository test. Its process/scenario counts are observations of source, not measured durations. Tasks below carry those observations and exact starting paths so implementation needs no chat history. Task 324 establishes real baseline evidence; Task 337 checks the final result. Do not claim a percentage speedup before those measurements.

Read `AGENTS.md`, `docs/task-authoring.md`, `tasks/TEMPLATE.md`, and relevant current testing/configuration documentation. Existing Tasks 175 and 201–206 contain historical reliability/scheduling evidence; keep their completion records and accepted limitations intact. This is a new follow-up, not reopening them. Task 310 and the recipe/starter queue remain independent product work. This parent does not approve blocked Task 320, change Accounts policy, or authorize any deployment.

## Queue and children

Take one child at a time. The numbered order is the default review sequence; dependencies below identify the actual technical prerequisites. Do not start another agent on the same test or `turbo.json` concurrently.

| Task | One outcome | Audit finding | Technical prerequisite |
| --- | --- | --- | --- |
| [324](324-test-performance-baseline-and-proof-inventory.md) | Baseline timings, discovered test inventory and preservation ledger | All; measurement gap | None; next executable |
| [325](325-reuse-immutable-workflow-test-bundles.md) | Compile unchanged Workflow fixture source once per file run | F02 | 324 |
| [326](326-single-execution-ax-baseline-results.md) | Execute AX baseline once while retaining every detailed assertion | F01 | 324 |
| [327](327-static-checker-positive-fixture-isolation.md) | One real repository scan per checker/full gate, with controlled positive tests | F04 | 324 |
| [328](328-mcp-instruction-and-discovery-test-consolidation.md) | One instruction-content proof and one modern discovery/metrics journey | F05 | 326 |
| [329](329-workflow-recovery-proof-consolidation.md) | Consolidate only proven-equivalent recovery journeys | F03 | 325 |
| [330](330-independently-selectable-project-integration-tests.md) | Every targeted Project test owns its prerequisites | F08 | 324 |
| [331](331-focused-test-graph-and-complete-gate.md) | Leaf execution stays focused; full gate preserves the full inventory | F09, F12 | 327, 328, 330 |
| [332](332-content-correct-local-validation-cache.md) | Explicitly audited pure tasks may reuse local results safely | F10 | 331 |
| [333](333-notes-authenticated-fixture-cost-reduction.md) | Cheaper legitimate authentication setup for non-auth Notes tests | F06 | 324 |
| [334](334-bounded-wrangler-d1-fixture-invocations.md) | Fewer real Wrangler launches with the same CLI contract coverage | F07 | 324 |
| [335](335-postgres-migration-proof-query-consolidation.md) | Fewer catalog queries without losing schema/migration evidence | F13 | 324 |
| [336](336-measured-validation-concurrency-policy.md) | Measure and adopt only a safe bounded concurrency policy | F11 | 325–335 resolved |
| [337](337-test-performance-and-coverage-preservation-acceptance.md) | Fresh end-to-end validation of coverage, isolation and measured performance | All | 324–336 resolved |

A task may close with a documented decision to preserve a candidate unchanged when equivalence/performance cannot be proved; that is not a fabricated optimization. An implementation blocked by missing required evidence remains blocked. Do not hold all low-risk fixture improvements hostage to an unresolved cache or concurrency experiment.

## Audit observations and exact owners

- **F01:** `tests/ax.test.ts` runs all 16 entries from `evals/ax/scenarios/index.ts`, then separately repeats seven unchanged scenarios for detailed metrics. `runAllScenarios` already returns `results`.
- **F02:** `deployment-workflow.integration.test.ts` and `production-workflow.integration.test.ts` under `apps/platform/tests/integration/` compile constant esbuild entries inside `setup()`. The former contains nine setup calls. Reuse bytes, never mutable Miniflare/SQL state.
- **F03:** the deployment-Workflow file has direct-control/public-control pairs for safe retry and unknown-effect reconciliation. Similar outcomes are not sufficient proof that their production call paths are equivalent. Task 329 must map both paths and assertions before merging.
- **F04:** positive tests in `tests/architecture.test.ts`, `tests/test-conventions.test.ts`, and `tests/sandbox-version.test.ts` scan the working repository before `check:static` invokes the same checkers again. Negative synthetic fixtures remain necessary.
- **F05:** `tests/ax.test.ts` and `apps/platform/tests/integration/mcp-instructions.integration.test.ts` overlap static instruction assertions. The integration file also repeats modern SDK discovery for footprint measurement. Legacy initialization/SSE remains a separate boundary.
- **F06:** `templates/app/tests/worker/notes.runtime.test.ts` creates a credential and logs in in each of four `beforeEach` executions, although the tested failures primarily concern Notes. Real auth/ownership/logout proof exists separately and must remain.
- **F07:** `apps/platform/tests/runtime-node/local-d1-export.runtime.test.ts` has 15 source-visible Wrangler invocations across three cases: seven, six, two. CLI persistence/export/import behavior cannot be replaced by mocked SQL.
- **F08:** `projects.integration.test.ts` creates shared membership inside its first `it`; `projects-discovery.integration.test.ts` has a summary test depending on a preceding test's Projects. Both are under Platform integration.
- **F09/F12:** `package.json` and `turbo.json` mix broad aggregate dependencies into leaf lanes. `tests/app-live-d1.ts` is a valuable real Vite restart/persistence proof in the full gate, not an inner-loop prerequisite for unrelated changes.
- **F10:** all Turbo tasks are uncached, and `tests/test-lanes.test.ts` enforces that blanket policy. A new explicit allowlist and input/output/environment audit are required before any exception.
- **F11:** outer concurrency is one in `turbo.json`; shared ordinary Vitest permits two workers. Some documentation/comments still describe two outer tasks. This discrepancy is not authorization to raise native parallelism.
- **F13:** `migrations.integration.test.ts` reads overlapping schema projections, queries constraints per table, and hardcodes 18 migrations. Preserve catalog seeds, explicit FK definitions and negative constraints.

All file descriptions above are starting observations at the baseline SHA; re-read actual source before implementation. Preserve newer correct work rather than restoring the old shape.

## Coverage-preservation contract — mandatory for every child

Before changing a test, record in the child completion evidence:

```text
Old file + describe/it title + parameter/failure variant
Production or checker behavior exercised
Reachable boundary and real dependency used
Assertions, including intermediate states and cleanup
New file + title + assertion location
Reason any execution disappears (identical result, shared immutable preparation, or stronger same-path journey)
Proof the former failure is still detected
```

No removed row may be justified by test count, visual similarity, a happy path, or coverage percentage alone. Preserve the union of assertions and meaningful execution paths. If direct and public paths exercise distinct branches, keep a focused proof of each. Parameterized cases, byte boundaries, independent callers and failure injections count as distinct obligations even when a single `it` contains them.

Keep existing coverage thresholds, instrumentation/include/exclude settings, and same-denominator statement/branch/function/line coverage where available. Do not import an 80% policy from another project or add a new arbitrary quota. Task 324 records what this repo actually supports. Where real Workerd/native instrumentation is unavailable, use the invariant map and narrowly targeted fault probes; explicitly state that numeric coverage was unavailable. Never report unsupported instrumentation as unchanged numeric coverage.

A smaller number of `it` blocks is acceptable only with mapped retained behavior and failure detection. No `.skip`, `.todo`, conditional green fallback, deleted owner lane, filtered full gate, weaker assertion, mocked production service, lower hash cost, broader timeout, added retry, `isolate:false`, or relaxed resource authorization to make the change pass.

## Full-gate and environment boundaries

`corepack pnpm check` keeps its complete deterministic validation scope, including App and retained starter tests, applicable Worker/CLI tests, builds/types/static checks, and the Vite/D1 restart journey. Focused commands are explicitly partial, for iteration. Once caching exists, final acceptance uses a verified force-fresh path, with actual execution evidence for nested commands too.

Native Docker, provider, hosted browser/OAuth and LLM acceptance retain their current explicit commands, preflights, ownership and uncached policy. Do not pull them into ordinary checks, nor remove them from their dedicated lanes. CI stays manual-only (`workflow_dispatch`); this work does not activate push/PR triggers, shared caches or hosted deployments.

Fixture resources stay isolated: one PostgreSQL container per current invocation is already the implementation; do not create a new shared test database service. Do not reuse Workflow instances, runtime state, sessions across unrelated tests, ports, writer fences, or live provider resources for speed. Fixed port 5173 must remain conflict-free.

Immutable retained App/starter artifact bytes, SHAs and catalog migrations are not refreshed just because authoring tests change. Task 333 improves authoring/test setup only; a later explicit artifact publication owns distributing changed generated test files. Historical artifacts stay immutable.

## Measurement and research discipline

Task 324 captures the exact commit, machine, OS/architecture, Node/Corepack/pnpm/Turbo/Vitest/workerd versions, Docker allocation, prerequisites, task graph and raw timing samples. Compare equivalent runs: fresh execution with installed dependencies/images, warm execution, and later cache hits are different categories. Keep failed samples and cleanup evidence; report medians and range rather than the fastest result. No arbitrary global speedup target.

Official reference entry points checked for task authoring on 2026-10-08: [Turbo run](https://turborepo.dev/docs/reference/run), [cache correctness](https://turborepo.dev/docs/crafting-your-repository/caching), [Vitest profiling](https://vitest.dev/guide/profiling-test-performance), [Cloudflare test isolation](https://developers.cloudflare.com/workers/testing/vitest-integration/isolation-and-concurrency/). Implementers must verify options against the installed pins, not assume current public docs match them. Each child identifies the question that changes its implementation.

## Failure routing and stop condition

Capture an unexpected failure unchanged; distinguish product defect, fixture defect, resource contention, unsupported tooling and unknown. Fix only the owning scope or create the smallest follow-up. Preserve first-failure logs privately without credentials. Do not raise clocks or loosen checks to finish.

Close the parent only when the children are resolved, Task 337 has a complete preservation ledger and fresh full-gate evidence, and measured improvements are reported honestly. Product releases and unrelated feature approvals are not part of this closeout.

## Parent completion report

```text
Baseline commit/environment and sample evidence:
Children implemented or deliberately retained, with reasons:
Assertion/path preservation map:
Full task/test inventory reconciliation:
Fresh full-gate result and cache-bypass proof:
Before/after timings and variability by command:
Actual bundle/CLI/scanner/scenario counts:
Isolation, failure detection and owned cleanup:
Numeric coverage support and comparison or explicit limitation:
Native/provider/hosted evidence boundaries:
CI trigger and private-cache policy:
Remaining independently scoped follow-ups:
```

## Authentication scope reconciliation — 2026-10-08

Tasks 347–350 remove signed first-user/status/reset and dashboard credential management with their feature. Map exclusive old proofs to removal plus route-absence evidence; retain ordinary App signup/login/logout, closed-signup policy, session/cookie/CSRF/rate limits, ownership, source+D1 persistence and release continuity. All unrelated repetitions and boundaries remain required. Task 350's explicitly authorized development-only App v1 replacement/old-Project cleanup is separate from performance work; it does not authorize artifact refreshes or deployments in these tasks. Completed historical evidence stays intact.
