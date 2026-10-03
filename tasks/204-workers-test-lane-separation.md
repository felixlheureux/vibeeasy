# Task 204 — Separate Workers/workerd Tests from Ordinary Integration Tests

**Priority:** P0.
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

- [ ] Every Platform/Auth test file has an explicit resource-class owner.
- [ ] Workers plugin is used only where runtime semantics justify it.
- [ ] Workerd concurrency is finite and measured.
- [ ] PostgreSQL setup is absent from Worker-only tests that do not use DB.
- [ ] Plain Node tests do not start workerd.
- [ ] Whole-Worker harness adoption is evidence-based, not universal.
- [ ] Turbo can schedule lanes independently.
- [ ] Test counts/semantics remain intact.
- [ ] No retries or timeout inflation hide failures.

Stop before native Docker lane changes.
