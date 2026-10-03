# Task 202 — Make Turbo the Repository Task Orchestrator

**Priority:** P0.
**Parent:** [201](201-cloudflare-style-test-architecture-refactor.md).
**Depends on:** Task 200 evidence only as historical input; do not wait for Task 200 to invent another scheduler fix.

## Goal

Replace root recursive-pnpm task orchestration with Turborepo as the single repository-wide task scheduler while keeping pnpm as the package manager.

The outcome is one explicit task graph for build/typecheck/test/check with bounded outer concurrency and no change to product/runtime behavior.

## Required research

Before coding, verify current:

- Turborepo stable release and pnpm compatibility.
- Cloudflare workers-sdk `turbo.json`, root scripts and CI task invocation.
- Turbo concurrency, caching, dependency graph, filtering and run-summary behavior.
- Existing VibeEasy package scripts and generated/config side effects.

Do not copy Cloudflare's task graph blindly.

## Current problem

Today root scripts use patterns such as:

~~~text
pnpm -r --if-present typecheck
pnpm -r --if-present test
~~~

Each admitted workspace then creates its own Vitest/workerd pools with no repository-wide resource owner.

Task 200 measured this as independent machine-sized schedulers competing on the same host.

## Implementation

Add Turbo as a development dependency and a root `turbo.json`.

Keep:

~~~text
pnpm
→ install / lockfile / workspace dependencies
~~~

Move repository task orchestration to Turbo.

Define explicit tasks for the existing semantic operations, such as:

~~~text
typecheck
test
build
check
test:unit
test:integration
test:runtime
~~~

only where those tasks actually exist and compose meaningfully.

Model dependency ordering explicitly. Do not invent build prerequisites merely for symmetry.

Keep environment hashing conservative. Include only environment variables that materially affect deterministic task results.

Do not pass secrets into Turbo configuration merely because they exist in developer shells.

### Root command compatibility

Preserve simple root developer commands.

A user should still be able to run:

~~~bash
corepack pnpm check
corepack pnpm test
corepack pnpm typecheck
~~~

Those commands may delegate to Turbo internally.

Do not require developers to remember a new command family for ordinary checks.

### Concurrency

Establish one outer concurrency policy.

Do not set the permanent value solely from the author's 8-core Mac.

Use a documented default appropriate to supported developer/CI resources and permit explicit CI command-level override when necessary.

This task does **not** own inner Vitest/workerd budgets; Task 203/204 do.

### Caching

Enable caching only for tasks proven deterministic from declared inputs.

Do not cache:

~~~text
native Docker acceptance
real cloud/provider acceptance
public egress tests
browser SaaS acceptance
fault-injection/timing acceptance whose execution itself is required evidence
~~~

Task 206 validates final cache policy.

## Expected changes

Likely:

~~~text
package.json
pnpm-lock.yaml
turbo.json
package scripts as required
docs/local-development.md
docs/testing.md
~~~

Avoid application source changes.

## Proof

- Turbo graph correctly discovers all intended packages.
- Root typecheck/test/build/check still execute the required work.
- Failure in one package returns non-zero.
- Filtering one package/dependency behaves predictably.
- Run summary shows actual task graph.
- No duplicate pnpm-recursive orchestration remains for migrated root operations.
- No cloud/native external task becomes an implicit dependency of deterministic `check`.

Run focused commands plus the existing full deterministic gate.

## Acceptance

- [x] pnpm remains package manager and lockfile owner.
- [x] Turbo is the only outer scheduler for migrated repository tasks.
- [x] Existing root commands remain simple and semantically equivalent.
- [x] Task dependencies are explicit and minimal.
- [x] Outer concurrency is explicit and useful; no global serialization.
- [x] Cache policy is conservative and cannot replace native/cloud acceptance.
- [x] No product/runtime behavior changes.
- [x] Docs explain pnpm vs Turbo ownership.

Stop after orchestration is migrated and green. Do not refactor Vitest lanes here.

## Completion evidence — 2026-10-03

Implemented on `7418bf2` plus this working-tree change. pnpm 12.5.1 still owns installation and the lockfile; Turbo 2.11.7 owns root scheduling. No application code, assertions, test configurations, provider resources or deployments changed.

**Authoritative path:** root package scripts → `scripts/repository-tasks.ts` → `turbo.json` → existing package scripts/root validation commands. Dependency-first package ordering reuses the previous pnpm topology. Tooling typechecks wait for all nine workspace typechecks; starter/root test sequencing is preserved. `check:repo` waits for all required tests/typechecks and the dashboard build before running the unchanged validation tail. Root `build` discovers the dashboard and starter builds without making them prerequisites of tests.

