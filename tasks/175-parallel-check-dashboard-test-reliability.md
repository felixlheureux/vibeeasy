# Task 175 — Reliable Parallel Check and Dashboard Tests

**Priority:** P0 — immediately after [173](173-shared-dashboard-and-oauth-auth-ui.md), before unrelated feature work.
**Working branch:** `fix-gemini-mcp-auth`.

## Goal / task-size gate

Make the default parallel `corepack pnpm check` reliable without unnecessarily slowing the suite or weakening what its tests prove.

One verification-reliability outcome, two milestones: reproduce/diagnose, then fix/prove. Follow [TEMPLATE.md](TEMPLATE.md), root/scoped AGENTS and [task authoring](../docs/task-authoring.md). Limit implementation to the demonstrated lifecycle or scheduling owner and focused regression evidence. Split an independently substantial defect instead of introducing a test-runner framework. Preserve Tasks 172/173, Task 174's separate Auth session-handoff work, their scope/evidence, and concurrent pushes.

## Evidence supplied by the user

These are reported runs, not a reproduction performed while authoring this task. The original run SHAs, resource measurements, durations and complete failure logs were not supplied; establish those during implementation.

| Reported run | Result |
| --- | --- |
| Default parallel `corepack pnpm check` | Repeated failures in two dashboard tests during initial async element waits |
| Dashboard suite alone | Passed: 6 files, 53 tests |
| `pnpm_config_workspace_concurrency=1 corepack pnpm check` | Entire gate passed |

Reported failures:

- `apps/control-panel/src/features/projects/overview.test.tsx`, near line 75: **“observes without waking, opens an isolated fresh preview, and keeps capability out of UI/storage”** timed out waiting for “workspace is asleep” after mounting the app.
- `apps/control-panel/src/features/projects/projects.test.tsx`, near line 89: **“preserves loaded pages on a partial failure, retries the cursor, and opens a stable Project route”** timed out waiting for the initial Project link.

These failed before the preview/pagination assertions. Both cases render the actual React app in jsdom and use MSW HTTP fixtures with real Query/Router-driven rendering. The supplied investigation reports Testing Library's installed async-wait default as **1,000 ms**, with no dashboard override. Verify the effective installed value rather than copying a tutorial default.

**Resource contention is plausible, not diagnosed.** Serialization changes scheduling as well as load; it cannot distinguish delayed correct completion from lifecycle races, missing cleanup or leaked router/query/focus state.

The temporary working diagnostic command was:

```bash
pnpm_config_workspace_concurrency=1 corepack pnpm check
```

It limits workspace-script overlap, not necessarily Vitest file execution inside a workspace. The user reports `npm_config_workspace_concurrency=1` did not take effect with pnpm 12.5.1; `pnpm_config_` did. Verify effective configuration and child processes in this repository before interpreting any scheduling experiment. The workaround was validation-only; do not treat it as the default or accepted repair.

## Current implementation / required context

Authoring snapshot: `30d42ef98609c2b4aa3579a6ee8d558f1d2acaaf`. Root `package.json` declares pnpm 12.5.1 / Node 24.x and runs workspace tests through `corepack pnpm -r --if-present test`. Dashboard `vitest.config.ts` has Node `worker` and jsdom `ui` projects without an explicit worker cap. Its `test/setup.ts` currently provides matchMedia, not an async-wait configuration. `src/app/app.tsx` creates QueryClient/router instances per App mount; that fact alone does not prove disposal or isolate every global subscription.

