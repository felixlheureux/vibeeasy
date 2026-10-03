# Task 203 — Establish Shared Vitest Policy and Package Test Projects

**Priority:** P0.
**Status:** Complete — 2026-10-03.
**Parent:** [201](201-cloudflare-style-test-architecture-refactor.md).
**Depends on:** [202](202-turbo-task-orchestration.md).

## Goal

Give all ordinary VibeEasy Vitest suites one shared repository policy, then compose package-specific configs from it instead of allowing every invocation to independently inherit host-sized defaults.

## Reference pattern

Cloudflare workers-sdk currently has a root shared Vitest config merged into package configs.

Adopt the pattern, not their exact defaults.

Do **not** adopt Cloudflare's global `retry: 1` or blanket 50-second timeout.

## Shared policy must own

At minimum:

~~~text
retry: 0
mock restoration/isolation defaults
reporter policy
base deterministic timeout/hook/teardown policy
ordinary Node worker policy
common failure diagnostics where useful
~~~

Worker-runtime/native/external lanes may override only what their mechanism requires.

## Package configs

Create explicit configs for packages currently running bare `vitest run`, including at least:

~~~text
@vibeeasy/contracts
@vibeeasy/config
@vibeeasy/db
@vibeeasy/dispatch
Auth ordinary Node tests
Control panel worker/jsdom tests
Platform ordinary Node tests
~~~

Use `mergeConfig`/project composition carefully; verify arrays/reporters/setup files are not accidentally duplicated.

### Concurrency

This task owns **ordinary Node/jsdom inner worker budgets**.

The Task-200 evidence showed:

~~~text
Contracts: 7 files → 7 workers
Config:    6 files → 6 workers
~~~

while several workspaces were admitted concurrently.

Replace machine-sized defaults with an explicit repository policy.

Do not choose per-package numbers by guesswork. Measure file counts and task costs, then choose a small shared default plus narrow overrides only where justified.

Useful parallelism must remain.

### Test taxonomy

Separate unit versus integration naming/configuration where a package currently mixes fundamentally different resource classes.

Do not move PostgreSQL integration into pure unit projects.

Do not move jsdom tests to Node or vice versa simply to reduce processes.

### Dashboard regression

Preserve Task 175's 3-second Testing Library observation budget.

Preserve the Task-200 split of the former giant onboarding test if it remains behaviorally equivalent.

Do not increase whole-test/DOM timeouts as a concurrency fix.

## Expected changes

Likely:

~~~text
vitest.shared.ts
package-level vitest.config.*
package.json test scripts
apps/control-panel/vitest.config.ts
apps/auth configs
apps/platform ordinary Node config
docs/testing.md
~~~

## Proof

Measure and record before/after:

~~~text
workspace task
test files
effective Vitest workers
wall time
discovery count
~~~

Run package-alone tests and normal Turbo-overlapped tests.

Verify the former 13-worker Contracts+Config burst is replaced by the intended bounded policy.

## Acceptance

- [x] One shared Vitest policy owns ordinary defaults.
- [x] All ordinary package configs compose from it.
- [x] Default retry remains zero.
- [x] No blanket timeout inflation.
- [x] Node/jsdom worker policy is explicit and measured.
- [x] Package test counts/assertions remain intact.
- [x] Dashboard Task-175 behavior remains intact.
- [x] PostgreSQL integration remains a distinct resource class.
- [x] Docs explain shared defaults and allowed overrides.

Stop before workerd/native lane redesign.

## Implementation and evidence — 2026-10-03

Implemented: one `vitest.shared.ts` policy composed with `mergeConfig` by all ordinary package and root Node/jsdom configs, including separate PostgreSQL configs. Former bare package invocations now select explicit configs. Platform unit discovery is owned by its config instead of a CLI-only `src` filter. Existing aliases, dashboard projects, PostgreSQL lifecycle and file selection are retained. New configs participate in tooling typecheck and Biome.

Engineering evidence:

- Authoritative path reused: Corepack/pnpm package scripts → existing Turbo graph (two admitted tasks, cache disabled) → package Vitest config → shared policy → existing tests/owned fixtures. One outcome across config consumers; no application/domain changes.
- Resource policy: two shared fork workers per ordinary invocation, including both dashboard projects; parallel files and file isolation remain enabled. Auth PostgreSQL keeps its existing serial-file exception. Node/jsdom policy has one repository owner and no new environment variable or product/runtime config.
- Mock policy: clear calls and restore spies before each test. Retry is zero; test/hook/teardown deadlines remain the pinned Node defaults of 5/10/10 seconds. Default diagnostics remain visible. No test assertions, individual deadlines or fixture ownership were changed.
- Configuration proof: actual Vitest `createVitest`/`globTestSpecifications` resolution compared all ten ordinary invocations before/after. Exact file identities are unchanged, retry=0 and isolate=true resolve everywhere, the default reporter occurs once, each PostgreSQL global setup occurs once, and the jsdom setup occurs only once in its project. The Node dashboard project has no DOM setup; pure unit projects have no database setup. Serial Auth resolves one worker; all other ordinary configs resolve two.
- Trust/cleanup: tests remain deterministic local fixtures without provider secrets. No new side effects, durable state, provider retry or unknown-outcome handling is introduced. Existing owned Testcontainers/localhost cleanup passed in package-alone and overlapped runs.

Research:

