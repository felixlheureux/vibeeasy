# Task 40 — Architecture Enforcement and Boundary Hardening

**Priority: P0 — early structural hardening before beta surface expansion**

## Goal

Make VibeEasy's important architecture, security, and agent-interface invariants difficult to violate accidentally as the codebase grows.

This is a **targeted structural hardening pass**, not a rewrite and not a Clean Architecture migration.

The task starts only after Task 38 is complete, so canonical public schemas, bounded current reads, and the first MCP contract inventory already exist.

## Why now

The current repository is conceptually well separated, but important boundaries are still conventions:

```text
public AppResource is reused internally for authorization context
Actor belongs to Apps even though it is cross-domain
HeadlessIdeService receives the entire Worker Env
IDE transports strip provider/runtime fields themselves
resource IDs become interchangeable strings after parsing
MCP registrations can omit important effect/retry/output metadata
canonical errors cannot yet expose typed safe recovery details
module-dependency direction is documented but not enforced
```

Once Browser, Code Intelligence, D1 recovery, Deployment orchestration, and maintenance are implemented, fixing these same boundaries would touch far more code.

---

# Required context

Read before editing:

- `docs/code-architecture.md`
- `docs/agent-interface.md`
- `docs/testing.md`
- `docs/task-authoring.md`
- `AGENTS.md`
- the completed Task 38 implementation/tests

---

# Current implementation / starting map

## Inspect first

```text
apps/platform/src/apps/service.ts
apps/platform/src/apps/http.ts
apps/platform/src/apps/mcp.ts
apps/platform/src/auth/**
apps/platform/src/ide/service.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/ide/coordinator-client.ts
apps/platform/src/ide/preview-token.ts
apps/platform/src/ide/http.ts
apps/platform/src/ide/mcp.ts
apps/platform/src/deployments/service.ts
apps/platform/src/mcp/runner.ts
apps/platform/src/mcp/server.ts
apps/platform/src/errors.ts
packages/protocol/src/ids.ts
packages/protocol/src/errors.ts
Task-38 tool/schema inventory tests
```

## Concrete current couplings to remove

### Public resource reused as internal state

`AppsService.get()` currently returns `AppResource`, including `workspace_id`.

`HeadlessIdeService.authorizedApp()` calls that public method and extracts:

```text
appId
workspaceId from app.workspace_id
```

`DeploymentService.create()` also calls `apps.get()` and parses `app.workspace_id` back into an internal ID.

This is the primary internal/public split to fix first.

### Actor belongs to Apps

`Actor` is currently declared in `apps/platform/src/apps/service.ts`, then imported by IDE and Deployment.

Move the type to a neutral auth/platform boundary before future domains copy the dependency.

### Broad Env injection

`HeadlessIdeService` currently receives `Env` and directly uses:

```text
APP_COORDINATOR
SANDBOX_ACCESS_SECRET
SANDBOX_HOSTNAME
```

The service should instead receive the specific capabilities it needs.

### Existing narrow-port pattern to imitate

`DeploymentService` already uses focused external capabilities:

```text
ProductionSource
DeploymentBuilder
ProductionPublisher
```

Use this style as the structural model. Do **not** create a generic provider framework.

### Existing provider-leak example

`WorkspaceRuntime.logs()` exposes `process_id`; `ide/mcp.ts` currently strips it in the transport.

Move this sanitization into the application-service/product-result boundary so every transport receives safe results.

---

# Locked decisions / invariants

1. Keep the modular TypeScript monolith.
2. Keep vertical domain ownership.
3. REST/MCP remain thin adapters over application services.
4. Direct Drizzle queries inside application services remain allowed.
5. External/provider behavior is abstracted through consuming-domain ports only where it represents a real volatile/security boundary.
6. Public DTOs are not internal authorized/provider state.
7. Application services normalize provider/runtime results before transports see them.
8. Auth principal contains identity, not mutable current project state.
9. Do not build a generic DI container/provider framework/repository layer/CQRS/event bus.
10. Task 38's canonical public schemas remain the public source of truth.
11. Task 39's edit tool must later use the typed tool/error/result infrastructure built here.

## Implementation decisions still open

