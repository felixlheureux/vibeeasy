# Task 344 — Truthful Focused Cloud Selection and Complete-Suite Preservation

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [343](343-cloud-diagnostic-cancellation-and-settlement.md), [339](339-cloud-e2e-baseline-and-proof-inventory.md)
**Open questions:** none

## Goal

One developer-workflow outcome: the existing cloud launcher can select an explicit file/title without bypassing preflight or silently skipping work, while its no-filter command still selects the complete suite. At most three milestones, existing scripts/config and focused command tests/docs. No new tier taxonomy, affected-test engine, scheduler, environment-driven reduced loops or wrapper for every file.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

### Scope and delegated choices

Prefer current commands plus targeted tests and documentation over new aliases. A single focused alias is justified only if it improves discoverability without duplicating the authoritative selection lists. Keep actual complete selection in the Vitest config; do not maintain a competing list of every scenario in a runner.

A small test seam for child invocation/argv is allowed. Do not replace the launcher or expand it into signal supervision, cloud scheduling or service lifecycle management. A previously unhandled subprocess lifetime defect that needs independent design becomes a follow-up, not opportunistic implementation here. Existing `spawnSync` nonzero/signal handling must at least remain correct for tested outcomes.

### Stop condition / non-goals

Stop at verified selection. No new reduced default, environment-dependent skips, repeated command wrapper per suite, automatic change-based selection, parallel cloud execution, CI activation or coverage reduction.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Post-removal baseline:** [505](505-hosted-preview-removal-plan.md) retires hosted preview before this task. Use 512's explicit assertion mapping and the current retained native/Live/source model. Do not restore deleted helpers/tests to preserve historical counts; all unrelated meaningful proofs and repetitions remain required.
**Recorded admission:** Queued
**Priority context:** P0
**Parent:** [338](338-cloud-e2e-performance-plan.md)
**Dependency context:** [339](339-cloud-e2e-baseline-and-proof-inventory.md); refresh current helper changes from 341–343.
**Successor:** [345](345-cloud-e2e-performance-and-coverage-acceptance.md).

### Required context and authoritative path

Read parent 338, Task 339 inventory, current cloud/developer/configuration docs and:

```text
package.json                       # test:cloud, test:cloud:run, cloud:preflight, release alias
scripts/cloud-test.ts               # both Doppler wrapping branches and argv forwarding
vitest.cloud.config.ts              # complete include, serial policy and budgets
tests/cloud/config.ts; preflight.ts
tests/cloud/config.test.ts; preflight.test.ts
scripts/check-test-conventions.ts; vitest.root.config.ts
```

Expected change: narrow launcher regression tests (e.g. `tests/cloud-launcher.test.ts` under the root selector) and implemented developer guidance. `scripts/cloud-test.ts`, package aliases or cloud config may change only to fix an observed forwarding/empty-selection/safety gap. If existing selection already works, document and test it; do not invent implementation just to complete the task.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Engineering-quality gate

**A/B:** current root command -> Doppler test configuration when necessary -> `test:cloud:run` preflight -> real Vitest config owns selection. Reuse its argv-array spawn pattern, not shell-concatenated command parsing or manual `.cloud` file execution.

**C — State/failures:** preflight failure must prevent scenario setup; selected tests retain own full setup/cleanup and all internal repetitions. A filter that matches no tests must not return a successful acceptance. Nonzero child exit/signal stays nonzero through both wrapping branches. No automatic rerun of hosted writes on timeout.

**D — Trust:** do not put credentials in CLI args/output or add production-target shortcuts. Doppler `test` and config's destructive/target checks remain. Do not blindly treat an ambient DOPPLER_CONFIG label as fresh evidence of a safe target; the existing actual preflight/config verification still runs. No new permission/config credentials are needed for docs or offline argv tests.

**E — Tooling:** verify installed pnpm argument forwarding and Vitest path/title regex, no-tests behavior, test listing and serial settings against https://vitest.dev/guide/cli and installed help/source. Discovery may evaluate top-level config, so do not claim credential-free list output unless proven. Use existing supported capabilities, not flags from another major.

**F — Constants:** complete file include remains `tests/cloud/**/*.cloud.test.ts`; `maxWorkers:1`, `fileParallelism:false`, effective retries zero and existing test/hook/individual budgets remain. No `SMOKE` env flag, lower reset count, provider cap increase or cloud caching.

**G — Rule/proof:** selected scope → exact launched argv and actual discovered cases; complete coverage → union with Task 339; target safety → preflight blocks execution; exit propagation → controlled child failure; docs → explicitly stated omitted evidence. No product/public schema/UI changes.

### Locked command and coverage semantics

```bash
# Full real-cloud acceptance: no filter, all current cloud cases and loops.
corepack pnpm test:cloud

# Focused iteration: full body of each selected file, not complete cloud acceptance.
corepack pnpm test:cloud tests/cloud/golden.cloud.test.ts
corepack pnpm test:cloud tests/cloud/container-verification.cloud.test.ts
corepack pnpm test:cloud tests/cloud/workspace-readiness.cloud.test.ts
corepack pnpm test:cloud tests/cloud/workspace-cold-ensure.cloud.test.ts
corepack pnpm test:cloud:production-release
```

