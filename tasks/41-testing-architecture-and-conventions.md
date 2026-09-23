# Task 41 — Testing Architecture and Convention Cleanup

**Priority: P0 — foundation cleanup immediately after Task 12**

## Goal

Normalize VibeEasy's testing architecture before the repository grows more browser, deployment, D1, maintenance, provider, and Agent Experience suites.

This is a **convention and boundary cleanup**, not a test rewrite.

Preserve useful existing tests. Move/rename/refactor only where the current structure, configuration, network/secrets behavior, or tier classification conflicts with `docs/testing.md`.

The target is that a human or coding agent can answer, from the file path/name and command alone:

```text
what boundary this test proves
what runtime/dependencies it uses
whether it may access PostgreSQL/workerd/browser/real providers
where its support code belongs
whether it is part of pnpm check
```

## Required research before implementation

Follow `docs/external-dependency-research.md` and re-check the pinned/current official guidance for:

```text
Vitest 4.x projects/globalSetup/config isolation
Cloudflare @cloudflare/vitest-plugin
Cloudflare createTestHarness()
Testcontainers Node/PostgreSQL lifecycle
Playwright test/browser fixtures and artifact handling
MSW/@msw/cloudflare if outbound HTTP interception is added/changed
```

Do not refactor testing infrastructure from model memory.

Research summary already established on 2026-09-23:

```text
Vitest
  supports separate configs/projects and globalSetup for expensive shared suite resources

Cloudflare Workers Vitest integration
  is appropriate for workerd/runtime binding semantics

Cloudflare createTestHarness()
  is appropriate for whole-Worker local HTTP integration through the built Worker

Testcontainers PostgreSQL
  provides real disposable PostgreSQL; reuse within one suite is reasonable when test data remains isolated

Playwright
  recommends isolated browser contexts, user-visible locators/assertions, and trace/debug artifacts rather than implementation-detail browser tests
```

Revalidate exact APIs/versions before changing code.

## 1. Inventory every current test

Before moving files, produce a concise internal inventory of every current test classified as:

```text
UNIT
LOCAL_INTEGRATION
CLOUDFLARE_RUNTIME
ROOT/STARTER_RUNTIME
REAL_CLOUD
```

For each test note:

```text
current path
current filename
runner/config
real DB?
workerd?
browser?
external network?
main behavior/invariant
proposed final tier/path
```

Do not classify by filename alone. Inspect what the test actually does.

Use the inventory to avoid accidentally moving a runtime test into Node or a DB integration test into the unit project.

## 2. Normalize platform test folders

Converge non-colocated platform suites toward:

```text
apps/platform/tests/
├── integration/
│   ├── *.integration.test.ts
│   └── support/
└── runtime/
    ├── *.runtime.test.ts
    └── support/
```

Unit tests should be colocated with source where practical:

```text
apps/platform/src/<domain>/<thing>.test.ts
```

Do **not** move every existing unit test mechanically if relocation adds noise or obscures ownership. The cleanup should establish the convention and move obvious cases; later touched unit tests should follow it.

Remove the current flat `apps/platform/tests/` mixture once files have clear tier ownership.

Move support files such as:

```text
integration-setup.ts
cloudflare-workers.ts
```

into the narrow owning tier's `support/` directory.

Do not create generic root `tests/helpers`/`tests/utils` directories.

## 3. Normalize root suites

Use root `tests/` plural consistently for cross-package/system suites.

Keep:

```text
tests/cloud/
```

for real-cloud acceptance.

Keep the starter runtime smoke at root while it remains one small cross-package/template smoke; do not create a large starter test framework.

Fix every stale reference to singular:

```text
test/cloud/
```

in Task 12, docs, scripts/configs, or comments so one convention exists.

## 4. Normalize filename semantics

Use:

```text
*.test.ts
*.integration.test.ts
*.runtime.test.ts
*.cloud.test.ts
```

Reserve `*.provider.test.ts` for a future explicit real-provider contract suite only if one is genuinely introduced.

Do not mix `.spec.ts`.

Ensure each Vitest configuration uses include/exclude patterns that make tier membership structural rather than dependent on `skipIf(process.env...)` logic.

## 5. Make package test commands explicit

`@vibeeasy/platform` should retain clear commands:

```text
test:unit
test:integration
test:runtime
test
```

`test` runs the normal deterministic tiers only.

Root:

```text
pnpm test
pnpm check
```

must never run real provider/cloud/model tests.

`test:cloud` stays an explicit root command.

If Vitest projects materially simplify duplicated configuration, evaluate/use them only where clearer than the existing separate configs. Do not consolidate configs just for aesthetics when runtime/globalSetup needs differ.