- exact names: `Principal`, `AccessibleApp`, `AuthorizedApp`, etc.;
- whether `PreviewUrlIssuer` is one function or a tiny interface;
- exact branded-ID syntax/type utility;
- exact typed MCP registration helper API;
- whether architecture checks use a small TS script or another already-present lightweight mechanism.

Choose the smallest implementation that makes the invariant hard to violate.

---

# Expected touch points

## Expected to change

```text
apps/platform/src/apps/service.ts
apps/platform/src/auth/**
apps/platform/src/ide/service.ts
apps/platform/src/ide/coordinator-client.ts
apps/platform/src/ide/mcp.ts
apps/platform/src/ide/http.ts
apps/platform/src/deployments/service.ts
apps/platform/src/mcp/runner.ts
apps/platform/src/mcp/server.ts
apps/platform/src/errors.ts
packages/protocol/src/ids.ts
packages/protocol/src/errors.ts
Task-38 MCP/tool contract inventory code/tests
relevant unit/integration tests
```

Likely additions:

```text
apps/platform/src/auth/principal.ts
small IDE-owned coordinator/preview capability definitions or adapters
small MCP tool-definition registry/helper
architecture-check script/test
```

## Do not change in this task

```text
database schema unless a compile-time/internal ID split truly requires no-schema code only
OAuth product behavior
personal workspace semantics
apps lifecycle semantics
source editing behavior
browser/code/deployment workflow features
Cloudflare provider implementation beyond composition required by narrow ports
```

---

# Implementation playbook

## Milestone 1 — separate internal authorized app context from public AppResource

### Deliverable

IDE and Deployment no longer depend on public `AppResource.workspace_id` or other public DTO fields for internal authorization/provider work.

### Implementation direction

In `AppsService`, introduce one focused internal authorization/lookup path, conceptually:

```ts
requireAccessibleApp(principal, appPublicId)
  -> {
       appId: AppInternalId,
       publicId: AppId,
       workspaceId: WorkspaceInternalId,
       name: string
     }
```

Exact name/fields may differ. Keep it minimal.

Then:

1. migrate `HeadlessIdeService.authorizedApp()` to this internal path;
2. run focused IDE tests;
3. migrate `DeploymentService.create()`;
4. run deployment tests;
5. only then simplify public `AppResource` so it contains no field retained solely for internal callers.

Do not duplicate workspace-membership queries separately in IDE and Deployment.

### Validation

Run Apps + IDE + Deployment unit/integration tests.

### STOP-AND-FIX gate

Do not begin Principal/ID/Env work while any internal domain still depends on a public DTO to recover ownership context.

---

## Milestone 2 — move Actor to a neutral Principal boundary

### Deliverable

Apps, IDE, and Deployment import one small neutral principal type rather than `Actor` from Apps.

### Preferred location

```text
apps/platform/src/auth/principal.ts
```

Conceptually:

```ts
export interface Principal {
  userId: string;
}
```

Do not add scopes, current app, workspace, request IDs, telemetry, or provider state unless there is a demonstrated need.

### Migration order

1. add neutral type;
2. update AppsService;
3. update MCP/REST composition;
4. update IDE;
5. update Deployment;
6. remove Apps-owned `Actor`.

### Validation

Typecheck + focused auth/apps/IDE/deployment tests.

### STOP-AND-FIX gate

There should be no remaining import of authenticated actor/principal typing from the Apps domain.

---

## Milestone 3 — introduce high-value typed IDs at internal boundaries

### Deliverable

Compile-time types prevent meaningful accidental resource-ID mixing where values cross public/domain/provider boundaries.

### Implementation direction

Start narrowly with IDs already involved in the previous milestone:

```text
AppId            public encoded ID
AppInternalId    parsed UUID
WorkspaceInternalId
DeploymentInternalId if naturally touched
```

Keep runtime `parseId`/`encodeId` canonical.

Prefer parser helpers that return branded/opaque types rather than broad casts scattered through services.

Do not brand ordinary strings such as names, paths, branches, or URLs.

### Validation

Add type-level/runtime tests where meaningful and ensure existing service signatures compile without pervasive `as` casts.

### STOP-AND-FIX gate

If the branded types require widespread unsafe casts, simplify the design before continuing.

---

## Milestone 4 — remove full Env from HeadlessIdeService

