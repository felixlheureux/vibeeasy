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

- [ ] pnpm remains package manager and lockfile owner.
- [ ] Turbo is the only outer scheduler for migrated repository tasks.
- [ ] Existing root commands remain simple and semantically equivalent.
- [ ] Task dependencies are explicit and minimal.
- [ ] Outer concurrency is explicit and useful; no global serialization.
- [ ] Cache policy is conservative and cannot replace native/cloud acceptance.
- [ ] No product/runtime behavior changes.
- [ ] Docs explain pnpm vs Turbo ownership.

Stop after orchestration is migrated and green. Do not refactor Vitest lanes here.
