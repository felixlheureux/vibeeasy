# Task 324 — Test Performance Baseline and Proof Inventory

**Post-removal baseline:** [505](505-hosted-preview-removal-plan.md) retires hosted preview before this task. Use 512's explicit assertion mapping and the current retained native/Live/source model. Do not restore deleted helpers/tests to preserve historical counts; all unrelated meaningful proofs and repetitions remain required.

**Type:** Bounded measurement/audit task; no optimization implementation.
**Status:** First executable after [504](504-workspace-reliability-hosted-acceptance.md); parent 323 owns ordered 324–337.
**Priority:** P0
**Depends on:** completed source acceptance 490 and runtime acceptance 504 for queue admission. Baseline the actual post 504 checkout, including new native execution/recovery and autosave proof owners; preserve earlier completed evidence and all still-applicable assertions.
**Successor:** [325](325-reuse-immutable-workflow-test-bundles.md); this evidence also gates all later children.

## Task-size gate

One outcome: an independently reproducible baseline and preservation ledger for the approved optimization work. Two milestones, current tools only. Do not create a benchmark service, custom reporter framework, coverage platform or broad source audit disguised as measurement. If full profiling is unavailable, capture exact blockers; do not replace missing evidence with task-history test totals.

## Goal and why now

The audit identifies redundant execution but contains no measured runtimes. Establish the starting task/test inventory, phase costs and supported coverage evidence before any candidate is consolidated or cached. This is a new audit, not reopening Tasks 175/201–206 or their prior failed/waived records.

## Required context and starting map

Read parent 323; `AGENTS.md` testing/change discipline; `docs/testing.md`; `docs/local-development.md`; `docs/configuration.md`; and `docs/external-dependency-research.md` for tooling claims.

Inspect:

```text
package.json; pnpm-workspace.yaml; pnpm-lock.yaml; .node-version
turbo.json; scripts/repository-tasks.ts; scripts/bin/pnpm
vitest.root.config.ts; vitest.shared.ts; vitest.worker.shared.ts
apps/platform/package.json; apps/platform/vitest.*.config.ts
apps/auth/package.json; apps/auth/vitest.*.config.ts
apps/control-panel/vitest.config.ts; templates/app/vitest.config.ts
tests/test-lanes.test.ts; tests/app-live-d1.ts
apps/platform/tests/integration/support/integration-setup.ts
.github/workflows/ci.yml
```

These are read-only inputs, not an expected implementation diff. Use Turbo summaries and the current Vitest reporter rather than wrapping every test runner. Inspect the actual pnpm shim name if it moved.

## Engineering-quality gate

**A/B — Authority and reuse:** pnpm scripts own execution commands; Turbo owns the task graph; Vitest config owns discovery; globalSetup owns PostgreSQL setup. Follow those actual owners and the existing `.turbo/runs` evidence format.

**C — State/races:** no simultaneous benchmark command against the same Docker capacity or port 5173. One run's cleanup must complete before another begins. Do not reset shared local or development data; only disposable fixture/worktree resources.

**D — Trust:** record versions and safe counts, not env dumps, URLs with credentials, cookie/password bodies, customer source or raw private provider results. Store full logs locally/privately, commit only redacted summaries and reproducible commands.

**E — Tooling facts:** verify `--dry=json`, `--summarize`, `--force`, filtering and reporter flags in installed Turbo/Vitest help. Public docs can describe a later major. Node 24/pnpm pins and dependency versions must come from actual installed binaries/lockfiles.

**F — Constants:** benchmark sample count is a measurement protocol, not RuntimeConfig or product timeout. Do not change any clocks, retry count, isolation or concurrency in this task.

**G — Proof mapping:** discovery → actual selected file/case inventory; scheduling → expanded Turbo graph including shell-invoked children; coverage → existing supported reports with unchanged denominator; privacy → redacted output review. No UI/public API/schema work applies.

## Scope

Expected output: baseline and ledger sections appended to this task's completion evidence, with safe artifact references. May add one small human-readable evidence file under `tasks/` if the table becomes unwieldy. No production files, test assertions, runner configuration, package pins or CI triggers change.

## Milestone 1 — Inventory and safety preflight

