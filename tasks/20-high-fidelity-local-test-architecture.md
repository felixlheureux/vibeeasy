# Task 20 — High-Fidelity Local Test Architecture

**Priority: P1 — execute before Task 07**

## Goal

Align the current test suite with the testing philosophy in `AGENTS.md`:

> Prefer the highest-fidelity dependency that remains deterministic, reasonably fast, safe, and useful when a test fails.

The current PostgreSQL/Testcontainers direction is good. The main gap is Cloudflare runtime fidelity: several tests currently run in Node with hand-built shims or mocks for Durable Objects, Worker runtime behavior, and Sandbox-related imports even when Cloudflare now provides official local runtime testing through `workerd`.

This task should improve confidence without turning ordinary CI into a destructive real-cloud suite.

## Why this is before Task 07

Task 07 integrates `ProjectCoordinator` into Sandbox serialization. The current coordinator test reimplements Durable Object transaction/storage behavior with a `Map` and a fake `transaction()` function.

That is exactly the kind of boundary we should not simulate when Cloudflare provides a real local Durable Object runtime.

Establish the real coordinator/runtime test path before more serialization behavior depends on the fake one.

## Review findings

### Keep as-is or preserve the current shape

These tests already fit the desired philosophy well:

```text
packages/protocol/test/errors.test.ts
packages/protocol/test/ids.test.ts
packages/protocol/test/production.test.ts
apps/platform/test/errors.test.ts
apps/platform/test/preview-token.test.ts
apps/platform/test/observability.test.ts
apps/platform/test/migrations.integration.test.ts
apps/platform/test/deployments.integration.test.ts
```

The pure tests exercise deterministic local behavior where infrastructure would add no confidence.

The PostgreSQL tests use real PostgreSQL 18 through Testcontainers and should remain real-database tests.

### Preserve justified narrow test doubles

Some mocks are appropriate because the real dependency would make the specific test unsafe, destructive, nondeterministic, or unable to produce the edge case being tested.

Examples:

```text
sandbox-github-outbound.test.ts
```

Credential stripping, malicious redirects, and fail-closed routing should continue to use a controlled outbound boundary so the test can prove credentials are never forwarded.

Similarly, request-shaping tests in `github-client.test.ts` may keep a narrow fake Octokit request boundary. They are local client-behavior tests, **not** evidence that GitHub provider behavior works.

Do not expand these fakes into general fake GitHub/Sandbox implementations.

## 1. Replace fake Durable Object storage with real workerd Durable Objects

Adopt Cloudflare's current official Workers Vitest integration (`@cloudflare/vitest-plugin`) for Worker-runtime tests.

Do not use the deprecated pool package when the current plugin is available.

Split the current coordinator coverage into two scopes if helpful:

```text
coordinator-lease.test.ts
→ pure lease-state algorithm
→ explicit synthetic time is appropriate

coordinator.runtime.test.ts
→ ProjectCoordinator through a real APP_COORDINATOR Durable Object binding
→ real Durable Object storage/transactions in workerd
```

The runtime test must not instantiate `ProjectCoordinator` with a hand-written fake `DurableObjectState` or fake transaction implementation.

Prove at least:

- concurrent acquires against one real coordinator object serialize correctly
- the first caller acquires and later callers wait in FIFO order
- invalid/double release does not unlock the queue
- release allows the next waiter to acquire
- two different app coordinator IDs operate independently
- state survives Durable Object eviction/re-instantiation where supported by the official test API
- the real binding and class declared in Worker configuration are the code under test

Use Cloudflare's official Durable Object test APIs such as `env` / `evictDurableObject` where appropriate.

## 2. Remove the hand-written `cloudflare:workers` runtime shim where possible

The current Node test configuration aliases `cloudflare:workers` to:

```text
apps/platform/test/cloudflare-workers.ts
```

That shim exists primarily to let Worker-specific modules import under Node.

Once Worker-runtime tests use the official Cloudflare Vitest plugin, remove this shim and alias if no legitimate Node-only test still requires it.