Verify the actual existing release alias before recommending it. Title selection examples must quote exact supported regex/argument syntax and state that other tests are omitted. Selecting a retained cold-ensure/recovery journey must preserve the exact independent identities and inner repetitions recorded by 339 on the post-525 suite; a filter must not control those loops or restore a removed snapshot case. The golden journey is not a replacement for D1 recovery, truthful workspace/local-process readiness, native container verification or Live release continuity. Hosted preview and Browser Run are retired; keep native/Live owners and absence proofs, never a compatibility helper.

The review at `6a4284c` finds 26 cloud files. Do not hardcode either 15 or 26 as the coverage test. The full command must include future matching files as well; verify required baseline paths and that a synthetic newly matching file is selected in a small fixture, without contacting cloud. A no-filter discovery operation is inventory evidence, not a hosted pass.

## Behavior and acceptance

- [ ] AC1: both launcher branches preserve exact supported argv and safe preflight before any test action;
- [ ] AC2: empty/invalid selection and all preflight/test/cleanup failures cannot become a green result;
- [ ] AC3: no-filter selector includes the complete current/future matching suite, while ordinary `check` stays cloud-free;
- [ ] AC4: focused files retain every original scenario body, identity/reset loop and cleanup;
- [ ] AC5: serial/uncached/retry/deadline and manual-only CI policies remain;
- [ ] AC6: command documentation states prerequisites and omitted proof, with focused hosted evidence accurately labelled.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure/recovery cases

Doppler/preflight failure -> nonzero and no fixtures. Misspelled file/title -> no pass or fallback to full suite. Child test/cleanup failure -> nonzero through wrapper. Unsupported CLI option -> explicit failure. New matching cloud file -> included in full selector. Missing explicit destructive opt-in -> existing config failure. Selected cold/recovery file -> all original repetitions, no hidden prewarming or truncation.

## Implementation plan

### Milestone 1 — Verify current forwarding and fail-closed behavior

Trace both `DOPPLER_CONFIG !== "test"` and already-test branches through `corepack pnpm test:cloud:run`. Use controlled subprocess stubs/owned executables to capture exact argument arrays and exit codes without Doppler credentials or provider calls. Verify filename, quoted title filter and ordinary reporter flags arrive at Vitest after preflight, not at a different command. Ensure unknown/no-match selection yields nonzero or explicit failure rather than green empty acceptance. Test unmatched filename and unmatched title separately: discovered files with every case filtered out may differ from no discovered files. Observe the pinned runner's actual result rather than assuming one no-tests setting covers both; neither may report a successful selected acceptance.

**Gate:** no scripted test is allowed to execute real hosted fixtures just to test argument forwarding.

### Milestone 2 — Repair only observed gaps and guard complete selection

Fix minimal forwarding or selection mistakes if found; otherwise leave implementation unchanged. Add a bounded structural/discovery fixture test for the unchanged full selector and serial/effective-retry policy. Preserve `check` exclusion of `.cloud.test.ts`. Confirm preflight error prevents every test action and no new env/CLI alias reduces repetition. Keep baseline required scenario families discoverable without freezing the exact number of files.

**Gate:** full versus focused invocations have visibly different declared scopes, with the same safety preflight and no silent fallback.

### Milestone 3 — Document verified selection and verify hosted execution

Add one command/scope/prerequisite table to the actual active developer/cloud documentation owner; use links elsewhere rather than copying a second full workflow. Include what each command omits, cleanup/target requirements, uncached/serial policy and no-tests failure. Keep current unrelated docs errors/older completion claims out of the diff.

Run a focused existing cloud file through the real launcher and confirm the expected test body, setup and cleanup occurred; do not reinterpret an offline spawn stub as hosted execution. Task 345 executes the full command. If hosted prerequisites are absent, record the unexecuted portion explicitly; docs must not say validated against cloud.

## Removal and documentation

Update the authoritative docs and task evidence for this outcome in the same change. Remove only owned obsolete helpers/instructions/debug residues; preserve all unrelated behavior, historical failure evidence and explicit holds. A no-code investigation updates its evidence and resulting recommendation only.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

Use actual created test filenames after implementation:

```bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/cloud-launcher.test.ts tests/cloud/config.test.ts tests/cloud/preflight.test.ts
corepack pnpm test:conventions
corepack pnpm docs:check
corepack pnpm check:architecture
corepack pnpm check
# Explicit hosted selected run after approved test configuration:
corepack pnpm test:cloud tests/cloud/workspace-readiness.cloud.test.ts
```

Validate an empty-selection negative case offline where possible; do not run provider setup merely for that negative. Task 345 supplies complete hosted evidence. CI remains workflow_dispatch only; no cloud cron/job or remote cache is added.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`344-cloud-focused-selection-and-complete-suite`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary
