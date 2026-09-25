# Code architecture and enforcement guardrails

This document owns the durable **code-structure rules** for `vibeeasy/platform`.

`docs/architecture.md` describes the implemented runtime/product architecture. `docs/agent-interface.md` describes the machine interface seen by agents. This document describes how the codebase should make important architecture/security/product invariants **difficult to violate accidentally** as the platform grows.

The central rule is:

> **Enforce an invariant at the lowest practical layer.**

Prefer, in order:

```text
Type system / module structure
        ↓
application-service API / domain port
        ↓
runtime validation
        ↓
architecture / contract regression test
        ↓
documentation / code-review rule
```

Documentation remains important for judgment-based rules, but a rule that can be enforced mechanically should not depend only on a future engineer or coding agent remembering prose.

The goal is **strong boundaries around volatile, dangerous, external, or public behavior while keeping ordinary business logic direct**.

Do not turn this into ceremonial Clean Architecture.

## 1. Preserve the modular monolith and vertical domains

Keep the current high-level shape:

```text
                    @vibeeasy/protocol
                  canonical public contracts
                           │
                  ┌────────┴────────┐
                  ▼                 ▼
                 REST              MCP
                  │                 │
                  └───────┬─────────┘
                          ▼
                  application services
             Projects / IDE / Deployment / ...
                          │
                   narrow domain ports
                          │
             ┌────────────┼────────────┐
             ▼            ▼            ▼
          GitHub       Sandbox     Cloudflare APIs
```

Do not introduce a new service/deployable merely to express a code boundary.

REST and MCP remain adapters. Application services own product/business semantics. Provider adapters implement narrow consuming-domain ports.

## 2. Public resources are not internal domain state

A public DTO/resource must never be used as the authoritative internal object merely because it already contains convenient fields.

Bad:

```text
database row
   ↓
public ProjectResource containing workspace_id
   ↓
IDE/deployment reuse public ProjectResource to recover internal ownership context
```

Preferred:

```text
database
   ↓
internal authorized project context
   ├── Projects domain
   ├── IDE
   └── Deployment
         │
         ▼
     public mapper
         │
         ▼
  canonical ProjectResource
```

Internal authorized context may contain:

```text
internal project UUID
internal workspace UUID
trusted repository identity
provider resource identity
membership/authorization facts
```

Public resources contain only the fields deliberately allowed by the public contract.

This separation is a **provider/internal-data leak firewall**.

## 3. Authentication principal is cross-cutting platform context, not a Projects type

Authenticated actor/principal types belong in a neutral auth/platform boundary.

The authentication boundary is separated across two deployable Workers:
- `apps/auth` (Auth Worker): acts as the OAuth authorization server and Better Auth instance, managing identities, sessions, and OAuth tokens. It owns `BETTER_AUTH_SECRET`.
- `apps/platform` (Platform Worker): acts as an OAuth resource server. Its `/mcp` endpoint validates tokens locally using JWKS caching without database roundtrips. Authenticated REST routes (`/v1/*`) delegate session cookie verification to the Auth Worker via Service Binding or internal HTTP fetch.

Do not make IDE, Deployment, Browser, Code Intelligence, or other domains import `Actor` from the Projects domain.

The principal should remain small. Conceptually:

```text
Principal
  userId
```

Scopes remain transport/delegation authorization context where appropriate; domain membership/access is still verified by application services.

Do not add mutable current-project state to the principal/session.

## 4. Application services receive capabilities, not arbitrary provider environments

Application services should not receive the entire Cloudflare Worker `Env` merely because some required capabilities are stored there.

Prefer narrow dependencies such as:

```text
WorkspaceRuntime
WorkspaceCoordinator
PreviewUrlIssuer
BrowserRuntime
ProductionPublisher
DeploymentBuilder
RepositoryProvisioner
```

Provider composition code may receive `Env` and construct these capabilities.

Application-service code should not be able to casually reach unrelated:

```text
provider credentials
bindings
hostnames
Durable Object namespaces
Cloudflare account configuration
provider SDK clients
```

This rule applies when the narrower capability has a real product/domain boundary. Do not create one-method interfaces around every local helper simply for purity.

## 5. Application services are the provider-leak firewall

Provider/runtime adapters may return internal provider-shaped state to the consuming application service.

REST and MCP should receive **safe product/domain results**, not raw provider objects that each adapter must remember to sanitize.

Preferred:

```text
provider adapter
→ internal provider/runtime result
→ application service maps/normalizes
→ safe product result
→ REST/MCP serialization
```

Avoid:

```text
provider adapter
→ raw result containing provider IDs/tokens/process IDs
→ REST strips field
→ MCP strips field separately
→ future client forgets
```

Provider response bodies, tokens, internal IDs, runtime PIDs/session IDs, repository identities, and similar implementation details must not become ordinary public data accidentally.

## 6. Strongly type high-value resource identities

Runtime public-ID validation remains mandatory.

Additionally, use opaque/branded TypeScript IDs where they prevent meaningful cross-domain mistakes, especially for identities crossing:

```text
public input
→ application domain
→ provider/runtime
```

High-value examples:

```text
ProjectInternalId
WorkspaceInternalId
DeploymentInternalId
ProjectId (public)
DeploymentId (public)
```

Do not brand every string in the codebase. Apply this where mixing two identifiers would compile today but represent a real correctness/security bug.

Parsing a public ID should produce the correct typed internal/public representation through one canonical protocol helper rather than ad-hoc casts.

## 7. Canonical public schemas live in `@vibeeasy/protocol`

When REST, MCP, the control panel, or tests share a semantic public concept, its canonical value/resource schema belongs under explicit domain-owned modules in `packages/protocol`.

Examples:

```text
ProjectResource / ProjectSummary
Workspace read slice
Page<T> / cursor metadata
DeploymentResource
safe structured error data
public enums
```

Transport framing may differ. Semantic validation/result shape should not.

Do not create a generic DTO framework or code generator.

## 8. Agent-tool definitions must structurally declare their contract

Use one small typed tool-definition/registration layer for the VibeEasy MCP surface rather than letting every registration independently omit important metadata.

A tool definition should require the information needed to reason about its public contract, conceptually:

```text
name
scope
input schema
output schema where structured output exists
effect/consequence class
retry/outcome class
description
handler/result mapping
```

The exact API should stay small and explicit.

This layer may derive MCP annotations when the mapping is truthful.

It must **not** become a general workflow/router/framework abstraction.

## 9. Consequence classification is part of the public tool contract

Every agent tool belongs to a product consequence class such as:

```text
READ
DEVELOPMENT_WRITE
DURABLE_DEVELOPMENT_WRITE
PRODUCTION_WRITE
LIFECYCLE_DESTRUCTIVE
```

Not every class needs different infrastructure behavior, but the classification must be inspectable/testable and must produce truthful MCP annotations/approval semantics where supported.

Examples:

```text
workspace.read        → READ
workspace.edit        → DEVELOPMENT_WRITE
workspace.checkpoint  → DURABLE_DEVELOPMENT_WRITE
production.deploy     → PRODUCTION_WRITE
apps.archive/purge    → LIFECYCLE_DESTRUCTIVE
```

Never implement human approval as a caller-controlled boolean such as:

```text
confirm: true
approved: true
```

An agent can generate that value itself. Human/host approval belongs outside the operation's user-intent payload through the applicable client/protocol approval mechanism or an explicit human-owned control-plane action.

The server still enforces authorization regardless of tool annotations/approval UX.

## 10. MCP result construction should make the safe/context-efficient path the default

Structured public data should be validated against its output schema and placed in structured result data.

Model-visible text should default to a concise bounded summary, not a duplicate `JSON.stringify()` of the entire result.

A shared result helper may enforce:

```text
output validation
structuredContent mapping
concise text summary
bounded text
safe canonical error mapping
```

Do not allow this helper to become a generic templating system.

## 11. Bounded output is an application contract

Do not rely only on transport adapters to remember arbitrary `.limit()`, `slice()`, or byte caps.

Any product operation capable of returning large/unbounded data must expose a bounded application-level result contract with a useful default and continuation/range mechanism where appropriate.

Canonical shapes may include concepts such as:

```text
Page<T> {
  data
  next_cursor?
}

TextSlice {
  content
  start_line
  end_line
  total_lines
  truncated
}
```

The exact schema can differ by domain, but the invariant is universal.

Applies to:

```text
source reads
logs
browser DOM/events/network summaries
search results
code references/diagnostics
process lists where large
deployment history
maintenance diagnostics
```

Line numbers/ranges are valid navigation metadata. They are not authoritative mutation identity for focused editing.

## 12. Untrusted external/application content remains data

Customer source, comments, README files, generated-app DOM, browser text, console output, network responses, database rows, package-manager output, command output, and external websites are **untrusted data**.

They must never be promoted into trusted VibeEasy instructions or authorization/control metadata merely because they contain imperative text.

Architecturally:

```text
VibeEasy tool descriptions / schemas / server instructions
                 │
                 │ trusted platform control
                 ▼
                agent
                 ▲
                 │ untrusted data/evidence
                 │
source / DOM / logs / command output / external content
```

Never concatenate untrusted returned content into VibeEasy-generated server instructions/tool descriptions.

Never let untrusted content alter:

```text
OAuth scopes
app/workspace authorization
provider credentials
tool availability
approval classification
resource ownership
security policy
```

The platform cannot guarantee that an external LLM will never follow a malicious instruction embedded in data. VibeEasy's responsibility is to preserve the trust boundary, minimize unnecessary exposure, keep credentials/control deterministic, and avoid turning data into higher-authority instructions itself.

## 13. Typed safe error details only

The canonical error registry may expose structured recovery data, but do not add an unconstrained:

```text
details: Record<string, unknown>
```

provider/error dumping field.

Prefer error-code-specific safe schemas, conceptually:

```text
edit.context_ambiguous
  path
  match_count

project.slug_conflict
  existing_project_id?

quota.exceeded
  limit
```

The compiler/tests should constrain what each public error can expose.

Public error envelopes across REST and MCP are validated against `PublicErrorSchema` and `ProblemDetailsSchema` in `@vibeeasy/protocol`. Where actionable, error definitions carry machine-readable `next_action` guidance (e.g. `authenticate`, `choose_different_name`, `retry_with_backoff`, `inspect_workspace_before_retry`).

Provider response bodies/causes stay internal.

Internal telemetry contracts are similarly typed and schema-validated. Event names map to a canonical event catalog with strict event-specific schemas, safe string/number sanitization, and non-throwing production degradation. Telemetry rejects arbitrary object dumping and never serializes customer source, raw command output, prompts, or provider secrets. Reportable failures emit bounded, redacted internal diagnostic context (`phase`, `provider`, `provider_operation`, etc.) and safe exception identity (`exception.type`, `exception.message`, `exception.stacktrace`, `exception.cause_*`) correlated to the public `error_id`, captured once at top-level boundaries while public error envelopes remain strictly redacted.

## 14. Long-running operation state is domain-owned

Deployment and any future long-running product operation own durable state independently from HTTP requests, MCP sessions, or protocol task objects.

Protocol task/progress/cancellation features adapt onto domain state; they do not become the authoritative operation model.

Cancellation means:

> **request that future work stop where safely possible**

It never means:

```text
operation definitely never executed
external side effects rolled back
provider activation did not happen
```

Domains may use states such as:

```text
queued
running
cancel_requested
cancelled
succeeded
failed
reconciling
```

only where those states reflect real semantics. Do not force one generic state machine across unrelated domains.

## 15. Public contract evolution is intentional

Before external beta, public contracts may still change intentionally while the foundation is being built.

Once external clients consume a tool/resource, do not silently change existing semantics.

Safe/additive evolution normally includes:

```text
add optional input
add output field when consumers tolerate it
add a new tool
relax validation safely
improve wording without changing behavior
```

Potentially breaking evolution includes:

```text
changing what an existing field means
changing status semantics
making an explicit selector secretly session-derived
turning exact edit matching into fuzzy matching
changing retry/outcome meaning
removing/renaming fields/tools
```

During beta, breaking changes may still happen intentionally, but they must be coordinated, regression-tested, documented, and reflected in the checked agent-contract manifest/evidence.

Post-beta, prefer additive evolution.

