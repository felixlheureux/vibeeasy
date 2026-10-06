# Task 275 — App Starter Standalone Verification Loop

**Status:** Queued — execute after Task 274.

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

- [ ] generated App source declares its own deterministic pnpm check;
- [ ] Worker/D1 integration uses current Cloudflare Vitest integration;
- [ ] client tests prove form semantics without pretending to prove backend integration;
- [ ] invalid input produces no DB write;
- [ ] actual Hono + D1 create/read path passes;
- [ ] persisted local D1 survives restart plus later migration as before;
- [ ] clean install/typecheck/test/build succeeds from the App package;
- [ ] root VibeEasy checks verify the active App authoring source where appropriate;
- [ ] no Playwright/coverage/third-party snapshot bloat is added to each App;
- [ ] full deterministic repository gate passes.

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
