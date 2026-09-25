# Task 21 — Separate the Headless IDE Domain from Sandbox Infrastructure

**Priority: P1 — execute after Task 07 and before Task 08**

## Goal

Make the VibeEasy headless IDE a first-class product/domain boundary instead of exposing Cloudflare Sandbox as the product abstraction.

Today `SandboxService` owns both:

```text
product/application semantics
- authorization
- app/repository lookup
- workspace state/ensure
- read/write/list
- exec/logs/processes
- checkpoint
- telemetry

Cloudflare-specific execution details
- Sandbox instance creation
- keepalive
- hydration
- file/process primitives
- preview token/origin plumbing
```

The REST API also already exposes `/sandbox` terminology.

That coupling makes the current Cloudflare implementation part of the public product contract and would make a standalone headless-IDE product unnecessarily dependent on one execution provider.

Refactor to this dependency direction:

```text
REST / MCP / future client SDK
            ↓
      Headless IDE domain
      workspace semantics
            ↓
   narrow workspace-runtime port
            ↓
 Cloudflare Sandbox implementation
```

Keep all of this inside the existing `apps/platform` deployable. This is a modular-monolith boundary, **not** a new Worker/service.

## Research rationale

This task follows the monolith-first / bounded-context approach: establish stable business-capability boundaries while refactoring is still cheap, then split physical services only if independent deployment/scaling/ownership later justifies the distributed-systems cost.

The intended standalone product boundary is:

```text
Headless IDE
- remote workspace
- files/edits
- command execution
- processes/logs
- live preview
- checkpointing
- later code intelligence/browser observation
```

Cloudflare Sandbox is an implementation of that product, not its name.

## Target code ownership

Create an explicit headless-IDE domain under something like:

```text
apps/platform/src/ide/
```

The exact filenames are flexible, but ownership must be clear.

A reasonable target is:

```text
apps/platform/src/ide/
├── service.ts          # product/application semantics
├── runtime.ts          # narrow consuming-domain runtime interface/types
└── ...                 # only if concrete behavior justifies more files

apps/platform/src/sandbox/
├── container.ts
├── runtime.ts
├── workspace.ts
├── files.ts
├── processes.ts
├── git.ts
├── proxy.ts
├── tokens.ts
├── coordinator.ts
└── ...                 # Cloudflare/Sandbox implementation plumbing
```

Do not mechanically move every file merely to make the tree look symmetrical.

## Headless IDE service

Introduce one authoritative application service for the IDE surface, for example:

```text
HeadlessIdeService
```

or

```text
WorkspaceService
```

Choose one name and use it consistently. Do not keep `SandboxService` as a second public/application-service abstraction beside it.

The IDE service owns the semantics of:

```text
state / inspect
ensure
read
write
list
exec
logs
processes
checkpoint
```

and later becomes the natural home for:

```text
apply_edits
code intelligence
browser observation
```

It also owns application-level concerns that are not Cloudflare-specific:

```text
authorization through AppsService
loading durable repository/workspace metadata
retry/outcome semantics
telemetry/correlation
coordinator serialization orchestration
mapping provider/runtime failures to VibeEasy errors
```

## Runtime boundary

The IDE service should depend on a narrow runtime capability owned by the IDE domain rather than on Cloudflare SDK types.

Conceptual example only:

```ts
interface WorkspaceRuntime {
  inspect(...): Promise<WorkspaceState>;
  ensure(...): Promise<WorkspaceState>;
  readFile(...): Promise<...>;
  writeFile(...): Promise<void>;
  listFiles(...): Promise<...>;
  exec(...): Promise<...>;
  logs(...): Promise<...>;
  processes(...): Promise<...>;
  checkpoint(...): Promise<...>;
}
```

Do not create a generic `ComputeProvider` / `CloudProvider` abstraction.

The interface should describe exactly what the headless IDE needs today.

The Cloudflare Sandbox implementation may internally continue using:

```text
getSandbox()
WorkspaceManager
SandboxInstance
withKeepAlive
Sandbox file/process helpers
Git outbound policy
```

Those provider/runtime types must not leak into REST, MCP, protocol contracts, or future public clients.

## Serialization from Task 07

Task 07 will already have integrated `ProjectCoordinator` around operations that may hydrate/mutate the physical workspace.

Preserve that behavior during this refactor.

The serialization rule belongs to the IDE/application semantics even if the current coordinator is Cloudflare infrastructure:

```text
authorize
→ acquire per-app IDE/workspace lease
→ runtime operation/hydration
→ release in finally
```

Do not accidentally move locking below a layer where callers could bypass it.

## Public vocabulary

Before Task 08 expands the REST surface, stop exposing the implementation term `sandbox` as the ordinary headless-IDE resource name.

Change the existing pre-beta REST routes from:

```text
GET  /v1/apps/:appId/sandbox
POST /v1/apps/:appId/sandbox/ensure
```

to product vocabulary:

```text
GET  /v1/apps/:appId/workspace
POST /v1/apps/:appId/workspace/ensure
```

Task 08 will add the remaining operations below that same `/workspace` resource.

Because this API is still pre-beta, do not keep legacy `/sandbox` aliases unless there is an actual external compatibility requirement discovered during implementation.

MCP already uses `workspace.*`; preserve that vocabulary.

## Public result vocabulary

Do not leak Cloudflare/Sandbox naming in product result fields when a generic product term is clearer.

In particular, prefer:

```text
preview_url
```

over:

```text
sandbox_url
```

for the live application preview returned by `workspace.ensure`.

Internal Sandbox IDs/provider details remain internal.

## Preview boundary

Preview proxy implementation may remain under `sandbox/` because it currently depends on the Cloudflare Sandbox runtime.

However, the headless IDE returns a VibeEasy preview URL; callers should not need to know which runtime/provider serves it.

Do not rename the dedicated hostname merely for architectural aesthetics. `sandbox.vibeeasy.dev` may remain an infrastructure hostname until a separate product/URL decision changes it.

## Tests

Follow the testing philosophy established by Task 20.

Prove at minimum:

- REST/workspace calls reach the headless-IDE application service, not Sandbox internals directly
- existing authorization and repository lookup behavior is preserved
- cold recovery/hydration behavior is preserved
- observation-only operations still do not wake/hydrate compute
- Task 07 serialization behavior is preserved
- runtime/provider failures still map through the canonical VibeEasy error contract
- public results expose product-level fields and no Cloudflare Sandbox SDK types/IDs
- `/workspace` routes work
- stale `/sandbox` public routes are removed unless explicitly retained for a real compatibility reason

Do not replace real PostgreSQL tests with mocks during the refactor.

## Dependency rule

After this task:

```text
REST/MCP may import IDE application services
IDE may import narrow domain dependencies + its runtime port
Sandbox implementation may import Cloudflare Sandbox SDK
```

But:

```text
REST/MCP must not directly orchestrate Sandbox SDK operations
IDE public contracts must not expose Cloudflare Sandbox types
future deployment code must not import the IDE service to build/deploy production
```

## Documentation impact

Update:

```text
AGENTS.md
docs/architecture.md
docs/README.md ownership map if needed
docs/local-development.md if paths/commands change
```

The durable architecture should explicitly distinguish:

```text
Headless IDE domain
vs
Cloudflare Sandbox runtime implementation
```

## Verification

Run narrow IDE/Sandbox tests first, then:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

## Non-goals

- No new deployable Worker/service.
- No microservice split.
- No alternate Sandbox provider implementation.
- No generic cloud/compute-provider framework.
- No production deployment implementation.
- No new browser/code-intelligence features.
- No `@vibeeasy/client` implementation yet.
