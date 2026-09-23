# Task 41 — Testing Architecture and Convention Cleanup

**Priority: P0 — foundation cleanup immediately after Task 12**

## Goal

Normalize VibeEasy's testing architecture before browser, deployment, D1, maintenance, provider, and Agent Experience suites make the current drift expensive to unwind.

This is a **convention and boundary cleanup**, not a test rewrite.

When complete, a human or coding agent should be able to determine from a test's path, filename, and command:

```text
what boundary it proves
what runtime/dependencies it uses
whether it may access PostgreSQL/workerd/browser/real providers
where its support code belongs
whether it runs under pnpm check
```

## Why now

Task 12 establishes the first real-cloud product proof. Before additional beta features add many more tests, normalize the existing structure so every later task follows one clear test architecture.

The current repository already shows convention drift:

```text
apps/platform/tests/** exists
but vitest.integration.config.ts includes test/**/*.integration.test.ts
and vitest.runtime.config.ts includes test/**/*.runtime.test.ts
```

The unit command also currently selects broadly and excludes suffixes:

```text
vitest run
  --exclude '**/*.integration.test.ts'
  --exclude '**/*.runtime.test.ts'
```

This task fixes those structural ambiguities once and adds checks so they do not return.

---

# Required context

Read before editing:

- `docs/testing.md`
- `docs/local-development.md`
- `docs/task-authoring.md`
- `docs/external-dependency-research.md`
- `AGENTS.md`

Inspect current code before following any path literally.

---

# Current implementation / starting map

## Inspect first

```text
apps/platform/package.json
apps/platform/vitest.integration.config.ts
apps/platform/vitest.runtime.config.ts
apps/platform/tests/**
vitest.cloud.config.ts
package.json
tests/cloud/**
tests/starter.runtime.test.ts
```

Also inspect any test-related scripts in `scripts/`, CI workflows, and docs referenced by the commands above.

## Existing patterns to preserve

- PostgreSQL integration uses a real PostgreSQL 18 Testcontainer and committed Drizzle migrations.
- Cloudflare runtime tests use `@cloudflare/vitest-plugin` and workerd.
- Task 12 real-cloud acceptance is explicit and outside ordinary deterministic checks.
- Existing narrow provider fakes are acceptable where the provider itself is not the invariant.
- Test support should remain local to the tier/domain that owns it; do not create a global test framework.

## Current upstream research snapshot — 2026-09-23

Pinned/current repository versions include:

```text
vitest                  ^4.1.11
@cloudflare/vitest-plugin ^1.2.2
wrangler                ^4.134.0
@testcontainers/postgresql ^12.1.0
```

Current official guidance verified before authoring this runbook:

### Cloudflare

Cloudflare now recommends complementary tools:

```text
Workers Vitest integration
→ unit/module/runtime/binding behavior inside workerd

createTestHarness()
→ whole Worker integration through production Worker builds/routes
```

The Workers Vitest integration provides per-test-file storage isolation and local Miniflare/workerd execution.

Official references:

- https://developers.cloudflare.com/workers/testing/
- https://developers.cloudflare.com/workers/testing/vitest-integration/
- https://developers.cloudflare.com/workers/testing/vitest-integration/isolation-and-concurrency/
- https://developers.cloudflare.com/workers/testing/test-harness/get-started/
- https://developers.cloudflare.com/workers/testing/test-harness/integrations/

### Vitest

`globalSetup` executes before test workers and is appropriate for expensive suite-scoped infrastructure such as the current PostgreSQL container.

Official reference:

- https://vitest.dev/config/globalsetup

### Testcontainers

The PostgreSQL module is appropriate for real local database integration. Container reuse exists but must **not** become a CI correctness dependency; fresh CI must not rely on previous-run state.

Official references:

- https://node.testcontainers.org/modules/postgresql/
- https://node.testcontainers.org/features/containers/

Re-check exact pinned APIs before implementation. If current official guidance differs materially, preserve the testing invariant from `docs/testing.md` and record the discrepancy.

---

# Locked decisions / invariants

These are not open for redesign in this task:

1. Non-colocated test directories use **`tests/` plural**.
2. File suffixes identify expensive/special tiers:

```text
*.test.ts
*.integration.test.ts
*.runtime.test.ts
*.cloud.test.ts
```

