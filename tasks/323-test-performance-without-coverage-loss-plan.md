# Task 323 — Test Performance Without Coverage Loss

**Post-removal baseline:** [505](505-hosted-preview-removal-plan.md) retires hosted preview before this task. Use 512's explicit assertion mapping and the current retained native/Live/source model. Do not restore deleted helpers/tests to preserve historical counts; all unrelated meaningful proofs and repetitions remain required.

**Type:** Parent Plan / Engineering Productivity + Acceptance — execute children, not this file.
**Status:** Queued immediately after [525](525-backend-simplification-acceptance.md), following the combined 514/493/471 redesign. Execute 324–337 before resuming 434, then 339–345; preserve already-admitted work and cleanup.
**Priority:** P0 local/deterministic performance; after backend acceptance 525, retaining source/runtime acceptances 490/504.
**Queue prerequisite:** [525](525-backend-simplification-acceptance.md) completed after 490/504 and the shared backend changes under their actual acceptance contracts. Earlier Sentry 111–113 and guidance 399 prerequisites are already closed. This queue placement applies to every child; technical dependencies below remain unchanged. [tasks/README.md](README.md) is the authoritative execution index.
**Original audit baseline:** `e636888079a775d8f020659ca69d287fc3329ef3` (historical). **Source review:** main `d0cdfa64dc6eee1ed99244741c706123687dddea`, 2026-10-13. Task 324 must measure the actual post 525 candidate; this review did not run benchmarks or certify test redundancy.


## Assignment and completion contract

Parent plan / audit index; not an executable implementation task.

Preserve the existing queue/child dependencies and evidence. This format update does not admit any new operation.

Executable children use [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md): stable ACs, explicit scope/owners/failure proof, required gates, and the exact task-filename commit subject followed by push and remote verification. This index does not create a second implementation or acceptance authority.

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups. Parent closure requires all owned child outcomes and integrated gates, with exact limitations preserved. A planning-only update commits/pushes its own descriptive change; it never checks implementation criteria as passed.

Maintain a concise continuation record: completed children/criteria, exact blocker/question and resolution owner, evidence/candidate, owned resources, remaining work and safe next action. Preserve failed/unrun results and all previously scoped human deferrals.

## Human outcome and authority

Make validation faster **without reducing test coverage**. The approved work is eliminating redundant execution, avoiding unnecessary fixture setup, repairing focused-run isolation, and making scheduling/cache decisions demonstrably safe. It is not permission to remove security cases, weaken assertions, skip failing tests, or rename a smaller selection to the full gate.

The source-level audit supplied in the conversation was selective, not an assertion-by-assertion certification of every repository test. Its process/scenario counts are observations of source, not measured durations. Tasks below carry those observations and exact starting paths so implementation needs no chat history. Task 324 establishes real baseline evidence; Task 337 checks the final result. Do not claim a percentage speedup before those measurements.

Read `AGENTS.md`, `docs/task-authoring.md`, `tasks/TEMPLATE.md`, and relevant current testing/configuration documentation. Existing Tasks 175 and 201–206 contain historical reliability/scheduling evidence; keep their completion records and accepted limitations intact. This is a new follow-up, not reopening them. Completed App-authentication, recipe/starter, entitlement and native-browser work remain intact. This parent does not change Accounts policy or authorize any deployment.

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
| [334](334-bounded-wrangler-d1-fixture-invocations.md) | Fewer retained real Wrangler launches where useful; otherwise evidence-backed unchanged outcome | F07 | 324 |
| [335](335-postgres-migration-proof-query-consolidation.md) | Fewer catalog queries without losing schema/migration evidence | F13 | 324 |
| [336](336-measured-validation-concurrency-policy.md) | Measure and adopt only a safe bounded concurrency policy | F11 | 325–335 resolved |
| [337](337-test-performance-and-coverage-preservation-acceptance.md) | Fresh end-to-end validation of coverage, isolation and measured performance | All | 324–336 resolved |

A task may close with a documented decision to preserve a candidate unchanged when equivalence/performance cannot be proved; that is not a fabricated optimization. An implementation blocked by missing required evidence remains blocked. Do not hold all low-risk fixture improvements hostage to an unresolved cache or concurrency experiment.

## Current-source review — 2026-10-13

All fourteen children remain scoped to valid local/deterministic outcomes. Keep their order and conditional decisions; do not combine them into one large refactor. Current source confirms the major candidates still exist. The table is a source review, not measured savings or permission to delete a test.

