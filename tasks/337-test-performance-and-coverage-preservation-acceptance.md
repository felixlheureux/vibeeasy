# Task 337 — Test Performance and Coverage-Preservation Acceptance

**Task contract:** 2
**Kind:** acceptance
**Status:** planned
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

- [ ] AC1: every original changed-scope behavior/parameter/assertion/path has a retained real proof or an explicitly demonstrated equivalent;
- [ ] AC2: numerical coverage, where supported, uses unchanged thresholds/denominators and shows no unexplained loss; unsupported boundaries are explicitly documented;
- [ ] AC3: complete/explicit test-owner discovery is reconciled with no hidden skips or filtered full gate;
- [ ] AC4: forced fresh validation executes all required owners despite warm caches and preserves local-only cache correctness;
- [ ] AC5: independent selection, failure detection and owned cleanup remain correct at all changed boundaries;
- [ ] AC6: final full deterministic gate passes freshly, with external/native evidence correctly scoped;
- [ ] AC7: measured performance results distinguish fixture, selection, caching and scheduling effects without fabricated savings;
- [ ] AC8: no production security, artifact/migration, CI-trigger or unrelated feature-policy change is hidden in the workstream.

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