Do not replace it with another home-grown workerd/Miniflare abstraction.

If a remaining Node/Testcontainers test imports a large Worker entrypoint only because of test structure, prefer moving that test to the Worker-runtime test project or importing the narrower domain module it actually tests.

## 3. Add a dedicated local Worker-runtime test lane

Keep Node/Testcontainers tests and workerd tests separate enough that each environment is obvious.

A reasonable shape is:

```text
focused Node tests
PostgreSQL 18 Testcontainers tests
Workers runtime/workerd tests
real-cloud tests (Task 12, not ordinary CI)
```

Use an additional Vitest project/config if needed rather than forcing every test into one runtime.

The exact filename convention is flexible, but something like this is acceptable:

```text
*.test.ts
*.integration.test.ts
*.runtime.test.ts
*.cloud.test.ts
```

Naming must not drive architecture; dependency fidelity does.

`corepack pnpm check` must run all deterministic local lanes, including workerd tests and Testcontainers tests.

## 4. Move Worker HTTP/runtime assertions out of Node-only simulation

Review:

```text
apps/platform/test/http.test.ts
apps/platform/test/http.integration.test.ts
apps/platform/test/preview-security.test.ts
```

Move assertions that are specifically about Worker/runtime routing into the workerd-backed lane.

At minimum run real Worker-runtime coverage for:

- `/health`
- unknown platform API route and Problem Details response
- request/operation correlation headers at the Worker HTTP boundary
- API hostname vs Sandbox preview hostname separation
- preview routes not being reachable from the platform origin
- platform routes not being reachable from the Sandbox preview origin

Where appropriate, use the Workers Vitest integration for direct Worker tests or Wrangler's official `createTestHarness()` for built-Worker integration tests.

Prefer official Cloudflare tooling over calling Hono `app.request()` when the invariant being tested is specifically Worker-runtime behavior.

Do not force PostgreSQL-backed auth tests into workerd if doing so requires building a second fake database architecture. Keep Testcontainers as the PostgreSQL truth. If a Worker-runtime + Hyperdrive test is added, it must still reach real PostgreSQL, not an in-memory substitute.

## 5. Keep preview sanitizer tests focused, but add runtime coverage around them

The direct `SandboxProxyHandler` tests that inspect the forwarded `Request` are useful security tests.

Keep the narrow fake upstream for assertions such as:

```text
Authorization stripped
cookies stripped
x-vibeeasy-* stripped
Cloudflare identity headers stripped
reserved Set-Cookie blocked
websocket Upgrade preserved
```

Those tests intentionally need a controlled receiver so they can inspect exactly what would be forwarded.

However, move the higher-level hostname/routing portion of `preview-security.test.ts` into the Worker-runtime lane so the actual Worker routing configuration/module execution is exercised.

Do not create a deep fake Sandbox filesystem/process implementation just to make preview tests broader.

Actual Sandbox container/hydration/HMR behavior remains the responsibility of Task 12's real-cloud golden E2E.

## 6. Tighten `sandbox-hydration.integration.test.ts`

This test correctly uses real PostgreSQL, but it currently relies heavily on fake `WorkspaceManager` and fake `SandboxInstance` call counts.

Keep a narrow remote-Sandbox boundary because ordinary CI should not require a real Cloudflare account/container for every service test.

But improve the design so tests focus on semantic behavior rather than mirroring implementation details.

Preserve meaningful assertions such as:

```text
observation-only operations do not wake/hydrate compute
operations that require a checkout do hydrate before use
repository identity passed to the Sandbox boundary is correct
unknown command outcome remains inspect-first
missing repository metadata fails before provider/Sandbox work
telemetry excludes customer output
```

Avoid adding more assertions like "method X called exactly once" when the count is not itself a product invariant.

Use table-driven cases where multiple operations share the same semantic rule.

Do not build an elaborate fake filesystem/process/Git implementation. Real cold recovery and Git hydration are proven by Task 12.

## 7. Keep `apps.integration.test.ts` real where it matters

