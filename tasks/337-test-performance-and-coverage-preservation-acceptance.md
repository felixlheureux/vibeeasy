# Task 337 — Test Performance and Coverage-Preservation Acceptance

**Task contract:** 2
**Kind:** acceptance
**Status:** complete
**Priority:** P0
**Depends on:** [336](336-measured-validation-concurrency-policy.md), [324](324-test-performance-baseline-and-proof-inventory.md), [325](325-reuse-immutable-workflow-test-bundles.md), [326](326-single-execution-ax-baseline-results.md), [327](327-static-checker-positive-fixture-isolation.md), [328](328-mcp-instruction-and-discovery-test-consolidation.md), [329](329-workflow-recovery-proof-consolidation.md), [330](330-independently-selectable-project-integration-tests.md), [331](331-focused-test-graph-and-complete-gate.md), [332](332-content-correct-local-validation-cache.md), [333](333-notes-authenticated-fixture-cost-reduction.md), [334](334-bounded-wrangler-d1-fixture-invocations.md), [335](335-postgres-migration-proof-query-consolidation.md)
**Open questions:** none

## Goal

Prove that the approved performance changes preserve all meaningful original behaviors, failure cases and test owners, while producing measured improvement where claimed. Certify fresh complete execution separately from local cache reuse and focused partial runs. The original audit was selective and unmeasured; do not upgrade that history into a claim that every repository test was previously certified redundant/nonredundant.

## Scope

