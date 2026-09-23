# Task 40 — Architecture Enforcement and Boundary Hardening

**Priority: P0 — early structural hardening before beta surface expansion**

## Goal

Make VibeEasy's important architecture, security, and agent-interface invariants difficult to violate accidentally as the codebase grows.

This is a **targeted structural hardening pass**, not a rewrite and not a Clean Architecture migration.

Preserve:

```text
modular TypeScript monolith
vertical product domains
REST/MCP thin adapters
Drizzle directly in application services where appropriate
narrow external/provider ports
Cloudflare deployment model
PostgreSQL durable state model
GitHub source model
```

Implement the enforcement rules in `docs/code-architecture.md` where the current repository can benefit immediately.

The design principle is:

> Enforce an invariant at the lowest practical layer: types/module boundaries first, then application-service APIs, runtime validation, architecture tests, and finally documentation for judgment-based rules.

## Existing structural problems this task addresses

The current repository is conceptually well separated but several important boundaries remain conventions rather than enforced structure.

Examples:

1. `AppResource` is a public representation but contains `workspace_id`; IDE and Deployment consume it internally to recover ownership context.
2. `Actor` is defined in the Apps domain even though Apps, IDE, Deployment, Browser, Code Intelligence, and future domains all need authenticated principal context.
3. `HeadlessIdeService` receives the full Cloudflare `Env`, allowing application code to reach coordinator bindings, preview secrets/hostnames, and future unrelated provider configuration directly.
4. Runtime results may contain provider/internal fields such as process IDs and transports currently remember to remove them independently.
5. Public/internal resource identifiers are ordinary strings after parsing, so different internal IDs can be mixed accidentally at compile time.
6. MCP tool definitions can currently omit or inconsistently declare output/effect/retry metadata.
7. MCP result construction currently accepts arbitrary values and historically duplicated full structured JSON into text.
8. Output bounds are often adapter-local rather than guaranteed by application-level result contracts.
9. Important dependency-direction rules are described in docs but not mechanically checked.
10. Canonical errors have typed codes/retry classes but no constrained code-specific safe recovery-data model.

## 1. Separate internal authorized app context from public app resources

Refactor Apps authorization/lookup so other application domains do **not** need a public `AppResource` merely to obtain internal ownership/provider context.

Introduce a small internal representation, naming as appropriate, conceptually:

```ts
type AccessibleApp = {
  appId: AppInternalId;
  publicId: AppId;
  workspaceId: WorkspaceInternalId;
  name: string;
};
```

The exact fields should be the minimum actually required by consumers.

Requirements:

- IDE/Deployment consume an internal authorized app context or focused AppsService authorization method;
- public `AppResource` is mapped deliberately from internal/database state;
- ordinary public app resources no longer need `workspace_id` merely for internal callers;
- repository/provider identity remains separately trusted internal state unless a focused internal context genuinely needs it;
- authorization remains centralized and fail-closed;
- do not duplicate membership queries independently across every domain.

Avoid a giant universal `AppContext` carrying all future provider state.

## 2. Move authenticated principal to a neutral boundary

Move `Actor`/principal typing out of `apps/service.ts` into a neutral platform/auth-owned module, e.g.:

```text
apps/platform/src/auth/principal.ts
```

Keep it intentionally small.

Conceptually:

```ts
type Principal = {
  userId: UserId;
};
```

Requirements:

- Apps, IDE, Deployment and future Browser/Code domains import the neutral principal type;
- principal contains authenticated identity, not mutable project/session state;
- OAuth scopes remain adapter/delegation authorization context where appropriate;
- app/workspace membership remains server-side domain authorization.

Do not turn this into an elaborate request-context object.

## 3. Replace broad `Env` injection in application services with narrow capabilities

Refactor application services that currently receive the complete Worker `Env` when they only need a few capabilities.

For Headless IDE, introduce narrow consuming-domain capabilities as justified, conceptually:

```ts
interface WorkspaceCoordinator {
  serialized<T>(appId: AppInternalId, action: () => Promise<T>): Promise<T>;
}

interface PreviewUrlIssuer {
  issue(appId: AppInternalId): Promise<string>;
}
```

Exact names/shapes may differ.

Requirements:

- Cloudflare bindings/secrets/hostnames stay in composition/provider adapters;
- `HeadlessIdeService` cannot arbitrarily access unrelated Worker bindings/configuration;
- preserve existing AppCoordinator behavior and preview-token semantics;
- do not create tiny interfaces around ordinary pure helpers solely for symmetry;
- apply the pattern to other services only where a real provider/runtime capability boundary exists.

## 4. Make application services the provider-leak firewall

Normalize provider/runtime results inside application services before REST/MCP see them.

Example target:

```text
WorkspaceRuntime.logs()
→ internal RuntimeLogs with process/provider metadata
→ HeadlessIdeService.logs()
→ safe WorkspaceLogs
→ REST / MCP
```

Requirements:

- transport adapters no longer independently strip the same provider/internal fields;
- safe application result types deliberately omit provider IDs/tokens/runtime implementation IDs;
- provider raw response/error payloads remain internal;
- future adapters can consume safe product results without memorizing redaction rules.

Do not hide diagnostically useful **product-level** state merely because it originates from a provider; normalize it into VibeEasy semantics.

## 5. Introduce branded/opaque IDs where they prevent meaningful mistakes

Extend `packages/protocol` ID helpers/types so high-value identities are not all interchangeable strings after parsing.

Candidate types:

```text
AppId / AppInternalId
WorkspaceId / WorkspaceInternalId
DeploymentId / DeploymentInternalId
```

Requirements:

- wrong resource kinds remain rejected at runtime;
- TypeScript prevents accidental cross-resource internal-ID use in high-value provider/domain boundaries;
- public parsing/encoding remains canonical and centralized;
- avoid pervasive casting;
- do not brand ordinary paths/names/strings with no meaningful confusion risk.

## 6. Introduce one small typed agent-tool definition layer

Build on Task 38's canonical schemas/tool inventory.

Create a focused VibeEasy MCP tool-definition helper/registry that requires each tool to declare, where applicable:

```text
name
scope
input schema
output schema
effect/consequence class
retry/outcome class
description
handler / result summary mapping
```

Suggested consequence vocabulary from `docs/code-architecture.md`:

```text
READ
DEVELOPMENT_WRITE
DURABLE_DEVELOPMENT_WRITE
PRODUCTION_WRITE
LIFECYCLE_DESTRUCTIVE
```

Suggested retry/outcome metadata should map to the existing canonical concepts rather than invent a second taxonomy.

Requirements:

- derive MCP annotations only when the mapping is truthful;
- forgetting required metadata should be a compile/test failure;
- registry/tool inventory is inspectable by Task 37 and AX tooling;
- no business logic in the registry;
- no generic framework for REST/routes/workflows/providers.

## 7. Structurally prohibit fake human confirmation parameters

Add a schema/contract regression rule that ordinary agent tools may not introduce generic caller-controlled confirmation fields such as:

```text
confirm
confirmed
approved
user_approved
```

for the purpose of representing human approval.

If a domain genuinely has a business field with similar wording, explicitly allow/document it rather than weakening the rule globally.

Host/human approval belongs outside the agent-generated intent payload through the applicable client/protocol approval mechanism or a human-owned control-panel action.

Tool consequence annotations/classification remain descriptive; authorization remains deterministic server-side.

## 8. Move bounded output into application contracts

Task 38 establishes bounded existing MCP reads. This task establishes the reusable structural shape future domains must use.

Add explicit public/application value contracts where justified, e.g.:

```ts
type TextSlice = {
  content: string;
  start_line: number;
  end_line: number;
  total_lines: number;
  truncated: boolean;
};

type Page<T> = {
  data: T[];
  next_cursor?: string;
};
```

Exact schema may differ.

Requirements:

- bounds/default limits are owned by application semantics, not only adapters;
- source reads expose useful ranges/continuation;
- logs/process lists return bounded safe product results;
- future Browser/Code/Deployment domains reuse canonical bounded concepts where semantically appropriate rather than each inventing incompatible pagination/truncation metadata;
- no one universal pagination type if cursor semantics genuinely differ.

## 9. Typed safe error details

Extend the canonical error system with code-specific structured safe recovery data where it materially helps agents.

Do **not** add:

```ts
details: Record<string, unknown>
```

or another provider-dump escape hatch.

Prefer a compile-time mapping, conceptually:

```ts
type ErrorData = {
  "edit.context_ambiguous": {
    path: string;
    match_count: number;
  };
  "app.slug_conflict": {
    existing_app_id?: AppId;
  };
};
```

Requirements:

- only allowlisted safe data becomes public;
- provider causes/response bodies never enter public error data;
- REST and MCP serialize the same underlying structured recovery data;
- codes without useful safe data remain simple;
- do not create verbose error payloads merely because typed details are possible.

Task 39 may add edit-specific codes/data after the edit contract is benchmarked.

## 10. Architecture import-boundary tests

Add a lightweight script/test that inspects source imports and fails on forbidden dependency direction.

At minimum enforce currently relevant rules:

```text
apps/*/http.ts and apps/*/mcp.ts
  → cannot import Sandbox/GitHub/Cloudflare provider implementation clients directly

apps/platform/src/ide/**
  → cannot import @cloudflare/sandbox directly except designated adapter/provider modules

apps/platform/src/deployments/**
  → cannot import HeadlessIdeService/live IDE implementation

packages/protocol/**
  → cannot import @vibeeasy/db, apps/platform application code, or provider SDKs

apps/dispatch/**
  → cannot import platform DB/Auth/IDE/GitHub/control-plane provider code
```