- Pinned Vitest **4.1.11**, Node **24.19.0**, Turbo **2.11.7**; no dependency upgrade. Rechecked [Cloudflare's shared config](https://github.com/cloudflare/workers-sdk/blob/main/vitest.shared.ts): adopt shared config composition and restored spies, retain VibeEasy retry=0 and short deadlines instead of upstream retry=1/50-second defaults.
- Checked official [Vitest maxWorkers](https://vitest.dev/config/maxworkers.html), [test projects](https://vitest.dev/guide/projects), [configuration](https://vitest.dev/config/) and [4.1.11 release notes](https://github.com/vitest-dev/vitest/releases/tag/v4.1.11). Current web docs describe newer defaults; pinned `resolveMaxWorkers` uses availableParallelism minus one in run mode. Pinned pool grouping shares the worker budget across projects at the same group order; resolved API and process observations verified that dashboard behavior. The release includes the global lifecycle concurrency fix. Pinned defaults/resolve source confirms the 5/10/10-second Node budgets. Task assumption remains valid.
- Checked [Cloudflare isolation/concurrency](https://developers.cloudflare.com/workers/testing/vitest-integration/isolation-and-concurrency/) to preserve the separate runtime boundary. Workers/workerd/native policies are deliberately deferred to their owning children.

Measurement method: sequential package-alone commands, then normal `corepack pnpm test --summarize` with the default two-task Turbo overlap, before and after. Sampled only descendant processes every 100 ms and counted pinned `vitest/dist/workers/forks.js` processes; worker values below are observed simultaneous peaks, not all process starts. Wall time includes Corepack/pnpm startup and fixture teardown. Machine: macOS, Node 24.19.0, 8 reported available CPUs. Timings are single-run observations, not causal reliability claims or an SLA.

| Workspace/lane | Files / tests (unchanged) | Observed workers before → after | Package-alone wall seconds before → after |
| --- | --- | --- | --- |
| Contracts | 7 / 46 | 7 → 2 | 0.66 → 0.94 |
| Config | 6 / 20 | 6 → 2 | 0.56 → 0.79 |
| DB unit | 1 / 6 | 1 → 1 | 0.93 → 0.94 |
| Dispatch | 1 / 2 | 1 → 1 | 0.52 → 0.66 |
| Auth unit | 3 / 12 | 3 → 2 | 1.34 → 1.48 |
| Dashboard Node/jsdom | 6 / 70 | 6 → 2 | 7.93 → 7.48 |
| Platform unit | 47 / 463 | 7 → 2 | 3.72 → 6.52 |
| Auth PostgreSQL | 4 / 23 | 1 → 1 | 8.57 → 9.22 |
| Platform PostgreSQL | 18 / 135 | 7 → 2 | 19.87 → 16.66 |
| Root | 17 / 177 | 7 → 2 | 2.34 → 3.81 |

The measured small default balances bounded resource admission and useful parallelism: cheap Contracts/Config add less than half a second of package startup/execution wall time, Platform unit trades about three seconds for five fewer workers, and dashboard/PostgreSQL costs do not justify larger package-specific pools. One-file suites naturally use one worker. No per-package guessed worker numbers were introduced.

Normal Turbo-overlapped tests passed **980 tests in 117 files** before and after. Peak observed Node fork workers fell **13 → 4**. Repository test wall time was **45.79 → 49.16 seconds** (Turbo reported 45.558 → 48.889 seconds); zero cached tasks in both runs. The Contracts+Config cohort now has two workers per package and a combined bound of four, verified by the total observed peak and effective configs. Existing Platform runtime (25 tests/6 files) and starter runtime (1 test/1 file) remain included, with their configs unchanged.

Turbo summaries (ignored local evidence): baseline `3KCWUG7Ho5PsdOjA1Xzvv2oznmm`, after `3KCWmcEPGHSfo9oMoAfBrJGBPH1`. Raw measurement/config discovery records and logs were retained locally under `/tmp/vibeeasy-203-*`; their results are summarized here without customer/provider data.

Tests:

- All ten affected package-alone/root invocations passed, with unchanged counts shown above.
- Normal Turbo-overlapped repository tests passed (980 tests, 117 files).
- Actual Vitest config/discovery audit passed, including inherited dashboard policy and unduplicated arrays.
- Tooling typecheck, test conventions and active documentation checks passed.
- Full `corepack pnpm check --summarize` passed: 980 tests/117 files, all typechecks, dashboard production build, local starter live-D1 proof, architecture, lint, docs, config and Sandbox version checks. 21 executed tasks, zero cache hits, Turbo 61.529 seconds (62.08 seconds including launcher), observed Node-worker peak four. Summary `3KCWvuSoCbJuJyfNILIdNGlteTu`.

Failure/recovery evidence: existing failure, cancellation, fixture cleanup and Task-175 absent-result/late-response regressions passed unchanged, including the dashboard's finite three-second Testing Library observation budget. No retry, whole-test/DOM timeout inflation, test weakening, global serialization or PostgreSQL mocks were introduced.

Provider/cloud/AX evidence: no new native Docker, public-egress, hosted/cloud, browser acceptance or AX run required for this test-config-only change. Existing local PostgreSQL and ordinary workerd tests ran. No deployment or cutover performed.

Docs impact: updated `docs/testing.md` for shared policy, resource classes and allowed measured overrides; updated `docs/local-development.md` for inner scheduling ownership. Runtime/product configuration and public contracts are unchanged.

Deviations from task: none. Full repeated reliability, workerd lane separation, native/egress isolation, CI/cache acceptance and Task-200 reconciliation remain Tasks 204–206; this completion does not close parent 201/194 or unblock Task 193.
