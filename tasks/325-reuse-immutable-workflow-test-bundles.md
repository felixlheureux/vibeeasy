# Task 325 — Reuse Immutable Workflow Test Bundles

**Task contract:** 2
**Kind:** implementation
**Status:** complete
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

- [x] AC1: unchanged bundle specification and one build per entry/file run proven;
- [x] AC2: every original scenario/parameter/assertion still executes;
- [x] AC3: each test retains fresh PostgreSQL/Miniflare/Workflow mutable state;
- [x] AC4: build and test failures preserve cleanup and never reuse stale/empty output;
- [x] AC5: independent selected/full-file runs pass and measured setup cost is recorded;
- [x] AC6: focused/type/architecture/fresh full gate pass without policy changes.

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

### Completion evidence — 2026-10-16

**Starting state and owner (AC1–AC3).** Clean `main` at `0da197a7` = `origin/main`, no staged, unstaged or untracked edits and no owned test process. Task 324 was complete, with 16 deployment and 13 production cases and an observed 16 + 13 esbuild calls. The only executable changes are the two named integration files. Each has a file-local lazy `Promise<string>` assigned before await. Entry path, bundling, `write:false`, ESM, Node platform, conditions, externals and `createRequire` banner are identical to the previous invocation. The first build's output text is reused within that file module; no result object, fault, ID, binding, URL or runtime handle is cached. The unchanged `setup` creates fresh SQL rows, per-case effect/call/barrier state, Miniflare, Workflow and cleanup on each call. No scenario, title, parameter, assertion, fixture support or production path changed. The old-to-new map is identity: every title and assertion remains in the same file and location, including deployment safe/unknown retry (direct and public), supersession, contention, cancellation and four admission/phase fault variants, and production pre/post-admission, SQL replay, supersede/cancel, migration and publication success/lost with/without D1. The two file selectors executed the unchanged **16 + 13 = 29** cases. This is the Task 324 [F02/F03 ledger](324-test-performance-baseline-and-proof-inventory.md#accepted-local-baseline--2026-10-16), with no execution removed.

**Dependency and failure semantics (AC1, AC4).** Pinned esbuild is `0.28.2`; its [official API](https://esbuild.github.io/api/#write) returns `outputFiles` and `.text` for `write:false`. The pinned implementation rejects a failed build (`esbuild/lib/main.js` build response and `build` Promise), observed directly by temporarily substituting a missing entry in the deployment getter. The selected test failed with esbuild's `Could not resolve` error, **0 green cases**. The setup catch still attempts `instance.delete`, `worker.dispose` and SQL cleanup in order. It now aggregates any cleanup rejection with the original setup error instead of replacing it. A paired temporary probe injected both a missing build entry and a cleanup throw after fixture SQL cleanup; Vitest reported both errors for its one failed selected case. The same handling is present in production setup. A missing output still throws the preexisting file-specific error; a rejected promise cannot yield empty or previous bytes, and no automatic retry was added. The injected paths/throw and count probes were removed before final testing. The three preexisting native/proxy containers remained; no PostgreSQL test container or owned process survived the failing or passing invocations. Pinned Vitest `4.1.11` uses `forks` and `isolate:true` in `vitest.shared.ts`; its [file-isolation contract](https://vitest.dev/guide/improving-performance.html#test-isolation) reevaluates the file module in a fresh environment. Separate cold invocations after the temporary entry edit rebuilt successfully; no disk cache or incremental esbuild context exists. The promise assignment is synchronous before any await, so overlapping callers of one module receive the same pending build while still creating separate setup state.

**Local measurements and verification (AC1, AC2, AC5, AC6).** Task 324's same selector measured 27.74 seconds wall, 29/29, with temporary markers proving **16 deployment + 13 production builds**. This task's separate diagnostic run printed exactly **one deployment + one production build** and passed 29/29 in 24.61 seconds wall (Vitest 23.89s; tests phase 35.22s). After removing probes, separate cold-process selected runs passed deployment 1/1 in 8.46 seconds and production 1/1 in 7.77 seconds. The probe-free full selector passed **29/29** in **24.12 seconds wall** (Vitest 23.38s; tests phase 35.21s). These are single baseline and candidate samples on the same VM, not a stable wall-time speedup estimate; Vitest's summed test phases overlap across files. All focused selections had nonzero executed cases. `corepack pnpm --filter @vibeeasy/platform typecheck`, `corepack pnpm check:architecture`, `corepack pnpm docs:check` and `git diff --check` passed. The first fresh `corepack pnpm check --summarize` reached 31/32 Turbo tasks, with Platform integration 45/45 files and 524/524 cases; `check:repo` then failed Biome's assignment-in-expression and formatting rules in the new getters. The getters were changed to explicit assignment before await. Focused `corepack pnpm exec biome check` on both files and `corepack pnpm check:static` then passed.

**Docs, cleanup and limits.** Docs impact is this completion record only: test-local preparation changed, with no runtime, public, setup, configuration, CI or test-policy contract change. No obsolete owner or assertion was removed. Temporary failure entry and count markers are absent from the diff. No cloud/provider/host acceptance was run or required by this task. Existing numerical coverage instrumentation remains unavailable as documented by Task 324; real PostgreSQL/Miniflare cases and the failure probe are the relevant proof. Open questions: none.

**Second gate interruption.** The corrected candidate's next `check --summarize` stopped in Platform integration global setup, before case discovery: RootlessKit could not bind Testcontainers' chosen local PostgreSQL port `33418` because it was already in use. This was a Docker networking startup error, not a failing test assertion. The failed run's `kind_dewdney` PostgreSQL container and Ryuk helper were visible briefly as its own resources and then disappeared via Testcontainers cleanup; an elevated listener inspection found no remaining listener on that port. No unrelated preexisting native containers were touched. A new-process selected deployment Workflow case then started a fresh PostgreSQL fixture and passed 1/1. No timeout, retry, port policy, Docker setting or test source was changed to hide the collision.

**Cleanup proof completion.** A subsequent fresh root gate passed 32/32 tasks with zero cached, including both changed files and `check:static`, but it preceded the setup-catch correction above and is therefore retained only as intermediate evidence. After the paired build/cleanup failure probe was removed, cold-process selected deployment and production cases passed independently, 1/1 each (Vitest 7.88s and 7.59s). Focused Biome, `git diff --check`, Platform typecheck and `check:static` passed on the final executable candidate.

**Final local acceptance.** Fresh `corepack pnpm check --summarize` on the final executable candidate passed **32/32 Turbo tasks, zero cached**, wall **493.64 seconds**, summary `.turbo/runs/3KnMuwotZDQr2pmjYxpGL13OtNA.json`. Platform integration passed **45/45 files and 524/524 cases**, including deployment Workflow **16/16** and production Workflow **13/13**; `check:repo` passed docs, lint, architecture, configuration and Sandbox checks. No hosted, cloud, provider, CI or deployment proof is claimed. After the run, no owned process, PostgreSQL fixture or Ryuk container remained; the three preexisting native/proxy containers were preserved. Only completion evidence changed after this passing code gate; `docs:check` and `git diff --check` passed after the evidence-only edit.