## 6. Fix the unit-test selector

The ordinary platform unit runner must include only unit tests structurally.

Do not rely on a broad default Vitest include plus multiple `--exclude` flags as the long-term convention.

Prefer an explicit include/exclude pattern aligned with the final folder/suffix convention, for example the equivalent of:

```text
src/**/*.test.ts
```

plus any intentionally retained package-level unit tests.

Ensure `.integration.test.ts` and `.runtime.test.ts` cannot accidentally enter the unit project after future file moves.

## 7. Keep PostgreSQL integration real and isolated

Preserve real PostgreSQL 18 Testcontainers integration.

Move the current global setup under the integration support boundary and preserve:

```text
one ephemeral container per integration Vitest invocation
committed Drizzle migrations applied before tests
container stopped after suite
```

Do not create one container per test by default.

Do not enable persistent cross-run container reuse in CI.

Audit integration tests for shared-data hazards:

```text
hard-coded unique fields
assumed empty tables
TRUNCATE/global reset
ordering dependencies
parallel collisions
```

Use unique IDs/values per test and owned cleanup. Serialize only scenarios that genuinely cannot be isolated.

Add a small documented fixture/builder convention if repeated integration setup warrants it; do not build a generic database-fixture framework.

## 8. Separate local integration from workerd runtime clearly

Audit each current `.runtime.test.ts` and `.integration.test.ts`.

Use runtime tests only when they actually require:

```text
Durable Object behavior
Worker runtime/binding semantics
Miniflare/workerd execution
```

Use Node/Postgres integration tests for application-service/database behavior.

Where whole-Worker production routing/build behavior matters, evaluate Cloudflare `createTestHarness()` rather than forcing that invariant into either a direct unit test or a low-level runtime module test.

Do not migrate tests to `createTestHarness()` merely because it is newer. Use it only where the whole Worker is the boundary under test.

## 9. Normalize local HTTP mocking/network policy

Audit tests that monkey-patch `globalThis.fetch`, hand-roll HTTP response interception, or could accidentally call the real internet.

For small one-function tests, a local injected fake may remain simpler.

For multi-request/provider adapter behavior, prefer the existing MSW stack (`msw` / `@msw/cloudflare`) where it improves clarity/fidelity.

When using MSW, configure unhandled external requests to fail where practical so a missing handler cannot silently hit a real provider.

Do not replace all current small fetch fakes with MSW as a style exercise.

Ensure ordinary unit/integration/runtime tests do not call real external SaaS APIs.

## 10. Secrets/configuration cleanup

Enforce the contracts in `docs/testing.md`:

```text
ordinary unit/integration/runtime tests
  → no secret dotenv files

local Worker
  → apps/platform/.dev.vars

real cloud harness
  → .env.cloud

deployed Worker
  → Cloudflare secret management
```

Remove stale references to:

```text
.env
.env.test
VIBEEASY_CLOUD_TESTS=true
```

for cloud acceptance.

Move cloud raw env access to `tests/cloud/config.ts` only, as Task 12 requires.

Do not make integration/runtime tests depend on developer-local secret files. Use deterministic dummy values in test config/bindings.

## 11. Finish Task 12 folder/config consistency

Task 12 is being executed immediately before this cleanup and may leave temporary structure while proving the first real cloud path.

After Task 12 passes, normalize it to `docs/testing.md`:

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

The golden cloud test must contain product-flow assertions, not raw env/provider/DB plumbing.

Ensure `vitest.cloud.config.ts` and root `test:cloud` reference `tests/cloud/` consistently.

Do not weaken Task 12's real-cloud fidelity to make the cleanup easier.

## 12. Fixture conventions

Introduce only narrow helpers/builders that are clearly owned by a test tier/domain.

Good:

```text
apps/platform/tests/integration/support/database.ts
apps/platform/tests/integration/support/app-fixture.ts
apps/platform/tests/runtime/support/runtime-env.ts
tests/cloud/fixtures.ts
```

Bad:

```text
tests/utils.ts
tests/helpers.ts
packages/test-utils
TestFactory<T>
```

Do not create `@vibeeasy/test-utils` for the current repo unless substantial stable cross-package behavior later justifies it.

Fixtures that create mutable resources must expose clear ownership/cleanup semantics.

## 13. Browser convention

Playwright should remain a root/dev dependency and be used only by tests that genuinely prove browser-visible behavior.

For browser tests:

- use isolated browser contexts by default;
- reuse the same context/page only when continuity itself is under test;
- use user-visible/web-first assertions;
- avoid arbitrary sleep;
- do not over-rely on CSS selectors when semantic locators are possible;
- treat screenshots/traces/videos as sensitive artifacts;
- retain diagnostic artifacts on failure in trusted CI storage when configured, not in Git.

