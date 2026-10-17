# Task 323 — Test Performance Without Coverage Loss

**Post-removal baseline:** [505](505-hosted-preview-removal-plan.md) retires hosted preview before this task. Use 512's explicit assertion mapping and the current retained native/Live/source model. Do not restore deleted helpers/tests to preserve historical counts; all unrelated meaningful proofs and repetitions remain required.

**Type:** Parent Plan / Engineering Productivity + Acceptance — execute children, not this file.
**Status:** Complete for the local test-performance track. The [queue](queue.json) owns subsequent work and human holds.
**Priority:** P0 local/deterministic performance so subsequent implementation benefits from a faster reliable loop.
**Baseline prerequisite:** [498](498-independent-workspace-observations.md) completed. Tasks 490/504/525 and cloud performance 339–345 are not prerequisites for this local work. Their existing acceptance scope, holds and relative queue order remain unchanged. [queue.json](queue.json) is authoritative; [README.md](README.md) is generated.
**Original audit baseline:** `e636888079a775d8f020659ca69d287fc3329ef3` (historical). **Source review:** main `d0cdfa64dc6eee1ed99244741c706123687dddea`, 2026-10-13. The latest source review below supersedes the old placement and applicability assumptions. Task 324 measures the actual completed-498 candidate; this planning review ran no benchmarks and certifies no test as redundant.


## Assignment and completion contract

Parent plan / audit index; not an executable implementation task.

Preserve child technical dependencies and completed evidence. Human direction on 2026-10-16 moves only local test performance ahead of remaining backend implementation; it does not admit cloud acceptance, deployment or changes to in-flight 498.

Executable children use [TEMPLATE.md](TEMPLATE.md) and [task-authoring.md](../docs/task-authoring.md): stable ACs, explicit scope/owners/failure proof, required gates, and the exact task-filename commit subject followed by push and remote verification. This index does not create a second implementation or acceptance authority.

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups. Parent closure requires all owned child outcomes and integrated gates, with exact limitations preserved. A planning-only update commits/pushes its own descriptive change; it never checks implementation criteria as passed.

Maintain a concise continuation record: completed children/criteria, exact blocker/question and resolution owner, evidence/candidate, owned resources, remaining work and safe next action. Preserve failed/unrun results and all previously scoped human deferrals.

## Human outcome and authority

Make validation faster **without reducing test coverage**. The approved work is eliminating redundant execution, avoiding unnecessary fixture setup, repairing focused-run isolation, and making scheduling/cache decisions demonstrably safe. It is not permission to remove security cases, weaken assertions, skip failing tests, or rename a smaller selection to the full gate.

The source-level audit supplied in the conversation was selective, not an assertion-by-assertion certification of every repository test. Its process/scenario counts are observations of source, not measured durations. Tasks below carry those observations and exact starting paths so implementation needs no chat history. Task 324 establishes real baseline evidence; Task 337 checks the final result. Do not claim a percentage speedup before those measurements.

Read `AGENTS.md`, `docs/task-authoring.md`, `tasks/TEMPLATE.md`, and relevant current testing/configuration documentation. Existing Tasks 175 and 201–206 contain historical reliability/scheduling evidence; keep their completion records and accepted limitations intact. This is a new follow-up, not reopening them. Completed App-authentication, recipe/starter, entitlement and native-browser work remain intact. This parent does not change Accounts policy or authorize any deployment.

## Queue and children

Take one child at a time in the manifest order; dependencies below identify technical prerequisites. Do not start another agent on the same test or `turbo.json` concurrently.

| Task | One outcome | Audit finding | Technical prerequisite |
| --- | --- | --- | --- |
| [324](324-test-performance-baseline-and-proof-inventory.md) | Baseline timings, discovered test inventory and preservation ledger | All; measurement gap | Completed 498; local baseline |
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

## Current-source review — 2026-10-16

Reviewed main `671ef8753ec44508a343570eb87e009dd7712330`, with 497 complete and 498 in flight. This is source evidence, not measured duration or a redundancy verdict. Reconcile 498's completed diff before collecting 324's baseline. Do not combine the children into a large rewrite.