1. Record `git status --short`, exact `git rev-parse HEAD`, machine CPU/RAM/architecture/OS, power/load conditions, Node/Corepack/pnpm and installed Turbo/Vitest versions, Docker runtime/allocation and image presence. Do not stop unrelated user processes to create a benchmark.
2. Record `corepack pnpm check --dry=json` and dry runs for the package/worker/native lane commands. Inspect the shell commands too: an inner `pnpm` invocation is not visible merely because the outer graph has one node.
3. Discover each test owner from actual includes/excludes/projects. Preserve ordinary TS and TSX tests, App client+worker projects, Basic/Website/Game, direct Worker, CLI runtime, native foundation/DB/build/migration/egress and explicit provider/cloud/OAuth/LLM selections. Capture parameterized case names with the installed reporter/list capability where supported. No inferred total from grep is an exact runtime case count.
4. Capture the audit F01–F13 candidate map and old assertions/path distinctions for each changed file. Reconcile [323's current-source review](323-test-performance-without-coverage-loss-plan.md#current-source-review--2026-10-13): native exec/image replaces retired browser tools; App-owned signup replaces bootstrap; App/Basic/Website/Game replace Starter. Include every positive diagnostic-retention, redaction, same-type/aggregate cause, sink-isolation, RPC, protocol and background-failure proof added by 442–448. Feature retirement is not permission to remove supported replacement or absence tests. Start with the exact titles in subsequent tasks; do not classify unread tests as redundant.
5. Inspect existing coverage scripts/providers/configuration. Record any installed compatible coverage instrumentation, thresholds and denominators. Where available, get a baseline report without changing exclusions. Where unsupported, explicitly record that limitation and the behavioral preservation/fault-probe alternative. Do not add a coverage dependency solely to satisfy this audit.

**Validate before continuing:** no unresolved port collision or owned cleanup; expanded graph and file inventory recorded; every proposed consolidation has an old-case inventory. A pre-existing test failure is retained, not silently filtered out.

## Milestone 2 — Comparable measurements

Start with one unmodified full baseline, then targeted repeated measurements of the candidate suites. Use at least three comparable successful samples for each command used to claim a performance result; retain failures and report first-run separately from warm-dependency samples. Do not rerun the whole expensive suite three times for each child: establish the parent baseline once, then measure only changed owners and do final paired full runs in Task 337. If three full baseline samples are feasible, record them; otherwise label the full baseline sample count accurately and do not infer variance.

Existing commands from the repository root:

```bash
corepack pnpm check --summarize
corepack pnpm exec vitest run --config vitest.root.config.ts tests/ax.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/deployment-workflow.integration.test.ts tests/integration/production-workflow.integration.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.worker-cli.config.ts tests/runtime-node/local-d1-export.runtime.test.ts
corepack pnpm --filter vibeeasy-app exec vitest run --project worker tests/worker/notes.runtime.test.ts
corepack pnpm test:starter:live-d1
```

Run these sequentially where resources overlap. Use OS-supported elapsed/resource measurement and installed Vitest phase timing; distinguish transform/import, environment, setup, test and teardown. Record actual esbuild invocations, Wrangler spawns, AX scenario executions and checker scans through temporary bounded instrumentation when necessary; remove diagnostic instrumentation before committing. A count inferred from source must remain labelled as such.

For each sample record command, commit, selected cases, result, elapsed time, setup/test/teardown timings when exposed, cache status, peak resource measure when available and cleanup. Keep raw samples, median and range; do not claim percentiles from three samples. Installation/image download time is a separate prerequisite, not test execution.

## Proof obligations and failure recovery

Missing Docker/image/browser prerequisites → record blocker, do not mark skipped green. Failed sample → retain and diagnose; no retries concealed as one success. Resource ownership leak → stop later measurements until exact owned cleanup. Unchanged later `-t` Project failure → preserve as F08 evidence, do not repair it here. Instrumentation changes timing → distinguish diagnostic count run from timing run.

## Verification ladder and documentation impact

No code optimization is authorized. Verify evidence consistency, current docs commands and `git diff --check`; the original full `check` run is baseline evidence, not proof of a changed implementation. Current CI is manual-only; no hosted run or deployment required. Completion evidence goes here and is linked by parent 323.

## Acceptance criteria

- [ ] exact source/toolchain/machine/Docker baseline and safe prerequisites recorded;
- [ ] full expanded graph plus nested execution and discovered test-owner inventory captured;
- [ ] assertion/path ledger started for all candidate files, not merely test totals;
- [ ] comparable targeted timing samples and source/observed operation counts distinguished;
- [ ] existing numerical coverage support/thresholds recorded, with explicit unsupported boundaries;
- [ ] failures, selected/omitted lanes and owned cleanup reported without hidden skips;
- [ ] production/test policy unchanged and Task 325 has usable starting evidence.

## Stop condition and non-goals

Stop at a reproducible baseline. No optimization, dependency upgrade, provider/network acceptance launch, shared DB reset, CI activation, arbitrary performance quota or new generic measurement framework.

## Completion report

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```

Attach the inventory/ledger, raw sample references, actual sample count and coverage-instrumentation limitation under the relevant fields.

