# Testing architecture and conventions

This document owns the durable testing conventions for `vibeeasy/platform`.

The goal is not to maximize the number of test types or abstractions. The goal is to make it obvious:

```text
what boundary a test proves
where that test belongs
what infrastructure it may use
what network/secrets it may access
how fixtures are isolated
which command runs it
```

The central rule is:

> **Test at the lowest-cost, highest-fidelity boundary that proves the behavior. Make remote/provider tests explicit.**

A test should be promoted to a more expensive tier only when the cheaper tier cannot prove the invariant.

## 1. Test tiers

VibeEasy uses distinct tiers because Node application logic, PostgreSQL behavior, Cloudflare runtime behavior, whole-Worker routing, browser behavior, and real provider behavior are materially different boundaries.

Do not force all tests through one runner/runtime merely for symmetry.

### Unit

Purpose:

```text
pure/domain/application logic
small transport mapping/validation
error/result mapping
provider adapter logic that can be proven with local deterministic inputs
```

Convention:

```text
*.test.ts
```

Placement:

- colocate with source where practical;
- do not create a separate package-wide `unit/` tree merely to mirror source;
- existing central unit tests may be moved gradually when Task 41 can do so without harming readability.

Rules:

- no PostgreSQL/Testcontainers;
- no workerd/Miniflare;
- no real provider/network access;
- no browser;
- use small explicit fakes/stubs for narrow ports owned by VibeEasy;
- avoid module-mocking internal business logic when dependency injection through an existing boundary is clearer.

### Local integration

Purpose:

```text
application service + real PostgreSQL
multiple local modules working together
OAuth/database behavior
whole-Worker HTTP integration when production build/routing matters
```

Convention:

```text
*.integration.test.ts
```

Placement for platform-wide non-colocated integration suites:

```text
apps/platform/tests/integration/
```

Use real PostgreSQL 18 through `@testcontainers/postgresql` for database-backed integration tests. Apply committed migrations before tests exercise the database.

Use Cloudflare `createTestHarness()` when the invariant specifically requires exercising the built Worker through configured HTTP routes. Do not replace ordinary application-service integration tests with whole-Worker tests when the service boundary already proves the behavior more cheaply.

Local integration tests must not contact real GitHub/Cloudflare/Neon/vendor APIs.

### Cloudflare runtime

Purpose:

```text
workerd-specific semantics
Durable Objects
Worker bindings/runtime APIs
preview host/runtime behavior
Cloudflare state behavior that a Node test cannot prove faithfully
```

Convention:

```text
*.runtime.test.ts
```

Placement:

```text
apps/platform/tests/runtime/
```

Use `@cloudflare/vitest-plugin`. These tests run locally in workerd/Miniflare with explicit test bindings.

Do not use runtime tests merely because production happens to run on Cloudflare. If the behavior is ordinary application logic, keep it in the cheaper Node tier.

### Provider contract

Purpose:

```text
prove a narrow real external-provider contract directly
when mocks/local harnesses cannot establish the behavior
```

Potential convention:

```text
*.provider.test.ts
```

Provider suites are explicit and opt-in. They are not part of `corepack pnpm check`.

Use them only where a focused provider adapter contract needs real verification outside a larger cloud acceptance journey. Do not create provider tests when the same behavior is already proven adequately by Task 12/35 real-cloud acceptance.

Do not create a new provider dotenv convention pre-emptively. If a provider suite later needs credentials, update this document and establish one explicit configuration contract at that time.

### Real-cloud acceptance

Purpose:

```text
prove the actual deployed VibeEasy product across public interfaces and real providers
```

Convention:

```text
*.cloud.test.ts
```

Placement:

```text
tests/cloud/
```

Task 12/35 own the detailed cloud acceptance flows. Cloud acceptance is explicitly invoked and never part of ordinary `pnpm check`.

The product path is black-box. Privileged provider/database helpers are isolated fixture/operator code and may not substitute for product behavior.

#### Safe cloud acceptance target gate (`destructiveTestsAllowed`)

Real-cloud acceptance can create GitHub repositories, mutate PostgreSQL, start/destroy Sandbox containers, and issue OAuth tokens. To structurally prevent accidental destruction of production infrastructure:

1. **Explicit environment capability**: In `config/environments.js`, every environment defines `destructiveTestsAllowed: boolean`. Production is strictly `destructiveTestsAllowed: false`. Only isolated non-production environments (`test`, `development`, `local`) may have `true`.
2. **Preflight structural refusal**: The cloud test configuration loader (`tests/cloud/config.ts`) and preflight check (`tests/cloud/preflight.ts`) fail closed before tests run. If `destructiveTestsAllowed` is not explicitly `true`, or if target URLs match production hostnames (`*.vibeeasy.com`), the runner aborts immediately.
3. **Truthful `/ready` handshake**: Preflight requires both Auth and Platform workers to report `status: "ready"` and identical `contract_version` (`CONTROL_PLANE_CONTRACT_VERSION`).