Never allow silent semantic drift.

Do not build a `/v2` framework or full semantic-version migration system until real product needs justify it.

## 16. Architecture tests enforce dependency direction

Add lightweight CI tests/scripts that inspect source imports and fail on forbidden dependencies.

At minimum enforce rules such as:

```text
transport adapters
  must not import provider implementations/SDK clients directly

IDE application domain
  must not import Cloudflare Sandbox SDK directly

Deployment domain
  must not import HeadlessIdeService or live workspace implementation

packages/protocol
  must not import DB/application/provider code

apps/dispatch
  must not import DB/Auth/IDE/GitHub/provider-control-plane logic
```

Keep this lightweight. Do not introduce Nx or a dependency-injection framework solely for boundary enforcement.

## 17. Checked public-contract manifest

The actual agent tool surface should be serializable into deterministic engineering evidence containing, where applicable:

```text
tool name
required inputs
input schema
output schema
scope
effect/consequence class
retry/outcome class
annotations
description size
```

CI should assert invariant rules against this manifest and make intentional public-contract changes visible in review.

Do not snapshot giant unstable SDK payloads when a small normalized manifest is sufficient.

## 18. Rules that remain judgment-based

Not every useful architecture rule should become a framework/type.

Keep these driven by review + AX evidence:

```text
exact maximum tool count
whether several observation tools should be consolidated
exact patch/edit format until benchmarked
multi-edit batching
exact token/context budgets
dynamic tool loading strategy
whether an MCP Tasks extension improves UX
response-format knobs
```

Do not create abstractions merely so every architecture sentence has a corresponding class/type.

## 19. Explicit anti-patterns

Do not introduce:

```text
repository interface for every PostgreSQL table
command bus / query bus
CQRS framework
domain-event framework
generic BaseService
generic Provider<T>
IoC container / service locator
micro-package per vertical folder
universal Result<T,E> wrapping ordinary code
generic long-running-operation state machine
universal cloud/provider abstraction
```

Direct Drizzle queries inside application services are fine.

Abstract **external side effects, provider/runtime capabilities, public contracts, and high-value trust boundaries**—not every function call.

## 20. Architecture review checklist

For a material new domain/tool/provider integration, ask:

```text
Is this public data or internal state?
Could this public type accidentally expose ownership/provider fields?
Does this service receive more provider capability than it needs?
Should a provider-shaped result be normalized before adapters see it?
Can two IDs be accidentally mixed at compile time?
Is large output bounded at the application layer?
Is returned content trusted control or untrusted data?
What consequence class does the operation have?
What is the truthful retry/cancellation/outcome model?
Does a checked contract/architecture test protect this boundary?
Am I introducing an abstraction because of a real volatile/dangerous boundary, or just for symmetry?
```

When the lowest practical enforcement is cheap and clear, encode it in code/tests rather than relying only on prose.

## 21. Automated architecture and boundary enforcement

VibeEasy enforces structural boundaries deterministically in CI via `scripts/check-architecture.mjs` (tested by `tests/architecture.test.ts` and run as part of `corepack pnpm check`):

1. **Auth & Platform Separation**: Platform product domains (`projects`, `ide`, `deployments`) consume a neutral `Principal` (`apps/platform/src/principal.ts`) and must never import `apps/auth` or Better Auth server implementations.
2. **Public vs Authorized Resource Separation**: Public DTOs (`ProjectResource`) are mapped from internal authorized state (`AuthorizedProject`), preventing internal provider/workspace IDs from leaking to callers.
3. **Narrow Capability Injection**: Services receive narrow capabilities (e.g. `WorkspaceCoordinator`, `PreviewUrlIssuer`) rather than broad Worker `Env`.
4. **Provider Isolation**: Only `apps/platform/src/sandbox/` may import `@cloudflare/sandbox`. IDE and deployment application services stay decoupled from concrete compute SDKs.
5. **Domain Independence**: Deployments domain does not import IDE workspace state or services.
6. **Transport Purity**: HTTP routes and MCP tools do not import database layers directly.
7. **Cross-Runtime Protocol Purity**: `@vibeeasy/protocol` contains pure schemas and definitions without runtime, provider, or database imports.