3. Ordinary `pnpm test` / `pnpm check` do not call real provider/model APIs.
4. PostgreSQL-backed behavior uses real PostgreSQL 18 Testcontainers.
5. Workerd/runtime semantics use the Cloudflare Workers Vitest integration.
6. `createTestHarness()` is used only when the **whole built Worker / configured HTTP routing** is the invariant.
7. Real-cloud acceptance remains explicit through `test:cloud`.
8. `.env.cloud` is the sole local real-cloud test configuration file; ordinary tests have no secret dotenv convention.
9. Do not introduce Jest, Sinon, Nock, a global `test-utils` package, or a VibeEasy testing framework.
10. Do not reduce fidelity merely to make folder cleanup easier.

## Implementation decisions still open

These may be decided from current code evidence:

- exactly which existing unit tests should be colocated now versus left for later touch;
- whether one or two whole-Worker tests genuinely benefit from `createTestHarness()`;
- whether a tiny repeated integration fixture deserves one local builder;
- whether current small fetch fakes remain clearer than MSW in a given test.

Do not convert those into repository-wide abstractions without evidence.

---

# Expected touch points

## Expected to change

```text
apps/platform/package.json
apps/platform/vitest.integration.config.ts
apps/platform/vitest.runtime.config.ts
apps/platform/tests/**
vitest.cloud.config.ts
root package.json if scripts need normalization
docs/local-development.md
AGENTS.md only for a concise pointer/rule if needed
```

Likely additions:

```text
apps/platform/tests/integration/
apps/platform/tests/integration/support/
apps/platform/tests/runtime/
apps/platform/tests/runtime/support/
scripts/check-test-conventions.*   # or similarly small readable repository check
```

## May change if justified

```text
individual src/**/*.test.ts paths for obvious colocated unit tests
CI workflow test commands
MSW setup local to one tier
```

## Do not change in this task

```text
production application behavior
database schema/migrations except correcting a genuine discovered test bug
provider permissions
public MCP/REST contracts
Task 12 product semantics
Cloudflare deployment architecture
```

---

# Implementation playbook

## Milestone 0 — classify the current suite before moving anything

### Deliverable

Create a temporary working inventory of every current test containing:

```text
current path
filename
runner/config
PostgreSQL?
workerd?
browser?
external network?
behavior/invariant proved
target tier/path
```

This inventory is implementation evidence, not a new durable status document. It may live in the task completion notes or temporary working notes; do not create `docs/test-inventory.md`.

### Required classification

Use behavior, not filename, to assign:

```text
UNIT
LOCAL_INTEGRATION
CLOUDFLARE_RUNTIME
ROOT/STARTER_RUNTIME
REAL_CLOUD
```

### Validation

Confirm every existing test under `apps/platform/tests/**`, root `tests/**`, and any colocated `src/**/*.test.ts` is accounted for.

### STOP-AND-FIX gate

Do not move files until every current test has an explicit target tier. If a test mixes two unrelated boundaries, decide whether it should remain broad or be split before continuing.

---

## Milestone 1 — make selection semantics correct before file moves

### Deliverable

Fix test command/config selection so each tier is structurally identifiable.

### Implementation direction

1. Update the platform unit command/config to select intended unit tests explicitly rather than relying on a broad scan plus excludes.
2. Correct integration/runtime includes to the actual plural test tree.
3. Ensure cloud tests remain selected only by `vitest.cloud.config.ts` and `test:cloud`.
4. Ensure ordinary package/root commands cannot discover `*.cloud.test.ts`.

Preferred final intent:

```text
unit        → src/**/*.test.ts plus intentionally retained unit locations only
integration → apps/platform/tests/integration/**/*.integration.test.ts
runtime     → apps/platform/tests/runtime/**/*.runtime.test.ts
cloud       → tests/cloud/**/*.cloud.test.ts
```

Do not force a single Vitest config if separate configs remain clearer because runtime plugins/global setup differ.

### Expected touch points

```text
apps/platform/package.json
apps/platform/vitest.integration.config.ts
apps/platform/vitest.runtime.config.ts
vitest.cloud.config.ts
```

### Focused validation

Run the selectors in list/dry-run form if supported, then:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform test:runtime
```

Each tier must execute the expected files and no files from another special tier.

### STOP-AND-FIX gate

Do not start moving tests while any runner is silently selecting zero tests or the wrong tier.

---

## Milestone 2 — normalize platform folder ownership

### Deliverable

Converge the non-colocated platform suites to:

```text
apps/platform/tests/
├── integration/
│   ├── *.integration.test.ts
│   └── support/
└── runtime/
    ├── *.runtime.test.ts
    └── support/