Do not introduce a separate Playwright Test project/framework unless browser-suite growth makes it useful; Task 12 may continue driving Playwright programmatically from Vitest when that keeps the cross-system product story coherent.

## 14. Add test-architecture regression checks

Add lightweight automated checks that fail when obvious convention drift is introduced.

At minimum detect:

```text
cloud tests outside tests/cloud
*.cloud.test.ts included by ordinary pnpm test/check
runtime tests included in Node unit/integration config
integration tests included by unit config
.env.test cloud convention reintroduced
raw VIBEEASY_CLOUD_TEST_* process.env reads outside tests/cloud/config.ts
real-cloud/provider credentials referenced from ordinary platform tests
stale singular test/cloud references
```

Prefer a small readable repository script over a testing framework.

Integrate this check into `corepack pnpm check`.

Do not make it so restrictive that legitimate fixture names/comments constantly require exceptions.

## 15. CI policy

Normal PR CI should run deterministic tiers:

```text
typecheck
unit
PostgreSQL integration
Cloudflare runtime
starter smoke
lint/docs/architecture checks
```

Real-cloud/provider/model evaluations require explicit jobs/manual gates with configured credentials.

Do not run destructive real-cloud acceptance on every PR solely to increase confidence; use Task 12/35 release/foundation gates and targeted runs for provider-sensitive changes.

A skipped real-provider job is not evidence that the provider contract passed.

## 16. Flake policy

Audit current arbitrary sleeps/retries.

Use:

```text
expect.poll
web-first Playwright assertions
bounded provider polling
real readiness/status conditions
```

Do not hide flakes using blanket Vitest retry configuration.

If a real provider is eventually consistent, poll the concrete provider state with a bounded deadline.

Keep unit/integration/runtime tests deterministic enough that retries are unnecessary.

## 17. Coverage

Do not add an arbitrary repository-wide numeric coverage threshold in this cleanup.

If existing coverage tooling exists, preserve useful reporting.

Focus the cleanup on fidelity, boundaries, determinism, and maintainability. Coverage policy remains behavior/risk-driven per `docs/testing.md`.

## 18. Documentation and agent guidance

Update:

- `docs/testing.md` only if implementation evidence changes the durable convention;
- `docs/local-development.md` so commands/paths match the final structure;
- `docs/README.md` so test changes route through `testing.md`;
- `AGENTS.md` with a concise mandatory testing pointer/rules rather than duplicating the full document;
- `tasks/README.md` queue and agent-start sequence.

Do not duplicate the complete tier table into multiple docs.

## Tests / verification

Run each deterministic tier independently after cleanup:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm test:starter
corepack pnpm check
```

Run test-convention regression checks explicitly.

If Task 12 has a configured environment, rerun:

```bash
corepack pnpm test:cloud
```

after path/config cleanup. If credentials/config are unavailable, report cloud rerun as skipped/unavailable; do not mark it passed.

## Acceptance criteria

- `docs/testing.md` is the authoritative testing architecture contract;
- every existing platform/root test is classified into a clear tier;
- platform non-colocated integration/runtime tests live in explicit tier folders;
- obvious unit tests are colocated or have a clear documented reason not to be;
- root cross-system test directory is consistently `tests/` plural;
- file suffixes structurally identify integration/runtime/cloud tiers;
- unit runner cannot accidentally execute integration/runtime/cloud tests;
- ordinary `pnpm test`/`pnpm check` cannot contact real providers;
- PostgreSQL integration still uses real migrated PostgreSQL 18 Testcontainers and remains parallel-safe by fixture ownership;
- runtime tests use workerd only for runtime-specific invariants;
- whole-Worker integration uses `createTestHarness()` only where that boundary adds value;
- outbound HTTP mocks/fakes cannot silently fall through to real provider calls where interception is used;
- ordinary tests require no local secret dotenv files;
- `.env.cloud` is the sole local real-cloud harness convention;
- Task 12 cloud config/env/provider boundaries conform to the testing doc;
- real-provider cleanup failures are explicit;
- testing convention drift is covered by lightweight repository checks;
- no generic testing framework/package is introduced.

## Non-goals

- No rewrite of every working test.
- No one-container-per-test policy.
- No forced Vitest-project consolidation if separate configs remain clearer.
- No Jest migration.
- No giant `test-utils` package.
- No repository-wide coverage percentage gate.
- No mandatory Playwright Test framework conversion of the cross-system Vitest cloud journey.
- No real-provider calls in ordinary CI.
- No fake provider implementations presented as provider/cloud acceptance.
