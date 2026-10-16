# Task 324 — Test Performance Baseline and Proof Inventory

**Task contract:** 2
**Kind:** investigation
**Status:** complete
**Priority:** P0
**Depends on:** [498](498-independent-workspace-observations.md)
**Open questions:** none

## Goal

The audit identifies redundant execution but contains no measured runtimes. Establish the starting task/test inventory, phase costs and supported coverage evidence before any candidate is consolidated or cached. This is a new audit, not reopening Tasks 175/201–206 or their prior failed/waived records.

## Scope

Follow [queue.json](queue.json) and named prerequisites. Apply [323's current-baseline applicability and local execution cadence](323-test-performance-without-coverage-loss-plan.md#current-baseline-applicability--mandatory-for-every-child); this task changes only local validation.

### Scope

Expected output: baseline and ledger sections appended to this task's completion evidence, with safe artifact references. May add one small human-readable evidence file under `tasks/` if the table becomes unwieldy. No production files, test assertions, runner configuration, package pins or CI triggers change.

### Stop condition and non-goals

Stop at a reproducible baseline. No optimization, dependency upgrade, provider/network acceptance launch, shared DB reset, CI activation, arbitrary performance quota or new generic measurement framework.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Current local baseline:** Read completed 498 and 512/515/516 evidence, plus 496/497/530 runtime changes. Preserve tests for still-present source/DB snapshot behavior until its owning removal task lands. Future 490/504/525 acceptance and 491 removal are not prerequisites or completed facts.
**Type:** Bounded measurement/audit task; no optimization implementation.
**Recorded admission:** The manifest schedules this baseline after the already-admitted 498; do not interrupt that work or benchmark a moving implementation.
**Priority context:** P0
**Dependency context:** Completed 498 provides a stable local candidate. Record current source/diagnostic/SQL/runtime proof owners and the actual completed removal map; preserve previous evidence without claiming hosted acceptance.
**Continuation:** Return to [queue.json](queue.json) after delivery; child/context pointers do not admit another task or hosted work.

### Required context and starting map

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

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome: an independently reproducible baseline and preservation ledger for the approved optimization work. Two milestones, current tools only. Do not create a benchmark service, custom reporter framework, coverage platform or broad source audit disguised as measurement. If full profiling is unavailable, capture exact blockers; do not replace missing evidence with task-history test totals.

### Engineering-quality gate

**A/B — Authority and reuse:** pnpm scripts own execution commands; Turbo owns the task graph; Vitest config owns discovery; globalSetup owns PostgreSQL setup. Follow those actual owners and the existing `.turbo/runs` evidence format.

**C — State/races:** no simultaneous benchmark command against the same Docker capacity or port 5173. One run's cleanup must complete before another begins. Do not reset shared local or development data; only disposable fixture/worktree resources.

**D — Trust:** record versions and safe counts, not env dumps, URLs with credentials, cookie/password bodies, customer source or raw private provider results. Store full logs locally/privately, commit only redacted summaries and reproducible commands.

**E — Tooling facts:** verify `--dry=json`, `--summarize`, `--force`, filtering and reporter flags in installed Turbo/Vitest help. Public docs can describe a later major. Node 24/pnpm pins and dependency versions must come from actual installed binaries/lockfiles.

**F — Constants:** benchmark sample count is a measurement protocol, not RuntimeConfig or product timeout. Do not change any clocks, retry count, isolation or concurrency in this task.

**G — Proof mapping:** discovery → actual selected file/case inventory; scheduling → expanded Turbo graph including shell-invoked children; coverage → existing supported reports with unchanged denominator; privacy → redacted output review. No UI/public API/schema work applies.

### Proof obligations and failure recovery

Missing Docker/image/browser prerequisites → record blocker, do not mark skipped green. Failed sample → retain and diagnose; no retries concealed as one success. Resource ownership leak → stop later measurements until exact owned cleanup. Unchanged later `-t` Project failure → preserve as F08 evidence, do not repair it here. Instrumentation changes timing → distinguish diagnostic count run from timing run.

## Behavior and acceptance

- [x] AC1: exact source/toolchain/machine/Docker baseline and safe prerequisites recorded;
- [x] AC2: full expanded graph plus nested execution and discovered test-owner inventory captured;
- [x] AC3: assertion/path ledger started for all candidate files, not merely test totals;
- [x] AC4: comparable targeted timing samples and source/observed operation counts distinguished;
- [x] AC5: existing numerical coverage support/thresholds recorded, with explicit unsupported boundaries;
- [x] AC6: failures, selected/omitted lanes and owned cleanup reported without hidden skips;
- [x] AC7: production/test policy unchanged and Task 325 has usable starting evidence.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

## Implementation plan

### Milestone 1 — Inventory and safety preflight

1. Record `git status --short`, exact `git rev-parse HEAD`, machine CPU/RAM/architecture/OS, power/load conditions, Node/Corepack/pnpm and installed Turbo/Vitest versions, Docker runtime/allocation and image presence. Do not stop unrelated user processes to create a benchmark.
2. Record `corepack pnpm check --dry=json` and dry runs for the package/worker/native lane commands. Inspect the shell commands too: an inner `pnpm` invocation is not visible merely because the outer graph has one node.
3. Discover each test owner from actual includes/excludes/projects. Preserve ordinary TS and TSX tests, App client+worker projects, Basic/Website/Game, direct Worker, CLI runtime, native foundation/DB/build/migration/egress and explicit provider/cloud/OAuth/LLM selections. Capture parameterized case names with the installed reporter/list capability where supported. No inferred total from grep is an exact runtime case count.
4. Capture the audit F01–F13 candidate map and old assertions/path distinctions for each changed file. Reconcile [323's current-source review](323-test-performance-without-coverage-loss-plan.md#current-source-review--2026-10-16): native exec/image replaces retired browser tools; App-owned signup replaces bootstrap; App/Basic/Website/Game replace Starter. Include every positive diagnostic-retention, redaction, same-type/aggregate cause, sink-isolation, RPC, protocol and background-failure proof added by 442–448. Feature retirement is not permission to remove supported replacement or absence tests. Start with the exact titles in subsequent tasks; do not classify unread tests as redundant.
5. Inspect existing coverage scripts/providers/configuration. Record any installed compatible coverage instrumentation, thresholds and denominators. Where available, get a baseline report without changing exclusions. Where unsupported, explicitly record that limitation and the behavioral preservation/fault-probe alternative. Do not add a coverage dependency solely to satisfy this audit.

**Validate before continuing:** no unresolved port collision or owned cleanup; expanded graph and file inventory recorded; every proposed consolidation has an old-case inventory. A pre-existing test failure is retained, not silently filtered out.

### Milestone 2 — Comparable measurements

Start with one unmodified full baseline, then targeted repeated measurements of the candidate suites. Use at least three comparable successful samples for each command used to claim a performance result; retain failures and report first-run separately from warm-dependency samples. Do not rerun the whole expensive suite three times for each child: establish the parent baseline once, then measure only changed owners and do final paired full runs in Task 337. One successful full baseline is sufficient here; label the sample count and do not infer full-gate variance. Take an initial targeted cost sample per applicable candidate, and let its implementation child collect the comparable repetitions needed for a measured claim. Do not front-load a broad benchmark matrix.

Existing commands from the repository root:

```bash
corepack pnpm check --summarize
corepack pnpm exec vitest run --config vitest.root.config.ts tests/ax.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/deployment-workflow.integration.test.ts tests/integration/production-workflow.integration.test.ts
corepack pnpm --filter vibeeasy-app exec vitest run --project worker tests/worker/notes.runtime.test.ts
corepack pnpm test:starter:live-d1
```

These are owner selectors, not repeated broad gates. The fresh full baseline already executes the current CLI and Vite/D1 owners; run them separately only to answer a specific cost question. Do not benchmark the soon-retired export fixture solely for 334. Run these sequentially where resources overlap. Use OS-supported elapsed/resource measurement and installed Vitest phase timing; distinguish transform/import, environment, setup, test and teardown. Record actual esbuild invocations, Wrangler spawns, AX scenario executions and checker scans through temporary bounded instrumentation when necessary; remove diagnostic instrumentation before committing. A count inferred from source must remain labelled as such.

For each sample record command, commit, selected cases, result, elapsed time, setup/test/teardown timings when exposed, cache status, peak resource measure when available and cleanup. Keep raw samples, median and range; do not claim percentiles from three samples. Installation/image download time is a separate prerequisite, not test execution.

## Removal and documentation

Update the authoritative docs and task evidence for this outcome in the same change. Remove only owned obsolete helpers/instructions/debug residues; preserve all unrelated behavior, historical failure evidence and explicit holds. A no-code investigation updates its evidence and resulting recommendation only.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder and documentation impact

No code optimization is authorized. Verify evidence consistency, current docs commands and `git diff --check`; the original full `check` run is baseline evidence, not proof of a changed implementation. Current CI is manual-only; no hosted run or deployment required. Completion evidence goes here and is linked by parent 323.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`324-test-performance-baseline-and-proof-inventory`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Attach the inventory/ledger, raw sample references, actual sample count and coverage-instrumentation limitation under the relevant fields.

### Accepted local baseline — 2026-10-16

**Starting state and applicability (AC1, AC7).** Clean `main` and `origin/main` at `6921350c0f7fda2c2fa6b4573a75bb8aa6f8cb68`; no staged, unstaged or untracked work, prior 324 commit or owned running test. Delivery target remains `origin/main`. 498, 497, 496 and 530 are completed local runtime/source prerequisites; 512 retired hosted-preview tests and kept native exec/image, App/Basic/Website/Game and confirmed-Live proof. 515/516 removed archival interfaces/state while preserving ordinary Project rows and retired-field absence tests. Current source and development-DB snapshot tests remain required until their actual removal owners run. 490/504/525 hosted acceptance, 491 snapshot removal and 513's human suspension are neither performed nor counted as proof here. No product, test policy, CI or dependency input changed. Docs impact is this task and its inventory only; active domain contracts still describe the same implementation.

**Machine and prerequisite record (AC1).** Ubuntu Linux `7.0.0-38-generic` x86_64 QEMU virtual CPU, eight online CPUs, 15 GiB RAM/4 GiB swap; at preflight about 11 GiB available, load averages 0.96/1.86/1.96, three logged-in users. This shared VM had no controlled power/frequency profile, so these timings are local observations, not a portable budget. `.node-version` and installed Node `24.21.0`; Corepack `0.36.0`, pnpm `12.5.1`, Turbo `2.11.7`, Vitest `4.1.11`, root Wrangler `4.147.0`, Auth Wrangler `4.136.2`, installed workerd `1.20261001.1`, Playwright `1.63.0` with Chromium 1243 cached. Rootless Docker client/server `29.9.1`, overlayfs, eight CPUs and 16,155,725,824 allocated bytes; existing `postgres:18-alpine` image ID `sha256:77f585114c32fbca283dc835b0596f4e52b51b4c6662d7810b2f4084f60a1873` and native image ID `sha256:c0563f8b5f08e0845b5b0a1cb8b167d236f9f2198a32ee17ae6899c032ac077b`. These are local image IDs, not registry digests. Three older ProjectSandbox containers were present before and after; they were preserved. No port-5173 listener remained after the passing Vite/D1 restart fixture.

**Scheduling and discovery (AC2, AC6).** Installed help confirms Turbo `--dry-run=json` (the `--dry=json` alias used here), `--summarize`, `--force`, `--filter`, and Vitest `list --json`, `--filesOnly`, `--reporter`/`--silent`; no later-major flag was assumed. `corepack pnpm check --dry=json` expands to 41 nodes: 32 executable tasks and nine non-script dependency placeholders. All executable tasks have `cache:false`; outer Turbo concurrency is **one**, while ordinary Vitest permits two isolated workers. The dry run for `test:packages:run test:worker test:worker:cli test:starter test:runtime:sandbox:foundation test:runtime:sandbox:egress` has 68 nodes, 16 executable and 52 non-script placeholders before filtering. The full root graph invokes four template test commands inside `//#test:starter`; `//#check:repo` then invokes the real Vite/D1 restart and six static commands inside one Turbo node. Platform/Auth `test:worker` each invoke two Vitest configs. These nested executions are absent as separate Turbo nodes; the graph JSON and shell scripts were both inspected. `tests/test-lanes.test.ts` passed its one-owner/discovery/uncached checks. [The selected-file inventory](test-performance-baseline-owner-inventory.md) records all **222 actually executed Vitest files/2,345 cases** with their owning lane, path, project and case count; Website's one Node file/two cases and the non-Vitest Vite/D1 journey are separate.

The full gate selected root TS tests (36 files/381 cases), Platform unit (57/660), PostgreSQL integration (45/524), workerd (16/87 plus App Auth 1/13), CLI runtime (1/3), Auth unit (4/30), PostgreSQL integration (2/36), workerd (1/26 plus no-CIMD 1/1), control-panel worker/TSX UI (24/396), contracts (8/55), configuration (9/38), DB (2/5), dispatch (1/24), and App (8/43), Basic (3/15), Game (3/8). Website's nested Node runner passed 2/2. Actual `vitest list --json` independently collected AX's 26 case names and the six candidate Platform integration files' 50 names: deployment Workflow 16, production Workflow 13, Projects 9, discovery 7, MCP instructions 4, migrations 1. Parameterized cases include AX `not_included`/`unknown` Database handoff and `workspace.unavailable`/`workspace.outcome_unknown` brief outcomes; deployment fault variants `admission`, `phase`, `admission_cleanup`, `phase_cleanup`; production `database`/`admitted`, `supersede`/`cancel`, `supersede-migration`/`cancel-migration`, publication `success`/`lost` both with and without D1. These are runtime-collected case names, not regex-inferred totals.

Explicit lanes were inventoried from their actual selectors and **not run**: Platform native foundation's 17 files, egress one file, offline build and migration one file each; `vitest.cloud.config.ts` selects 26 `.cloud.test.ts` files; provider selectors own three `.provider.test.ts` files; OAuth browser selects one Platform integration file; `vitest.llm-mcp.config.ts` selects one `.llm.test.ts` file. Native/browser/host/provider/LLM acceptance retains its existing separate owner and prerequisites. Ordinary `check` included local workerd and the offline LLM fixture inside Platform integration, but did not invoke these explicit external suites. `.github/workflows/ci.yml` remains manual `workflow_dispatch`; no hosted or CI run is claimed.

**Raw local samples and phase costs (AC4, AC6).** The private, uncommitted raw logs/time files, dry JSON and installed-help captures are under `/tmp/vibeeasy-324/`; the committed values below contain no credentials, customer data or raw provider bodies. All measurements used the same source SHA, installed dependencies and local images; no dependency install/image pull time is included. `/usr/bin/time` peak RSS is the largest observed process in each command tree, not total concurrent resident memory. Vitest's transform/import/setup/test/environment fields are phase reports and can overlap across files, so their sums are not wall time.

| Command and sample | Selected result | Wall seconds; max RSS KiB | Runner phase observation |
| --- | --- | ---: | --- |
| `corepack pnpm check --summarize`, one fresh full sample | 32/32 Turbo, zero cached; full gate passed | 501.16; 1,001,168 | Turbo 8m20.888s; largest node Platform integration 88.17s, worker 73.67s, control-panel tests 49.25s, templates 40.95s. Platform integration Vitest 87.38s (transform 2.77, import 49.83, tests 107.93); root 20.21s (transform 2.07, import 11.65, tests 22.62). |
| AX focused samples 1, 2, 3: `corepack pnpm exec vitest run --config vitest.root.config.ts tests/ax.test.ts` | 26/26 each | 2.82/338,984; 2.76/339,532; 2.80/341,460 | Vitest durations 2.32, 2.29, 2.33s; tests 672, 642, 637ms. Median wall **2.80s**, range **2.76–2.82s**. |
| Two Workflow files under Platform integration, one focused sample | 29/29 | 27.74; 485,948 | Vitest 26.98s; transform 0.704, import 3.04, tests 40.70s. |
| App Notes `--project worker tests/worker/notes.runtime.test.ts`, one valid focused sample | 4/4 | 8.34; 534,368 | Vitest 7.32s; transform 1.90, import 5.49, tests 0.469s. |
| `corepack pnpm check:static`, one valid focused sample | passed | 4.13; 257,384 | CLI sequence, including docs/architecture/convention/lint/config/Sandbox checks. |

AX's three warm-dependency samples are comparable and supply only its current cost distribution. All other targeted commands have **one valid cost sample**; no variance, percentile, before/after speedup or full-gate median is claimed. The full gate was uncached, but filesystem/dependency image state was already warm from prior VM use. The first Notes attempt selected zero tests because the tool sandbox denied workerd's loopback listener and Wrangler log write (`EPERM`/`EROFS`); its 1.82s failure is retained, excluded from timing comparison, then the same selector passed with normal local runtime access. The first static attempt stopped when sandboxed `docs:check` could not spawn Python (`EPERM`); its 3.56s failure is retained, then the unchanged selector passed with subprocess access. These were environment failures, not successful/skipped test samples. No timeout or retry policy changed.

**Observed and source-only operation counts (AC4).** Temporary bounded markers were run separately from timing, then removed. AX actually ran **19** corpus scenarios plus **12** direct `runScenario` calls in its 26-case selector (31 executions), including independent fault/state variants. The two Workflow files actually called esbuild `build` **16** and **13** times, respectively, across 16 and 13 executed cases, despite only 13 and eight lexical `setup()` call sites. The selected positive static tests each scanned the actual repository once for architecture, test conventions and Sandbox parity; each direct CLI scanned it once more. The same selected tests also made 53, six and 26 controlled fixture checker calls respectively; fixture scans are not repository scans. A separate `strace -f -e execve` diagnostic of the unchanged three-case local D1 CLI fixture observed **15** Wrangler launches (seven/six/two), matching the source map. That diagnostic's 31.68s Vitest duration includes tracing overhead and is **not** a comparable timing sample. Notes has four executed cases and a source-visible `beforeEach` real signup for each; actual signup HTTP requests were not independently instrumented here. `migrations.integration.test.ts` has 24 lexical `db.execute` sites, including looped catalog checks; that is a source count, **not** a measured SQL round-trip count for 335. The full Vite/D1 script visibly runs two migrations and two Vite starts; its successful persisted-row/new-table assertion is observed, but those process counts are source-derived. Each implementation child must measure any reduction on its own unchanged denominator.

**Coverage instrumentation (AC5).** No package script or Vitest config enables numeric coverage or defines statement/branch/function/line thresholds. The lockfile mentions optional `@vitest/coverage-v8`/`@vitest/coverage-istanbul` peers, but neither provider is installed at the root; there is no supported current numeric report or denominator to freeze. No instrumentation or exclusion change was made merely for this audit. Preservation therefore uses this selected-file/case inventory, the path/assertion ledger below, real PostgreSQL/workerd/CLI boundaries and each child's fault probe. Those prove specific behavior, not an unchanged numerical coverage percentage; native/workerd/provider/host coverage is not claimed.

**Candidate preservation ledger (AC3, AC7).** The next task must start from these current paths and exact case titles in source/`vitest list`, inspect every assertion before editing and record an old-case → retained-case/failure-detection map. A shared setup or fewer `it` blocks never by itself authorizes dropping a path.

| Finding / later owner | Current file(s), case/path and assertions to retain |
| --- | --- |
| F01 / 326 | `tests/ax.test.ts`: the 19-scenario corpus aggregate and all 26 collected cases; seven detailed read/edit, selected-existing-Project, stale/ambiguous edit, invalid-argument, no-op and multiline-literal assertions; distinct unknown native/image/build, unsafe-retry, entitlement and brief-continuity variants. Keep result ordering, call/byte/conflict metrics, live-state checks and negative contract drift. |
| F02 / 325 | `apps/platform/tests/integration/deployment-workflow.integration.test.ts` (16 current cases) and `production-workflow.integration.test.ts` (13): immutable entry bytes are built inside `setup`, but each case owns new PostgreSQL/Miniflare/Workflow state and cleanup. Retain build failure handling, exact phase calls, attempt counts, SQL/product/Workflow disagreement, publication/source-only branches and diagnostics. No mutable instance reuse. |
| F03 / 329 | In `deployment-workflow.integration.test.ts`, keep direct versus public safe retry (`actual deployment Workflow restarts only a safe failed suffix...` / `public safe retry selects...`) and unknown-effect reconciliation (`actual Workflow unknown effect...` / `public retry reconciles...`) paths until branch equivalence is proved. Retain intermediate `[build,database]`, exact suffix/attempt counts, no replay, whole-instance restart, terminal public no-ops, supersession, automatic retry, contention, cancellation and phase/cleanup fault variants. |
| F04 / 327 | `tests/architecture.test.ts`, `test-conventions.test.ts`, `sandbox-version.test.ts`: each `passes against current repository` positive must keep `ok`, empty errors, discovery/file/rule/package metadata and exact Node/pnpm/shim/bootstrap parity; controlled negatives retain each violation, including retired viewer, image and dependency cases. CLI still scans the actual checkout once each. |
| F05 / 328 | `tests/ax.test.ts` instruction guards and `apps/platform/tests/integration/mcp-instructions.integration.test.ts` four cases: retain required/forbidden terms, byte bounds, first-512-character and full-string product/recovery/retired-preview guidance plus negative drift; modern official SDK protocol/discover repeat/tool list/serialized footprint and distinct legacy SSE initialize remain real wire paths. |
| F06 / 333 | `templates/app/tests/worker/notes.runtime.test.ts` four titles: normalized insert/newest listing with actual D1/health, independent malformed/oversized/media-type rejection and no write, newest-100 bound, safe read/write failure. Real signup/session/ownership/logout and closed-signup/uniqueness/input proof remain in App worker auth files; a cheaper fixture cannot bypass these paths. |
| F07 / 334 | `apps/platform/tests/runtime-node/local-d1-export.runtime.test.ts` three independently selected cases: Project-isolated export/import/value, schema/text/NULL/safe-integer/index/trigger/audit round trip, FTS virtual-table detection. All 15 current CLI launches are real; this snapshot-only fixture remains required until 491, but 334 should select a retained non-snapshot candidate or justify no change. |
| F08 / 330 | `apps/platform/tests/integration/projects.integration.test.ts` nine cases: first-test membership/service/IDE composition, exact App/Basic/Website/Game choice, key/name conflict and concurrent/lost-response intent recovery. `projects-discovery.integration.test.ts` seven cases: the public-summary no-leak assertion currently consumes prior Project creation; seed known nonempty data, and retain equal-time pagination, bounds/cursors, escaped search, passive activity and user isolation. Archived-only cases were retired by 515/516; ordinary uniqueness/absence proofs remain. |
| F09/F12 / 331 | `package.json`, `turbo.json`, `scripts/repository-tasks.ts`, `scripts/bin/pnpm`, `tests/test-lanes.test.ts`, `tests/app-live-d1.ts`: leaf `^test:lanes` dependencies expand broad work; root scripts hide template, Vite/D1 and static children. Preserve the complete gate and real persisted row after Vite restart while correcting only focused graph selection. |
| F10 / 332 | `turbo.json` and `tests/test-lanes.test.ts` enforce `cache:false` for every task. Any future pure cache allowlist needs exact inputs/outputs/environment and force-fresh proof; this baseline has 0/32 hits. |
| F11 / 336 | `turbo.json` outer cap one, `vitest.shared.ts`/`vitest.worker.shared.ts` two workers. `docs/local-development.md` and the shared Vitest comment still describe two outer tasks: recorded drift for 336, not an authorized increase here. Native/port/Docker owners remain serial. |
| F13 / 335 | `apps/platform/tests/integration/migrations.integration.test.ts` one real-PG18 case: hardcoded 32 applied migrations, exact Drizzle columns/nullability, indexes, checks, FK names and composite source-backup FK, current source-backup/snapshot shape, forbidden legacy columns/tables, App/Basic/Website/Game registry plus retired Starter absence, valid same-template and rejected cross-template activation. `deployments.integration.test.ts` separately proves forbidden FK writes; query consolidation cannot replace that behavior. |

**Additional diagnostic and removal guard.** The current suite also has positive proof added by 442–448 that later test edits must preserve: `apps/platform/src/observability.test.ts` (same-type cause order, aggregate/cycle bounds, targeted redaction, sink isolation and capture identity); `apps/platform/src/sentry.test.ts` and `apps/auth/tests/sentry.test.ts` (actual SDK envelopes, repeated-type/aggregate causes, privacy and rejecting transport); `apps/platform/src/errors.test.ts` and `apps/platform/src/sandbox/native-error.test.ts` (public/private selection, RPC/origin cause, native protocol and failed-sink fallback); `apps/platform/tests/integration/deployment-workflow.integration.test.ts`, `apps/platform/tests/runtime/deployment-workflow-errors.runtime.test.ts` and `project-maintenance.runtime.test.ts` (background phase/close/observation failure, no replay, retained intent and independent sinks); `tests/diagnose-cloudflare-adapter.test.ts` and `tests/server-sentry-artifact.test.ts` (nested hosted-shape graph over lossy Error copy and matching compiled debug-ID frames). The full selected inventory keeps these files and cases. Native browser/exec/image replaces retired hosted viewer proofs, App-owned signup replaces bootstrap, and App/Basic/Website/Game replace Starter; no supported replacement or absence case was classified redundant here.

**Completion boundary and cleanup (AC6–AC7).** Root baseline 32/32, focused AX 26/26 ×3, Workflow 29/29, Notes 4/4, static selector and diagnostic case selectors passed; zero-selected sandbox attempt is not a pass. `git diff --check`, task/queue/docs validation and remote publication are recorded by the final delivery result. Temporary count probes were removed, leaving no source/test/tooling diff; raw analysis artifacts remain privately under `/tmp/vibeeasy-324/` as intentional measurement evidence. No owned process, port-5173 listener, PostgreSQL container or new Docker resource remains; the same three pre-existing containers were preserved. No cloud/provider fixture, deployment, shared DB reset, infra apply or hosted acceptance ran. **Open questions: none.** Task 325 can begin from the 29 observed per-case esbuild builds and 27.74-second two-file cost sample, while retaining fresh mutable fixture state and every assertion above.