**Scheduling/configuration:** one named outer policy in `turbo.json`, two concurrent tasks rather than the previous four recursive workspace admission slots. This fixed starting budget is intended for modest developer/CI resources and does not scale with the author’s CPU count. Explicit CLI overrides remain available; final resource-class tuning is Task 206. Inner Node/workerd/native budgets are unchanged and belong to Tasks 203–205. No environment-specific product/runtime knob was added. All task caches are deliberately disabled until inputs/outputs and side effects are audited; strict passthrough includes local Docker/Testcontainers and CI/metrics controls, with no provider credentials or new secret hashing. Automatic Turbo mutation of the engineering contract is disabled through its documented `agentGuidance` option.

**Research:** verified the [stable 2.11.7 release](https://github.com/vercel/turborepo/releases/tag/v2.11.7), bundled version-matched support/configuration/task/run/environment docs, and current Cloudflare [root scripts](https://github.com/cloudflare/workers-sdk/blob/main/package.json) and [task graph](https://github.com/cloudflare/workers-sdk/blob/main/turbo.json). Installed support policy declares pnpm 8+ stable; actual pnpm-12 lockfile discovery and execution passed. Cloudflare uses Turbo over pnpm; its broad credential passthrough and cache/build prerequisites were not copied. Documented concurrency, strict env filtering, package/dependency filters and summaries were verified locally.

**Observed compatibility correction:** Turbo initially selected global pnpm 11.22.0 from PATH while Corepack had selected the repository’s 12.5.1 for the parent command. The mismatch failed before tests. The narrow launcher prepends an executable repository-local `pnpm` shim calling `corepack pnpm`, propagates exits/signals, and requires no global installation mutation. `pnpm tasks` exposes the same launcher for filtered CLI operations. Tooling typecheck and Biome include the launcher/config.

**Proof:** Darwin arm64, Node 24.19.0, pnpm 12.5.1; existing local workloads were retained.

| Command/proof | Result | Evidence |
| --- | --- | --- |
| `corepack pnpm check --summarize` | Passed | 21 executed tasks, 117 test files / 980 tests, all existing validation-tail checks; 63.668 s, zero cached tasks |
| Root `typecheck --summarize` | Passed | All nine package checks plus tooling, 10 tasks; 20.976 s |
| Root `build --summarize` | Passed | Dashboard and starter, two tasks; 5.269 s |
| Root `test --dry=json` | Passed | All seven package test commands plus starter/root tests, nine executable tasks; those exact commands executed successfully in the full gate |
| Filtered Contracts test | Passed | One task, seven files / 46 tests; 0.760 s |
| Platform dependency-inclusive typecheck filter | Passed discovery | Exactly Platform, Config, Contracts and DB selected |
| Isolated real Turbo failure fixture | Passed | Package exits 23, Turbo returns non-zero and dependent root check never writes its marker |
| Discovery/policy audit | Passed | Every existing workspace test/typecheck script matches the resolved graph; no native/egress/cloud/browser/LLM acceptance dependency; all caches disabled |

Actual summary intervals show peak outer task concurrency **two**, with overlapping jobs rather than serialization. Test totals/assertions remain unchanged by this task. The old Task-200 timings are historical samples under different loads, not a matched performance baseline. This single ordinary pass is not final reliability/native-overlap acceptance.

The initial sandboxed full run could not access Docker and failed Auth integration preflight; the authorized Docker/localhost run above passed. The initial global-pnpm failure was corrected as described; neither failed attempt is counted as a pass. Biome’s initial focused command found its new files outside the existing explicit inclusion list; the list now includes the launcher and Turbo configuration.

Raw local logs: `/tmp/vibeeasy-task202-{check,typecheck,build,filter,failure}.log`. Successful full-run summary: `.turbo/runs/3KCVNZzoAdJtTYlT8VUERzV1IxD.json`; all summaries are ignored diagnostics.

**Docs impact:** updated `docs/local-development.md` and `docs/testing.md` for pnpm/Turbo ownership, graph order, the Corepack launcher, outer budget, filtering/summaries and disabled caching.

**Not executed:** CI (still manual-only), native Docker, egress or real-provider/cloud acceptance. These remain explicit and outside this task. Task 200, parent 194/201 and cutover 193 remain open/blocked; Task 203 is next. No Vitest lane redesign or native-reliability claim was made.
