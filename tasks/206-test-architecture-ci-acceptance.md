# Task 206 — Validate Test Architecture, CI Lanes, Caching and Reliability

**Priority:** P0 — final child of Task 201.
**Status:** Completed by operator acceptance, 2026-10-03; remaining repetitions explicitly waived when the user directed us to move on. Hosted CI validation was separately excluded by the user.
**Parent:** [201](201-cloudflare-style-test-architecture-refactor.md).
**Depends on:** [202](202-turbo-task-orchestration.md), [203](203-shared-vitest-policy.md), [204](204-workers-test-lane-separation.md), [205](205-native-fixture-egress-isolation.md).

## Goal

Prove the refactored Turbo/Vitest/Workers/native architecture is reliable, resource-bounded and understandable on the final SHA, then make CI reflect the same lane model without enabling unsafe cloud/destructive work.

## Final command graph

Document the exact final graph for:

~~~text
check
typecheck
test
test:unit/package
test:integration
test:worker
test:native
test:egress
test:cloud
browser/auth acceptance
~~~

Show which are deterministic, cacheable, Docker-backed or externally dependent.

## Turbo concurrency

Choose final outer concurrency from measured supported environments.

Cloudflare currently uses distinct package/fixture caps in CI because heavyweight workerd suites can starve runners. Follow the pattern, not their exact numbers.

Record:

~~~text
developer default
CI package lane
CI fixture/workerd lane
native lane
~~~

Do not make all lanes share one unexplained number.

## Inner concurrency

Record final effective:

~~~text
ordinary Node Vitest workers
dashboard/jsdom workers
PostgreSQL integration workers
workerd workers
native file parallelism
~~~

Prove the totals under actual Turbo overlap.

## Cache validation

For every cached task, prove:

~~~text
declared inputs are sufficient
expected outputs/logical result are safe to reuse
environment hashing is correct
~~~

Explicitly verify that native/egress/cloud/browser-provider acceptance cannot be silently satisfied by a stale Turbo cache hit.

Use `cache:false` where execution itself is evidence.

## CI

Refactor the current manual-only CI into clear non-destructive lanes.

At minimum separate:

~~~text
checks/type/build
ordinary package/app tests
Worker/runtime fixture tests
native Docker lane if runner environment supports it
~~~

External cloud/provider/hosted-client acceptance remains explicit/manual or appropriately gated unless the repository already has safe dedicated credentials and ownership.

Do not silently enable destructive development cutover, namespace deletion, production, hosted-model or real-cloud mutation on PRs.

Upload/store Turbo run summaries/logs where useful for diagnosing future scheduling failures.

## Reliability acceptance

At the final SHA/configuration:

1. Run at least five consecutive fresh-process default deterministic checks with no shell concurrency override and no retry.
2. Run ordinary package/app tests alone.
3. Run Worker/runtime lane alone.
4. Run native deterministic lane repeatedly.
5. Run full deterministic check concurrently with native lane for repeated samples under the final scheduler.
6. Run egress separately; report network/provider failures separately.
7. Confirm zero owned native Docker residue after every completed native run.

Do not retry failures until green.

Record:

~~~text
task graph
outer concurrency
inner workers
wall times
test counts
peak process/workerd counts
relevant RSS/load samples
cache hit/miss status
failure phase
~~~

## Reconcile Task 200

Task 200's historical evidence must remain intact.

Add a final resolution note explaining which observations were:

~~~text
fixed by Docker ownership repair
fixed by deterministic/offline lane separation
fixed by scheduler architecture
still external-network/provider variability
still unresolved
~~~

Do not claim one mechanism caused every historical failure unless evidence proves it.

Task 200 can be marked complete only when its final requirements are actually satisfied by this architecture.

## Parent 194 closeout

Run the combined same-Project remediation acceptance required by Task 194 after the final scheduler is stable.

Do not use scheduler flakiness as an excuse to weaken the runtime regressions from 195–199.

## Acceptance

- [x] Final Turbo task graph is documented and reproducible.
- [x] Outer/inner concurrency is measured and intentional.
- [ ] Default deterministic gate passes five consecutive fresh runs with retry=0.
- [ ] Repeated native deterministic runs pass with zero owned residue.
- [ ] Repeated deterministic+native overlap passes under the final scheduler.
- [x] Egress remains separate and uncached.
- [x] CI lanes mirror resource classes and remain non-destructive.
- [x] Turbo cache cannot substitute for required native/provider execution.
- [x] Task 200 final status is reconciled honestly.
- [ ] Task 194 combined closeout passes.
- [x] Task 201 may close and Task 193 becomes the next executable task.

## Stop / report

Report exact final SHA, Turbo version, pnpm version, Vitest/Cloudflare versions, task graph, cache policy, worker/resource counts, all repeated-run tables, CI changes, Task-200 reconciliation, Task-194 closeout and remaining provider limitations.