| Children / finding | Current evidence and execution consequence |
| --- | --- |
| 324 — baseline | Inventory the actual local checkout, including completed 496/497/530 and subsequently completed 498. Do not wait for 490/504/525, or claim future autosave/snapshot-removal behavior is already present. |
| 325 / 329 — F02/F03 | Both Workflow fixtures still call esbuild inside setup. Deployment now has thirteen source-visible setup call sites, including newer failure/cleanup/inspection cases; call sites are not runtime invocation counts. Reuse only immutable bundle bytes. Keep separate direct/public recovery branches unless equivalence is demonstrated. |
| 326 — F01 | AX still runs the corpus and repeats detailed scenarios. Preserve independent fault variants and live-state assertions; final corpus state is not per-scenario evidence. |
| 327 — F04 | Architecture, convention and shim positive tests still read the actual checkout before static CLI checks run again. Preserve all synthetic negatives and newer bootstrap/image assertions. |
| 328 — F05 | Instruction and discovery coverage remains spread across AX and the real MCP integration owner. Consolidate only the current assertion union; retain modern and legacy wire boundaries. |
| 330 — F08 | Project membership is still seeded in the first Project test; discovery's summary still consumes Projects created by earlier tests. Keep current App/Basic/Website/Game and isolation assertions. |
| 331 / 332 — F09/F10/F12 | Leaf lanes still depend on `^test:lanes`; every Turbo node is uncached. The complete root gate also owns Vite/D1 restart proof through a nested shell command. Fix selection first; cache only a small audited pure allowlist. A cache hit cannot replace required fresh final acceptance. |
| 333 — F06 | Notes still signs up through the real HTTP endpoint in beforeEach. Reduce setup only if legitimate authentication, cookie/session and ownership proof remain intact. |
| 334 — F07 | Local D1 export/import tests still exist; 491 has not removed them. Preserve their current full-gate coverage, but avoid optimizing a snapshot-only fixture scheduled for deletion. Inspect independently retained D1/migration callers or close unchanged with evidence. |
| 335 — F13 | Migration proof currently hardcodes 32 and reads overlapping catalog projections. Derive expectations from committed history; retain explicit constraints, current templates and retired-feature absence. |
| 336 — F11 | Actual outer cap is 1 and ordinary Vitest workers are 2; the shared comment still says two outer tasks. The constrained development host is the target. No default increase without resource evidence; retaining 1 is valid. |
| 337 — acceptance | Compare with 324's actual local baseline. Preserve diagnostics and native owner discovery; return to the manifest's next workspace task. Hosted acceptance stays with its existing owners. |

Before changing a test, re-read its current assertions and amend the preservation ledger for newer changes. No task is completed by this review. Reject unsafe or unhelpful candidates with evidence; do not add retries, relax isolation or weaken correctness to manufacture a speedup.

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

## Current-baseline applicability — mandatory for every child

324 inventories the actual completed-498 checkout before optimization. Completed 512/515/516 removals and their retained absence proofs apply. Future 471/491/517/518/523 behavior does not: existing development DB snapshot, source/recovery and diagnostic tests remain required until their feature-owning task changes them. A planned removal is not permission for a performance task to delete proof.

330 keeps Project creation/name uniqueness, discovery and isolation without reintroducing removed archival fields. 334 selects at most one useful retained local D1 fixture, preferring an owner outside 491's scheduled snapshot-only removal. If no useful candidate remains, record the source evidence and leave current code and tests unchanged; do not wait for 491. 337 accepts this same baseline and actual completed-removal map.

## Local execution cadence — mandatory for every child

324 records one fresh complete baseline and a bounded cost inventory. Use direct nonempty selected-file/case commands during implementation, avoiding broad aggregates as inner-loop commands. Collect repeated targeted samples only for the specific performance comparison being claimed. Do not benchmark every explicit native lane or start hosted/provider/OAuth/LLM suites for this track; unchanged external owners are inventoried from their configuration and existing evidence.

Each executable child keeps one successful fresh root completion gate on its final candidate, plus proof outside that gate only where its changed local boundary requires it. A successful invocation can supply both its required gate and a timing sample; do not run an identical gate again solely for another checklist or report. After a broad failure, diagnose with the smallest relevant proof before rerunning the required final gate. Documentation-only changes after a successful code gate require their own checks, not another identical runtime run. Changed executable inputs invalidate affected evidence. Task 337 uses its final required fresh gate as the integrated timing run; extra full runs need a concrete measurement question.

Command lists below identify proof owners, not an instruction to run every aggregate after each edit. Preserve scenario variants, failure detection and final acceptance. This cadence grants no waiver for missing/failed required proof and no new global focused-only completion policy.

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

## Parent completion report — 2026-10-16

