# Task 47 — Harden cloud E2E, workspace lifecycle, and auth/runtime boundaries

**Priority:** P0 — implement immediately after Task 12 and before Task 41

## Goal

Keep the real-cloud acceptance coverage proved by Task 12, but replace the E2E-driven runtime/auth/lifecycle scaffolding it introduced with production-quality boundaries that are simpler, deterministic, and reusable by later beta work.

When complete:

```text
real cloud E2E still proves the same product loop
but

Sandbox destruction is a real internal lifecycle capability
not a dynamically deployed public test Worker

auth-specific behavior is tested at the auth boundary
while the golden MCP flow uses the official client OAuth abstraction

workspace cold-start cost is measured by meaningful phases
and optimized from evidence rather than guessed as one "cold start"

Cloudflare SDK failures use typed errors/recovery semantics
instead of string matching / unsafe casts

cloud fixtures own and dispose resources deterministically
without module-level cleanup spaghetti
```

This is a hardening task, not permission to weaken Task 12 or replace real-provider behavior with mocks.

## Why now / dependency

Task 12 was intentionally the first real-cloud acceptance and forced several previously theoretical boundaries to become concrete. That was valuable, but some implementation choices were made under pressure to prove the end-to-end loop and should not become patterns copied by Tasks 24–36.

Task 47 therefore runs **immediately after Task 12 and before Task 41**.

Task 41 should normalize the testing architecture only after the runtime/auth/lifecycle seams used by the cloud suite are structurally sound; otherwise it risks standardizing accidental Task-12 complexity.

Task 47 must preserve:

```text
Task 46 auth/platform Worker separation
Task 43 configuration boundary
Task 12 real-cloud product evidence
```

## Required context

Read before editing:

```text
- AGENTS.md
- docs/code-architecture.md
- docs/testing.md
- docs/agent-interface.md
- docs/platform-infrastructure.md
- docs/external-dependency-research.md
- tasks/12-real-cloud-golden-e2e.md + its completion report/evidence
- tasks/46-separate-auth-worker.md
- tasks/43-centralized-secrets-and-configuration.md
```

Inspect the current code before following any path/example literally.

Cloudflare Sandbox/Containers/Workers RPC, Better Auth/MCP OAuth, and the MCP TypeScript SDK are fast-moving dependencies. Re-check pinned versions and current official docs before coding.

## Current implementation / starting map

Inspect at minimum:

```text
# cloud acceptance
tests/cloud/golden.cloud.test.ts
tests/cloud/auth-boundary.cloud.test.ts
tests/cloud/oauth.ts
tests/cloud/mcp.ts
tests/cloud/fixtures.ts
tests/cloud/browser.ts
tests/cloud/config.ts
tests/cloud/providers/cloudflare.ts
tests/cloud/providers/destructor-worker.ts
tests/cloud/providers/github.ts
tests/cloud/providers/postgres.ts

# workspace/runtime
apps/platform/src/ide/runtime.ts
apps/platform/src/ide/service.ts
apps/platform/src/ide/coordinator-client.ts
apps/platform/src/sandbox/runtime.ts
apps/platform/src/sandbox/ide-runtime.ts
apps/platform/src/sandbox/workspace.ts
apps/platform/src/sandbox/git.ts
apps/platform/src/sandbox/processes.ts
apps/platform/src/sandbox/container.ts
apps/platform/src/index.ts

# auth/resource boundary
apps/platform/src/http/context.ts
apps/platform/src/mcp/server.ts
apps/auth/src/options.ts
apps/auth/src/index.ts
apps/auth/src/pages.ts

# deployment/runtime config
apps/platform/wrangler*.jsonc
apps/auth/wrangler*.jsonc
config/**
```

Known-good patterns to preserve:

```text
- official @modelcontextprotocol/client for MCP protocol traffic
- product application services shared by REST/MCP
- provider-specific cloud assertions isolated under tests/cloud/providers
- Sandbox Git credentials remain outside the untrusted container
- deterministic physical-state recovery is actually proven
- Task 43 typed/config ownership remains authoritative
```

### Current problem/gap — Sandbox destruction

The original Task-12 implementation merely waited for idle state loss. That has now been improved: the current cloud fixture explicitly invokes the Sandbox Durable Object's `destroy()` and waits until the prior container generation disappears.

The lifecycle **semantic is now correct**.

The mechanism is still too complex:

```text
test discovers the container application's owning Worker
→ discovers account workers.dev subdomain
→ writes a temporary Wrangler config
→ generates a bearer token
→ deploys a temporary public destructor Worker
→ binds that Worker to the external Sandbox Durable Object namespace
→ calls the public workers.dev endpoint
→ invokes stub.destroy()
→ polls container instances
→ deletes the temporary Worker
→ deletes temporary Wrangler/config state
```

This creates a test-only deployed resource, requires extra deploy/delete privilege, exposes a temporary public endpoint, duplicates infrastructure discovery, and adds failure/cleanup states unrelated to the product behavior being tested.

Task 47 must keep explicit `destroy()` semantics while removing this temporary public-Worker workaround if current Cloudflare primitives support the cleaner internal path described below.

### Current problem/gap — golden test fixture ownership

`golden.cloud.test.ts` owns mutable module-level variables for:

```text
client
github fixture
user email
workspace id
app id
```

and cleanup behavior depends on those variables having been assigned before a failure.

`runCleanup()` reverses an array of closures rather than resources owning their cleanup lifecycle.

The test works, but resource ownership is implicit and easy to break when another provider/resource is added.

### Current problem/gap — auth flow

`tests/cloud/oauth.ts` manually drives a large portion of OAuth client behavior:

```text
signup
cookie parsing
client creation
PKCE/state
authorization URL construction
sign-in redirect handling
custom sign-in form post
consent HTML inspection
consent post
authorization-code extraction
token exchange
```

This is useful for a focused Better Auth boundary test, but it is too much provider/auth implementation knowledge for the golden MCP product journey.

The official MCP TypeScript client v2 supports `OAuthClientProvider`, OAuth discovery/resource metadata, connect-time `UnauthorizedError`, `finishAuth()`, and reconnect through a fresh Streamable HTTP transport. The golden path should consume those abstractions rather than maintain a second partial OAuth client.

### Current problem/gap — REST session resolution

`apps/platform/src/http/context.ts` currently resolves REST actor identity by forwarding cookie/authorization headers to Auth Worker's `/api/auth/get-session`, then treats any thrown infrastructure error as unauthenticated:

```text
network/auth-service failure
→ catch
→ null
→ auth.required / 401
```

Invalid credentials and unavailable auth infrastructure are not the same state.

The implementation also couples application HTTP context directly to Better Auth's HTTP session endpoint shape.

### Current problem/gap — MCP JWKS boundary

`apps/platform/src/mcp/server.ts` currently adapts a Service Binding JWKS fetch function into `createMcpProtectedRequestHandler` through an unsafe cast equivalent to:

```ts
jwksUrl: jwksFetch as unknown as string
```

Current Better Auth remote-resource-server guidance accepts a canonical JWKS URL and verifies access-token signature/issuer/audience locally. Do not fight that API with a type-system escape.

### Current problem/gap — Cloudflare SDK integration

Current Sandbox/provider code contains several signs that SDK details leaked past one adapter boundary, including:

```text
message-string timeout detection
broad `as any` around Sandbox capabilities
mutating BaseSandbox prototype/static fields
manual lifecycle/provider state polling scattered through test support
```

Keep any unavoidable preview-SDK compatibility workaround inside one documented Cloudflare adapter and cover it with focused tests. Do not normalize monkey-patching SDK base classes as an application pattern.

### Current problem/gap — cold-start semantics

The observed first `workspace.ensure` can take roughly 15–20 seconds, but the current number is not equivalent to Cloudflare container cold-start latency.

The product path may include:

```text
container allocation/readiness
outbound Git policy setup
workspace directory/bootstrap
Git clone/reconcile
dependency materialization from the pre-fetched pnpm store
dev-server process discovery/start
port readiness
HEAD resolution
```

Cloudflare currently documents Container cold starts as often being in the ~1–3 second range, dependent on image size and entrypoint work. Therefore measure each VibeEasy phase before attributing the full latency to Cloudflare.

`SANDBOX_SLEEP_AFTER` is also currently aggressive for an interactive development product. Re-evaluate the current value against closed-beta cost/latency needs rather than treating frequent recreation as inevitable.

### Current problem/gap — repeated workspace hydration

The runtime currently calls workspace hydration before most operations (`read`, `write`, `exec`, `list`, `checkpoint`). Hydration itself repeatedly configures Git access and probes repository state.

This is safe but can turn every normal agent action into bootstrap plumbing.

The runtime should have an explicit **prepared workspace** invariant and a cheap warm fast path while still recovering correctly after a new physical container generation.

---

## Locked decisions / invariants