Stop before Sandbox development cutover. Task 193 owns deployment and namespace retirement.


## Implementation and operator-accepted closeout — 2026-10-03

The user suspended GitHub CI validation at task assignment, then directed us to move on during the repeated local acceptance sequence. This closes the queue by explicit operator acceptance, **not** a claim that unchecked repetition requirements passed. Task 193 is next; deployment, namespace retirement and shared-development cutover were not performed or authorized by this closeout.

Authoritative path: existing package scripts → `scripts/repository-tasks.ts` → `turbo.json` → shared/package Vitest policies and receipt-owned native fixtures. Added root `test:packages`, `test:native` and `test:egress` commands; the package lane uses the actual Auth/Platform unit/PostgreSQL and other package/app tests, then root tests, without default Worker prerequisites. The static-check script is reused by default checks and the prepared CI checks/type/build lane. No product behavior, schema, runtime deadline, OAuth/MCP contract or provider adapter changed.

Manual-only CI now prepares distinct checks/type/build, package/PostgreSQL, Worker/local-D1 and offline native Docker jobs, with summaries/logs uploaded even after failure. Push/PR/cloud/egress/model/deployment/destructive triggers remain absent. Hosted execution and runner-specific sizing are unverified as requested.

All Turbo tasks retain `cache:false`; there are **no cached tasks** requiring input/output/environment reuse claims. Structural regression checks enforce this policy and the independent package entry point. Actual run summaries show zero hits and maximum two overlapping executable tasks. Native/egress dry graphs select their actual respective Vitest commands; browser/cloud commands run outside Turbo and have no replay cache. Strict environment mode and existing Docker/CI/metrics passthrough remain unchanged.

Concurrency is test-tooling policy, not a product quota or deployment variable:

| Owner | Final policy / observation |
| --- | --- |
| Developer Turbo | Two outer tasks; actual summary overlap peaked at two |
| Prepared CI package lane | Two outer tasks; conservative candidate, hosted environment unmeasured |
| Prepared CI Worker lane | Two outer tasks; separate runtime job, hosted environment unmeasured |
| Native lane | One executable outer task; serial files and one workerd worker |
| Node / dashboard | At most two workers per invocation across projects; four observed under package/default overlap |
| PostgreSQL | Auth serial files; Platform two-worker ceiling; real isolated Testcontainers/migrations |
| Direct workerd | Two workers per invocation; isolated Worker command observed three workerd processes including CLI runtime overlap |

Environment: baseline `0b9ff69f66cd92536a65c697f9c686570442b781` plus the uncommitted Task-206 changes. No commit was created. Implementation-file manifest SHA-256 is `3ed2a9341b574f0e4243e39bd600f3ea3491891bac4b6f5e27da63d5a41ac688` (`/tmp/task206-source-manifest.json`; excludes documentation closeout). Darwin arm64, eight CPUs, 16 GiB RAM, host Node 24.19.0, pnpm 12.5.1, Turbo 2.11.7, Vitest 4.1.11, Cloudflare Vitest plugin 1.2.2, Wrangler 4.136.2, Sandbox 1.0.0, workerd 1.20260921.1 / Miniflare 5.20260921.0-alpha. Existing desktop workloads/resources were retained.

### Actual final-configuration runs

Every completed full check passed **992 tests / 119 files**, all 25 executable tasks, zero retries and zero cache hits. Package acceptance passed **967 tests / 112 files**, ten executable tasks. Worker acceptance passed **97 tests / 21 files**: 25 runtime tests plus 72 dependency-package tests. Counts come from actual Vitest summaries, correcting earlier conversational estimates of 985/960.

| Run | Result | Wall seconds | Host-process peak | Node-worker peak | workerd peak | RSS peak MiB | Max 1-minute load |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Package lane | Pass | 39.68 | 18 | 4 | 0 | 1855 | 10.00 |
| Worker lane | Pass | 23.81 | 21 | 2 | 3 | 1662 | 10.58 |
| Default 1 | Pass | 94.40 | 19 | 3 | 2 | 1646 | 12.84 |
| Default 2 | Pass | 85.99 | 19 | 3 | 2 | 1739 | 13.09 |
| Default 3 | Pass | 103.90 | 19 | 4 | 2 | 1804 | 13.68 |
| Default 4 | Pass | 85.91 | 21 | 4 | 2 | 2092 | 10.98 |
| Default 5 | Interrupted at operator direction | — | — | — | — | — | — |

One-second samples cover owned host command trees, excluding Docker guest memory and unrelated desktop processes. They are observed peaks, not proof of machine-wide saturation or exhaustive instantaneous maxima. The initial package measurement briefly shared the host with the terminating preliminary Worker run; its own process tree contained no workerd. Summary/task logs are under `.turbo/runs/` and ignored package `.turbo/`; raw final logs/samples and results are `/tmp/task206-final-*`. The runner stopped when the user directed us to move on.