The accepted completed-498 baseline is `6921350c` on the Ubuntu VM with Node 24.21.0, pnpm 12.5.1, Turbo 2.11.7, Vitest 4.1.11 and local Docker. [324](324-test-performance-baseline-and-proof-inventory.md) records its one 501.16-second uncached full run, 222 Vitest files/2,345 cases, and the [per-file inventory](test-performance-baseline-owner-inventory.md). [337](337-test-performance-and-coverage-preservation-acceptance.md#completed-local-acceptance--2026-10-16) contains the complete old-obligation → final-owner and negative-sensitivity ledger, all measured samples and final cleanup. The intervening `8406feef` checked-tooling plan is independent of the performance implementation.

| Child and delivered commit | Accepted outcome |
| --- | --- |
| 324 `0da197a7`; 325 `d9b743a1`; 326 `0900fb34`; 327 `57841509` | Real baseline; immutable Workflow source built once per file; one AX corpus execution; controlled static positives with one real checkout scan per CLI. |
| 328 `0f32b977`; 329 `cbce168b`; 330 `5bfe718a`; 331 `b7a913a7` | Pure instruction union plus one modern discovery and separate legacy SSE; equivalent safe Workflow retry merged; all 16 Project titles independently selectable; focused leaves and complete graph reconciled. |
| 332 `3a175b85`; 333 `03e02760`; 334 `e5db19de`; 335 `646305f6`; 336 `39b3dacb` | One local-only Contracts typecheck cache; legitimate per-case Notes sessions and batched cleanup; Wrangler candidate deliberately unchanged because no redundant retained launch; 45 → 18 measured migration SQL calls; optional outer-two override only for five pure typechecks, with global outer-one policy retained. |
| 337 (this acceptance's delivery commit is reported with remote verification, not embedded in its own source) | Fresh full inventory, path/failure review, cache perturbation and bounded probes accepted. |

The actual final dry graph is 39 nodes/32 executable tasks. Case arithmetic from 324 to the final **223 Vitest files/2,339 cases** is −7 AX, −1 net instruction consolidation, −1 equivalent Workflow case, +2 lane guards and +1 Notes failure case, with one added pure instruction test file and no lost baseline file. Website's two Node tests and the fixed-port Vite/D1 restart also passed. The final `corepack pnpm check --force --summarize` completed **32/32 tasks, zero cached, 492.80 seconds wall**, summary `.turbo/runs/3KnlOQ3PrD4xUvMsXkUacCF6ShV.json`; it visibly bypassed Contracts and ran the nested Vite/D1/static tail. A focused warm Contracts cache hit took 0.33 seconds, while a checked source perturbation missed and failed TypeScript; byte restoration returned a hit, and `--force` executed. The `tests/` perturbation also missed but the package `tsconfig` does not typecheck that directory; its separate uncached test lane remains the assertion owner. This corrects the overbroad test-typecheck description in 332 without changing the accepted cache boundary.

Performance is scoped to what was measured: three equal-work paired samples in 336 support the optional five-package outer-two typecheck command (medians 9.628 versus 5.751 seconds, with higher sampled RSS). Three current AX samples had a 2.76-second median but a different case inventory from 324's 2.80-second median. The 324/337 full runs are one sample each with changed test inventory, so neither a stable full-gate percentage nor isolated causal saving is claimed. Workflow compilation 29 → 2, AX scenario executions 31 → 24, migration SQL calls 45 → 18 and Notes signup/cleanup invocation reductions are structural counts, not extrapolated minutes. The retained CLI snapshot fixture still has 15 launches; the Vite/D1 journey keeps its necessary two. Task 337 also records three selected Workflow setup/body/cleanup samples and a malformed CLI result probe.

No installed numerical statement/branch/function/line coverage provider or threshold existed at either denominator. The path/parameter/negative ledger and real PostgreSQL/Workerd/CLI execution therefore bound the preservation claim; no numeric or native/hosted coverage percentage is asserted. Temporary probes were restored, no owned test process/PostgreSQL container/port-5173 listener remained, and the three preexisting native/proxy containers were preserved. CI stays manual `workflow_dispatch`; the local-only Turbo cache has no remote access, and no production security, retained artifact, SQL migration or provider policy was changed. Native, provider, cloud, hosted and CI acceptance retain their separate queue owners and are **not** certified by this local track. There is no remaining local-performance follow-up required for this parent. **Open questions: none.**

## Authentication scope reconciliation — 2026-10-08

Tasks 347–350 remove signed first-user/status/reset and dashboard credential management with their feature. Map exclusive old proofs to removal plus route-absence evidence; retain ordinary App signup/login/logout, invalid-signup and same-email-uniqueness checks, session/cookie/CSRF/rate limits, ownership, source+D1 persistence and release continuity. All unrelated repetitions and boundaries remain required. Task 350's explicitly authorized development-only App v1 replacement/old-Project cleanup is separate from performance work; it does not authorize artifact refreshes or deployments in these tasks. Completed historical evidence stays intact.