Follow [queue.json](queue.json) and named prerequisites. Apply [323's current-baseline applicability and local execution cadence](323-test-performance-without-coverage-loss-plan.md#current-baseline-applicability--mandatory-for-every-child); this task changes only local validation.

### Stop condition / non-goals

Stop at honest acceptance and the final result table. No broad implementation, new benchmark/coverage platform, deleted test tier, speculative provider run, product deployment, optional Accounts approval or unrelated backlog rewrite.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Post-removal baseline:** [505](505-hosted-preview-removal-plan.md) retires hosted preview before this task. Use 512's explicit assertion mapping and the current retained native/Live/source model. Do not restore deleted helpers/tests to preserve historical counts; all unrelated meaningful proofs and repetitions remain required.
**Type:** Integrated acceptance/audit — do not implement unrelated fixes in this file.
**Recorded admission:** Queued
**Priority context:** P0
**Parent:** [323](323-test-performance-without-coverage-loss-plan.md)
**Dependency context:** Tasks 324–336 resolved, with explicit evidence for any candidate deliberately retained unchanged.
**Continuation:** Return to [queue.json](queue.json) after delivery; child/context pointers do not admit another task or hosted work.

### Required context and evidence inputs

Read parent 323 and every child completion record, especially:

```text
324 baseline commit/environment, expanded graph, file/case inventory and coverage support
325 immutable bundle counts and runtime isolation
326 AX real-result assertion map and failure variants
327 positive/negative checker map and real-root scan count
328 instruction union and modern/legacy wire proof
329 direct/public path equivalence and retained unique branches
330 title-by-title independent selection
331 full/leaf graph and nested command inventory
332 cache eligibility, invalidation, restoration, local-only and force-fresh proof
333 legitimate auth fixture/isolation and retained full login coverage
334 actual CLI result/launch map
335 actual PostgreSQL catalog/migration assertion map
336 comparable fresh concurrency evidence and final policy
```

Inspect actual final files/configs, not only completion prose. The definitive source/test inventory is the actual completed-498 Task 324 local baseline, final Git tree and installed runner discovery; the original October 8 counts/retired features are not requirements to restore. Commands reported in older tasks may need current names, but missing owners cannot be dismissed as renamed without mapping them.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One broad validation outcome is appropriate here because this is acceptance, not a multi-domain implementation. At most three validation milestones. A discovered defect routes to the smallest owning child/follow-up; do not turn this task into another runner, auth, fixture or product rewrite.

### Engineering-quality gate

**A/B — Authority:** Git diff, real runner discovery, actual Turbo/nested execution and the retained tests provide evidence. Test counts or green logs alone do not prove unchanged behavior. Reuse existing reporters/coverage/fault seams; no generic coverage certification service.

**C — State/failures:** full acceptance runs with fresh execution and clean owned fixture state. Successful cached task results do not prove a current fixture/runner environment. Preserve independent per-test lifecycle and failure propagation; no rescue retries, test filters or stale outputs in the final gate.

**D — Trust:** keep complete logs/artifacts private and redacted before sharing. No secrets/credentials/source dumps in committed timing summaries or cache outputs. Hosted/provider resources are touched only through existing explicitly authorized commands and cleanup ownership—not merely to make this optimization audit look comprehensive.

**E — Facts:** verify final installed tool versions and the actual semantics of force/cache/selection/coverage instrumentation. Public docs and local evidence are distinguished from hosted behavior. Numerical coverage is compared only with supported instrumentation and the same denominator/configuration.

**F — Policy:** no threshold reductions, new exclusions, timeout increases, disabled isolation, lower password cost, changed retry behavior or unmeasured concurrency appears in the combined diff. Any such discrepancy blocks acceptance and must be resolved, not silently grandfathered.

**G — Proof mapping:** original obligation → retained test and actual negative sensitivity; original owner → final complete/explicit gate; fresh validation → observed task execution; performance → comparable raw samples; privacy/isolation → inspected artifacts and cleanup results.

### Mandatory audit matrix

#### 1. Behavioral and numerical coverage

For each changed test, verify the child ledger is complete down to parameter/failure variants, intermediate states, real dependency and cleanup. Check the combined diff for assertions removed without an equivalent retained owner. Similar final status is not equivalence between direct and public controls or between schema-name checks and actual forbidden inserts.

Retain specifically:

```text
all current AX baseline scenarios and separately injected failures
modern MCP discover and legacy initialize/SSE
instruction union, context bounds and deliberate contract-drift detection
safe/unknown Workflow recovery, complete restart reuse, attempts and public terminal no-ops
automatic retry, supersession, contention and both cancellation stages
real PostgreSQL constraints, template selection, ownership and migration rules
real App password/login/cookie/logout/rate-limit/ownership behavior
ordinary signup/input validation/same-email uniqueness, session expiry and cookie/CSRF behavior
retired dashboard/BFF/Platform/internal account route absence (Tasks 347–350)
real retained Wrangler persistence/migration/schema/value proof from 324/334, with actual completed removals mapped and future 491 removal kept separate
real Vite/D1 process-restart persistence
current App/Basic/Website/Game compatibility and retired Starter absence
all independently reachable form/BFF/Platform/generated-App trust boundaries
native exec/Playwright/read_image verification and failed/missing-image reporting
source-continuity, completed hosted-preview retirement and non-waking status guarantees
current local cause/aggregate retention, including 527/528, targeted redaction, independent sinks and transport/background proofs
```

Compare numerical statement/branch/function/line coverage only where Task 324 established support. Keep the same included product files, thresholds and exclusions; explain changes caused by legitimate source line movement using covered-branch/function mapping rather than averaging away a lost branch. No unsupported Workerd/native coverage claim. If numerical evidence is unavailable, state it and supply the explicit behavior/path ledger and bounded failure probes; do not call an absent report 100% preservation.

#### 2. Execution and discovery

Reconcile every baseline test owner to final discovery. A consolidated title may replace multiple duplicate executions only with the assertion map. No uncovered TSX file, lost parameterized case, missing runtime/native selector, ignored test suffix or no-tests-success flag. Verify nested shell/Turbo commands as well as the outer graph.

The complete deterministic gate still includes the App client/worker suites, Basic/Website/Game, package tests/types, applicable direct Worker/CLI proof, static checks, builds and Vite/D1 restart. Explicit native/provider/cloud/OAuth/LLM lanes remain discoverable and retain their original safety/preflight policy; unchanged hosted lanes need not be rerun solely for docs/fixture optimizations, but must not be reported as freshly passed when not run.

#### 3. Cache and focused-run honesty

With populated local caches, run the verified fresh full command and prove cache-enabled task bodies actually execute. Check no nested command ignores the fresh flag. Verify one representative real invalidation matrix from Task 332 remains true after all later changes; a changed assertion/source/fixture/dependency cannot reuse a stale success. Confirm required outputs are restored safely and remote cache stays disabled.

Run representative focused unit, integration, static, App and modern/legacy cases individually. Verify selected later Project tests no longer depend on earlier `it` blocks. A focused result explicitly omits broader acceptance; documentation cannot call it a full pass.

#### 4. Isolation and failure sensitivity

Review actual fixture ownership after setup failure, assertion failure and cancellation. Immutable bundle reuse must not share Miniflare/Workflow/SQL state; Notes fixture reuse must not leak users/sessions/rows; retained CLI fixtures keep their independent state directories; global Testcontainers behavior remains invocation-scoped.

Run bounded temporary fault probes against changed proof owners: missing AX result/wrong tool sequence, repeated Workflow effect or wrong restart step, invalid instruction/serialized response, missing catalog object, malformed CLI result, invalid Notes session and stale-cache perturbation. Use existing narrow seams and restore probes. Do not add a permanent duplicate integration matrix just for this audit. Record which probes were actually exercised versus retained from child evidence.

#### 5. Performance claims

Compare Task 324 baseline to the final implementation using the same machine/toolchain/installed dependencies/images and selected proof inventory. If product changes occurred in parallel, use isolated comparable revisions or explain confounding changes; do not attribute unrelated test removals/additions to this work.

Report separately:

```text
fresh full-gate wall time
fresh targeted suite time and setup/test/teardown split
warm local-cache hit feedback time
focused partial command cost and omitted owners
actual bundle compilations, AX scenario executions, repo scans, Wrangler launches,
auth fixture operations and PostgreSQL catalog query counts
concurrency-only difference under equal fresh work
```

Use actual sample counts, medians/ranges where enough comparable samples exist, and retain failures. At least three comparable targeted samples support a targeted claim; take paired full-gate samples where practical and explicitly label limited full sample counts. No percentiles from tiny samples, extrapolated percentage from process counts or invented minutes saved.

## Behavior and acceptance

- [x] AC1: every original changed-scope behavior/parameter/assertion/path has a retained real proof or an explicitly demonstrated equivalent;
- [x] AC2: numerical coverage, where supported, uses unchanged thresholds/denominators and shows no unexplained loss; unsupported boundaries are explicitly documented;
- [x] AC3: complete/explicit test-owner discovery is reconciled with no hidden skips or filtered full gate;
- [x] AC4: forced fresh validation executes all required owners despite warm caches and preserves local-only cache correctness;
- [x] AC5: independent selection, failure detection and owned cleanup remain correct at all changed boundaries;
- [x] AC6: final full deterministic gate passes freshly, with external/native evidence correctly scoped;
- [x] AC7: measured performance results distinguish fixture, selection, caching and scheduling effects without fabricated savings;
- [x] AC8: no production security, artifact/migration, CI-trigger or unrelated feature-policy change is hidden in the workstream.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure routing and cleanup

Coverage/inventory gap → reopen only the owning new child or create a narrow follow-up, not a waived pass. Cache false hit → disable that candidate pending correction, then prove fresh validation. Baseline regression → preserve first failure and diagnose; no timeout/retry/exclusion adjustment. Resource leak → stop subsequent runs until exact owned cleanup. Hosted/unconfigured lane → state unverified, never passing. Unknown performance impact → report unknown; correctness and coverage cannot be traded for a favorable number.

## Implementation plan

### Milestone 1 — Reconcile preservation and scope

Read all child evidence, inspect the combined source diff, compare baseline/final discovery and complete the obligation ledger. Check production code, retained artifacts/migrations, thresholds, triggers and security policies for unintended change. A missing mapping blocks acceptance before timing claims.

### Milestone 2 — Execute fresh correctness and isolation proof

Run changed suites individually, the applicable package/runtime owners and one complete forced-fresh deterministic gate. Reuse credible child negative/cleanup evidence for unchanged code; rerun probes affected by later edits. Run any changed native execution path with its existing local prerequisites, but do not invoke hosted resource mutations without their existing authorization. Record failures honestly and route fixes to an owning task, then rerun the focused failed owner and final gate.

### Milestone 3 — Compare performance and close the workstream

Collect comparable final samples; reconcile structural count reductions with actual timings. Distinguish cache, scheduling and fixture effects. Publish a redacted result table and remaining safe limitations. Close only when every coverage obligation is preserved and the final complete gate is fresh/green. Then return to the manifest (the remaining workspace implementation resumes before the unchanged hosted acceptance sequence); local optimization acceptance does not certify hosted product behavior. A candidate retained unchanged is reported as such, not claimed as a speed gain.

## Removal and documentation

### Documentation impact

Update parent 323 and this acceptance record with final committed SHAs, implemented/retained children, complete assertion/path ledger, actual sample results and cache/fresh command semantics. Current testing/developer docs must match final defaults. Preserve older audit and completed historical task evidence; do not rewrite them to claim new timing results.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification command contract

Use the exact final verified commands from Task 331/332, not assumed current latest syntax. Minimum closeout includes:

```bash
git diff --check
corepack pnpm check --dry=json
corepack pnpm exec vitest run --config vitest.root.config.ts tests/test-lanes.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform test:worker:cli
corepack pnpm --filter vibeeasy-app check
corepack pnpm test:starter:live-d1
corepack pnpm check --force --summarize
```

Do not mechanically run redundant aggregates after every command: use focused checks first, reuse same-revision owner evidence, and run the final fresh full gate once after all corrective diffs are settled. Explicit additional repetitions are measurements with recorded purpose. If the final fresh command differs, record and verify it including nested execution.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`337-test-performance-and-coverage-preservation-acceptance`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Attach the baseline/final inventory and preservation ledger, comparable timing table, actual structural counts, fresh-cache-bypass evidence, cleanups and explicitly unverified external boundaries.

### Completed local acceptance — 2026-10-16

**Candidate and authority.** Started with clean `main` at `39b3dacb`, equal to `origin/main` (`git@github.com:vibeeasy/platform.git`); index, worktree and untracked inventory were empty, and there was no local-only commit or owned running test. The completed-498 baseline is `6921350c`; the delivered child commits are 324 `0da197a7`, 325 `d9b743a1`, 326 `0900fb34`, 327 `57841509`, 328 `0f32b977`, 329 `cbce168b`, 330 `5bfe718a`, 331 `b7a913a7`, 332 `3a175b85`, 333 `03e02760`, 334 `e5db19de`, 335 `646305f6` and 336 `39b3dacb`. The intervening `8406feef` is a separate checked-runtime-tooling plan, with no executable test-performance change. The actual combined executable diff changes test bodies/fixtures, the Turbo graph/cache launcher and policy comments, plus one App registry **test** parity exception; it changes no shipping runtime, product schema, SQL migration, retained App artifact, lockfile, password policy or CI trigger. Current `docs/testing.md` and `docs/local-development.md` already describe the final local-only cache, one-task full-gate policy and focused/full commands; docs impact here is this acceptance record, parent 323 and queue evidence only.

**Discovery and denominator (AC2–AC4, AC6).** Installed Node 24.21.0, pnpm 12.5.1, Turbo 2.11.7 and Vitest 4.1.11 match the baseline pins. Actual `corepack pnpm check --dry=json` has 39 nodes, **32 executable tasks** and seven commandless transit nodes; its nested `test:starter` runs App/Basic/Website/Game and `check:repo` runs the fixed-port Vite/D1 restart followed by six static commands. The 324 baseline selected 222 Vitest files/2,345 cases. Every baseline file remains selected; the new `tests/mcp-instructions.test.ts` makes **223 files**. Case arithmetic is 2,345 − 7 AX duplicate scenario executions (326) − 1 net instruction consolidation (328: AX −2, integration −2, pure file +3) − 1 equivalent safe Workflow case (329) + 2 lane-graph guard cases (331) + 1 Notes expired/foreign-session case (333) = **2,339**. The forced final log independently sums to 223 Vitest files/2,339 passed cases across 18 runner report groups, plus Website's two Node tests and the Vite/D1 journey. No file is hidden by a renamed suffix or a success-on-zero flag. Explicit native foundation/egress/build/migration, OAuth browser, provider, cloud and LLM selectors remain configured and outside this ordinary graph, as inventoried in 324; none is called a fresh pass here. CI remains `workflow_dispatch` only.

**Preservation and failure ledger (AC1, AC3, AC5, AC8).** Each row names the old obligation, final real owner and sensitivity evidence. Child probes are cited only where the affected code was unchanged afterward.

| Baseline obligation → final owner | Retained paths and negative sensitivity |
| --- | --- |
| AX F01/F05 → `tests/ax.test.ts` (17 cases), `tests/mcp-instructions.test.ts` (3) | All 19 corpus scenarios still run once; the seven detailed read/edit, selection, conflict, invalid-input, no-op and literal assertions consume named result objects. Five separate native/image/build/live-state scenarios, unsafe retry, entitlement and brief failures remain. Task 326's missing/duplicate result and wrong-tool probes failed; the final AX file passed 17/17 in each of three samples and the baseline-only focused title passed 1/1. |
| MCP guidance/wire F05 → pure file and Platform `mcp-instructions.integration.test.ts` (2) | Required/forbidden vocabulary, first-512 and full-string rules, byte bounds and seven drift variants remain. Modern official SDK performs initial and repeated discovery plus tool/footprint assertions; legacy POST/SSE initialization is separate. Task 328's wrong serialized instruction probe failed. In this run modern and legacy titles each passed alone, 1 passed/1 intentionally skipped. |
| Workflow F02/F03 → deployment (15) and production (13) integration plus direct control/runtime cases | Each file compiles immutable source once; every `setup` still owns new PostgreSQL/Miniflare/Workflow/effect state. Safe public retry retains exact suffix, attempts, seven-call sequence, whole-instance restart and terminal no-ops; distinct direct unknown Worker inspection and public unknown service inspection remain. Automatic retry, supersession, contention, both cancellation stages, publication loss and phase/cleanup errors remain. Tasks 325/329 proved missing bundle, duplicate effect, wrong restart, unknown inspection and cleanup aggregation fail; this run's full 45-file integration lane passed 521/521. |
| Static F04 → controlled root positive fixtures, original negatives and three real CLI scans | Architecture 48, conventions 7 and Sandbox 14 cases retain rule inventories, positive metadata and their negative variants. Task 327's missing image prefetch probe made the real CLI fail; selected architecture positive passed 1/1 here. The complete `check:static` still invokes each actual-checkout CLI once. |
| Projects F08 → nine lifecycle and seven discovery PostgreSQL cases | First-test membership/service/IDE composition, exact App/Basic/Website/Game selection, idempotency/lost-response/concurrent creation, summary no-leak, equal-time pagination, escaped search, passive activity and isolation remain. Task 330 selected every one of the 16 titles alone, shuffled them and probed partial setup/assertion cleanup. This run separately selected the later summary case: 1 passed/6 intentionally skipped. |
| App Notes/auth F06 → five Notes Worker and eleven auth Worker cases | Four old Notes assertion bodies remain, with per-case legitimate signed test-only session and ordered D1 cleanup batch; new expired-session/foreign-user case passed alone here. Full App check passed 44/44. Real HTTP signup/password/login/cookie/logout/rate-limit/ownership remains in auth cases; the retained v1 artifact/digest remains pinned, with only unpublished authoring test-byte parity excepted. |
| Wrangler/Vite F07/F12 → three CLI fixture cases and `tests/app-live-d1.ts` | Task 334 deliberately retained all 15 observed CLI launches in the snapshot fixture; they remain necessary until 491 removes that feature. Both Vite/D1 Wrangler launches remain for before/after migration and restart. Here CLI passed 3/3 and Vite saw the retained row and new table. A temporary malformed CLI result made the selected FTS case fail at `Unexpected pinned Wrangler JSON result`; after byte-identical restoration it passed 1/1. |
| PostgreSQL F13 → migration catalog case and separate `deployments.integration.test.ts` | Journal file count/timestamps/SQL hashes, every Drizzle column/nullability, relation-keyed FK/check/unique names, exact composite FK, forbidden fields/tables, template selection and retired Starter absence remain. Task 335's missing row/FK/wrong-definition/journal probes failed; forbidden cross-Project inserts remain a separate real enforcement test. Current migration/integration lane passed. |
| Unchanged cross-boundary proof → complete retained owners | Dashboard/BFF/Platform/internal-account route absence; ordinary App auth/cookie/CSRF; App/Basic/Website/Game compatibility; independent form/BFF/Platform trust; source continuity, retired preview and non-waking status; local diagnostic cause/aggregate/redaction/sink proofs including 527/528 all remain in the baseline file inventory and passed ordinary gate. Native exec/Playwright/read_image and confirmed Live have separate explicit owners; their hosted/native assertions were not removed or rerun by this documentation acceptance. |

The current probe additions were temporary and removed. A selected failing test is reported as a failure, never as a passing gate. Setup failures, assertion failures and cancellation cleanup in Workflow, Projects and App retain their child-proven fixture ownership; no mutable Workflow instance, SQL connection, user/session or D1 state was shared for speed. The three preexisting native/proxy containers were present before and after; no PostgreSQL/Ryuk test container or owned Node process remained, and port 5173 had no listener after the gate.

**Numeric coverage and cache nuance (AC2, AC4).** No package script or Vitest config supplies statement/branch/function/line instrumentation or thresholds; optional coverage peers in the lockfile are not an installed root provider. Thus no same-denominator numerical comparison exists for ordinary, Workerd or native tests; 100% preservation is not claimed. Path/assertion maps, actual discovery and fault probes above carry the bounded evidence. The only cacheable task is `@vibeeasy/contracts#typecheck`, with local-only Turbo access and no generated outputs; all test/build/aggregate tasks are uncached. A warm current-source hit took **0.33 s** (1/1 cached). Changing a Contracts `tests/` file caused a dry-key **MISS** and actual re-execution; it did not cause a TypeScript failure because `packages/contracts/tsconfig.json` includes `src/**/*.ts` and `test/**/*.ts`, while that case lives in `tests/`. This corrects 332's broad prose that typecheck checks all package tests: the separate Contracts Vitest task owns that file and is always uncached. Changing included `src/errors.ts` caused a MISS and real TS2322/exit 2, and restoring the exact bytes restored a hit. The failed result was not cached. Both files were byte-identically restored. A warm `tasks typecheck --force` reported `cache bypass, force executing`, 0/1 cached; nested full-gate force likewise bypassed Contracts and every other node. Task 332's disposable-copy matrix additionally covers assertion/source/config/lockfile/toolchain invalidation, log restoration and zero remote HTTP requests; the task has no imported workspace dependency or separate mutable fixture, while external resolution is covered by the lockfile. Later children changed none of those cache inputs or policies.

**Measured costs (AC7).** These are same-VM observations, not portable budgets. Vitest transform/import/setup/test/environment phase totals can overlap between files; global PostgreSQL startup and teardown are not separately reported by Vitest. The temporary selected Workflow case probe below measures its own `setup`/body/cleanup, excluding global fixture/import. All three samples passed and the probe was removed before a clean selected rerun (1/1).

| Selection | Baseline / later comparable evidence | Final or accepted observation | Interpretation |
| --- | --- | --- | --- |
| Complete forced fresh gate | 324: one 501.16 s, 222 files/2,345 cases; 336 final: one 488.05 s, current 32-node policy | One **492.80 s** wall, 32/32 tasks, 0 cached, 223 files/2,339 cases; summary `.turbo/runs/3KnlOQ3PrD4xUvMsXkUacCF6ShV.json` | Different case inventory from 324 and one sample each: no isolated full-gate speedup or median claimed. |
| AX selected file | 324: 2.76/2.80/2.82 s, 26 cases; 326: median 2.85 s, 19 cases | 2.73/2.76/2.79 s, median **2.76**, range 2.73–2.79, 17 cases | Structural scenario execution 31 → 24; changing test inventory prevents attributing wall difference to one edit. |
| Workflow two files | 324: one 27.74 s/29 cases; 325: one 24.12 s/29; 329: one 24.13 s/28 | 28 retained cases; two immutable bundle builds instead of 29, and one equivalent safe fixture execution removed | Single, changing-inventory samples; no stable wall percentage. |
| Selected public safe Workflow case | No same-case baseline | Three instrumented wall samples 8.61/8.06/8.14 s (median **8.14**, range 8.06–8.61). Per-case setup 872.1/872.2/882.4 ms (median 872.2), body 708.0/730.6/695.8 (median 708.0), cleanup 151.3/153.5/151.5 (median 151.5). Vitest durations 7.85/7.30/7.37 s. | Case phases exclude global PostgreSQL setup/import; no before/after speed claim. |
| Notes four original cases | 324: one 8.34 s wall, 469 ms test phase | 333: one 9.13 s wall, 180 ms test phase; 4 HTTP signup/hash calls → 0, 4 legitimate `saveUser`/`login` pairs, 20 cleanup `run` calls → 4 ordered batches | Fixture work reduced; process startup dominated and wall did not improve in the one pair. |
| Migration catalog case | 335 pre: one 6.37 s; 45 measured `db.execute` calls | 335 post: one 5.89 s; 18 measured calls | 27 fewer SQL calls, no stable wall claim. |
| Pure five-package typecheck scheduling | 336 equal force-fresh work: outer 1 wall 9.628/9.428/9.630 s | Outer 2 wall 5.548/5.751/6.776 s; medians 9.628 vs **5.751** s | Three paired samples support only the optional pure selection; global outer cap remains one. Sampled peak RSS rose from about 746–752 to 1,059–1,104 MiB. |
| Local cache feedback | 332 hit 0.29 s, miss/forced about 1.99 s | Current warm hit **0.33 s**; actual source miss/failure and forced execution observed | Feedback-only saving; no full-gate time is inferred. |

**Final verification and delivery boundary (AC3–AC8).** Focused `tests/test-lanes.test.ts` passed 9/9 with normal VM subprocess permission; an initial tool-sandbox invocation had two child-Node `EPERM` failures, not test-policy failures. Direct Platform integration passed 45/45 files, 521/521 cases in 84.31 s (Vitest 83.49 s; transform 2.82, import 49.74 and overlapping test phases 100.26 s); Worker CLI passed 3/3 in 22.55 s; App `check` passed 44/44 plus typecheck/build in 30.39 s; Vite/D1 restart passed in 12.49 s. Individually selected AX, controlled static positive, later Project summary, modern MCP, legacy MCP and expired Notes session passed. `corepack pnpm check --force --summarize` then passed the full 32/32, 0-cache gate; the log includes actual Contracts `force executing` and nested Vite/D1 plus static execution. No external SaaS credential, Doppler, cloud/provider/host fixture, deployment, remote migration/reset or infrastructure operation was used. The actual acceptance diff contains only this evidence, parent 323 and queue/generated view: no runtime caller, state owner, validation rule, retry, security boundary or test selector was changed by 337. The combined child diff was reviewed against those owners above, including the single cache owner, exact fixture cleanup and unchanged native/CI policy. After evidence-only closeout, `docs:check` passed (15 active/489 task docs), queue `--check`, queue JSON parse and `git diff --check` passed. An initial sandboxed docs check could not spawn Python (`EPERM`); the same candidate passed under normal VM subprocess permission. The completion commit SHA and remote containment belong in the final delivery report. **Open questions: none.**