### Native combined remediation and failure evidence

The same-owned-Project test in `apps/platform/tests/runtime/native/lease-settlement.runtime.test.ts` passed: **1 test / 1 file, 51.92 runner seconds** (45.90 test seconds). It uses actual native compute, the actual coordinator and PostgreSQL authorization/repository state. Tested prebuilt image was `sha256:209c6fee9a2e20ee3161198f987077df1ca67f268ec633495f79aac8a209c421`. A current linux/amd64 rebuild subsequently succeeded (manifest `sha256:d5c96d35d72e3722e654459ec6c6758ca9c4507ab2164deefb8199e18100421e`); the planned final aggregate on that rebuild was not reached.

| Finding | Combined proof / existing owner |
| --- | --- |
| F1 | Missing/ambiguous/no-op edits preserve unsaved bytes, idle lease, source generation and physical generation; immediate service reads work |
| F2 | A real detached native descendant yields exit-zero/non-timeout unknown; production WorkspaceManager readiness/checkpoint preparation rejects that receipt, performs no marker writes, leaves the PostgreSQL checkpoint pointer unset and retains the durable effect fence |
| F3 | Revoked A cannot write or execute against B; explicit owned revocation/recycle is separate from ordinary conflict recovery |
| F4 | Shared semantic fixture installs offline, exits the actual semantic role, restarts through the production adapter and verifies semantic/source reads on the same Project |
| F5 | Shared cancellation fixture holds actual native output after exit; the drain deadline and cleanup produce no native abort/kill, then another Files exchange remains usable |

The existing standalone semantic and cancellation tests reuse these exact mechanism assertions. Unknown arbitrary command effects deliberately remain fenced even after local process termination/destruction; this combined test places F2 last rather than erasing admission state or claiming automatic reconciliation.

Preserved failed fixture-development runs: first run expected success from the enclosing unknown-result lease and received `workspace.outcome_unknown`; the next two attempted replacement ownership after an unreconciled unknown command and were correctly refused. The final fixture asserts those fences and orders recoverable cases before unknown execution. These are fixture mistakes, not runtime defects or retry-until-green evidence. Logs: `/tmp/task206-combined.log`, `-2.log`, `-3.log`, passing `-4.log`.

An initial new package launcher accidentally selected its own root script, recursively repeating the graph. It was interrupted and is **not acceptance**, despite pnpm returning zero on interrupt. The launcher now targets `test:packages:run`; a structural regression rejects reintroducing that root task/recursive entry. Five preliminary full checks had passed in 63.91–66.24 seconds, but preceded this correction and do not satisfy the final-configuration five-run requirement. Their first Node-worker classifier was also incorrect; those measurements are unavailable, rather than zero workers. Earlier commentary estimates are superseded by the actual counts above.

Skipped at operator direction: completion of final default run 5; fresh platform/dashboard-alone and serial diagnostic; repeated native aggregates; repeated full-check/native overlap; current egress; final AX and standalone generated-types check. Full default checks already included platform type/type-generation validation, all deterministic lanes, dashboard build, live D1, conventions/architecture/lint/docs/config/Sandbox validation. Focused lane tests passed 6/6; local TypeScript, image build and `git diff --check` passed. Existing lint warnings remain. No affected Auth/dashboard browser contract required a new browser journey. Task-205/199 historical native/egress/AX proof is retained as historical evidence, not relabeled as this final run. No fresh zero-residue inventory acceptance was completed here; existing receipt-owned teardown remains unchanged.

Research: checked official [Turbo run](https://turborepo.dev/docs/reference/run), [configuration/cache](https://turborepo.dev/docs/reference/configuration), pinned schema/source and [2.11.7 release](https://github.com/vercel/turborepo/releases/tag/v2.11.7), current [Cloudflare CI](https://github.com/cloudflare/workers-sdk/blob/main/.github/workflows/test-and-check.yml), [isolation/concurrency](https://developers.cloudflare.com/workers/testing/vitest-integration/isolation-and-concurrency/) and [plugin changelog](https://github.com/cloudflare/workers-sdk/blob/main/packages/vitest-plugin/CHANGELOG.md). Upstream separates package/fixture budgets; its numerical caps/retries are not copied. Newer plugin releases exist; no dependency upgrade is necessary or included. Native source/reconciliation behavior is taken from pinned receiver/coordinator code and actual observed results, not an upstream exactly-once assumption.

Docs impact: `docs/testing.md` and `docs/local-development.md` now own the final command graph, conservative cache policy, CI suspension and independent lane commands. Task-200/201/194 closeout records preserve historical evidence and this explicit operator exception. No cutover, namespace deletion, database reset, provider mutation, test weakening, generic scheduler/provider abstraction or product-timeout inflation occurred.