### Deliverable

`HeadlessIdeService` receives only the capabilities it needs, not the entire Worker `Env`.

### Existing behavior to preserve

The service currently uses Env for:

```text
APP_COORDINATOR → serialized app lease
SANDBOX_ACCESS_SECRET + SANDBOX_HOSTNAME → signed preview URL
```

### Preferred seams

Conceptually:

```ts
interface WorkspaceCoordinator {
  serialized<T>(appId: AppInternalId, action: () => Promise<T>): Promise<T>;
}

interface PreviewUrlIssuer {
  issue(appId: AppInternalId): Promise<string>;
}
```

The exact shape can be smaller, e.g. injected functions, if that is clearer.

Use existing `withAppLease()` and `createWorkspaceToken()` inside composition/adapters rather than rewriting their behavior.

### Migration order

1. define consuming-domain capability shape;
2. adapt current coordinator implementation;
3. adapt current preview-token/hostname implementation;
4. update `HeadlessIdeService` constructor;
5. update HTTP/MCP composition/tests;
6. remove `Env` import from `ide/service.ts`.

### Validation

IDE unit/integration/runtime tests plus typecheck.

### STOP-AND-FIX gate

`HeadlessIdeService` must not retain broad access to Worker bindings after this milestone.

---

## Milestone 5 — make application services the provider-leak firewall

### Deliverable

REST/MCP consume safe product-level IDE results. They no longer independently strip provider/runtime identifiers.

### First concrete migration

Current runtime result:

```text
WorkspaceRuntime.logs()
→ process_id + stdout/stderr/status
```

Current MCP transport strips `process_id` itself.

Change the application-service boundary so, conceptually:

```text
runtime.logs()        -> RuntimeLogs (internal)
HeadlessIdeService.logs() -> WorkspaceLogs (safe)
REST/MCP              -> serialize WorkspaceLogs directly
```

Do the same for process-list internal IDs/PIDs where transports currently strip them.

Do not delete useful product-level state such as status/command/cwd solely because it originated from Cloudflare.

### Validation

Tests should prove REST/MCP cannot see provider/internal IDs even if the runtime fake returns them.

### STOP-AND-FIX gate

Transport files should not contain duplicate field-stripping logic for the same application result.

---

## Milestone 6 — introduce typed safe public error data

### Deliverable

Canonical errors can expose narrowly typed recovery data without an arbitrary `details` bag.

### Current starting point

`apps/platform/src/errors.ts` currently exposes:

```text
code
title
detail
retry
error_id?
operation_id?
```

### Implementation direction

Extend protocol error definitions with a code-specific data map only for errors that actually need recovery metadata.

Conceptually:

```ts
type ErrorData = {
  "app.slug_conflict": { existing_app_id?: AppId };
};
```

Task 39 may later add edit-specific entries.

Requirements:

- compiler constrains allowed data per code;
- provider causes/bodies never become public data;
- REST and MCP use the same underlying public error result;
- codes with no useful recovery data stay small.

Do not add `Record<string, unknown>`.

### Validation

Focused error tests for allowed and disallowed data shapes.

---

## Milestone 7 — introduce one small typed agent-tool definition path

### Deliverable

Existing MCP tools register through one VibeEasy helper/registry that requires important metadata.

### Build on Task 38

Reuse Task 38's canonical schemas and tool inventory. Do not create another manifest source.

### Required definition metadata

Conceptually:

```text
name
scope
input schema
output schema where structured
effect class
retry/outcome class
description
handler/result summary mapping
```

Consequence vocabulary:

```text
READ
DEVELOPMENT_WRITE
DURABLE_DEVELOPMENT_WRITE
PRODUCTION_WRITE
LIFECYCLE_DESTRUCTIVE
```

Use the existing canonical retry concepts where possible rather than inventing a second taxonomy.

### Implementation order

1. define metadata types + helper;
2. migrate one simple read tool and test generated MCP annotations;
3. migrate Apps tools;
4. migrate IDE tools;
5. delete old parallel registration boilerplate only after parity is proven.

### Important rule

Annotations are descriptive hints. Authorization/scopes remain server-enforced.

### Fake approval guard

Add a normalized schema check that rejects generic agent-controlled approval fields such as:

```text
confirm
confirmed
approved
user_approved
```

unless a specific documented business field is allowlisted.

### Validation

Compile-time tests/registration tests + tool manifest checks.

### STOP-AND-FIX gate

Do not continue if the helper starts absorbing business logic, REST concerns, provider composition, or workflow execution.

---

## Milestone 8 — normalize the checked agent-contract manifest

### Deliverable

Extend Task 38's inventory into one stable normalized manifest containing:

```text
tool name
required inputs
normalized input/output schema shape
scope
effect class
retry/outcome class
MCP annotations
description size
```

Assert:

- no auth-derived/provider-internal inputs;
- no fake approval fields;
- structured tools have output schemas;
- effect/retry metadata agrees with MCP annotations;
- intentional public changes produce reviewable diffs.

Do not snapshot unstable raw SDK serialization.

### Validation

Prove deliberate fixture changes fail the check.

---

## Milestone 9 — architecture dependency checks

### Deliverable

Add one lightweight repository check for the current dependency rules.

At minimum:

```text
transport adapters cannot import provider implementations directly
ide domain cannot import @cloudflare/sandbox except designated adapter modules
deployments cannot import HeadlessIdeService/live IDE implementation
packages/protocol cannot import platform DB/application/provider code
apps/dispatch cannot import platform DB/Auth/IDE/GitHub control-plane code
```

Prefer a readable local script over Nx/dependency-cruiser/IoC tooling.

Integrate into `pnpm check` after it is independently tested.

### STOP-AND-FIX gate

The check must be understandable from its error messages and must not require broad exception lists.

---

## Milestone 10 — trust-boundary regression and docs

### Deliverable

Add focused tests proving source/runtime/provider strings cannot become server/tool instructions or control metadata through the new result/registry path.

Then update implementation truth:

```text
docs/architecture.md
docs/local-development.md if validation commands changed
docs/code-architecture.md only if evidence changed a durable rule
docs/agent-interface.md if public semantics changed
```

Do not claim prompt-injection immunity. Prove only VibeEasy's deterministic boundary.

---

# Verification ladder

Fix failures at each stage:

```bash
corepack pnpm --filter @vibeeasy/protocol test
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
# architecture check
# normalized contract check
corepack pnpm check
```

Use actual post-Task-41 scripts if names differ.

---

# Acceptance criteria

- public App resources and internal authorized app context are separate concepts;
- IDE/Deployment do not parse internal ownership state back out of public DTOs;
- neutral Principal no longer belongs to Apps;
- high-value IDs gain useful type separation without cast-heavy ceremony;
- `HeadlessIdeService` no longer receives full Worker `Env` for coordinator/preview capabilities;
- application services are the provider-leak firewall before REST/MCP;
- canonical errors can expose only typed allowlisted recovery data;
- one small typed MCP tool path requires schema/effect/retry metadata;
- fake agent-controlled approval fields are structurally rejected;
- Task-38 inventory becomes a stable normalized contract manifest;
- architecture dependency-direction checks run in CI;
- no generic provider/DI/repository/CQRS framework is introduced;
- `corepack pnpm check` is green.

---

# Stop condition

Stop when all acceptance criteria are proven, focused/full tests are green, docs match the implemented structure, and no Task-39 editing or later beta feature work remains in the diff.

Do not continue automatically into Task 39.

---

# Non-goals

- No public Apps lifecycle redesign.
- No workspace edit implementation.
- No browser/code/deployment feature implementation.
- No DB schema redesign.
- No microservices.
- No repository layer around Drizzle.
- No CQRS/event bus.
- No IoC/service locator.
- No universal provider abstraction.

---

# Completion report

Report:

```text
Implemented:
- internal/public split
- Principal/IDs/capability boundaries
- safe result/error/tool architecture
- architecture/contract checks

Research:
- any upstream/tooling assumptions that changed

Tests:
- protocol: pass/fail
- unit: pass/fail
- integration: pass/fail
- architecture check: pass/fail
- contract check: pass/fail
- pnpm check: pass/fail

Docs impact:
- exact docs changed

Deviations from task:
- none or concise explanation

Follow-ups intentionally not done:
- Task 39 editing/AX and later product work
```