Keep the check understandable and repository-local.

Do not add Nx, dependency-cruiser, an IoC container, or a large architecture framework unless the simple check proves insufficient.

## 11. Checked normalized agent-contract manifest

Extend Task 38's inventory into a normalized checked manifest or equivalent deterministic assertions containing:

```text
tool name
required inputs
input schema fingerprint/normalized shape
output schema presence/normalized shape
scope
effect class
retry/outcome class
annotations
description size
```

Use it to assert at least:

- auth-derived/provider-internal fields are absent from ordinary agent inputs;
- public effect/retry metadata and MCP annotations are consistent;
- no generic fake-approval field is introduced;
- structured tools have output schemas where required;
- intentional breaking contract changes are visible in review;
- context/schema growth is measured.

Avoid a giant opaque snapshot that changes due to irrelevant SDK serialization details.

## 12. Public contract evolution guardrail

Encode the policy from `docs/code-architecture.md` into review/tests where practical.

Before external beta:

```text
intentional breaking changes are allowed while foundation work is active
```

Once external clients consume the beta surface:

```text
breaking changes require explicit task/change note + AX/protocol regression evidence
additive changes are preferred
silent semantic changes are prohibited
```

Do not build `/v2`, semantic-version negotiation, or a migration framework now.

A checked normalized contract diff is sufficient for the beta foundation.

## 13. Keep untrusted content outside trusted control channels

Add tests/helpers where practical so returned customer/source/runtime content cannot accidentally be reused as server/tool instructions.

At minimum:

- tool descriptions/server instructions are static/platform-authored, not assembled from source/DOM/log/command output;
- MCP result helper treats returned content as result data, never instruction metadata;
- platform telemetry continues to avoid arbitrary source/DOM/log/command contents;
- provider credentials/tool availability/authorization cannot be affected by returned untrusted strings.

Do not attempt to solve prompt injection inside arbitrary external models with a magical sanitizer. Preserve VibeEasy's trust boundary and deterministic controls.

## 14. Tests

Add focused tests proving the structural properties above, including:

- internal authorized app lookup no longer depends on public `AppResource` fields;
- ordinary public `AppResource` omits internal workspace/provider context;
- neutral Principal is used across Apps/IDE/Deployment boundaries;
- application-service constructors no longer receive broad provider `Env` where narrow capabilities are established;
- REST/MCP receive provider-safe service results;
- typed IDs reject/flag cross-resource misuse where introduced;
- tool definitions require effect/retry/output metadata;
- consequence → MCP annotation mapping is truthful;
- fake confirmation fields fail contract regression checks;
- bounded read/result contracts cannot accidentally return unbounded full content by default;
- typed error details reject undeclared arbitrary data;
- architecture import rules fail on fixture/known forbidden imports;
- normalized public agent-contract manifest is deterministic.

## Documentation impact

When implemented, update in the same change:

- `docs/architecture.md` — implemented internal/public/provider boundary shape;
- `docs/code-architecture.md` only if implementation evidence changes a durable enforcement rule;
- `docs/agent-interface.md` if public tool/result behavior changes;
- `docs/local-development.md` for new architecture/contract test commands;
- `AGENTS.md` with concise implemented boundary rules if needed after the structure exists.

## Verification

Run focused tests plus:

```bash
corepack pnpm --filter @vibeeasy/protocol test
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Run the architecture import check and normalized agent-contract check explicitly.

## Acceptance criteria

- public App resources and internal authorized app context are separate concepts;
- neutral authenticated Principal no longer belongs to Apps;
- Headless IDE application service no longer depends on the full Worker `Env` for capabilities that have narrow ports;
- application services are the provider-leak firewall before REST/MCP;
- high-value IDs gain useful compile-time resource typing without pervasive ceremony;
- one small typed agent-tool definition layer requires effect/retry/schema metadata;
- generic caller-controlled fake approval fields are structurally prohibited;
- bounded outputs are application contracts, not transport-only cleanup;
- canonical errors support constrained code-specific recovery data without arbitrary details bags;
- architecture dependency-direction tests run in CI;
- normalized agent-contract regression evidence exists;
- no microservices, generic repository layer, command bus, CQRS framework, IoC container, or universal provider abstraction is introduced.

## Non-goals

- No broad domain rewrite.
- No generic REST/MCP framework.
- No repository interfaces around ordinary Drizzle queries.
- No CQRS/event-bus architecture.
- No generic operation framework/state machine.
- No new deployable/service boundary.
- No final Task 37 ergonomics audit.
- No source edit implementation; Task 39 owns that.
- No browser/code/deployment feature implementation; their existing tasks consume this foundation.