### Browser tests

Playwright is a capability, not a separate architectural tier.

Use Playwright only when browser-visible behavior is the invariant, for example:

```text
HMR without page reconstruction
browser/session isolation
control-panel behavior
rendered application behavior
```

Prefer user-visible locators/assertions over CSS/implementation details. Create isolated browser contexts unless a test intentionally proves continuity within the same context.

Do not add a browser merely to call HTTP endpoints that Vitest/fetch can test more cheaply.

### Agent Experience evaluations

AX/model evaluations are not ordinary deterministic CI tests.

Task 39 owns the AX harness and its storage/commands. Deterministic MCP schema/protocol assertions remain normal tests; model-dependent evaluation evidence remains explicitly configured and must not masquerade as a unit/integration pass.

## 2. Repository placement

Use **`tests/` plural** for non-colocated suites.

Canonical structure should converge toward:

```text
apps/platform/
├── src/
│   └── ...
│       └── foo.test.ts                  # colocated unit test where practical
└── tests/
    ├── integration/
    │   ├── ...integration.test.ts
    │   └── support/
    └── runtime/
        ├── ...runtime.test.ts
        └── support/

tests/
├── cloud/
│   ├── ...
│   └── golden.cloud.test.ts
└── starter.runtime.test.ts              # acceptable while this remains one small root smoke
```

Do not create generic dumping grounds such as:

```text
tests/helpers/
tests/utils/
tests/common/
test-utils.ts
```

Support code belongs beside the tier/domain that owns it:

```text
apps/platform/tests/integration/support/
apps/platform/tests/runtime/support/
tests/cloud/providers/
tests/cloud/fixtures.ts
```

Static fixture files belong under the narrow owning suite's `fixtures/` directory when needed.

## 3. File naming

Use `.test.ts` consistently. Do not mix `.spec.ts` and `.test.ts`.

Tier suffixes:

```text
foo.test.ts                 unit
foo.integration.test.ts     local integration
foo.runtime.test.ts         workerd/runtime
foo.provider.test.ts        explicit real provider contract
foo.cloud.test.ts           deployed real-cloud acceptance
```

Test descriptions should state behavior/outcome, not implementation method names when a user/domain concept is clearer.

## 4. Library ownership

Use the smallest established tool that matches the boundary.

```text
Vitest
  default TypeScript test runner/assertions

@cloudflare/vitest-plugin
  workerd/runtime behavior and bindings

wrangler createTestHarness()
  whole-Worker local integration through built/configured HTTP routes

@testcontainers/postgresql
  real local PostgreSQL

Playwright
  browser-visible behavior only

Official MCP TypeScript SDK
  MCP client/protocol acceptance

Octokit / official provider SDKs
  provider behavior where direct provider access is genuinely required

MSW / @msw/cloudflare
  deterministic local interception of outbound HTTP where needed
```

Do not introduce Jest, Sinon, Nock, a home-grown mock framework, or another overlapping test library without a concrete unmet need.

Do not wrap Vitest in a VibeEasy testing framework.

## 5. Network policy

`corepack pnpm check` must be deterministic with respect to external SaaS/provider availability.

Default local/CI tiers must not call:

```text
GitHub API
Cloudflare remote API
Neon remote control/data plane
OpenAI/Anthropic/Google APIs
arbitrary internet services
```

Testcontainers may pull the pinned/declared container image as infrastructure setup when necessary, but application test behavior must not depend on a live SaaS endpoint.

For code that performs outbound HTTP locally, prefer explicit interception. Unhandled outbound requests should fail where practical rather than accidentally reaching the internet.

Real network/provider access belongs only to explicit provider/cloud/evaluation commands with dedicated preflight and credentials.

Do not make an ordinary test silently skip because a secret is missing. If a command promises real-provider acceptance, missing required configuration is a failing preflight, not a passing skip.

## 6. Secrets and test configuration

Keep configuration domains separate.

```text
Local Worker runtime
  apps/platform/.dev.vars

Ordinary unit/integration/runtime tests
  no secret dotenv file
  use deterministic dummy bindings/config where needed

Real-cloud acceptance
  .env.cloud locally
  CI secret injection in automation

Deployed Worker
  Cloudflare secrets/bindings/vars
```

Do not create `.env.test`, `.env.integration`, `.env.runtime`, or per-tier secret files for ordinary tests.

A remote/provider suite gets **one typed config loader**. Raw `process.env` access must not be scattered through test files/provider helpers.

