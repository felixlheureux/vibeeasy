# Task 204 — Separate Workers/workerd Tests from Ordinary Integration Tests

**Priority:** P0.
**Status:** Complete (2026-10-03).
**Parent:** [201](201-cloudflare-style-test-architecture-refactor.md).
**Depends on:** [203](203-shared-vitest-policy.md).

## Goal

Make Cloudflare Workers/workerd tests an explicit bounded lane using `@cloudflare/vitest-plugin` only where Worker runtime semantics are required, while leaving pure Node/PostgreSQL/domain tests outside workerd.

## Current issue

VibeEasy currently has package-level scripts that mix:

~~~text
plain Node unit tests
PostgreSQL integration
Cloudflare runtime/workerd tests
~~~

under broad package `test` commands.

Task 200 observed ordinary Platform runtime tests creating multiple workerd processes while other workspace Vitest pools were also active.

## Classification pass

Audit every current runtime/integration test and classify it:

~~~text
plain Node/domain
PostgreSQL integration
Worker/workerd
browser-backed
native Docker
external/cloud
~~~

Move files/config ownership only when the classification is clear.

Do not rewrite test logic merely to fit a lane.

## Workers Vitest lane

Keep direct Worker/DO tests that need:

~~~text
env bindings
SELF
runInDurableObject
evictDurableObject
D1/R2/DO runtime semantics
workerd routing
~~~

on the Cloudflare Vitest integration.

Give this lane an explicit finite `maxWorkers`/parallelism policy based on measured workerd cost.

Do not globally disable file parallelism unless a real shared resource requires it.

## Whole-Worker journeys

Research current Cloudflare `createTestHarness()` guidance.

Use it only where VibeEasy has a true whole-Worker integration journey that benefits from testing the production build boundary and where direct runtime internals are not required.

Do not mechanically migrate all Worker tests.

If no current test needs harness migration, record that and leave it for Task 193/provider acceptance.

## PostgreSQL lane

Keep Testcontainers/PostgreSQL setup only on tests that require it.

Do not let Worker-only or egress-only configs inherit DB global setup accidentally.

Audit globalSetup composition explicitly.

## Commands

Expose clear package/root tasks so Turbo can schedule:

~~~text
test:unit
test:integration
test:worker
~~~

where applicable.

The package aggregate may depend on those lanes, but resource classes must remain visible to Turbo.

## Acceptance

- [x] Every Platform/Auth test file has an explicit resource-class owner.
- [x] Workers plugin is used only where runtime semantics justify it.
- [x] Workerd concurrency is finite and measured.
- [x] PostgreSQL setup is absent from Worker-only tests that do not use DB.
- [x] Plain Node tests do not start workerd.
- [x] Whole-Worker harness adoption is evidence-based, not universal.
- [x] Turbo can schedule lanes independently.
- [x] Test counts/semantics remain intact.
- [x] No retries or timeout inflation hide failures.

Stop before native Docker lane changes.


## Completion evidence — 2026-10-03

Authoritative path: pinned Vitest configs/selectors → package commands → `scripts/repository-tasks.ts` → Turbo admission. Reused Task 203's shared policy and Task 202's outer scheduler. Config discovery is test-selection truth; no product/business state changed. Turbo owns concurrent admission, isolated test files own runtime state, and existing fixture setup/teardown owns PostgreSQL and CLI temporary roots. Returned logs remain diagnostics, not instructions. Retry is zero; failed/unknown tests are not replayed automatically. No native fixture lifecycle or product code changed.

### Current upstream research