`apps.integration.test.ts` already exercises:

```text
real PostgreSQL
real migrations/schema
real AppsService
idempotency persistence
membership authorization
repository metadata persistence
provider-failure recovery
```

Keep that high-fidelity local state path.

A narrow fake GitHub provisioner is acceptable here because the test is proving VibeEasy durable behavior around a provider call.

Do not replace the real database with a repository mock.

Do not interpret this test as GitHub provider verification; Task 12 is the real provider path.

## 8. Keep provider mocks honest

For:

```text
apps/platform/test/github-client.test.ts
apps/platform/test/sandbox-github-outbound.test.ts
apps/dispatch/test/index.test.ts
```

retain only the mocks needed to test local routing/request/security logic.

Do not describe them as proving GitHub, Workers for Platforms, or Cloudflare provider behavior.

The real-provider truth remains:

```text
GitHub + Sandbox development loop → Task 12 real-cloud golden E2E
Workers for Platforms dispatch/deployment → production deployment acceptance
```

If this review exposes an important provider assumption not covered by an existing future acceptance task, update that future task in the same change rather than adding a fake for it.

## 9. Add a real local runtime smoke test for the canonical starter

The canonical starter currently gets typechecked/built but has no runtime test.

Add a deterministic local Worker-runtime smoke test using official Cloudflare testing tooling.

Exercise the real starter Worker with local D1 and its committed migration/schema path where applicable.

At minimum prove:

```text
GET /health → 200 + expected status
GET /api/hello → expected response
GET /api/database → succeeds against a real locally simulated D1 binding
```

Do not mock D1.

Do not add test-only application code to the starter just to make the test pass.

Prefer testing the actual starter Worker/config from outside the template if that avoids shipping test-harness dependencies into every generated customer app.

## 10. CI and command contract

Ordinary PR CI should run:

```text
pure/local tests
workerd Worker-runtime tests
PostgreSQL 18 Testcontainers tests
starter local runtime smoke
```

Ordinary PR CI must **not** contact:

```text
real GitHub
real Cloudflare Sandbox cloud infrastructure
real dispatch namespace
production/staging provider resources
```

Those remain explicit real-provider/cloud suites.

Avoid a proliferation of overlapping commands. Keep the default developer path simple:

```bash
corepack pnpm check
```

Add focused commands only when they materially improve iteration, for example:

```text
test:runtime
test:integration
```

## Acceptance criteria

- `ProjectCoordinator` is tested through a real Durable Object binding/storage implementation in workerd
- the fake Map-based Durable Object storage transaction test is removed
- pure lease-state tests remain deterministic and fast
- Worker-runtime HTTP/routing invariants run in the official Cloudflare runtime test environment
- the hand-written `cloudflare:workers` shim is removed if no longer necessary
- PostgreSQL-backed tests continue using PostgreSQL 18 Testcontainers
- no new mock database/repository layer is introduced
- preview security keeps controlled mocks only where inspection of forwarded requests is the purpose of the test
- hydration tests are less coupled to internal call counts and do not grow a fake Sandbox implementation
- the canonical starter has a real local Worker + D1 smoke test
- ordinary `corepack pnpm check` runs all deterministic local test lanes
- ordinary CI remains free of destructive/credentialed real-cloud provider calls
- `corepack pnpm check` passes

## Documentation impact

Update `docs/local-development.md` with the final local test lanes/commands and any new Cloudflare test dependency/setup.

Update `AGENTS.md` only if the implemented runtime-test convention adds a durable rule not already covered by the existing testing philosophy.

Do not rewrite architecture docs merely because the test harness changes.

## Non-goals

- No replacement for Task 12 real-cloud golden E2E.
- No attempt to simulate the entire Cloudflare Sandbox SDK in memory.
- No requirement that every test become E2E.
- No mocking PostgreSQL/D1 merely for speed.
- No real provider calls from ordinary PR CI.
- No broad production-code refactor solely to satisfy the test harness.
- No coverage-percentage project unless a separate product requirement asks for it.