```text
1. Keep Task 12 real-cloud fidelity; do not replace provider/product assertions with mocks.
2. Explicit Sandbox destruction remains part of recovery acceptance. Do not regress to waiting for idle timeout.
3. `sandbox.destroy()` (or the current supported equivalent) is the authoritative physical-compute destruction primitive.
4. The test must not dynamically deploy a public test-only Worker just to destroy compute once a supported internal path exists.
5. Do not add a public `/test/*`, `/debug/*`, or provider-control HTTP endpoint to platform.
6. Workspace compute lifecycle is a real platform capability, not a test helper concern.
7. Reuse the same internal compute-control capability later for maintenance/recovery instead of inventing a test-only control plane.
8. Provider observation and product/runtime control are separate concerns.
9. MCP JWT verification remains local at the platform boundary through the auth issuer/JWKS contract; no per-request auth DB/session round trip for MCP.
10. The golden MCP journey should use the official MCP client OAuth abstraction; Better Auth-specific page/consent assertions belong in focused auth-boundary tests.
11. REST session verification distinguishes invalid/anonymous credentials from auth-service infrastructure failure.
12. Cloudflare SDK errors are classified from typed/stable SDK error contracts when available, not human-readable error strings.
13. Unknown-outcome mutations are never blindly retried merely because a transport error is retryable.
14. Cold-start/bootstrap timings are operational telemetry, not provider IDs or agent-facing product semantics.
15. Optimize measured bottlenecks; do not add speculative caching/frameworks before phase timings exist.
16. A warm workspace operation must not re-run the complete cold bootstrap path unnecessarily.
17. Resource cleanup is deterministic, idempotent where possible, and ordered by ownership/dependency.
18. No provider/runtime identifier is added to the public MCP/REST contract for test convenience.
19. Task 46 auth/platform ownership and Task 43 config/secrets ownership remain intact.
20. Keep the modular monolith; no generic provider framework, DI container, or new microservice fleet.
```

If current upstream behavior invalidates a mechanism below, preserve these invariants using the current supported mechanism.

## Implementation decisions still open

The implementing agent may choose, based on current code and verified upstream behavior:

```text
- exact `WorkspaceComputeControl` / lifecycle capability name
- whether the internal lifecycle RPC lives on the platform WorkerEntrypoint or a small permanent private ops Worker
- exact local test operator bridge shape for invoking remote Service Binding RPC
- AsyncDisposableStack vs a tiny repository-specific disposable scope for fixtures
- exact workspace prepared-marker representation
- exact cold-start timing field names/internal span structure
- exact sleepAfter value after measured beta cost/latency evidence
- whether the current Sandbox preview version should be upgraded within the pinned compatible preview line to obtain cleaner typed APIs
```

Do not choose a mechanism that requires deploying/deleting a public helper Worker on each test run unless official current Cloudflare limitations leave no cleaner supported path; if that fallback remains unavoidable, document the limitation and minimize it rather than silently accepting the current design.

## Scope

This task includes:

```text
- deterministic Sandbox lifecycle control
- cloud fixture ownership/cleanup
- Task-12 golden-test readability
- official MCP OAuth client usage in the golden path
- focused auth-boundary test ownership
- REST session-verifier boundary
- MCP remote-resource-server JWKS cleanup
- Cloudflare Sandbox error/recovery adapter
- cold-start/bootstrap phase telemetry
- evidence-backed workspace startup/warm-path improvements
- removal of Task-12-specific workaround infrastructure owned by these concerns
```

### Expected to change

```text
tests/cloud/golden.cloud.test.ts
tests/cloud/auth-boundary.cloud.test.ts
tests/cloud/oauth.ts
tests/cloud/mcp.ts
tests/cloud/fixtures.ts
tests/cloud/providers/cloudflare.ts
tests/cloud/providers/destructor-worker.ts (expected removal)
apps/platform/src/http/context.ts
apps/platform/src/mcp/server.ts
apps/platform/src/index.ts if WorkerEntrypoint/RPC is selected
apps/platform/src/ide/runtime.ts
apps/platform/src/ide/service.ts
apps/platform/src/sandbox/runtime.ts
apps/platform/src/sandbox/ide-runtime.ts
apps/platform/src/sandbox/workspace.ts
apps/platform/src/sandbox/git.ts
apps/platform/src/sandbox/processes.ts
apps/platform/src/sandbox/container.ts
focused tests for the above
```

### May change if required

```text
apps/auth/src/options.ts
apps/auth/src/index.ts
apps/auth tests
Cloudflare/Wrangler config needed for private Service Binding/RPC
config/** only for legitimate new internal binding coordinates
cloud-test preflight/config when obsolete destructor permissions/coordinates disappear
docs/testing.md
docs/code-architecture.md
docs/platform-infrastructure.md
docs/local-development.md
```

### Do not change in this task

```text
- product/project lifecycle semantics owned by Task 25
- D1 preview state owned by Task 36
- browser observation owned by Task 28
- production deployment orchestration owned by Task 32
- final broad agent API audit owned by Task 37
- unrelated domain schemas/features
```

## External research questions

Before coding, verify pinned versions and current official answers to these questions.

### Cloudflare Sandbox / Containers

```text
1. On the pinned @cloudflare/sandbox preview line, what is the exact supported `destroy()` API and what state does it guarantee is removed?
2. Which typed errors distinguish "work never started" from "work may have started" (`ContainerUnavailableError`, `OperationInterruptedError`, `RPCTransportError`, stale handles, etc.) and which fields (`retryable`, `retryAfterMs`, `admitted`, reason) are stable?
3. What lifecycle lookups are observational and do not wake compute?
4. What are the current documented cold-start expectations and relevant image/entrypoint factors?
5. What current `sleepAfter` / keepAlive semantics apply to an interactive long-lived Sandbox?
6. Does the pinned SDK expose a supported outbound-handler registration API that removes the current BaseSandbox prototype/static mutation workaround?
```

Official starting points:

```text
https://developers.cloudflare.com/sandbox/1-0-preview/lifecycle/
https://developers.cloudflare.com/sandbox/1-0-preview/errors/
https://developers.cloudflare.com/sandbox/1-0-preview/api/errors/
https://developers.cloudflare.com/sandbox/1-0-preview/processes/
https://developers.cloudflare.com/containers/faq/
```

### Cloudflare internal lifecycle invocation

Verify the cleanest supported path for an external cloud acceptance runner to trigger a **non-public** lifecycle operation on the deployed environment.

Preferred architecture to validate first:

```text
local/CI cloud-test operator
→ local loopback helper / Wrangler dev process
→ remote Service Binding
→ deployed platform/internal ops Worker RPC method
→ platform-owned WorkspaceComputeControl
→ getSandbox(...).destroy()
```

The RPC method is not an HTTP route and is not reachable through workers.dev/custom-domain traffic.

Cloudflare currently documents:

```text
- Service Binding RPC for internal Worker methods
- zero additional Service Binding network overhead between deployed Workers
- remote Service Binding connections from local development
- external Durable Object namespaces through `script_name`
```

Verify exact pinned Wrangler/WorkerEntrypoint behavior before implementation.

Official starting points:

```text
https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/
https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/rpc/
https://developers.cloudflare.com/workers/local-development/bindings-per-env/
https://developers.cloudflare.com/workers/wrangler/configuration/
```

If local→remote Service Binding RPC cannot safely satisfy the test with the current versions, prefer a **permanently deployed private operator service with no public route/workers.dev exposure** over deploying/deleting a public Worker per test run.

### Better Auth / MCP resource server

```text
1. Confirm the exact current `createMcpProtectedRequestHandler` contract for a remote authorization server.
2. Confirm issuer/audience/JWKS URL expectations and JWKS caching/rotation behavior.
3. Confirm that platform can pass the canonical HTTPS JWKS URL directly without a custom fetch-function type escape.
4. Confirm the supported way to resolve a human REST session from a separate Worker and what failures mean invalid credentials vs infrastructure failure.
```

Official starting point:

```text
https://better-auth.com/docs/plugins/mcp
```

### MCP TypeScript OAuth client

```text
1. Confirm current `OAuthClientProvider` + `StreamableHTTPClientTransport` flow.
2. Confirm discovery, resource metadata, client registration/CIMD/DCR behavior for the protocol/profile VibeEasy supports today.
3. Confirm connect-time `UnauthorizedError`, state validation, `finishAuth()`, and fresh-transport reconnect semantics.
4. Determine the smallest browser/callback driver the cloud test must still own after delegating OAuth protocol mechanics to the SDK.
```

Official starting points:

```text
https://ts.sdk.modelcontextprotocol.io/v2/migration/upgrade-to-v2
https://ts.sdk.modelcontextprotocol.io/v2/clients/connect
```

Record concise implementation consequences before editing.

# Implementation playbook

Follow this order unless current code proves a milestone is already correctly implemented.

## Milestone 1 — Make compute lifecycle a real internal capability

### Deliverable

Introduce a narrow application/provider boundary for physical workspace lifecycle, conceptually:

```ts
interface WorkspaceComputeControl {
  destroy(appId: InternalAppId): Promise<void>;
}
```

or the smallest equivalent that fits current architecture.

The Cloudflare adapter performs the supported:

```text
getSandbox(binding, appId)
→ sandbox.destroy()
```

The capability is not added to the ordinary public MCP/REST tool surface merely for testing.

### Implementation direction

```text
1. Put destruction in the platform-owned runtime/provider adapter, not tests/cloud.
2. Give later maintenance/recovery code a legitimate seam to reuse.
3. Expose a non-public internal invocation path using verified Cloudflare RPC/Service Binding primitives.
4. The real-cloud test invokes that internal path through trusted operator infrastructure.
5. Keep provider observation (`instances --json` or supported API) separate and use it only to prove generation loss/replacement.
6. Remove the temporary public destructor Worker and its per-test deploy/delete lifecycle.
```

The current implementation's explicit call to `destroy()` is correct behavior and must be preserved; only its delivery mechanism is being replaced.

### Expected touch points

```text
apps/platform/src/ide/runtime.ts or adjacent lifecycle capability
apps/platform/src/sandbox/ide-runtime.ts / new small lifecycle adapter
apps/platform/src/index.ts if WorkerEntrypoint RPC is used
Wrangler service-binding config if required
tests/cloud/providers/cloudflare.ts
tests/cloud/providers/destructor-worker.ts
focused lifecycle tests
```

### Validate before continuing

Prove locally/deterministically where possible:

```text
- product HTTP routes do not expose lifecycle destroy
- authorized internal RPC reaches the lifecycle adapter
- lifecycle adapter calls Sandbox destroy exactly once
- unknown/invalid app selectors cannot target arbitrary provider namespaces
```

Then prove against development cloud:

```text
running generation A
→ explicit destroy
→ generation A absent/stopped
→ ensure
→ different generation B
```

**Gate:** do not continue while cloud destruction still depends on deploying a public per-test destructor Worker unless official provider limitations were re-verified and documented.

## Milestone 2 — Fix fixture ownership and cleanup ordering

### Deliverable

Replace module-level optional fixture variables + reversed closure arrays with explicit resource ownership.

Preferred shape is conceptually:

```ts
await using world = await CloudAcceptanceWorld.create();
const user = await world.createIdentity();
const app = await world.createApp(user);
```

or a small `AsyncDisposableStack`/repository-specific equivalent.

Do not build a generic test framework.

### Required ownership order

Cleanup must respect dependencies:

```text
browser/page/client handles close
→ running workspace compute explicitly destroyed
→ physical state-loss confirmed
→ GitHub repository/provider resources removed
→ app/workspace/auth fixture rows removed
→ DB/provider clients closed
```

Each resource registers cleanup immediately after successful creation so partial setup failures are safe.

Cleanup failures remain visible without erasing the primary product failure.

### Expected touch points

```text
tests/cloud/fixtures.ts
tests/cloud/golden.cloud.test.ts
tests/cloud/providers/**
```

### Validate before continuing

Add focused deterministic tests for:

```text
partial setup failure
cleanup order
idempotent repeated cleanup where supported
primary failure + cleanup failure reporting
```

**Gate:** no hidden mutable module state should be required to know which resources need cleanup.

## Milestone 3 — Separate OAuth compatibility testing from the golden product flow

### Deliverable

The golden cloud journey authenticates through the official MCP client's OAuth facilities rather than hand-implementing most of OAuth.

Focused auth-boundary acceptance still verifies VibeEasy-specific behavior such as:

```text
auth vs platform origins
protected-resource metadata
issuer/resource binding
sign-in page behavior
consent page behavior
supported CIMD/DCR/client-registration compatibility profile
session continuity where applicable
```

### Implementation direction

Use current supported equivalent of:

```text
OAuthClientProvider
StreamableHTTPClientTransport({ authProvider })
connect()
→ UnauthorizedError
→ browser/callback driver completes human sign-in/consent
→ validate callback state/issuer as required
→ finishAuth(...)
→ reconnect with fresh transport
```

The golden test should not know Better Auth internal endpoint names such as `/api/auth/oauth2/create-client` unless the current official client/profile genuinely requires a VibeEasy-owned adapter for a missing standard capability.

Delete manual OAuth mechanics from the golden path when the official SDK owns them.

### Expected touch points

```text
tests/cloud/oauth.ts
tests/cloud/mcp.ts
tests/cloud/auth-boundary.cloud.test.ts
tests/cloud/golden.cloud.test.ts
```

### Validate before continuing

Prove:

```text
- auth boundary still catches broken sign-in/consent/discovery/resource behavior
- golden MCP client authenticates without direct Better Auth endpoint choreography
- wrong resource/issuer still fails
- callback state validation remains explicit where SDK requires caller validation
```

**Gate:** do not hide auth complexity by weakening the interoperability assertions.

## Milestone 4 — Clean the production auth/resource-server seams

### Deliverable

Introduce one narrow REST `SessionVerifier`/principal resolver boundary and simplify MCP JWT verification to the supported remote resource-server API.

Conceptually:

```ts
interface SessionVerifier {
  verify(request: Request): Promise<
    | { kind: "authenticated"; principal: Principal }
    | { kind: "anonymous" }
  >;
}
```

Provider/network failure throws a canonical internal/unavailable error; it is not silently converted to anonymous.

For MCP:

```text
canonical issuer
canonical audience/resource
canonical HTTPS jwksUrl
→ local JWT verification
```

No `as unknown as string` function masquerading as a URL.

### Implementation direction

If REST session verification needs Auth Worker execution, prefer a typed Cloudflare Service Binding/RPC capability when current Better Auth/session behavior makes that cleaner than replaying its public HTTP route internally.

Do not duplicate Better Auth logic inside platform.

### Expected touch points

```text
apps/platform/src/http/context.ts
apps/platform/src/mcp/server.ts
apps/platform/src/index.ts / auth binding adapter if needed
apps/auth/src/index.ts if typed internal session RPC is introduced
focused auth/resource tests
```

### Validate before continuing

Prove separately:

```text
no credentials → anonymous/401
invalid credentials → anonymous/401
auth service unavailable → canonical 5xx/unavailable, not fake 401
valid session → expected principal
valid MCP token → local JWKS verification succeeds
wrong issuer/audience/resource → rejected
```

**Gate:** no unsafe JWKS type cast remains.

## Milestone 5 — Normalize the Cloudflare Sandbox SDK adapter and recovery model

### Deliverable

One Cloudflare adapter owns preview-SDK specifics and maps them into VibeEasy runtime outcomes.

Use typed current SDK errors where available:

```text
ContainerUnavailableError
  work did not start
  honor retryAfterMs/backoff
  safe to retry the complete idempotent preparation unit

OperationInterruptedError / RPCTransportError
  work may have started
  inspect/checkpoint before repeating mutations

stale process/runtime identity
  old physical generation
  recover from durable app/checkpoint state
```

### Implementation direction

```text
- remove message substring matching such as "did not complete within" when typed SDK errors exist;
- do not leak Cloudflare error classes out of the provider adapter;
- preserve VibeEasy's `execution_outcome: unknown` semantics for admitted/uncertain mutation outcomes;
- research and remove BaseSandbox global prototype/static mutation if a supported subclass/static registration API exists on the pinned preview;
- keep unavoidable preview workaround isolated and documented if current SDK still requires it.
```

### Expected touch points

```text
apps/platform/src/sandbox/runtime.ts
apps/platform/src/sandbox/processes.ts
apps/platform/src/sandbox/container.ts
apps/platform/src/sandbox/ide-runtime.ts
provider/runtime tests
```

### Validate before continuing

Inject representative typed SDK errors in focused tests and prove retry/inspect-first mapping without string matching.

**Gate:** mutation retries must remain consequence-aware.

## Milestone 6 — Measure the real workspace startup path before optimizing it

### Deliverable

Emit internal telemetry for meaningful first-ensure phases.

At minimum distinguish the current equivalents of:

```text
sandbox/container admission/readiness
outbound Git policy/bootstrap
git clone/reconcile
dependency materialization
dev server startup/readiness
remaining orchestration overhead
total ensure duration
```

Do not label the entire 15–20 second path `cloudflare_cold_start_ms`.

Timings should live in telemetry/diagnostics. If current `timings_ms` is exposed publicly only for debugging, remove or demote it from the agent-facing contract unless an existing locked public requirement needs it; coordinate with Task 38 rather than creating a second timing schema.

### Implementation direction

Use a cheap explicit readiness/admission measurement only if current SDK semantics make it truthful and it does not materially distort startup. Otherwise name the phase according to what it really measures.

Capture enough evidence from multiple real cold starts to identify the dominant phase before changing bootstrap behavior.

### Expected touch points

```text
apps/platform/src/sandbox/workspace.ts
apps/platform/src/sandbox/git.ts
apps/platform/src/sandbox/processes.ts
apps/platform/src/ide/service.ts
observability tests / cloud evidence
```

### Validate before continuing

Record several real development cold-start samples with phase breakdown in the completion report.

**Gate:** no speculative optimization milestone begins without the phase evidence.

## Milestone 7 — Add a cheap warm path and evidence-backed startup improvements

### Deliverable

Normal warm workspace operations avoid re-running the full preparation path while a fresh physical generation still self-heals from durable state.

A suitable shape may be:

```text
WorkspaceBootstrapper.ensurePrepared(source)

current generation has matching prepared marker
→ fast path

marker missing/stale
→ configure access
→ hydrate source
→ materialize dependencies if required
→ write prepared marker
```

Because container-local markers disappear naturally on physical replacement, they may provide a simple generation-local readiness cache without inventing global cache invalidation.

Exact mechanism remains open; use the smallest robust approach supported by current SDK/file APIs.

### Candidate improvements to evaluate from measurements

```text
- shallow/single-branch Git clone for development hydration
- reducing unnecessary Git process probes on every read/write/list/exec
- minimizing dependency materialization work when the image store already contains the starter graph
- avoiding redundant process-list calls around dev-server startup
- tuning SANDBOX_SLEEP_AFTER away from the current aggressive value for interactive closed beta
- batching small bootstrap probes where Cloudflare recommends it
```

Do not implement all candidates automatically. Implement only changes that materially simplify the path or improve measured latency without weakening correctness.

### Recovery invariant

After explicit destroy or natural replacement:

```text
prepared marker/local files are gone
→ next meaningful workspace operation rebuilds from durable source/checkpoint
→ public logical workspace identity remains stable
```

### Validate before continuing

Compare before/after real-cloud startup and warm-operation evidence.

Do not set an arbitrary performance SLO in this task; report measured improvement and remaining dominant cost honestly.

## Milestone 8 — Make the golden test read like the product

### Deliverable

`golden.cloud.test.ts` becomes a short product journey whose orchestration does not expose provider plumbing.

Target readability conceptually:

```ts
await using world = await CloudAcceptanceWorld.create();

const user = await world.authorizeMcpClient();
const app = await world.createApp(user);
const preview = await app.ensureWorkspace();

await preview.expectInitialApp();
await app.editSource(...);
await preview.expectHmr(...);

const checkpoint = await app.checkpoint();
await app.destroyCompute();
await app.ensureWorkspace();
await app.expectCheckpoint(checkpoint);
```

Do not create a giant Page Object / E2E DSL hierarchy. A small world/resource wrapper should only own cloud acceptance orchestration and cleanup.

Provider assertions remain explicit when they prove something the product surface cannot prove.

### Expected touch points

```text
tests/cloud/golden.cloud.test.ts
tests/cloud/fixtures.ts
small cloud world/resource helper(s)
```

### Validate before continuing

The test must still prove:

```text
OAuth-authenticated MCP
real GitHub repository durability
real Sandbox development
HMR
exec
checkpoint
REST parity
explicit physical destruction
checkpoint recovery
uncheckpointed edit loss after destruction
replacement generation
provider-ID non-leakage
```

**Gate:** line-count reduction is not the goal; product-story readability and ownership boundaries are.

## Milestone 9 — Re-run Task-12 cloud acceptance on the hardened architecture

### Deliverable

The full configured real-cloud suite passes without the removed workaround infrastructure.

Record:

```text
auth origin
platform origin
Cloudflare Sandbox SDK version/image version
destruction mechanism
cold-start phase samples
before/after total ensure observations
cleanup outcome
```

Task 47 is not complete based only on deterministic tests because the problems being repaired were discovered at the real cloud boundary.

# Cross-cutting implementation rules

```text
- production runtime owns lifecycle semantics; tests only orchestrate/observe them
- no public test-only provider-control endpoint
- no per-test Worker deployment for compute destruction when internal RPC can do it
- official protocol/client libraries own protocol mechanics where available
- provider adapters translate provider-specific errors into VibeEasy semantics
- uncertain mutation outcomes remain inspect-first
- telemetry may expose provider timing internally; agent DTOs stay product-oriented
- no new generic fixture/provider/config framework
- no provider credentials or internal IDs added to public product results
```

# Failure / recovery cases to implement

Design and test the important cases:

```text
- Sandbox destroy called when no container is currently running
- destroy succeeds but provider generation observation lags
- destroy call interrupted/unknown
- ensure immediately after destroy hits container_starting and must back off safely
- old process handle after physical replacement
- read/write on a fresh generation before workspace preparation
- auth service unavailable during REST session verification
- invalid REST session vs unavailable auth service
- JWKS unavailable/rotating vs invalid MCP token
- OAuth callback state/issuer mismatch
- cloud fixture setup fails halfway through resource creation
- primary E2E failure plus cleanup failure
- GitHub cleanup after compute destruction
```

# Tests

Add/adjust the smallest tests at the correct boundary.

Required focused deterministic coverage:

```text
- workspace compute-control adapter
- internal lifecycle RPC is not a public HTTP route
- cloud cleanup ownership/order
- partial fixture setup cleanup
- typed Sandbox error classification/retry semantics
- warm prepared-workspace fast path
- fresh-generation rehydration path
- SessionVerifier valid/invalid/unavailable outcomes
- MCP JWKS remote-resource configuration without unsafe cast
- OAuth helper/provider behavior that remains VibeEasy-owned
```

Required real-cloud evidence:

```text
- explicit destroy of generation A
- provider observation confirms A is gone/stopped
- ensure creates replacement generation B
- checkpointed source survives
- uncheckpointed source does not
- no temporary public destructor Worker is deployed
- startup timing phases are observed
- cleanup removes compute before durable/provider fixture resources
```

Follow `docs/testing.md`; normal `pnpm check` must remain deterministic with respect to external SaaS.

# Verification ladder

Run in this order:

```bash
# 1. focused affected tests
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm --filter @vibeeasy/platform test:integration

# 2. auth focused tests when touched
corepack pnpm --filter @vibeeasy/auth test

# 3. architecture/config checks added by this task
# run exact repository commands implemented for these checks

# 4. full deterministic gate
corepack pnpm check
```

Then configured real cloud:

```bash
corepack pnpm test:cloud
```

A skipped/unconfigured cloud suite is **not** a Task-47 pass.

# Documentation impact

Update only durable contracts that actually change, likely:

```text
- docs/code-architecture.md      # lifecycle/session/provider seam if durable
- docs/testing.md                # cloud world/operator boundary if needed
- docs/platform-infrastructure.md# internal RPC/lifecycle path if deployed architecture changes
- docs/local-development.md      # cloud acceptance operator prerequisites only if changed
```

Do not create a new status document.

Do not copy cold-start measurements into permanent architecture docs as timeless facts; put temporal evidence in the completion report/CI artifact.

# Acceptance criteria

- [ ] Task-12 real-cloud product coverage is preserved;
- [ ] physical Sandbox state is destroyed explicitly through the supported Sandbox lifecycle API;
- [ ] the current per-test public destructor Worker deployment/delete workaround is removed, unless verified current Cloudflare limitations make it unavoidable and that exception is documented;
- [ ] no public test/debug lifecycle HTTP route is introduced;
- [ ] workspace compute destruction exists behind a narrow production-owned lifecycle capability;
- [ ] provider observation is separate from lifecycle control;
- [ ] cloud fixtures own cleanup immediately after resource creation;
- [ ] cleanup destroys compute before deleting its GitHub/DB backing resources;
- [ ] partial setup failure cleanup is deterministic;
- [ ] golden MCP OAuth uses the current official MCP OAuth client abstraction instead of manually owning the full protocol flow;
- [ ] Better Auth-specific sign-in/consent/client compatibility remains covered in focused auth acceptance;
- [ ] REST session verification distinguishes invalid credentials from auth infrastructure failure;
- [ ] MCP remote-resource verification uses canonical issuer/audience/JWKS configuration without unsafe type casting;
- [ ] Cloudflare Sandbox errors use typed/stable error contracts where current SDK supports them;
- [ ] no human-readable provider error string controls retry semantics when a typed error exists;
- [ ] uncertain mutation outcomes remain inspect-first;
- [ ] provider preview-SDK workarounds are isolated behind one adapter and unsupported global base-class mutation is removed when current SDK offers a supported path;
- [ ] workspace first-ensure timings are broken into meaningful internal phases;
- [ ] real evidence identifies the dominant startup costs rather than labeling total bootstrap as Cloudflare cold start;
- [ ] normal warm workspace operations avoid unnecessary full hydration/bootstrap work;
- [ ] fresh physical generations still restore correctly from durable state;
- [ ] `SANDBOX_SLEEP_AFTER` is explicitly evaluated from real beta latency/cost evidence rather than inherited accidentally;
- [ ] golden cloud test reads primarily as a product journey rather than provider/auth implementation choreography;
- [ ] no provider IDs/process IDs are added to the public product contract for tests;
- [ ] focused validation is green;
- [ ] `corepack pnpm check` is green;
- [ ] configured `corepack pnpm test:cloud` passes on the hardened path;
- [ ] docs impact is handled;
- [ ] obsolete Task-12 workaround code owned by this task is removed;
- [ ] no unrelated cleanup is included.

# Stop condition

Stop when Task 12's product evidence passes through the hardened lifecycle/auth/runtime/test architecture and the obsolete workaround paths are gone.

Do **not** continue into:

```text
browser-observation features
D1 persistence
deployment workflow
new product tools
broad testing-folder normalization
full agent-interface redesign
```

Those belong to later tasks.

If measurements reveal a larger performance redesign would be valuable, record it as a follow-up instead of turning Task 47 into an open-ended performance project.

# Non-goals

```text
- No weakening or deleting the real-cloud golden acceptance.
- No public test-only Sandbox destroy endpoint.
- No generic cloud provider abstraction.
- No new microservice fleet solely for tests.
- No custom OAuth implementation when the official MCP client owns the behavior.
- No hard performance SLO invented without product evidence.
- No claim that every 15–20 second first ensure is Cloudflare cold-start latency.
- No long-lived provider IDs in public MCP/REST schemas.
- No Task-41-wide test taxonomy refactor in this task.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