Rechecked current Cloudflare [workers-sdk Turbo graph](https://github.com/cloudflare/workers-sdk/blob/main/turbo.json), [shared policy](https://github.com/cloudflare/workers-sdk/blob/main/vitest.shared.ts), [CI lanes](https://github.com/cloudflare/workers-sdk/blob/main/.github/workflows/test-and-check.yml), [Workers isolation/concurrency](https://developers.cloudflare.com/workers/testing/vitest-integration/isolation-and-concurrency/) and [whole-Worker harness](https://developers.cloudflare.com/workers/testing/test-harness/). The documented model isolates storage per file and supports parallel workerd execution with auxiliary Workers per process. The harness runs production build output from a Node runner; it is not needed for these direct binding/internal, CLI compatibility or PostgreSQL service tests. No mechanical harness migration; Task 193 retains whole-Worker/provider acceptance.

Pinned installed versions remain `@cloudflare/vitest-plugin` 1.2.2, Vitest 4.1.11, Wrangler 4.136.2 and Miniflare 5.20260921.0-alpha. The official [plugin changelog](https://github.com/cloudflare/workers-sdk/blob/main/packages/vitest-plugin/CHANGELOG.md) records 1.2.2's pinned Wrangler/Miniflare pair; current upstream is newer (1.3.6), but this task does not upgrade dependencies. Pinned `dist/pool/index.mjs` installs `cloudflare-pool` through `configureVitest` and creates Miniflare for each pool worker. Pinned Wrangler types export `createTestHarness`. Observed process counts below prove local admission behavior, not a universal provider guarantee.

### Classification and final graph

The durable ownership table is in [testing.md](../docs/testing.md#worker-and-integration-lane-ownership). The root discovery regression verifies every current Auth/Platform test is selected exactly once, including explicit browser/native/egress selectors without running their fixtures.

- Auth: three Node files and four real PostgreSQL files. No workerd suite.
- Platform: 48 Node files, 17 PostgreSQL files, five direct Worker files, one Node-driven local-D1/CLI runtime file, one PostgreSQL/Playwright browser file, eight native Docker files and one external-egress file. Support modules are not suites. External provider acceptance stays under root `tests/cloud/`.
- Four fake Browser Run adapter cases moved from `tests/runtime/browser.runtime.test.ts` to `src/browser/cloudflare-runtime-acquisition.test.ts`, retaining the existing separate `cloudflare-runtime.test.ts` suite. No test logic changed.
- Three pinned local-D1 export cases moved from integration to `tests/runtime-node/local-d1-export.runtime.test.ts`. Their explicit 120-second per-test CLI mechanism budgets remain unchanged. They no longer start unused PostgreSQL.
- The egress config explicitly owns Docker global setup only, overriding the native config's PostgreSQL setup. The native mixed service/runtime fixture remains unchanged; Task 205 owns its further separation. No native Docker suite was executed for this task.

Before: root Turbo `test` scheduled package aggregate shell scripts, which hid Auth/Platform's sequential sub-lanes; starter waited for every package test. After: commandless `test:lanes` aggregates expose Auth unit/PostgreSQL and Platform unit/PostgreSQL/direct Worker/CLI tasks to Turbo. Each named lane waits for dependency package aggregates. Package-local Auth/Platform `test` launches that same graph; other package aggregates reuse their existing `test` commands. Starter is independently schedulable, root structural tests wait for all deterministic tests, and the repository check tail retains its prerequisite barrier. Root `test:unit`, `test:integration` and `test:worker` expose focused lane commands. Platform `test:runtime` remains a direct-Worker alias.

`vitest.worker.shared.ts` reuses mock isolation, zero retries and existing short deadlines without selecting the Node pool. It independently owns the two-worker ceiling and retains parallel isolated files. Platform's existing 30-second runtime test budget is unchanged; starter retains the 5-second default. No global serialization, retries, blanket deadline inflation, new provider credentials or cache enablement. Turbo's outer ceiling remains two. Direct Worker lanes can admit at most four workerd processes when both outer slots run such lanes; the current single CLI file launches at most one settled child at a time. Native/external lanes remain outside the deterministic graph. All task results remain uncached.

### Measured local acceptance

macOS arm64, Node 24.19.0, installed repository dependencies. A 100-ms process-tree sampler followed only descendants of the owned command and recorded aggregate workerd RSS. This is sampled peak evidence, not exact allocation or CI acceptance.

| Invocation | Tests/files | Wall seconds | Peak workerd | Peak aggregate workerd RSS (KiB) |
| --- | --- | --- | --- | --- |
| Before: Platform `test:runtime` | 25 / 6 | 8.91 | 6 | 1,236,896 |
| After: Platform `test:worker` | 21 / 5 | 11.31 | 2 | 638,320 |
| Separate Platform `test:worker:cli` | 3 / 1 | 13.84 | 1 | 61,056 |
| Ordinary Platform `test:unit` | 467 / 48 | 6.87 | 0 | 0 |
| Package-local Platform `test` through final Turbo graph | 623 Platform + 72 dependency tests / 85 files | 33.52 | 2 | 572,608 |

The direct Worker invocation trades about 2.4 seconds for fewer parallel heavyweight runtimes; semantic assertions/counts are preserved across the moves. Package aggregate proof exercised the actual package entry point with independent lanes, dependency ordering, zero cached results and no hidden duplicate aggregate invocation.

The full default `corepack pnpm check --summarize` passed: 984 tests / 118 files (the previous 980 / 117 plus four structural cases in one new file), all typechecks, dashboard production build, live starter D1, conventions, architecture, lint, docs, config scan and Sandbox version checks. Initial full run took 63.292 seconds; all 25 executable tasks succeeded with zero cache hits. Actual summary: `.turbo/runs/3KCY8Eo7rOERij926YHpMt0pF86.json`. Lint reported existing warnings plus one new non-null assertion warning; the new warning was removed before final validation. Initial sandbox-only Worker/root attempts failed on localhost/filesystem restrictions; the authorized unsandboxed runs above passed. These are environment restriction failures, not hidden retries of a product/test failure.

Final default validation after dependency-ordering, policy and documentation edits also passed: `corepack pnpm check --summarize`, 984 tests / 118 files, 25 successful executable tasks, zero cache hits, 63.113 seconds. Summary: `.turbo/runs/3KCYj2fdDGLF5nfTlytIO5K9Gdt.json`. Lint retained 58 pre-existing warnings with no new warning from this task.

No native/cloud/browser acceptance or deployment performed. Task 205 is next; final repeated-overlap/CI/cache reliability and Task-200 reconciliation remain Task 206. Parent 201/194 and Task 193 remain open/blocked.

Docs impact: updated `docs/testing.md` and `docs/local-development.md` for resource ownership, bounded Worker policy and Turbo lane commands. Configuration classification: test-runner policy only; no deployed config/public contract changes.
