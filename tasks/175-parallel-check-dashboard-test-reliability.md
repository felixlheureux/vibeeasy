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

- [ ] Baseline failures are reproduced and diagnosed with request/render/lifecycle and relevant resource evidence; alternative explanations are distinguished.
- [ ] The smallest owning fix preserves the real App/Router/Query/MSW boundary, behavior assertions, discovery and security/isolation guarantees.
- [ ] Default verification retains useful parallel overlap; no global serialization, hidden sequential lane, personal override, sleep, blanket retry or unmeasured blanket timeout increase is required.
- [ ] Focused regression and at least five consecutive unprefixed full default runs pass; every measured run and any blocked environment are reported honestly.
- [ ] Matched before/after/serial-control timings and counts demonstrate the performance tradeoff without comparing early failures as completed runs.
- [ ] Durable docs and exact verification evidence are updated; Tasks 172/173 and unrelated product work remain unchanged.

Stop after reliable parallel verification is established. Completion report: diagnosed cause and rejected alternatives; exact owner/diff; version/config/worker evidence; focused proof; all run results/timings; preserved test meaning; CI limitations; cleanup; and intentionally deferred independent work. Another green serial run is not completion.
