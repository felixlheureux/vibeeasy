# Task 325 — Reuse Immutable Workflow Test Bundles

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [324](324-test-performance-baseline-and-proof-inventory.md)
**Open questions:** none

## Goal

Remove repeated esbuild setup without removing or merging any scenario. At audit SHA `e636888`, the deployment-Workflow file has nine scenarios whose `setup()` calls compile the same entry/options; production-Workflow setup has the same structure. Actual savings must be measured against Task 324, not estimated from test count.

## Scope

Follow [queue.json](queue.json) and named prerequisites. Apply [323's current-baseline applicability and local execution cadence](323-test-performance-without-coverage-loss-plan.md#current-baseline-applicability--mandatory-for-every-child); this task changes only local validation.

### Stop / non-goals

Stop at in-process immutable preparation reuse. No scenario merge, persistent cache, shared Miniflare, esbuild upgrade, timeout/retry change, CI or production modification.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued
**Priority context:** P0
**Parent:** [323](323-test-performance-without-coverage-loss-plan.md)
**Dependency context:** [324 — Baseline](324-test-performance-baseline-and-proof-inventory.md)
**Continuation:** Return to [queue.json](queue.json) after delivery; child/context pointers do not admit another task or hosted work.

### Required context / current starting map

Read parent 323 preservation/measurement rules and `docs/testing.md`.

Expected to change:

```text
apps/platform/tests/integration/deployment-workflow.integration.test.ts
apps/platform/tests/integration/production-workflow.integration.test.ts
```

Inspect but do not change without necessity:

```text
apps/platform/tests/integration/support/deployment-workflow-worker.ts
apps/platform/tests/integration/support/production-workflow-worker.ts
apps/platform/tests/integration/support/production-migration-fixture.ts
apps/platform/vitest.integration.config.ts
```

The `setup()` functions currently own SQL fixtures, `esbuild.build`, Miniflare construction, Workflow instance creation and `finally` cleanup. Preserve that ownership, moving only immutable compilation out of the per-scenario work.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome: build each unchanged fixture Worker once per file execution instead of once per scenario. Two test files, two tightly coupled milestones; one optional test-local helper only if truly useful. No persistent cache, runtime reuse, global test framework or production refactor.

### Engineering-quality gate

**A/B:** authoritative code is each existing esbuild invocation. Keep exact `entryPoints`, `bundle`, `write:false`, ESM format, platform, conditions, external `node:*`/`cloudflare:*` modules and `createRequire` banner. Reuse the current build result rather than synthesizing another Worker.

**C:** a file-local lazy `Promise<string>` (or equivalent typed immutable output) deduplicates simultaneous setup callers. Assign the promise before awaiting it. Scope lifetime to that file process/run; a later watch/rerun must rebuild changed source. Never capture mutable `fault`, `publication`, DB-required flags, actor/Project IDs, effects/calls, barriers or env objects in the compilation closure. Those remain per setup.

**D:** compiled fixture code is repository source; no actual credentials or captured runtime bindings enter it. Cache no SQL URL, private token, runtime handle or output response. Return immutable string bytes only, not a mutable result object callers can alter.

**E:** verify installed esbuild's `build({write:false})` output and failure semantics against [official API](https://esbuild.github.io/api/). Do not upgrade it or enable persistent incremental contexts. Confirm Vitest file-module lifetime for the chosen helper against the pinned runner.

**F:** no product clocks, worker limits, output caps or config/env fields change. Memoization lifetime is a local implementation detail; no filename/mtime-only disk cache.

**G:** real PostgreSQL and actual Miniflare Workflow remain the proof boundary. Typed immutable fixture output → a bounded diagnostic build-call count and unchanged test inventory. UI/public contracts do not apply.

### Locked invariants and scope

Every test still creates and cleans its own Miniflare, Workflow instance, SQL rows, handlers, release/entered barriers and provider substitutes. Keep cancellation release, `instance.delete`, `worker.dispose`, user cleanup and fixture cleanup on both success and failure. No shared Workflow state or concurrent reuse of one instance.

No test title, assertion, production path, fixture fault, timeout or retry changes. Scenario consolidation is Task 329, not this task. If bundling actually varies in newer source, key only by a complete immutable specification or retain a distinct file-local build for each real variant; do not force one build where source differs.

## Behavior and acceptance

- [ ] AC1: unchanged bundle specification and one build per entry/file run proven;
- [ ] AC2: every original scenario/parameter/assertion still executes;
- [ ] AC3: each test retains fresh PostgreSQL/Miniflare/Workflow mutable state;
- [ ] AC4: build and test failures preserve cleanup and never reuse stale/empty output;
- [ ] AC5: independent selected/full-file runs pass and measured setup cost is recorded;
- [ ] AC6: focused/type/architecture/fresh full gate pass without policy changes.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure/recovery cases

Concurrent setup → one immutable build promise, separate mutable fixtures. Build missing output/rejection → fail, no fallback; cleanup any allocated domain fixture. One test throws or is cancelled → only its runtime is disposed, subsequent test starts fresh. Changed entry/options → not served stale bytes on a new test run. Cleanup failure → retain original and cleanup evidence rather than swallowing it.

## Implementation plan

### Milestone 1 — File-local compilation ownership

1. Extract the unchanged build specification into a small file-local `get...WorkerSource()` owner for each file. Prefer duplication of a few clear lines over a new shared build abstraction.
2. Lazily initialize a single promise, validate `outputFiles[0]` exists and its text is usable exactly as today, and return the text.
3. On build rejection, fail the affected test/run clearly. Retaining a rejected promise for the run is acceptable and avoids repeated failing compilation; do not automatically retry or return empty/previous bytes. Build failure must not leak SQL fixtures allocated before the build; either build before allocation or preserve current try/finally cleanup.
4. Keep runtime `options` outside the build. Verify no mutable closures are hoisted with it.

**Validate:** run one safe-retry scenario and one production scenario alone; observe one build in each file invocation and full owned cleanup.

### Milestone 2 — Full fixture independence and cost evidence

Run both full files, then each changed file's selected scenario alone in a new process. Temporary bounded instrumentation should show one esbuild invocation per unchanged entry/file run, including overlapping setup attempts if supported. Keep this instrumentation out of ordinary test output unless a tiny maintained regression guard is justified.

Verify an injected build failure is surfaced, never yields a green/empty Worker, and leaves no owned runtime/SQL resources. Compare the full files to Task 324 with unchanged case/parameter inventory. Prove cold new process rebuilds and no persistent cache survives a source edit. Do not create a permanent second expensive suite just to count builds.

## Removal and documentation

### Documentation impact

Update this completion record with build-call counts, assertion inventory identity, timings and cleanup. Active runtime docs need no changes; explain that the runtime and public behavior are unchanged.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests / verification ladder

From repository root:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/deployment-workflow.integration.test.ts -t 'actual deployment Workflow restarts only a safe failed suffix'
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/deployment-workflow.integration.test.ts tests/integration/production-workflow.integration.test.ts
corepack pnpm check:architecture
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm check --summarize
```

After Task 332 lands, completion reruns must use parent 323's verified fresh-cache-bypass path. No hosted provider/cloud suite is needed for immutable fixture compilation; do not claim provider acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`325-reuse-immutable-workflow-test-bundles`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Include baseline/new esbuild counts and same-scope timings under Tests; never convert nine-to-one compilation into an unmeasured wall-clock percentage.