Read [testing rules](../docs/testing.md#control-panel-tests), [frontend state/transport rules](../docs/control-panel-frontend.md), [configuration ownership](../docs/configuration.md), then inspect:

```text
package.json; pnpm-workspace.yaml; pnpm-lock.yaml
apps/control-panel/package.json; vitest.config.ts; test/setup.ts
apps/control-panel/src/features/projects/{overview,projects}.test.tsx
apps/control-panel/src/app/app.tsx
apps/control-panel/src/features/auth/components/session-view.tsx
apps/control-panel/src/lib/query/{isolation,scope,keys}.*
```

Trace additional Router/Query/MSW owners and sibling workspace test scripts/configs only as needed to explain the failure. Inspect the actual CI entry point and resource limits; record whether it runs automatically or manually, without rewriting unrelated CI policy. Task 173 may change auth startup or test counts before this task begins: refresh the map, follow the equivalent behavior tests, and preserve newer correct work. Line numbers and 53 tests are historical observations, not quotas or instructions to restore obsolete tests.

| Applicable rule | Owner / observable proof |
| --- | --- |
| Two scheduling layers | Root recursive pnpm script plus each workspace runner; record effective workspace/file worker counts and real overlap |
| Async lifecycle and isolation | Existing App/providers, scoped Query/Router and test teardown; ordered request/render evidence and no late work affecting the next case |
| Test meaning | Existing tests and actual transport/schema path; retain preview privacy, pagination, cancellation and account-isolation assertions |
| Configuration | Test-runner/config owner for any measured worker/wait budget; no app freshness/retry tuning or new product/env knobs to appease tests |
| Evidence boundaries | MSW proves frontend behavior only; full default gate preserves its real DB/runtime tiers and separate browser/provider evidence |

No UI redesign, new public contract, Form replacement or live OAuth deployment is requested.

## Locked decisions / scope

Keep the normal root command and useful workspace/file parallelism. Do not serialize all workspaces by default, run the dashboard only after everything else, split it into a hidden serial lane, or demand a personal shell override as the fix. A targeted measured worker budget is allowed if oversubscription is demonstrated; it must retain useful overlap.

Preserve the existing behavior assertions, suite discovery and failure exit codes. No skipped/isolated-only tests, blanket retries, arbitrary sleeps, weakened locators, caught-and-ignored failures or mocks of Query/Router/the API helper. Do not remove StrictMode, disable isolation, change production stale/retry/focus/auth behavior, or replace the App integration with a static component merely to get green.

Expected changes: demonstrated test lifecycle/setup or the narrow runner configuration, focused regression tests and relevant testing documentation. Production lifecycle code may change only if a real application defect is demonstrated. Root scheduling or sibling runner configuration may change only with evidence that it owns the resource problem. No incidental dependency upgrades, general test rewrite, benchmarking platform or unrelated infrastructure work.

## Milestone 1 — Reproduce and distinguish late completion from wrong behavior

### Repeated baseline

Before changing behavior, record the implementation baseline SHA, lockfile/versions, OS/architecture, available CPU/RAM, Docker resource allocation and relevant CI/container limits. Note other workload and cold versus warm startup; do not stop another developer's services or simulate load with unbounded CPU/memory burners.

Run at least **three baseline default full checks** on a representative environment, recording every result and elapsed time. If failures are rarer, extend the sample or use the failing environment; do not claim a root cause from zero reproduced failures. Run dashboard-alone and the reported workspace-concurrency-one workaround as diagnostic controls, not replacement acceptance. Repetitions are evidence collection, not automatic retry-until-green behavior; keep failed samples and their original exits.

For each run, record command, effective settings, discovered/executed test counts, pass/fail stage, whole-gate wall time and workspace-test-stage time where available. Keep dependency install/image-fetch effects separate and compare matched cold/warm conditions. No fabricated historic timings.

### Trace the existing startup and teardown

Use bounded temporary diagnostics or existing runner/MSW/Query/Router hooks to establish a monotonic timeline:

```text
App mount → identity request start/match/completion
→ session/route readiness → Project/workspace request match/completion
→ Query result / route / DOM commit → element wait passes or times out
→ unmount/cancel/dispose → handler/global-state reset
```

On failure, identify whether the request never started, was unhandled, was cancelled, returned an error, completed too late, or completed but could not produce the expected state. Keep MSW unhandled-request failures visible. Capture minimal safe route/query status and bounded DOM diagnostics; no real credentials, signed preview URLs, cookies or user data. Instrumentation must not await extra readiness, inject successful state or suppress a failure.

Inspect render cleanup even after a failed assertion; Query cancellation/cache/timers, Router/history listeners and disposal; focus/online subscriptions and global focus state; session/account broadcasts; restored mocks/timers/history; MSW reset/close order; and unresolved deferred handlers/promises left by other cases. Do not assume `cleanup()` or clearing a cache proves all asynchronous work stopped. Verify pinned supported lifecycle APIs rather than inventing disposal methods.

For suspected contention, record actual concurrent processes/workers and CPU/memory pressure; measure event-loop delay if useful using existing/native tools. Check nested worker expansion across jsdom, PostgreSQL/Testcontainers and Cloudflare runtime suites, not just dashboard duration. Change one scheduling variable at a time. Diagnostic extended observation may show an element appearing after its original deadline, but the original test remains a recorded failure; late completion alone is not proof of CPU saturation.

Compare full-suite/order-sensitive cases with isolated cases. Restore globals and release/cancel deferred work in owned teardown; do not insert sleeps between files or enforce a favorable order.

**Gate:** record a reproduced failure mechanism, evidence distinguishing relevant alternative causes, and the smallest owning fix. If blocked from reproducing, report the environment gap and evidence needed; do not mark a speculative timeout/worker change as complete.

## Milestone 2 — Fix the demonstrated owner and validate the default gate

Choose the correction from the diagnosis, not from the passing serial experiment:

- **Lifecycle/race defect:** repair cancellation, disposal, state isolation or readiness ordering at its actual application/test owner. Add the smallest focused regression that exposes the bad ordering or leaked work without wall-clock sleeps; keep the full App/HTTP/schema path.
- **Worker oversubscription:** measure a small set of targeted budgets on the runner(s) creating pressure. Prefer a cap on the relevant Vitest project/workspace over global serialization. Verify effective pnpm and Vitest settings together, CPU detection under CI/container limits, maintained test discovery and actual workspace overlap. Do not assume `maxConcurrency` caps worker processes or that a nested project inherits a setting without verification.
- **Incorrect wait budget:** a narrowly owned, measured async-wait adjustment is permissible only after establishing correct completion and ruling out leaks/order bugs. Document why that wait is a test observation budget rather than a product performance promise. Keep a finite bound and useful failure diagnostics; show genuinely absent/error states still fail. Do not simply increase every timeout or confuse Vitest's test/hook timeout with Testing Library's element-wait deadline.

Do not require an adjustment at all three layers. Keep the least complex effective change. Test scheduling/wait values belong to their tooling/test owner, with rationale; do not move them into runtime config, contracts or a new family of environment variables. Remove temporary instrumentation unless a small failure-only diagnostic is genuinely useful. Keep tests minimal and behavior-based rather than snapshots of framework internals.

### Repeated acceptance and runtime comparison

Run at least **five consecutive fresh-process executions of the unprefixed default `corepack pnpm check`**, without retries or concurrency overrides, on comparable resources. Verify no inherited shell/user-level configuration silently serializes these runs. Record all outcomes and effective overlap; five passes are evidence over that sample, not proof flakiness is impossible. Extend the sample if the baseline failure rate warrants it.

Compare the full default gate before and after, plus the serial diagnostic control. Report individual timings, median/range, failures and actual workspace/UI test counts; a failed baseline's early exit is not a comparable completed-gate time. If every baseline run fails, state that full successful pre-fix wall time is unavailable and compare available stage timings separately. Explain any material regression and justify the chosen budget against alternatives. Do not invent a percentage target or sacrifice behavior to meet one.

Exercise the real failing developer environment and existing CI/resource profile where available. If CI is unavailable, state that limitation; local parallel proof is not CI proof. SaaS/cloud credentials are unnecessary for this deterministic reliability task. Reuse existing backend/browser regression only when the correction changes behavior those tests own; do not add a new hosted-Gemini acceptance dependency.

**Gate:** the default overlapping run repeatedly succeeds for a diagnosed reason, with preserved assertions and measured runtime—not merely a green serial command.

## Research / verification ladder

Inspect pinned pnpm, Vitest, Testing Library, MSW and TanStack versions/source for the exact changed mechanism. Consult their official configuration/lifecycle documentation as needed. Resolve the effective Testing Library wait default and pnpm environment prefix in the installed environment; distinguish documentation, observed configuration and causal evidence. Record only research that changes an implementation decision.

After checking actual script/runner names, use the smallest diagnostic loop before spending time on whole-gate repetitions:

```bash
corepack pnpm --filter @vibeeasy/control-panel test
# Use the existing runner's focused file/name selection for diagnosis.
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm test:conventions
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
```

These focused commands do not replace the repeated default-gate evidence. Keep the root gate's build, real local DB/runtime/starter checks and failing exit semantics intact. Do not automatically rerun failed tests or modify CI triggers to manufacture a green report.

## Documentation impact

Update `docs/testing.md` with the demonstrated cause, actual lifecycle/scheduling owner and reproducible verification commands; include only durable guidance. Update local-development documentation only if supported developer commands change. Put the small before/after run table and environment/evidence summary in this task's completion record, not a new benchmark document. Do not advertise pending fixes or rewrite Tasks 172/173 to absorb this work.

## Acceptance / stop

- [x] Baseline failures are reproduced and diagnosed with request/render/lifecycle and relevant resource evidence; alternative explanations are distinguished.
- [x] The smallest owning fix preserves the real App/Router/Query/MSW boundary, behavior assertions, discovery and security/isolation guarantees.
- [x] Default verification retains useful parallel overlap; no global serialization, hidden sequential lane, personal override, sleep, blanket retry or unmeasured blanket timeout increase is required.
- [x] Focused regression and at least five consecutive unprefixed full default runs pass; every measured run and any blocked environment are reported honestly.
- [x] Matched before/after/serial-control timings and counts demonstrate the performance tradeoff without comparing early failures as completed runs.
- [x] Durable docs and exact verification evidence are updated; Tasks 172/173 and unrelated product work remain unchanged.

Stop after reliable parallel verification is established. Completion report: diagnosed cause and rejected alternatives; exact owner/diff; version/config/worker evidence; focused proof; all run results/timings; preserved test meaning; CI limitations; cleanup; and intentionally deferred independent work. Another green serial run is not completion.

## Implementation evidence — 2026-10-02

### Diagnosis and owner

Baseline: `a04f14be06000f7008c0f3ae432b38dbac191ad1`, branch `fix-gemini-mcp-auth`, initially clean worktree. Lockfile SHA-256: `a30c2635d366f0d257f69c66e6a93f307fe3d6601ce0733492f1cf467562b7de`. Darwin 27.0.0 / arm64, 8 available CPUs, 16 GiB host RAM; Docker reports 8 CPUs and 8,319,770,624 bytes. Node 24.19.0, pnpm 12.5.1, Vitest 4.1.11, Testing Library DOM 10.4.2 / React 16.3.3, MSW 3.0.1, Query 5.104.0, Router 1.170.41. Runs used the existing desktop/Docker workload and cached dependencies, fresh processes and no artificial load; no other developer services were stopped. Dependency installation was not part of these measurements.

The authoritative test path remains App → real QueryClient/Router → SessionView identity verification and private-scope readiness → feature queries → same-origin client/shared schemas → MSW HTTP fixtures → DOM. Business, auth, public contracts and provider behavior did not change. The single changed timing owner is `apps/control-panel/test/setup.ts`: Testing Library's finite DOM observation budget is 3,000 ms. Root workspace scheduling, file workers, Vitest deadlines, product retry/freshness policy, StrictMode cases and existing assertions remain intact.

Four default baseline runs reproduced the initial Projects link wait failure. Passive MSW events and MutationObserver/event-loop measurements in two runs distinguished correct late completion from missing/unhandled/error requests: identity and Projects reads matched and returned 200; the expected link appeared after the original deadline. One timeline, relative to mount, showed session DOM at 316 ms, loading Projects at 701 ms, and the actual link at 1,519 ms, with 852 ms maximum event-loop delay. Another committed the link at 1,588 ms with 700 ms maximum delay. Extended diagnostic observation preserved and rethrew the original failure; it was not a retry that turned that test green. The reported overview failure did not recur in these baseline samples; its original assertions are retained and run in focused and full acceptance.

The measured uninstrumented baseline had 13 simultaneous test worker children across three actual runners (dashboard 3, Platform 7, Auth 3), up to 34 check-tree processes, 646.6% summed process CPU and 3,290 MiB aggregate check-tree RSS. These are process samples, not proof of sustained machine-wide CPU saturation. The pinned Vitest source computes an uncapped run budget as `availableParallelism() - 1` and shares a same-order pool between the dashboard's projects. pnpm's observed default starts four workspace scripts; `config get workspace-concurrency` is unset, `pnpm_config_workspace_concurrency=1` resolves to 1, and `npm_config_workspace_concurrency=1` remains unset. No concurrency/worker overrides were present in the acceptance shell.

A dashboard-only two-worker experiment preserved discovery but still failed initial waits in pagination and cancellation and increased dashboard time to 32.90 seconds. It was rejected and removed. The selected repair is an observation budget for a correctly completing multi-stage integration, not a claim that a worker cap fixes global contention.

The failure occurs in the first case of an isolated file, before earlier deferred handlers can leak into it. Pinned Query provider teardown unsubscribes focus/online listeners and last-observer removal cancels signal-consuming queries; pinned Router Transitioner cleanup unsubscribes history; SessionView closes its owned auth broadcast channel. The new real App/HTTP regression observes the actual fetch signal on unmount (following the existing cancellation test pattern), releases the delayed handler in `finally`, mounts a fresh App, and proves the late result cannot appear. It also uses the configured default wait to prove an absent old link rejects with normal DOM diagnostics. Existing malformed/error, search cancellation, partial-page recovery, account-switch, lost-acknowledgement and preview privacy cases remain unchanged. No production lifecycle defect was demonstrated.

### Research that affected decisions

- [Testing Library async methods](https://testing-library.com/docs/dom-testing-library/api-async/) and [configuration](https://testing-library.com/docs/dom-testing-library/api-configuration/), checked against installed `dist/config.js` and `wait-for.js`: the effective default is 1,000 ms; `configure({ asyncUtilTimeout })` changes observation, not Vitest's test deadline. Normal error/DOM diagnostics remain enabled.
- [Vitest v4 worker configuration](https://v4.vitest.dev/config/maxworkers), migration guidance and pinned `resolveMaxWorkers` / pool grouping: worker process budgets differ from in-file `maxConcurrency`; root settings reach the two dashboard projects. Current web documentation describes a different default from pinned 4.1.11 source, so effective source/process observations governed the experiment. No upgrade was made.
- [pnpm recursive execution](https://pnpm.io/cli/recursive) and installed 12.5.1 configuration probes established the separate workspace scheduling layer and effective environment prefix.
- [TanStack testing guidance](https://tanstack.com/query/latest/docs/framework/react/guides/testing), installed Query provider/client/observer source, Router Transitioner source and MSW event types/fixture teardown established cleanup obligations. No invented router disposal API or extra production lifecycle path was introduced.

### Recorded runs

All times below are measured seconds; failed early exits are **not** completed-gate performance samples. Logs and temporary process/timeline probes are under `/tmp/task175-*`, outside the repository. Instrumentation was removed before acceptance.

| Run / command | Result | Whole-command wall | Dashboard Vitest wall / count |
| --- | --- | ---: | --- |
| Baseline 1, default `corepack pnpm check` | Initial Projects link wait failed | 49.17 | 16.59 / 61 passed, 1 failed |
| Baseline 2, same default with passive timing | Same original wait failed; correct late link observed | 43.95 | 16.22 / 61 passed, 1 failed |
| Baseline 3, same default with passive timing | Same original wait failed; correct late link observed | 41.62 | 15.68 / 61 passed, 1 failed |
| Baseline 4, uninstrumented default with external process sampling | Same initial wait failed | 42.48 | 16.96 / 61 passed, 1 failed |
| Dashboard alone, original setup | Passed | 6.86 | 6.28 / 62 passed |
| `pnpm_config_workspace_concurrency=1 corepack pnpm check` | Full diagnostic control passed | 112.10 | 5.22 / 62 passed |
| Dashboard-only `maxWorkers: 2`, alone | Passed | Not measured separately | 8.14 / 62 passed |
| Dashboard-only `maxWorkers: 2`, default full check | Two initial Projects waits failed | 62.24 | 32.90 / 60 passed, 2 failed |
| 3-second budget, dashboard alone with corrected lifecycle fixture | Passed | Not measured separately | 8.96 / 63 passed |
| Focused Projects + overview files, 3-second budget | Passed | Not measured separately | 10.29 / 25 passed |

Excluded diagnostic samples are preserved: the first sandboxed full attempt exited at Docker permission failure (40.80 s); a temporary fetch-wrapping probe introduced recursive wrappers and 16 UI failures (51.04 s), so it was discarded and replaced by passive MSW events; the initial new lifecycle fixture observed the handler Request's signal and failed (dashboard 9.29 s), then was corrected to observe the actual fetch signal as the repository's existing cancellation test does. These are neither baseline causal evidence nor acceptance passes.

Focused typecheck, test conventions, architecture and documentation checks passed. Full acceptance and final runtime comparison are recorded below. CI is manual-only (`workflow_dispatch`, `ubuntu-latest`, Node 24.21.0); no CI execution or runner resource profile was available. This task does not claim automatic push/PR enforcement or hosted/browser/provider acceptance. No cloud credentials, deployment or hosted Gemini acceptance were needed.

### Completed default acceptance

The measurement runner spawned the literal unprefixed `corepack pnpm check` under `/usr/bin/time`, without test selection, retries or concurrency overrides, once per fresh process. An external process sampler observed the existing overlap without changing readiness or assertions. Each completed gate passed **104 test files / 768 tests**, including **90 workspace files / 623 tests** and **6 dashboard files / 63 tests** (42 UI cases plus 21 Node cases). The starter live-D1 journey also passed in each gate. Final `vitest list --config vitest.config.ts --json` discovery independently confirmed 42 UI / 21 Node cases across the same six dashboard files. The serial pre-fix control had 767 tests; the additional case is the cancellation/late-response/absent-result regression.

| Run | Result | Full gate seconds | Recursive workspace-test stage seconds | Dashboard Vitest seconds / count |
| --- | --- | ---: | ---: | --- |
| Acceptance 1, fresh default `corepack pnpm check` | Passed | 104.94 | 61.70 | 20.21 / 63 passed |
| Acceptance 2, fresh default `corepack pnpm check` | Passed | 101.35 | 61.38 | 21.50 / 63 passed |
| Acceptance 3, fresh default `corepack pnpm check` | Passed | 99.13 | 58.85 | 20.08 / 63 passed |
| Acceptance 4, fresh default `corepack pnpm check` | Passed | 100.24 | 58.74 | 19.12 / 63 passed |
| Acceptance 5, fresh default `corepack pnpm check` | Passed | 99.96 | 59.56 | 19.48 / 63 passed |

Full acceptance median: **100.24 s**, range **99.13–104.94 s**. Recursive workspace-test stage median: **59.56 s**, range **58.74–61.70 s** (sampled at approximately 250 ms resolution). Dashboard median: **20.08 s**, range **19.12–21.50 s**. Every acceptance sample retained a measured peak of **13 simultaneous test worker children**, matching the measured baseline; no hidden serial lane was introduced.

All four usable parallel baselines failed early (median 43.22 s, range 41.62–49.17 s), so a successful full pre-fix parallel wall time is unavailable. Their dashboard median was 16.41 s, range 15.68–16.96 s; these failed runs skipped the first case's later pagination/navigation assertions and lacked the new 3-second negative observation, so this is not an equal-work speed comparison. The successful serial control took 112.10 s and its dashboard took 5.22 s. Dashboard-alone before/after Vitest times were 6.28 / 8.96 s; the extra regression intentionally spends 3 seconds proving absent data still fails. There is no unconditional delay on successful waits. The rejected two-worker full experiment was slower and still failed; global serialization and broader timeout/retry changes were unnecessary.

Implemented: the measured, finite DOM observation budget and one focused lifecycle/failure regression.

Engineering evidence: existing App/Query/Router/client/schema/MSW path retained; actual fetch cancellation, late response isolation, owned deferred cleanup and finite failure diagnostics proven. Test setup owns the local observation constant; public/runtime configuration and business state authority are unchanged. Existing security, pagination, cancellation, account isolation and preview capability assertions remain intact. No business adapter bypass, product freshness/retry change, sleeps, blanket retries, worker cap or concurrency override remains.

Research: official Testing Library, Vitest v4, pnpm and TanStack guidance plus exact pinned configuration/source informed the observation-owner decision; links and source distinctions are above.

Tests: focused dashboard, affected Project files, typecheck, conventions, architecture and docs checks passed; five consecutive fresh default full gates passed, including build, PostgreSQL/runtime/starter, lint, configuration and Sandbox reproducibility checks. Five passes are evidence for this sample, not proof that flakiness is impossible.

Failure/recovery evidence: four usable baseline failures retained; passive request/DOM traces show correct late completion; rejected worker experiment retained; new unmount cancellation/late-response fixture and truly absent-result rejection passed in focused and full runs. Temporary source/test probes were removed; `/tmp` measurement artifacts remain available locally as evidence.

Provider/cloud/AX evidence: ordinary real local PostgreSQL, workerd and starter live-D1 tiers passed. No hosted/provider/browser acceptance or CI execution was performed or claimed; those boundaries are unchanged by this task.

Docs impact: updated `docs/testing.md` with the observation owner, cause and verification/cleanup guidance; updated this task and the queue with measured completion evidence. No developer command, product architecture, auth topology, public contract or runtime configuration changed.

Deviations: the supplied overview failure did not recur; its unchanged proof passed throughout. The rejected instrumentation/fixture samples and unavailable CI profile are explicitly recorded above. The task's baseline and five-run acceptance requirements were met without using the serial workaround as the repair.

Follow-ups intentionally not done: unrelated CI repair, hosted Gemini evidence, auth UX changes and subsequent MCP usability tasks. Task 176 is next; this implementation stops at Task 175.
