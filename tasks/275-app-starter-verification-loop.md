# Task 275 — App Starter Standalone Verification Loop

**Status:** Complete — standalone App verification and full repository gate passed; ready for Task 276.

**Priority:** P0

**Parent:** [272 — App Starter Foundation Plan](272-app-starter-foundation-plan.md)

**Depends on:** Tasks 273–274 complete.

**Successor:** [276 — App Starter README and Lightweight Agent Guidance](276-app-starter-guidance.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome:
    a generated App source tree has one obvious self-contained verification command

[x] starter-local tests/tooling only
[x] existing repository acceptance updated to the new authoring source where appropriate
[x] <=3 milestones
[x] no catalog promotion
[x] no product feature expansion
[x] one reviewable PR-sized diff
~~~

---

# Engineering-quality gate

## A. Current proof paths

At authoring, starter proof is split between platform-repository infrastructure:

~~~text
vitest.starter.config.ts
tests/starter.runtime.test.ts
tests/starter-live-d1.ts
root test:starter
root test:starter:live-d1
~~~

These prove VibeEasy's template runtime, but generated App Projects also need one discoverable local completion command.

## B. Target generated-project contract

Inside templates/app provide:

~~~text
pnpm typecheck
pnpm test
pnpm build
pnpm check
pnpm db:generate
~~~

pnpm check should run the smallest useful deterministic App gate:

~~~text
typecheck
tests
build
~~~

Add formatting/linting only if a small Biome configuration is actually installed and owned by the App starter.

Prefer one obvious command over many overlapping aliases.

## C. Testing stack

Use current supported compatible versions of:

~~~text
Vitest
@cloudflare/vitest-plugin for Worker/D1 integration
Testing Library for focused React interaction
a current DOM test environment for client tests
MSW only if needed for focused client failure behavior
~~~

Cloudflare currently recommends @cloudflare/vitest-plugin for Workers and bindings. Re-check:

https://developers.cloudflare.com/workers/testing/vitest-integration/

Do not create a separate Miniflare harness when the plugin owns Worker/D1 runtime.

## D. Worker/D1 integration proof

Prove through the actual Worker and D1 binding:

~~~text
/health → 200
migrations apply
initial notes read succeeds
valid create-note request persists through Hono + Drizzle
subsequent read returns persisted note
invalid request is rejected
invalid request performs no DB write
~~~

Do not mock D1 for this proof.

## E. Client interaction proof

Prove at least:

~~~text
initial empty state
invalid form submission sends no request
valid submission has pending/disabled semantics
successful mutation produces visible authoritative note
safe server failure produces inline recovery/error state
~~~

A client fixture may mock HTTP for focused UI semantics, but must never be reported as backend/D1 proof.

## F. D1 restart/migration coherence

Preserve the valuable current starter-live-d1 invariant:

~~~text
persist local development D1 row
→ stop application
→ add/apply later migration
→ restart application
→ previous row and new schema are both visible through fresh env.DB
~~~

Move/rename/update this proof to templates/app. Do not lose it during starter restructuring.

Do not change VibeEasy checkpoint semantics.

## G. Clean generated-project behavior

The App package itself must declare every dependency/tool needed for:

~~~text
fresh install from committed lockfile
typecheck
test
build
check
~~~

Do not rely on undeclared root-monorepo packages in the generated-project contract.

Root repository tests may reuse workspace installation for efficiency, but the App package manifest/lockfile must still be complete.

## H. Biome policy

If Biome is added:

~~~text
use a current compatible version
commit a small config
focus on ordinary TS/React correctness
avoid platform-specific custom architecture checks
~~~

Do not copy the VibeEasy platform's entire lint/check framework.

## I. Test philosophy

Test starter-owned behavior, not third-party implementation details.

Do not add:

~~~text
snapshots of shadcn source
Tailwind class-by-class assertions
generated route-tree snapshots
coverage quotas
deployed SaaS/provider requirements
Playwright inside every generated App solely for this task
~~~

Task 277 later proves a fresh generated Project through VibeEasy itself.

# Prohibited shortcuts

Do not:

~~~text
make generated pnpm check call VibeEasy monorepo scripts
mock D1 integration
use arbitrary sleeps for readiness
increase existing timeouts as first remediation
install a second browser framework
add coverage tooling
test CSS implementation details
promote the App catalog
~~~

# Goal

Give the App starter a fast, deterministic, self-contained verification loop arbitrary coding agents can discover and run before claiming completion.

# Required context

Read:

~~~text
docs/testing.md
docs/external-dependency-research.md
tasks/272-app-starter-foundation-plan.md
tasks/273-app-starter-visual-ui-foundation.md
tasks/274-app-starter-full-stack-reference-flow.md
templates/app/**
vitest.starter.config.ts
tests/starter.runtime.test.ts
tests/starter-live-d1.ts
current root task wiring
~~~

# Implementation playbook

## Milestone 1 — starter-local test configuration

Add current Worker/D1 and client test configuration plus the minimal package scripts.

## Milestone 2 — focused integration and UI tests

Implement the exact runtime/reference-flow tests above and preserve local D1 restart/migration coherence.

## Milestone 3 — root repository integration

Update VibeEasy root starter checks so active App authoring source is verified while historical immutable starter artifacts continue to be covered by registry/bootstrap tests.

Do not make deterministic root checks require deployed Cloudflare.

# Verification ladder

From templates/app:

~~~bash
corepack pnpm install --frozen-lockfile
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
corepack pnpm check
~~~

Then run current affected root starter/runtime checks and the full repository gate:

~~~bash
corepack pnpm check
~~~

# Acceptance criteria

- [x] generated App source declares its own deterministic pnpm check;
- [x] Worker/D1 integration uses current Cloudflare Vitest integration;
- [x] client tests prove form semantics without pretending to prove backend integration;
- [x] invalid input produces no DB write;
- [x] actual Hono + D1 create/read path passes;
- [x] persisted local D1 survives restart plus later migration as before;
- [x] clean install/typecheck/test/build succeeds from the App package;
- [x] root VibeEasy checks verify the active App authoring source where appropriate;
- [x] no Playwright/coverage/third-party snapshot bloat is added to each App;
- [x] full deterministic repository gate passes.

# Stop condition

Stop when pnpm check is the obvious trustworthy completion command inside a generated App Project.

# Non-goals

~~~text
No catalog cutover
No deployed Project creation
No product feature expansion
No authentication
No coverage quota
No browser E2E framework in every App
~~~

# Completion report

Append:

~~~text
Implemented:
Test stack versions:
Worker/D1 proof:
Client proof:
D1 restart/migration proof:
Generated-app commands:
Root integration:
Deterministic gate:
Deviations:
Follow-ups intentionally not done:
- Task 276 guidance
- Task 277 catalog promotion
~~~


## Execution evidence — 2026-10-06

Implemented:
- `templates/app` owns `test` and `check`; `check` runs typecheck → tests → production Vite build. Its inner calls use Corepack to honor the declared pnpm 12.5.1 even when the host has another global pnpm. Existing `dev`, `build`, `typecheck` and `db:generate` retain their responsibilities.
- One App-local Vitest config separates actual Worker/D1 and jsdom client projects, with two workers, no test retries and mock restoration. Test source and config are included in App typechecking. Test-only Worker declarations derive bindings from the server's existing AppEnv and exports from its actual main module.
- Existing App runtime/transport proof moved from root tooling into the generated source tree. Root starter tests call the same App package suite and retain the historical starter runtime test. The redundant root App runtime config/task was removed; the focused root Worker selector delegates to the App config. Root Biome continues to check authoring source/tests; no App-local Biome dependency, coverage, MSW or browser framework was added.

Test stack versions:
- Vitest 4.1.11, `@cloudflare/vitest-plugin` 1.3.6, jsdom 30.1.2.
- Testing Library React 16.3.3, DOM 10.4.2, user-event 14.6.7 and jest-dom 7.0.1.
- Existing App Vite 6.4.3, Wrangler 4.136.0 and Workers types 5.20260921.1 retained. Both standalone and workspace lockfiles declare the test dependencies.

Research:
- Checked current official [Cloudflare Vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/), [configuration/migration APIs](https://developers.cloudflare.com/workers/testing/vitest-integration/configuration/), [test APIs](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/), [plugin changelog](https://github.com/cloudflare/workers-sdk/blob/main/packages/vitest-plugin/CHANGELOG.md), [D1 CLI migrations](https://developers.cloudflare.com/d1/wrangler-commands/), [Vitest 4 projects](https://v4.vitest.dev/guide/projects), [DOM environments](https://v4.vitest.dev/guide/environment) and [Testing Library setup](https://testing-library.com/docs/react-testing-library/setup/), registry peer ranges and installed authoritative types.
- Current plugin peer support is Vitest ^4.1.0; latest Vitest 5 is outside that support. The final plugin pin matches the repository's current supported 1.3.6 runtime rather than introducing another Workers runtime/type generation. `readD1Migrations` is imported from the package root as supported by pinned exports; some documentation prose still mentions the old `/config` subpath. Actual local workerd tests verify the chosen mechanism.

Worker/D1 proof:
- 4/4 actual workerd/Hono/Drizzle/local-D1 tests passed: committed migrations, health 200, empty read, normalized parameterized create/persist/read, newest-first bounded list, invalid/malformed/oversized/non-JSON rejection with zero DB rows, and safe real D1 failure responses. D1 is never mocked.

Client proof:
- 3/3 focused Testing Library interaction tests passed: empty state, invalid/whitespace input with no write request, pending/disabled input and submit controls, duplicate submit rejection, successful Query invalidation/refetch rendering the authoritative read instead of the mutation acknowledgement, and safe inline failure with retained input and explicit inspection before another write.
- 9/9 transport tests passed: JSON framing, signal forwarding, schema/malformed-response rejection, streamed byte bounds/cancellation, code-only safe error mapping and uncertain mutation without retries. HTTP fixtures prove client semantics, not backend persistence.

D1 restart/migration proof:
- Root `test:starter:live-d1` now runs `tests/app-live-d1.ts` against a disposable App checkout. A row is seeded through the real Notes Hono/Drizzle API; Vite stops; a later migration is applied; a fresh Vite process sees the retained row and new schema through env.DB. Source and D1 occupy sibling fixture directories, avoiding watched SQLite files. The existing readiness/migration/stop budgets remain unchanged; request reads have a bounded failure deadline and diagnostic tails remain bounded.
- Passed directly and again in the final full repository gate. Owned source, D1 and processes were removed. Immutable starter/catalog artifacts and VibeEasy checkpoint semantics remain unchanged.

Generated-app commands:
- A fresh standalone copy outside the monorepo passed frozen install, `typecheck`, `test` (16/16), `build`, then `check` (16/16 plus typecheck/build) with final pins. Logs: `/tmp/task275-final-standalone-{install,typecheck,test,build,check}.log`.
- The first standalone check found an older global pnpm inside its script despite the outer Corepack invocation; explicit Corepack inner calls corrected it without changing package-manager policy. Initial evidence: `/tmp/task275-standalone-check.log`.

Root integration and deterministic gate:
- Final `corepack pnpm check` passed all 27 tasks and 1,675 tests, including 420 Platform PostgreSQL integration tests, 303 root tests, the App/retained starter suites, real App D1 restart, tooling typechecks, dashboard build, architecture, Biome, docs, configuration scan and Sandbox parity. Retry zero and existing assertions/deadlines/scheduling remain unchanged. Log: `/tmp/task275-check-final.log` (2m33.992s).
- The first full gate failed Platform typechecking because newly selected Workers types gave pnpm's Drizzle optional peer two incompatible class identities across Platform and packages/db (16/24 admitted tasks succeeded). Aligning the App with existing plugin/types pins and regenerating additions from the unchanged baseline lockfile removed the duplicate identity. An incremental lock refresh initially retained that stale peer selection; the final focused Platform typecheck passed before the full rerun. Evidence: `/tmp/task275-check-first.log`, `/tmp/task275-platform-typecheck.log`, `/tmp/task275-platform-typecheck-final.log`. This was a task-owned dependency regression, not a timeout or provider failure.
- A sandboxed package-tool invocation tried automatic dependency installation after a lock update and could not resolve the registry. Its owned waiting processes were stopped and an explicit registry-enabled frozen install completed. No test or runtime workaround was added.

Docs impact: updated `docs/app-standard.md`, `docs/testing.md` and `docs/local-development.md` for App-owned completion commands, test boundaries and App restart-proof ownership. Queue completion is recorded here and in `tasks/README.md`.

Deviations: no App-local Biome, MSW, coverage or browser E2E dependency was necessary. Provider tests: actual local workerd/D1 executed; hosted provider/catalog/release acceptance remains Task 277. No deployment or catalog promotion.

Follow-ups intentionally not done:
- Task 276 README and lightweight agent guidance.
- Task 277 immutable App catalog promotion and fresh Project/Working/Live acceptance.
- Task 278 deferred application authentication recipe.