```

Move obvious pure unit tests next to their owning source module when doing so is straightforward and makes ownership clearer.

Examples of likely candidates from the current flat tree include ordinary pure tests such as canonical error/preview-token/provider-normalization helpers; inspect each first.

### Support ownership

Current support such as:

```text
integration-setup.ts
cloudflare-workers.ts
```

must move under the tier that owns it. Update aliases/imports/config paths at the same time.

### Rules

- No root `tests/helpers`, `tests/utils`, or `tests/common` dumping ground.
- No `@vibeeasy/test-utils` package.
- Do not relocate a test merely for visual symmetry if its current ownership is clearer.

### Focused validation

Run each tier independently after moves.

### STOP-AND-FIX gate

No test should be left runnable only because Vitest happens to discover it through a broad fallback pattern.

---

## Milestone 3 — harden PostgreSQL integration isolation

### Deliverable

Keep one ephemeral PostgreSQL 18 container per integration-suite invocation while making test data ownership explicit and parallel-safe.

### Implementation direction

1. Move the integration global setup into `tests/integration/support/`.
2. Keep migrations sourced from committed Drizzle migrations.
3. Audit integration tests for:

```text
hard-coded unique values
assumed empty tables
global TRUNCATE/reset
execution-order dependencies
parallel collisions
shared mutable fixtures
```

4. Give each test uniquely identified rows/resources.
5. Add only the smallest local fixture builders needed to remove dangerous repetition.

Do **not** introduce transaction-per-test wrappers as a universal rule; application/service code may own transactions and cross-connection behavior.

Do **not** create one container per test.

Do **not** rely on Testcontainers cross-run reuse in CI.

### Focused validation

Run the integration suite repeatedly and, where Vitest supports it safely, with normal parallelism. Tests must not depend on file execution order.

### STOP-AND-FIX gate

Any test that needs serial execution must document the concrete shared resource/behavior that makes isolation impractical. Do not serialize the entire integration suite as a shortcut.

---

## Milestone 4 — verify runtime vs whole-Worker boundaries

### Deliverable

Every `.runtime.test.ts` should prove an actual workerd/runtime/binding invariant.

### Implementation direction

Use Workers Vitest for behavior requiring:

```text
Durable Objects
Worker bindings
workerd APIs
runtime storage/state
```

For any test whose real invariant is instead:

```text
production-built Worker entry
configured HTTP routes
multiple Workers communicating through routes
Node/browser tooling around the built Worker
```

consider `createTestHarness()`.

Do not migrate tests merely because `createTestHarness()` is newer.

### Focused validation

Run `test:runtime` independently and any newly introduced whole-Worker integration through the integration command.

### STOP-AND-FIX gate

If migrating a test changes what it proves, revert the migration or rewrite the assertion so the original invariant remains covered.

---

## Milestone 5 — enforce local network and secret boundaries

### Deliverable

Normal deterministic tiers cannot accidentally reach real external SaaS and require no developer secret dotenv files.

### Implementation direction

1. Audit tests that monkey-patch `globalThis.fetch` or make outbound HTTP.
2. Keep small injected fakes where they are clearer.
3. For multi-request HTTP/provider-adapter behavior, use MSW / `@msw/cloudflare` where it materially improves fidelity/readability.
4. Configure unhandled outbound requests to fail when interception is in use.
5. Confirm ordinary tests do not load:

```text
.env
.env.test
.env.cloud
apps/platform/.dev.vars
```

6. Confirm runtime tests use deterministic dummy bindings, not real secrets.

### Focused validation

Run all deterministic tiers with provider credentials absent from the shell.

### STOP-AND-FIX gate

If removing credentials causes an ordinary test to contact or require a real provider, fix the boundary before continuing.

---

## Milestone 6 — finish root cloud layout consistency

### Deliverable

Task 12 cloud acceptance conforms to the authoritative plural layout:

```text
tests/cloud/
├── config.ts
├── preflight.ts
├── oauth.ts
├── mcp.ts
├── browser.ts
├── fixtures.ts
├── providers/
└── golden.cloud.test.ts
```

### Implementation direction

- fix every stale `test/cloud` reference in active tasks/docs/scripts;
- ensure only `tests/cloud/config.ts` reads raw `VIBEEASY_CLOUD_TEST_*` process env values;
- preserve `.env.cloud` as the sole local real-cloud config convention;
- preserve the black-box product path + narrow trusted fixture/provider operator split from Task 12.

Do not weaken the real-cloud test or fold provider credentials into ordinary test support.

### Validation

If Task 12 environment credentials are available:

```bash
corepack pnpm test:cloud
```

If unavailable, report the cloud rerun as unavailable; do not claim it passed.

### STOP-AND-FIX gate

The cloud suite must remain excluded from ordinary `pnpm test` and `pnpm check` structurally, not through a runtime skip.

---

## Milestone 7 — add lightweight convention regression checks

### Deliverable

Add one small repository check that detects obvious future drift.

It should verify at least:

```text
no test/cloud active path references
*.cloud.test.ts only under tests/cloud
cloud tests excluded from ordinary test/check selectors
runtime tests not included by Node unit/integration selectors
integration tests not included by unit selector
no .env.test cloud convention
raw VIBEEASY_CLOUD_TEST_* process.env reads only in tests/cloud/config.ts
no obvious real-cloud provider credential references in ordinary platform tests
```

Prefer a straightforward repository script with readable diagnostics.

Do not implement an AST/testing framework unless simple file/config inspection cannot prove the rules.

### Focused validation

Run the check alone, then deliberately prove at least one fixture/known-bad sample or unit test causes it to fail where practical.

### STOP-AND-FIX gate

Do not add a convention check that depends on fragile formatting or constantly needs exceptions for legitimate tests.

---

## Milestone 8 — documentation and full validation

Update active docs only after final paths/commands are known.

Required documentation review:

```text
docs/testing.md
docs/local-development.md
docs/README.md
AGENTS.md  # concise pointer/rule only if needed
```

Do not copy the whole testing architecture into `AGENTS.md`.

Run the verification ladder below.

---

# Browser convention

Playwright remains a capability, not a separate mandatory test framework.

When used:

- isolated browser contexts by default;
- same page/context only when continuity is the invariant;
- web-first/user-visible assertions;
- no arbitrary sleeps when an observable condition exists;
- sensitive screenshots/traces/videos retained only in trusted diagnostics and never committed.

Do not migrate the cross-system Task 12 journey to Playwright Test merely for uniformity.

---

# Flake policy

Use observable conditions:

```text
expect.poll
Playwright web-first assertions
bounded provider polling
readiness/status conditions
```

A timeout is a safety bound, not synchronization logic.

Do not enable blanket Vitest retries to make deterministic tiers green.

---

# Verification ladder

Run in this order and fix failures before advancing:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm test:starter
# explicit new test-convention check
corepack pnpm check
```