Do not create test-prefixed aliases for production Worker secrets unless the harness genuinely consumes that credential itself.

Keep stable poll intervals/timeouts as code constants. Promote them to configuration only when there is proven environment-specific variance.

Never commit real secrets, access tokens, cookies, database URLs, private keys, `.dev.vars`, `.env.cloud`, or generated provider credentials.

## 7. Fakes, mocks, and real dependencies

Use this rule:

> **Mock at the boundary VibeEasy owns; use the real dependency when the dependency's behavior is the thing being tested.**

Examples:

```text
Application-service unit test
  → fake narrow WorkspaceRuntime / RepositoryProvisioner

PostgreSQL integration
  → real PostgreSQL Testcontainer

Worker runtime test
  → real workerd binding semantics

External HTTP integration
  → MSW handler with unhandled network rejected

Provider contract/cloud acceptance
  → real provider
```

Do not mock an internal application service and then claim its business behavior was tested.

Do not use real GitHub/Cloudflare in a unit test simply because the adapter makes it easy.

Keep fakes small and behavior-specific. Avoid universal mutable fake-platform objects that grow into a second implementation of VibeEasy.

## 8. PostgreSQL integration isolation

The current integration suite may reuse one PostgreSQL 18 Testcontainer for the Vitest integration project because database startup/migrations are comparatively expensive.

That shared container does **not** imply shared test data.

Each test must:

```text
create uniquely identified rows/resources
own the rows it creates
clean them up when cleanup matters to later assertions
avoid depending on execution order
avoid global TRUNCATE/reset patterns that break parallel files
```

Tests should remain parallel-safe by data isolation wherever practical.

Serialize only the small set of scenarios that cannot be made independent without distorting the behavior under test.

Do not enable cross-run Testcontainers reuse in CI as a correctness dependency. A fresh CI run must not rely on state left by another run.

Migrations are applied from the committed migration directory, not reconstructed manually in test setup.

## 9. Runtime isolation

Cloudflare runtime tests use the Workers Vitest integration's isolation model.

Do not assume module state or storage is shared across test files unless the config explicitly establishes that behavior.

Use test bindings containing non-sensitive fixture values. Never load production Worker secrets into local runtime tests.

If a test requires whole-Worker production-build routing rather than direct workerd module/binding behavior, use `createTestHarness()` in the integration tier instead of contorting the runtime test config.

## 10. Async behavior and flake policy

Do not use arbitrary sleeps when a condition can be observed.

Prefer:

```text
expect.poll
Playwright web-first assertions
provider-specific bounded polling
explicit readiness/status endpoints
```

A test timeout is a safety bound, not synchronization logic.

Do not enable blanket retries to make a flaky suite green.

Retries/polling are acceptable when the system contract itself is eventually consistent, but the test must poll the actual condition and fail after a bounded deadline.

Unit/integration/runtime tests should normally have zero retry policy.

Cloud/provider tests may tolerate provider eventual consistency with explicit bounded polling, not blind full-test reruns.

## 11. Fixtures and cleanup

Use deterministic builders/factories only where they remove meaningful repetition.

Every fixture should make ownership clear:

```text
who created it
what unique ID/run ID identifies it
who cleans it
whether cleanup failure is significant
```

Real-provider fixtures must register cleanup as they are created. Cleanup must be idempotent where the provider permits it.

A leaked real cloud resource is not silently acceptable. Report cleanup failures separately without hiding the original product failure.

Do not broaden production/provider permissions solely to make fixture cleanup convenient.

### Safe cloud fixture rules

Real-cloud acceptance fixtures manage live resources across Neon PostgreSQL, GitHub, and Cloudflare. To guarantee safe isolation and clean disposal:

- **Run isolation**: Each cloud test run generates a unique run identifier (`cloud-<short-uuid>`) via `createRunId()`.
- **Identifiable test resources**: Test resources are tagged with unambiguous run-specific identifiers (such as GitHub repos `vibeeasy/app-cloud-...`, test user emails `cloud-...@example.com`, and isolated app IDs).
- **Structured ownership**: Fixture ownership is tracked centrally through `CloudResourceOwnership`, recording active browser contexts, MCP clients, GitHub repositories, Cloudflare Sandboxes, and PostgreSQL rows.
- **Ordered stage cleanup**: `cleanCloudResources` executes teardown across distinct stages (`browser`, `client`, `github`, `cloudflare`, `postgres`) and records per-stage outcome (`succeeded`, `failed`, `skipped`). Teardown steps are idempotent.

### Pre-teardown diagnostics on fixture failures

When a cloud acceptance test fails, immediate resource teardown would destroy the ephemeral container logs, runtime state, and git refs needed to diagnose the failure.

To maintain debuggability without leaving orphaned cloud resources:

1. **Diagnostics captured before cleanup**: When an assertion fails or an error is thrown, `captureFailureDiagnostics()` executes *before* destructive teardown begins.
2. **Structured, bounded failure bundle**: The diagnostic output includes primary error metadata (name, message, stack, HTTP status, `requestId`, `operationId`, `errorId`), provider resource coordinates, remote dev branch SHA, and a bounded dev-server log tail (capped to 50 lines / 10 KiB).
3. **Strict secrets redaction**: `redactSecrets()` scrubs all sensitive data prior to emission—including PEM private keys, database URLs with passwords, GitHub tokens (`ghp_`, `github_pat_`), Cloudflare tokens (`cf_`), OAuth tokens/codes, session cookies, and custom runtime secrets.
4. **Guaranteed teardown**: Destructive teardown proceeds in the `finally` block after diagnostics are captured and formatted, ensuring that test failures never leak billed compute or dirty database records.

## 12. Assertions

Assert the contract at the test's boundary.

Prefer:

```text
public/domain result
state transition
HTTP/MCP response contract
real database constraint/query behavior
runtime binding state
user-visible browser behavior
provider truth in provider-only assertions
```

over private implementation details.

Avoid giant snapshots of provider payloads or DOM trees.

Snapshots are acceptable for intentionally normalized stable contracts, such as a canonical tool manifest, when reviewing the diff is useful.

Do not assert complete error-message prose unless that prose is itself a public UX contract. Prefer error code/classification/structured recovery data.

## 13. Browser artifacts and sensitive data

Browser screenshots/traces/videos can contain:

```text
cookies/tokens
customer source/data
URLs/query parameters
credentials accidentally rendered by a failing app
```

Treat them as sensitive test artifacts.

Use isolated contexts. Keep trace/video/screenshot retention focused on failures/debugging, and upload them only to trusted access-controlled CI storage.

Do not commit browser artifacts.

## 14. Commands and CI

Package-local commands should remain explicit:

```text
test:unit
test:integration
test:runtime
```

`test` runs the package's normal deterministic tiers.

Root `corepack pnpm test` runs normal package tests plus the starter smoke and root unit tests (`corepack pnpm test:root`).

Testing architecture convention verification runs via `corepack pnpm test:conventions` (`node scripts/check-test-conventions.mjs`).

`corepack pnpm check` remains the comprehensive **local/deterministic** gate (including typecheck, tests, convention checks, lint, docs, configuration scan, and sandbox parity) and must not run real provider/cloud/model tests.

Explicit expensive/remote commands include:

```text
test:cloud
future test:provider only if a real provider-contract suite is justified
configured AX/model evaluation commands
```

Do not hide provider/cloud execution behind `pnpm test` based on whether credentials happen to exist in the shell.

Vitest `projects` may be used to reduce config duplication if it makes ownership clearer. Do not force all tiers into one config when Cloudflare runtime plugins, Testcontainers global setup, or cloud execution genuinely need separate configuration.

## 15. Coverage policy

Do not optimize for a single arbitrary repository-wide coverage percentage.

Coverage reports may identify untested code, but acceptance is based on whether important behavior, failure modes, and boundaries are proven at the appropriate tier.

Prioritize tests around:

```text
authorization/ownership
idempotency/retries
state transitions
provider failure handling
checkpoint/recovery
public contracts
security/trust boundaries
migration/database constraints
agent-facing error/recovery semantics
```

If a numeric coverage gate is introduced later, it must support these goals rather than incentivize shallow tests.

## 16. Adding a test

Before writing a new test, answer:

```text
What invariant am I proving?
What is the cheapest tier that can actually prove it?
Does the test need Node, real PostgreSQL, workerd, a built Worker, a browser, or a real provider?
Can this test run without external SaaS/network access?
What fixture/state does it own?
Can it run independently/in parallel?
What secrets/configuration does it truly need?
Is there already a test proving this at a stronger boundary?
```

Do not add a slower tier merely to duplicate a lower-level assertion.

## 17. External dependency research

Testing infrastructure evolves quickly. When materially changing Cloudflare test tooling, Vitest behavior, Testcontainers lifecycle, Playwright configuration, MCP client behavior, or provider-test integration, follow `docs/external-dependency-research.md` first.

Current foundation research (September 2026) supports:

```text
Cloudflare Workers Vitest integration
  → runtime/module/binding tests in workerd

Cloudflare createTestHarness()
  → whole-Worker local integration through production builds/routes

Testcontainers PostgreSQL module
  → real PostgreSQL integration

Playwright
  → isolated user-visible browser behavior
```

These are implementation mechanisms under this architecture, not permanent product invariants. Re-check current official guidance when upgrading/changing them.