| Children / finding | Current evidence and execution consequence |
| --- | --- |
| 324 — baseline | Rebaseline after 525. Include the newer diagnostic, source-continuity, completed preview retirement and native verification proof owners; old audit totals are not the new inventory. |
| 325 / 329 — F02/F03 | Both Workflow fixtures still bundle inside setup; the deployment file still has nine scenario setup calls and the safe/unknown direct/public pairs. Compilation reuse is valid scope; recovery-path equivalence still requires proof. Preserve 447's later failure/cleanup assertions. |
| 326 — F01 | Current baseline contains 19 scenarios. Seven original detailed metric consumers remain candidates; two newer normal scenario reruns additionally inspect live harness state. Do not replace their state assertions with the final state after the whole corpus. Native exec/image verification replaces retired browser tools. |
| 327 — F04 | All three positive checker tests still scan the actual checkout. Keep new image/tooling and architecture negative cases while isolating the positive fixtures. |
| 328 — F05 | Two modern clients and a separate legacy journey remain; the AX instruction test now also protects the first 512 characters and nontechnical/recovery guidance. Preserve the full current union, not just the original term list. |
| 330 — F08 | Project membership still originates in the first test, and the discovery summary still relies on earlier rows. Preserve current App/Basic/Website/Game selectors, not retired Starter behavior. |
| 331 / 332 — F09/F10/F12 | Leaf lanes still depend on dependency test aggregates; every Turbo task remains uncached. Existing narrow graph/cache scope is relevant. Full check still owns starter builds, Worker/CLI and Vite/D1 persistence; no blanket cache enablement. |
| 333 — F06 | Notes has four cases, five cleanup statements and ordinary HTTP signup in beforeEach; it no longer creates credentials through the retired bootstrap path. The old auth-signup-closed fixture is absent. Preserve current auth.runtime.test.ts signup/login/ownership and retired-route rejection. |
| 334 — F07 | The historical export/import fixture is in 491's removal inventory. Reconcile 324's actual retained local D1 owners first; batch only an independently needed surviving CLI fixture with full result validation, or document no applicable improvement. |
| 335 — F13 | Migration test now hardcodes 30 and checks App/Basic/Website/Game plus absence of Starter rows. Derive expectations from committed history; never restore retired catalog entries to satisfy the old ledger. |
| 336 — F11 | Outer Turbo cap 1, ordinary Vitest workers 2 and manual CI overrides 2 remain. Measure only the bounded candidate; retaining current policy is a valid result. |
| 337 — acceptance | Reconcile the actual post 525 baseline and final source. Preserve newly added diagnostics and native verification evidence; retired feature proofs map to supported replacements/absence. Then resume 434. |

Before editing any test, re-read its current assertions and amend the child preservation ledger for changes since this review. No task is completed by this review. Existing cache, equivalence and concurrency decision gates remain: reject an unsafe candidate or keep it unchanged with evidence; do not perform open-ended experiments or weaken correctness to force a speedup.

## Original audit observations and exact owners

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

The F01–F13 descriptions above are historical observations at the original audit SHA; the current-source review supersedes their obsolete counts/feature assumptions. Re-read actual source before implementation. Preserve newer correct work rather than restoring the old shape.

## Post-redesign applicability — mandatory for every child

324 inventories the accepted post-525 implementation and the 515/516/491 removal ledgers before any optimization. Historical filenames, case titles and counts below are starting evidence, not instructions to restore archival, development DB snapshots, old coordination or preview. Preserve every meaningful current assertion and map authorized removals separately; product removal is not a performance improvement.

330 keeps Project creation/name uniqueness, discovery and isolation proof without archived-state filters. 334 only batches a real retained local D1 fixture identified by 324; if snapshot removal leaves no applicable exporter or useful batching candidate, record that evidence and leave current code unchanged. 337 accepts the same current scope and explicit removal map.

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

`corepack pnpm check` keeps its complete deterministic validation scope, including App and Basic/Website/Game tests, applicable Worker/CLI tests, builds/types/static checks, and the Vite/D1 restart journey. Focused commands are explicitly partial, for iteration. Once caching exists, final acceptance uses a verified force-fresh path, with actual execution evidence for nested commands too.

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

Tasks 347–350 remove signed first-user/status/reset and dashboard credential management with their feature. Map exclusive old proofs to removal plus route-absence evidence; retain ordinary App signup/login/logout, invalid-signup and same-email-uniqueness checks, session/cookie/CSRF/rate limits, ownership, source+D1 persistence and release continuity. All unrelated repetitions and boundaries remain required. Task 350's explicitly authorized development-only App v1 replacement/old-Project cleanup is separate from performance work; it does not authorize artifact refreshes or deployments in these tasks. Completed historical evidence stays intact.