Then, only if configured:

```bash
corepack pnpm test:cloud
```

Do not substitute a successful `pnpm check` for an unavailable cloud rerun.

---

# Acceptance criteria

- `docs/testing.md` remains the authoritative testing architecture contract;
- every existing platform/root test has a clear tier;
- platform non-colocated integration/runtime tests live in explicit tier folders;
- obvious unit tests are colocated or intentionally retained with clear ownership;
- root cross-system directory is consistently `tests/` plural;
- test suffixes structurally identify integration/runtime/cloud tiers;
- unit selection cannot accidentally execute integration/runtime/cloud tests;
- ordinary `pnpm test` / `pnpm check` cannot contact real providers;
- PostgreSQL integration continues to use real migrated PostgreSQL 18 Testcontainers and test data is parallel-safe by ownership;
- runtime tests use workerd only when runtime semantics are the invariant;
- whole-Worker `createTestHarness()` is used only where that boundary adds real value;
- ordinary tests require no secret dotenv files;
- `.env.cloud` remains the sole local cloud-harness convention;
- Task 12 cloud folder/config/env/provider boundaries match `docs/testing.md`;
- testing-convention drift is covered by a small automated repository check;
- no generic testing framework/package is introduced;
- all required deterministic validation is green.

---

# Stop condition

Stop when:

- every acceptance criterion above is proven;
- each deterministic tier passes independently;
- `corepack pnpm check` is green;
- cloud acceptance is rerun if credentials are available, otherwise accurately reported unavailable;
- active documentation matches final paths/commands;
- no unrelated production refactor remains in the diff.

Do not continue into Task 38 as part of this task.

---

# Non-goals

- No rewrite of every working test.
- No one-container-per-test policy.
- No forced single Vitest config/projects migration.
- No Jest migration.
- No global test-utils package/framework.
- No repository-wide coverage percentage gate.
- No mandatory Playwright Test conversion.
- No real-provider calls in ordinary CI.
- No production behavior refactor.

---

# Completion report

Report exactly:

```text
Implemented:
- test tiers/folder/config changes
- convention checks added

Research:
- pinned/current Vitest + Cloudflare + Testcontainers behavior verified
- any differences from this task

Tests:
- unit: pass/fail
- integration: pass/fail
- runtime: pass/fail
- starter: pass/fail
- pnpm check: pass/fail

Cloud evidence:
- test:cloud pass/fail/unavailable

Docs impact:
- exact docs changed

Deviations from task:
- none, or concise explanation

Follow-ups intentionally not done:
- anything outside this cleanup
```
