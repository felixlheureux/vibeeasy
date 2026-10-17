# Code architecture and enforcement guardrails

## Dependency reuse boundary

Before introducing a manual standard mechanism or copying one into another domain, apply the [dependency and reuse decision](external-dependency-research.md#dependency-and-reuse-decision). Reuse an existing suitable built-in, repository capability or declared dependency through its supported API. Keep domain state, authorization, bounds and external-effect policy at their existing owners; a library does not become a second coordinator or public contract authority.

The current Cloudflare D1/WfP adapters retain bounded no-replay REST transport. The [Cloudflare SDK compatibility review](../discussions/cloudflare-sdk-compatibility-2026-10-17.md) records why SDK 7.3.0 is not adopted: unbounded pre-return error consumption and non-equivalent generated multipart construction would still require custom transport/wire handling. This decision does not prohibit a later evidence-backed supported replacement. Existing [518](../tasks/518-bounded-backend-response-reading.md) still owns shared bounded byte mechanics; no parallel SDK transport or provider framework is added.

## Database connection ownership

`packages/db` exports one connected PostgreSQL mechanism. `createConnectedDatabase` creates a fresh ordinary `pg.Client`, awaits its connection before handing it to Drizzle, and returns a handle whose owner closes it once. `withConnectedDatabase` owns the same lifecycle for one action and reports a completed action’s close failure through the caller’s diagnostic sink. Failed connect closes the attempted client; failed action plus failed close retains both errors and the action as cause. No lazy driver subclass, query scheduler, pool, reconnect or retry exists. Auth and Platform own short invocation scopes; CLI, migrations and local/cloud fixtures hold explicit connected handles for their own lifetime and close before dropping fixture databases. Runtime/source/deployment phases close SQL scopes before native/provider waits through their owning tasks. Domain policy and error capture remain at their accountable owners. The database foundation is part of the undeployed coherent [514](../tasks/514-backend-simplification-plan.md) candidate; [the queue](../tasks/README.md) owns its rollout.


## Deployment observation boundary

`DeploymentService` owns production/inspect/history reads through one deployment-domain mapper. REST and MCP share strict contracts and resource-based Projects authorization. Each operation uses a short read-only repeatable-read PostgreSQL transaction for authorization, pointers, deployment and fixed step state; provider work never participates. Request/tool DB scopes close on settlement. Public selectors/cursors contain canonical public IDs; stored provider/error strings are not copied to resources. The fixed step vocabulary is shared with the database schema, rather than duplicated by transports. Production URL derivation uses the canonical generated-application address contract and the committed environment domain.

This document owns durable **code-structure rules** for `vibeeasy/platform`.

`docs/project-vocabulary.md` owns canonical Project/application terminology. `docs/architecture.md` owns product/runtime architecture. `docs/agent-interface.md` owns the machine interface.

The central rule is:

> **Enforce an invariant at the lowest practical layer.**

Prefer, in order:

```text
type/module structure
→ application-service/domain API
→ runtime validation
→ architecture/contract test
→ documentation/review rule
```

Do not turn this into ceremonial Clean Architecture. Use strong boundaries around volatile, dangerous, external, public, or security-sensitive behavior while keeping ordinary business logic direct.

## 1. Modular monolith + vertical domains

Keep the control plane as a modular monolith until a concrete operational/security/runtime requirement justifies another deployable.

Current direction:

```text
@vibeeasy/contracts
  ↓
REST / MCP / control panel adapters
  ↓
application services
  ├── Projects
  ├── Headless IDE
  ├── Deployment
  └── future capabilities
  ↓
narrow consuming-domain ports
  ↓
Sandbox / Cloudflare/provider adapters
```

Transport adapters do not own business semantics. Provider adapters do not become generic business services.

Project creation uses the shared `ProjectsService.create` through the cookie-session
dashboard adapter and authorized MCP `projects.create`. MCP receives `create` from
`createScopedProjects`; the scope runner enforces `projects:write` before service
admission. Both adapters use one strict semantic creation schema, without caller
Workspace/provider/billing identity. The general REST Project router has no creation
handler, and the dashboard endpoint retains independent cookie/session/origin checks.
MCP manifest, modern/legacy discovery and content-only continuation must agree.

The Projects-owned entitlement resolver accepts only the current PostgreSQL scope
and authorized Workspace identity. It returns internal starter/Database/accounts
inclusion facts, with unknown rights denied for new grants. Creation and Database
enablement hold the Workspace lock through fresh policy admission and commit;
future policy writers must use that lock. No transport owns a second entitlement
check or accepts plan/paid/approval fields. Beta inclusion is immutable server code,
not a billing provider, generic feature factory or second persistence system.
`creationCatalog` projects these rights once through the shared bounded catalog
schema. MCP receives that capability through `createScopedProjects`; neither
transport reconstructs entitlement policy. Dashboard Query filters explicit
unavailable rows for selection. New dashboard code accepts older servers that
already filter unavailable rows. Because old consumers use strict output schemas,
roll out Platform and dashboard together; existing old assets/tabs must refresh.
Local schema imports alone do not prove hosted compatibility.

## 2. Canonical Project domain vocabulary

[project-vocabulary.md](project-vocabulary.md) owns canonical Project/application/Workspace names, the source root and forbidden legacy identifiers. Use that single vocabulary list when changing code, schemas, resources or public contracts. The architecture checker enforces selected high-risk identifiers; legitimate executable/framework/provider application terminology remains valid.

## 3. Public resources are not internal authorized state

A public DTO must not become the authoritative internal context merely because it contains convenient fields.

Preferred:

```text
database + Principal
  ↓
internal AuthorizedProject
  ├── Projects domain
  ├── IDE
  └── Deployment
        ↓
public mapper
        ↓
ProjectResource
```

Internal authorized context may contain trusted internal Project/workspace UUIDs, repository identity, provider ownership, and membership facts.

Public resources contain only deliberately exposed contract fields.

This separation is the provider/internal-data leak firewall.

Diagnostic context follows the same boundary: provider adapters attach small operational fields and preserve the original error as `cause` when applying a semantic wrapper. The canonical error catalog declares whether each code requires, permits, or forbids a cause. `VibeEasyError` enforces that policy at compile time and at runtime. The response boundary captures the exception before public error normalization. `errors.ts` owns `projectPrivateError`, the versioned data-only private graph and redactor. `Telemetry.capture` derives its native Error copy and compatibility fields from that projection; it never spreads arbitrary provider objects, calls SDK getters/toJSON or dumps credentials. Own data descriptors preserve selected primitive codes/status/syscall/request identity. The recognized V8 lazy native stack accessor is read only for native Errors with data-only string name/message descriptors; arbitrary stack accessors are omitted. Projection limits are local implementation safeguards: depth 8, 32 nodes, aggregate fanout 8, text 16 KiB and escaped UTF-8 graph 64 KiB, including a conservative 24 KiB structure/marker reserve (768 bytes per allowed node). These do not change public result or runtime quotas. Capture IDs are cached only after console emission succeeds, scoped to a request family and retained error objects. Independent console/defect attempts never imply hosted delivery; fallback metadata cannot recursively capture itself. The diagnose consumer validates the emitted graph with the same bounds, redacts once at its output boundary and retains legacy incomplete records.

## 4. Principal is neutral cross-cutting context

Authenticated identity does not belong to the Projects domain.

Use a small neutral Principal/request context. Do not import Better Auth server implementation into Projects/IDE/Deployment.

Do not store mutable current Project state in Principal/session context.

Authentication establishes the actor; each application service still proves Project ownership/membership before provider access.

Platform MCP authentication composes `OAuthResourceServer` with the existing Auth Service Binding's narrow `validateToken` RPC. The Auth Worker entrypoint forwards validation to its Cloudflare authorization server; no public token-introspection endpoint is added. Provider types remain internal to these composition seams. Verified `ctx.props.userId` becomes Principal and `ctx.auth.scope` becomes the existing tool runner's scope set. Request URLs remain unchanged so the provider can check the canonical origin/resource. The real Worker execution context is forwarded through host routing; no global fetch patch or local JWT/JWKS verifier participates. Each authorized MCP request keeps its existing DB ownership and started-tool settlement, including streaming cancellation.

Auth owns credentials, admission and session issuance. The architecture guard rejects retired Better Auth MCP/CIMD dependencies/imports, custom CIMD transport/DCR enforcement, PostgreSQL OAuth/JWKS tables and obsolete JWKS configuration. Better Auth human-session core and its Drizzle adapter remain valid in Auth. Platform’s existing session capability separately projects the email-only Account resource; the neutral Principal and global identity response contain no email. Dashboard account queries use the existing private account scope and teardown. Platform has no Better Auth runtime imports; scope denial uses the canonical VibeEasy error while preserving the SDK tool-error presentation. MCP OAuth protocol/storage belong to Cloudflare OAuth helpers in Auth; native pages bridge the Better Auth user/session without reconstructing consent requests from forms. Provider types stay within Auth presentation/composition, outside shared public contracts. Platform's narrow session facade validates canonical bounded credentials and calls Better Auth through its existing Auth capability. The dashboard BFF validates same-origin mutation framing and projects checked host-only HttpOnly cookies with bodyless success. Neither facade nor browser mints credentials. `packages/ui` owns transport-independent credential composition, primitives and theme shared by Auth SSR and dashboard SPA, with no identity/business/provider/Router/Query/Form dependencies. Consumers supply their native or controlled forms and navigation. Generated Auth static assets are checked against the shared source.

Account security reuses the session facade and exact BFF allowlist. Canonical security inputs live in contracts; Better Auth transport fields remain within Platform. Credential-bearing transport errors are replaced by fixed causes before diagnostics. `auth.outcome_unknown` carries `inspect_first` at both public boundaries, never backoff replay guidance. Password values stay in Form and transient requests, outside Query mutation caches, reporting and persistent storage. Route/account guards discard departed callbacks; security submissions do not automatically retry. Password change forwards the rotated HttpOnly cookie, while other-session revocation permits cookie-free bodyless success.

## 5. Application services receive narrow capabilities

Do not pass the complete Cloudflare Worker `Env` into ordinary business services merely for convenience.

Prefer capabilities such as:

```text
WorkspaceRuntime
CodeIntelligenceRuntime
WorkspaceMutationAdmission capability
WorkspaceSourceRuntime
PreviewUrlIssuer
DeploymentPhase
DeploymentPhaseContext
```

Composition/provider code may consume `Env` to construct those capabilities.

The IDE's `CodeIntelligenceRuntime` is separate from `WorkspaceRuntime`. It exposes bounded semantic operations such as outline and diagnostics, never raw LSP methods or process handles. The Sandbox adapter owns the pinned language-server bridge, Project-local TypeScript selection, process-generation checks, shared generation synchronization, and provider-result normalization. ProjectSandbox owns the monotonic source generation under its foreground admission; the service holds one admission across preparation, provider work and the final generation recheck and passes it through the narrow runtime port. REST and MCP call the same authorized IDE service operation.

REST and MCP compose Projects, IDE and deployments. Native browser verification
uses the existing IDE exec/image contracts; there is no remote browser domain,
provider binding or navigation capability in agent results. Workspace ensure keeps
its readiness projection without issuing a signed capability or probing external
preview. The shared optional startup flag defaults false and flows through the
authorized, ProjectSandbox-admitted IDE path to managed runtime startup; human
local startup remains an independently authorized IDE operation. ProjectSandbox owns source/semantic admission and generation.
Retirement follows the [development drain](local-development.md#browser-run-retirement-and-development-drain)
before the separate quota namespace deletion migration.

Production database binding capabilities stay in the deployment domain. They use internal Project/deployment/checkpoint identity and provider-neutral resource references, never Cloudflare binding payloads or public DTOs. Issuance is read-only against exact PostgreSQL migration provenance. Only the WfP adapter encodes and verifies `type: d1`, `name: DB`, `database_id` and explicit binding replacement. Development-domain imports of provisioning and binding capabilities are rejected by the architecture checker.

Candidate publication uses the deployment-owned `ProductionPublisher` and
`DeploymentArtifactReader` capabilities. The domain owns PostgreSQL intent and
single-upload admission; the WfP adapter alone handles script/asset multipart,
short-lived upload JWTs, Cloudflare tags/settings and module-download normalization.
The R2 adapter enforces exact size/digest and build quota before parsing the payload.
No customer code chooses bindings, provider identity or provenance tags. Candidate
receipt/provider references remain internal, outside REST/MCP/control-panel DTOs.

Do not create one-method interfaces around every local helper for purity. Boundaries are for real external/volatile/trust concerns.

## 6. Application services are the provider-leak firewall

Future generated-application runtime capabilities (for example an `@vibeeasy/sdk`) are a separate application-facing boundary from the control-plane client for Projects, workspaces and deployments. They must not depend on IDE hydration, checkpoint/source-backup management, deployment orchestration, control-plane database credentials or dispatch internals. This boundary does not authorize implementing those future capabilities.

Preferred:

```text
provider adapter
→ internal provider-shaped result
→ application service normalizes
→ safe domain/product result
→ REST/MCP/UI serialization
```

Avoid making every transport remember to strip provider IDs, tokens, PIDs, repository metadata, session IDs, or raw provider errors independently.

## 7. Strong IDs where mixing would be dangerous

Use branded IDs where accidental cross-domain mixing is a real bug:

```text
ProjectId
ProjectInternalId
WorkspaceId / WorkspaceInternalId
DeploymentId / DeploymentInternalId
UserId / UserInternalId
```

Do not brand every string.

Public Project parsing/formatting goes through the canonical `prj_...` implementation in `@vibeeasy/contracts`. The same package generates internal UUIDv7 values with the maintained `uuid` v7 export; its VibeEasy prefixes, Crockford encoding and canonical validation remain the public ID authority.

## 8. Canonical public schemas live in contracts

**One semantic public request/result has one Zod schema in `packages/contracts` and schema-derived TypeScript types.** Frontend, BFF, REST/MCP adapters and boundary tests use the same public exports. Separate operations may have different schemas; separate consumers of the same operation must not maintain copies.

```ts
import { z } from "zod";

export const ControlPanelSignInSchema = z.object({
  email: z.email(),
  password: z.string().min(1, "Enter your password"),
});
export type ControlPanelSignInInput = z.infer<typeof ControlPanelSignInSchema>;
```

`z.infer` describes parsed output. Use `z.input`/`z.output` when transforms/defaults make pre/post-parse shapes different. Export useful named boundary types; do not handwrite matching interfaces, derive public DTOs from DB rows/hooks/route implementations/provider SDKs, or create unused aliases for ceremony.

| Shared public contract | Remains with its owner |
| --- | --- |
| Request/response schemas, inferred types, public IDs/enums, semantic field rules and wire bounds | UI-only fields, form state, feedback timing, display models and translation |
| Safe public errors and recovery metadata | Credential verification, authorization, uniqueness, quota/capacity and DB/provider-dependent business rules |
| Reusable fields with genuinely identical meaning | Database records, authorized internal contexts, provider payloads and secrets |

Client validation provides feedback, not trust. Each independently reachable server input validates its untrusted request before service calls/side effects, even when the browser/BFF already checked it. Decode transport framing, apply the canonical schema, and use parsed data. Preserve content-type/body limits, origin/CSRF checks and authorization. Reusing validation at trust boundaries is intentional; copying its definition is not. Do not reparse already-validated values in every internal helper.

Map safe public response fields deliberately and prove shared output-schema conformance at the owning boundary/tests. Browser transport validates received JSON before caching. Neither HTTP 200 nor a TypeScript cast proves validity; no parse-failure-to-empty or fabricated authenticated-success fallback. Validation errors use the existing safe error envelope, not raw issues or payloads containing credentials/customer input.

Contracts remain deterministic and browser-safe: no React/Form/Query state, Node/Worker globals, environment reads, DB/provider/auth-server imports, network calls or business-service refinements. Use public package exports, not `packages/*/src` deep imports. Keep SDK-owned protocol validation with the SDK; name a deliberate VibeEasy subset rather than cloning an upstream protocol or silently narrowing a broader endpoint.

Separate schemas by operation, not frontend/backend. Compose identical field rules; UI-only additions stay local and do not leak into requests. Accepted formats, bounds, normalization/defaults, unknown-key handling and serialization are contract decisions. Preserve established input acceptance or explicitly coordinate changes. Never impose signup password policy on sign-in or normalize passwords. Safe default messages may live in schemas; presentation/localization stays in UI, and behavior uses structured codes/paths rather than message text.

TanStack Form consumes shared Zod validators through Standard Schema. Validation does not replace submitted values with transformed output; parse explicitly at serialization when conversion applies. See the [form contract](control-panel-frontend.md#form-contract). No resolver, separate validation package, generic DTO/codegen SDK or form framework solely to share schemas.

Use a small valid/invalid corpus, direct server requests bypassing client validation, relevant parsed-output/serialization cases and actual producer/consumer integration. Import/schema-identity checks alone are not proof. Shared source does not synchronize deployed versions; check compatibility under section 19. [Testing rules](testing.md#control-panel) distinguish HTTP fixtures from backend proof.

Official references: [Zod parsing/inference](https://zod.dev/basics), [Form validation](https://tanstack.com/form/latest/docs/framework/react/guides/validation), [Form submission](https://tanstack.com/form/latest/docs/framework/react/guides/submission-handling). Verify pinned behavior before migration.

## 9. Agent-tool definitions structurally declare behavior

Tool definitions should require enough information to reason about the public contract:

```text
name
scope
input schema
output schema
consequence/effect class
retry/outcome class
description
handler/result mapping
```

Tool metadata must reflect actual service semantics, not guessed prose.

This layer may derive truthful MCP annotations. It must not become a generic workflow/router framework.

## 10. Consequence classification is a real contract

Examples:

```text
workspace.read         → READ
workspace.edit         → DEVELOPMENT_WRITE
workspace.checkpoint   → DURABLE_DEVELOPMENT_WRITE
workspace.checkpoint   → PRODUCTION_WRITE
```

Human approval cannot be represented by an agent-controlled `confirm: true` field.

Authorization remains server-enforced regardless of host/client approval UX.

## 11. Bounded output belongs at the application boundary

Do not rely on REST/MCP adapters to remember `.slice()`.

Potentially large operations expose bounded application-level contracts with useful defaults and truthful continuation/range semantics where appropriate.

Applies to source reads, logs, browser inspection, search, code references/diagnostics, process lists, deployment history, and maintenance diagnostics.

Apply bounds while producing/normalizing provider data when possible, not after fully materializing it in Worker memory.

For workspace execution, the IDE service owns the validated deadline and output policy. One admitted start issues a native execution identity; later authorized inspect/wait/cancel uses the same Project-bound public selector without source preparation or a second mutation claim. The runtime port carries limits to the Sandbox adapter, which bounds process capture and cursor reads at the byte limit. Provider process IDs and raw failure messages remain behind the adapter.

## 12. Untrusted returned content remains data

Customer source/comments/README, generated-application DOM/text, browser console/network, command/package/test output, customer DB rows, and external websites are untrusted data.

Never let returned content alter:

```text
OAuth scopes
Project/workspace authorization
provider credentials
tool availability
approval/consequence classification
resource ownership
security policy
server instructions/tool definitions
```

The platform cannot force an external model to ignore malicious text, but VibeEasy must preserve authority boundaries deterministically.

## 13. Typed safe errors only

Do not expose unconstrained provider/error dumps such as:

```ts
details: Record<string, unknown>
```

Use code-specific safe detail schemas where needed.

Examples:

```text
edit.context_ambiguous → path + match_count
quota.exceeded         → safe limit metadata
project conflict       → safe Project selector/recovery metadata
```

Public error envelopes stay redacted. Original Error objects, provider bodies and
the private diagnostic graph remain internal. The central `publicError` mapper
selects an optional contracts-owned `explanation`: phase and ordered bounded
cause messages with supported code/status/exit evidence. It reads own data
descriptors without executing getters, omits catalog-only wrapper prose, and
redacts credentials, internal identities/paths, URLs and data-bearing dumps.
The startup owner supplies only its recognized, known-secret-redacted failure
line; raw application streams remain private. Denials and not-found responses
carry no explanation. Unclassified failures without owned runtime context remain
opaque. Missing evidence stays absent; `incomplete` marks omitted/truncated
evidence, not a definitive root cause. Request-owned Telemetry supplies real
request/operation correlation, independently of successful diagnostic delivery.

Telemetry is likewise typed/allowlisted and must not serialize customer source/output/prompts/secrets.
Capture claims an invocation-scoped occurrence ID before attempting either sink;
children reuse it across the selected cause graph even if both sinks fail. The
returned ID is correlation metadata, not local delivery or hosted ingestion proof.
Native callers use the capture receipt's separate console status.

## 14. Long-running operation state is domain-owned

`apps/platform/src/workflows` owns only deterministic internal identity and
Cloudflare instance control. Explicit Workflow classes belong to their domains;
there is no generic payload dispatcher or state machine. Parameters contain only
an immutable canonical internal operation UUID and payload version. Callers own
fresh domain eligibility and durable intent before start, including after
Workflow retention expires. Status projection drops Workflow output and raw
errors; control failures use the canonical inspect-first error boundary with
fixed provider/operation diagnostic labels. There is no event subscription or
unbounded history collection in this foundation.

Deployment orchestration calls one PostgreSQL application-service path with fixed
phase keys. Narrow phase ports execute and inspect effects using immutable internal
deployment/Project/checkpoint identity; phase artifacts stay in phase-owned durable
storage. Workflow results carry only bounded outcome markers. There is no legacy
SHA-selected creation/inline executor. Provider-specific adapters must prove settlement
before reporting safe retry; absent or unknown proof retains `reconciling`. The
activation port owns one admitted KV write and exact read-only reconciliation; guarded PostgreSQL settlement confirms business truth atomically.

Deployment and future long-running operations own durable state independent of HTTP/MCP sessions.

Protocol task/progress/cancellation features adapt onto domain state.

Cancellation means “stop future work where safely possible,” not rollback.

DeploymentService owns public retry/cancel authorization, eligibility, intent and
settlement. Its narrow execution port supplies status, named restart and terminate;
provider composition adapts WorkflowControl. Project/deployment locks are released
before every execution/provider call. Shared phase composition permits exact
inspection without execute. One restart intent belongs to each step attempt;
starting a new attempt clears that marker. Migration `0010_outgoing_switch` adds
request/confirmation timestamps and a confirmed-implies-requested constraint.
Lost restart responses retain intent and require inspection; no blind replay,
execution recreation or arbitrary caller-selected step is admitted. Fresh desired,
cancel and active-pointer gates prevent obsolete retry and preserve an
already-admitted activation's exact confirmation.

Public retry/cancel composition supplies the same phase-failure callback as
Workflow execution. It collects swallowed inspection evidence until the DB scope
closes, then captures through the request-family telemetry owner with actor,
Project, deployment and phase correlation. Secondary scope cleanup joins that
occurrence; later transport capture shares error identity. Workflow admission and
phase composition retain their existing owners. Pure production/inspect/history
reads propagate failures to their transport owner. Activation route inspection
exceptions reach the shared phase catch; stale/absent routes remain quiet unknown.
Restart/terminate plus failed exact status observation retain both causes without
an additional mutation or status call. Diagnostic delivery never changes the
returned reconciling state or durable intent.

Unknown external outcomes may require `reconciling` rather than fabricated failure/cancellation.

Do not force one generic long-running operation state machine across unrelated domains.

## 15. Project coordination and filesystem ownership

Server Sentry adapters belong to Auth/Platform composition. Platform Telemetry
retains shared duplicate identity through children/retries. Contracts own operator
reporting independently of public error classification; Telemetry applies it and
keeps recognized customer compiler failures in their restricted startup sink.
Auth captures original unexpected failures at its HTTP/RPC boundaries and redacts
its native console copy. Its supported Better Auth database factory decorates only
the joined session/user `findOne` read: `auth.session_read` retains the original
exception before upstream session normalization discards its cause. It rethrows
the same exception and reuses request-owned capture/cleanup aggregation for direct
API, HTTP and page consumers; no driver instrumentation or framework logging is
introduced. Each SDK adapter receives a bounded selected exception
copy and a credential-free diagnostic invocation, never a product Request.
LinkedErrors retains cause/aggregate IDs, parents and source relations; outbound
allowlists preserve meaningful redacted types/messages and first-party frame and
debug-ID coordinates while excluding arbitrary payloads/context/locals.
AsyncLocalStorage isolates concurrent captures; client reuse and default/automatic
instrumentation are disabled. Invocation waitUntil retains SDK flush work; the
supported fetch/transport seam reports failures before SDK swallowing, through one
independent nonrecursive console attempt. Deploy tooling alone builds/injects/uploads
maps and hands the exact artifact to Wrangler without rebundling. No general
observability package or alternate product error owner is introduced.

ProjectSandbox owns the Project-keyed foreground mutation record. A claim returns an exact token, epoch, physical generation and operation ID or current busy evidence in one Durable Object decision. No client polling, heartbeat or automatic resubmission participates in admission. Native receivers mark pending activity before an effect and settle only after their local continuations drain; command identity is written atomically with its native intent. The pinned namespace and protected process view establish scoped local writer settlement. External command effects remain uncertain on execution history and never authorize replay. Eviction and physical replacement reconcile exact identities before a conflicting claim.

Explicit local app startup uses the ordinary ensure application/runtime path and
existing source preparation/Project admission. The human-only active-start receiver,
invocation-local restriction and supervisor active-exec mode are deleted. Generic
role generation/identity, descriptor-pinned file access, cancellation, tracked
continuations and source-recovery barriers retain their existing authority.

The IDE has no human preview-start/navigation method, capability issuer or external
status observer. REST/MCP reuse required shared source/process results through one
synchronous projection. Inspection failures propagate without invented cold state.
Platform dispatch accepts only configured API hosts. Native HTTP is private to
semantic operations and local readiness, with fixed ports, no upgrades, bounded
owning-layer consumption and one response-lifetime retirement fence. No generic
public proxy or replacement tunnel exists. Preview-only transport/quotas are gone.

Every admitted mutation attempts exact-token release after success or failure. ProjectSandbox refuses release while native work is pending or unknown and atomically retains one latest completion receipt on clean release. The caller makes at most one fresh-stub completion read after a lost or refused release response. Missing evidence returns inspect-first uncertainty; a known PostgreSQL checkpoint finalization has its own completion classification. Known pre-effect validation errors and settled command failures release promptly. A stale caller cannot mutate under a successor token. No provider call runs inside the admission storage transaction.

Project admission does not retain PostgreSQL clients or DB-backed capabilities. A short pre-admission scope authorizes the principal and public Project selector and returns only the expected internal Project identity. That scope closes before the Sandbox claim. After admission, another scope rechecks current membership and active Project state, requires the same internal identity and persists first-development intent before runtime work. The IDE operation factory is outside that scope; its Project/source/checkpoint ports open and close a client for each SQL phase. Hydration recovery selects the exact SQL pair before provider snapshot verification. Source-backup metadata, snapshot metadata and the checkpoint ledger settle in fresh scopes; manual checkpoint writes lock and recheck membership inside their PostgreSQL transactions. Provider and native waits, automatic checkpointing and idle retirement hold no connected SQL client. REST and MCP share this admission path; MCP discovery allocates no database and started tools settle their independently owned scopes even if the response stream disconnects. Browser composition similarly uses short Project authorization scopes and rechecks identity after its ProjectSandbox admission. No driver pool, keepalive or reconnect loop substitutes for fresh scopes.

The fresh admitted scope also owns the conditional PostgreSQL first-development
transition through `ProjectsService`, before runtime work. It reuses the same
admission and preserves the independent maintenance dirty-state callback. The
transition checks membership/active state at its write boundary; an already-started
fresh authorized row performs no history write. Public resource mapping converts
legacy null to `unknown`; canonical parsing converts an omitted field from an older
server to `unknown`. Neither timestamps nor runtime state may fill missing history.

Workspace clients use one private ProjectSandbox claim helper. It checks incoming request cancellation before admission and detaches the admitted operation from request lifetime. The helper makes one claim, one release and at most one exact completion inspection; busy responses include current operation/execution IDs and retry guidance. Failed or lost claim transport is inspect-first unknown, without automatic retry. Application services do not receive an execution context or hold a SQL client across native work.

The Project source root is `/workspace/project` through `PROJECT_DIR`.

ProjectSandbox alone constructs DirectoryBackup and reinstalls its outbound intercept during running-container setup/reinitialization, before other intercept policy. The gateway is exported through the Sandbox adapter and Worker entrypoint, without public HTTP routing. Internal source-backup record validation and PostgreSQL metadata live in `development-source-backups`; they expose no public backup selector or provider object key. Operation-keyed DO receipts preserve capture identity across lost RPC returns, and PostgreSQL registration converges on that identity without changing checkpoint truth. A completed-record write failure remains uncertain rather than authorizing another capture. The internal source-runtime capability performs local-only Git preparation, stable capture, cold restore and exact inspection; it does not call checkpoint orchestration or repository provisioning. Local Git preparation is shared with the existing Git manager. Capture receipts bind the provider record to the verified Git SHA. Rejected-record retirement persists its exact identity before deletion, so a lost delete response remains inspectable and cannot permit recapture. The runtime owns pre/post source validation and rejects tracked files omitted by backup policy. Restores require an absent runtime-created Project root and preserve any existing target. Native admission tracks SDK helper exit across early cancellation so another writer cannot overlap late helper cleanup.

Application services must not recreate alternate source roots/constants.

ProjectSandbox foreground admission protects VibeEasy-owned mutation sequences; it does not by itself prove filesystem atomicity or eliminate arbitrary background-process races inside the Sandbox. Task 114 owns final release proof for path confinement, symlinks, interrupted writes, unknown write outcome, metadata, bounds, and realistic in-container concurrency.

## 16. Deployment remains independent from live IDE state

Deployment consumes exact durable source, not a mutable IDE workspace.

The deployment domain must not import/use `HeadlessIdeService` internals, live preview state, HMR state, dirty files, or ProjectSandbox admission as its production build source.

Clean build compute may use Sandbox behind a deployment-owned port, but it is not the interactive Project workspace.

The build composition boundary reconstructs `DeploymentPhaseFailure` from the trusted build runner's serialized error code and validated outcome. Workers RPC preserves error properties with the pinned compatibility date but does not preserve custom prototypes. Known terminal failures therefore remain failed; transport or malformed errors remain inspect-first. Exact receipt inspection never repeats build effects.

Production migration tooling emits a private version-1 diagnostic frame separately
from migration SQL/results. The native adapter accepts at most 4 KiB and four
strictly validated failures: owned phase/reason, Node code, SQLite errno, numeric
provider code/status, exit and signal. It excludes arbitrary CLI messages, SQL,
rows and provider bodies. Bounded stdout, exit and stderr observations settle
independently; failed/missing/malformed diagnostics retain explicit partial
evidence and known exit status. The runner captures the existing native origin
record before RPC; composition restores canonical errors/origin correlation.
Apply, independent observation and cleanup/persistence failures remain separate
causes. Neither process evidence nor diagnostic delivery changes synced apply
admission or PostgreSQL provenance, and no uncertain SQL is replayed.

The isolated checked `migration-tooling/runner.mts` owns immutable Git bundle
reading, SQLite authorization and official CLI execution. The migration image
runs it directly; the Builds image imports its same `readBundle` function.
Private build and migration action inputs use inferred types from the checked
`image-tooling/build-migration-inputs/input-schema.mts` schemas. Both images
install locked Zod 4.5.4 beside that trusted schema; schema validation only
checks wire shape, while the runner retains immutable source and SQL policy.
Deployment services retain applicability, admission and settlement policy.

Candidate health retains at most first-distinct/final bounded probe errors and
one terminal summary through the existing deployment capture. Status/type/body/
JSON/schema/transport and cleanup phases stay distinct without health-body or
request-URL retention. The owning production phase supplies explicit overall
deadline provenance; attempt timeout and caller cancellation remain separate.
Health uses the existing 1 KiB contract and original timers/backoff. No per-probe
capture, provider mutation, credential header or old-route change is introduced.

Production serving projection is the dedicated eventually-consistent Workers KV Project route. PostgreSQL retains durable activation intent and `projects.active_deployment_id` as confirmed active business state. Dispatch reads only the canonical route metadata contract and WfP namespace, independently of the control plane. No provider “active version” or latest-candidate heuristic participates.

The D1/publication Cloudflare adapters share one private bounded HTTP response
seam. Error responses retain selected errors[].code/message, HTTP status and a
validated Cf-Ray response identity when supplied; absence, invalid framing and
truncated explanations remain explicit. Raw envelopes/headers/result/source fields
are excluded. Known account, asset and managed-app secrets are redacted before graph byte
budgets and before exceptions leave the provider adapter, using the canonical selected graph rather
than provider object dumps. Read/decode/cleanup errors remain secondary to the
known HTTP result. Publication inspection returns mismatch only for verified
content/settings differences; inability to parse/inspect remains unknown with its
cause. No diagnostic enrichment introduces another mutation or inspection call.

Production database provisioning lives under `deployments/`, behind a narrow control-plane provider port. Development domains cannot import or construct that capability; the architecture checker enforces this direction. The service returns a provider-neutral internal Project reference, while PostgreSQL retains exact account/resource ownership. Its dedicated credential is constructed only at the lazy deployment composition boundary.

The Deployment Workflow composes database/migration phases through small adapters
over those domain services. Adapters validate deployment/Project/checkpoint
identity; DeploymentService owns admission and settlement. It records database/migrate as skipped before provider admission for source-only exact checkpoints. These skips satisfy ordering/retry while stopped releases remain ineligible. Build and publication consume the same checkpoint applicability; publication never resolves a DB capability for a source-only release. Reconcile methods
may record exact observed completion, but cannot call ensure/create or
migrate/apply. Runner receipt inspection is storage-only; independent observer
compute can read exact source/ledger after execution uncertainty. No provider
request or credential mapping belongs in the Workflow class.

## 17. Architecture checks enforce dependency direction

`scripts/check-architecture.ts` and its tests should remain lightweight but meaningful.

Enforce rules such as:

```text
Projects/IDE/Deployment do not import Auth implementation/Better Auth server
provider SDKs stay behind provider/runtime adapter boundaries
only sandbox adapter owns direct @cloudflare/sandbox use
Deployment does not depend on IDE implementation
transports do not query the DB directly
packages/contracts does not import platform/DB/provider code
legacy Project-as-App identifiers/root do not reappear
```

Do not weaken architecture checks merely because a shortcut is easier.

### Checked JavaScript and TypeScript source

Maintained platform application logic uses checked `.ts`/`.tsx`; standalone image-owned Node ESM helpers use checked `.mts` when executed directly. The filename is not the guarantee: implementation source must belong to an invoked strict compiler program and applicable architecture checks. Handwritten declarations beside our own unchecked JavaScript do not satisfy this contract. Type declarations for external libraries are a different boundary.

Keep container execution simple. With the current Node 24.21.0 image pin, erasable TypeScript can run directly outside node_modules; Node strips types but does not check them or apply tsconfig aliases. Use explicit runtime extensions and type-only imports. A Node-only noEmit program with NodeNext resolution and erasable-syntax checking verifies these helpers separately from Worker code. Do not add a runtime compiler, bundler, generated-JS mirror or new service just to execute them. Recheck actual pins and [official Node constraints](https://nodejs.org/download/release/v24.21.0/docs/api/typescript.html) when implementing.

Small tool-consumed configs, raw runtime fixtures, generated output and vendor files can legitimately remain JavaScript. Explicitly distinguish the existing independent runner/dashboard surface; this platform policy does not authorize its rewrite. Exceptions identify exact paths and purpose, not whole-directory permission to add untyped business/runtime logic. Production import rules must not depend on choosing a particular JS/TS extension.

[531](../tasks/531-enforce-checked-runtime-tooling.md) enforces source classification and image-tooling compiler membership in `check:architecture`. It scans maintained app, package, config and script source across JS/TS extensions. The retained JavaScript inventory is exact path based and contains only raw Worker/native test fixtures with separate exact entries. Adding an unchecked neighbor or leaving a stale entry fails. Image-owned TypeScript implementations must appear in a resolved strict `noEmit` program reached by the root check graph. The six native process helpers, migration runner, build runner, Astro profile wrapper, App prefetch helper and six semantic bridge modules use `apps/platform/tsconfig.runtime-tooling.json`, invoked by Platform `typecheck` and root `check`; the native helpers' private contract is `sandbox-native/native-types.mts`. Its image-owned Zod 4.5.4 schemas derive mode-specific command, role, generation and guest input types; parsing checks shape before effects, while protected command/role records and kernel/filesystem ownership remain separate checks. The native image installs its pinned dependency beside the direct Node `.mts` helpers, independent of Project source. The Builds image imports the migration runner's `readBundle` and executes the build runner directly with Node; the Migrations image executes the same checked migration source directly. The semantic bridge and its six helpers execute directly as `.mts` in the development image; its image-locked `vscode-jsonrpc/node` connection owns stdio framing and request dispatch, while a bounded admission stream rejects oversized or incomplete frames before the library reader buffers them; its Worker adapter imports only the private failure decoder. No handwritten implementation declarations or substantial Platform runtime JavaScript exceptions remain.

The scanner excludes the independent `runner-dashboard`, generated application templates, disposable cloud provider fixtures and tool-consumed Astro configs from maintained Platform source classification. Those files retain their own owners; the exclusions do not admit JavaScript helpers in Platform app/package/script roots.

## 18. Public-contract manifest

The actual agent tool surface should be serializable into deterministic evidence containing, where relevant:

```text
tool name
required inputs
input/output schema
scope
consequence class
retry/outcome class
annotations
description size/budget
```

Use a compact normalized manifest rather than snapshots of unstable SDK payloads.

The finite native Playwright example is pure string data shared by exec discovery
and executable fixtures. Node APIs execute only in Project compute. Contracts
import enforcement walks actual TypeScript dependency syntax, retaining rejection
of static imports, re-exports and dynamic Node/provider imports without treating
example source inside strings as a runtime dependency.

## 19. Public contract evolution

Before external beta, intentional breaking cleanup is possible. Once clients depend on a contract, evolution must be deliberate.

Additive changes are preferred. Breaking changes include changing field meaning, retry/outcome semantics, edit matching, removing/renaming tools/fields, or silently changing Project selection behavior.

During beta, breaking changes still require coordinated tests/docs/AX evidence. Shared schemas do not deploy all consumers together: check new-client/old-server and old-client/new-server behavior where relevant, including cloud-backed local development and existing browser tabs. Validation tightening, unknown-key handling, defaults and coercion change accepted data; they are not harmless type cleanup. Keep rollout compatible or explicitly coordinate it, never hide skew with weaker casts or duplicate schemas.

Do not build version-framework machinery before real need exists.

## 20. Explicit anti-patterns

Do not introduce without a concrete requirement:

```text
repository interface per DB table
command/query bus
CQRS/event-framework ceremony
generic BaseService
generic Provider<T>
IoC/service locator
generic cloud resource framework
universal Result<T,E>
generic long-running operation framework
micro-package per vertical folder
```

Direct Drizzle queries inside the owning application service are fine.

Abstract external side effects, provider/runtime capabilities, public contracts, and high-value trust boundaries—not every function call.

## 21. Review checklist

For a material new domain/tool/provider integration ask:

```text
Is this Project-owned state, application runtime state, public data, or internal provider state?
Does the vocabulary match that semantic owner?
Could this DTO leak provider/ownership fields?
Does the service receive more provider capability than it needs?
Should provider output be normalized before transports see it?
Could two IDs be accidentally mixed?
Is large output bounded at the application layer?
Is returned content trusted control or untrusted data?
What consequence and retry/cancellation model applies?
What test/architecture check protects the invariant?
Am I adding abstraction for a real volatile/dangerous boundary or just symmetry?
```

When cheap mechanical enforcement exists, encode it in code/tests rather than relying only on prose.

## Native Sandbox boundary

`ProjectSandbox` / `PROJECT_SANDBOX` is the permanent native Container foundation. It exposes narrow lifecycle, bounded command/file and dev/semantic role RPCs; native Container/Process objects remain private. The runtime resolves a fresh same-Project stub on each operation, without a cache or automatic side-effect replay. Authorized IDE services retain source semantics through ProjectSandbox admission. Destruction is privileged internal compute control with typed purpose and correlation, durably recorded before the native side effect; setup failure preserves uncertain files.

Workers RPC supports ordinary Request/Response and byte streams, but an upgraded Response containing a WebSocket cannot cross a named RPC method. Public preview uses the native DO fetch entrypoint with a fixed development port; private semantic HTTP uses a separate fixed-port method. No visitor header selects internal ports. DirectoryBackupGateway is a private, operation-scoped source transfer boundary. Native provider objects, arbitrary port forwarding and public destruction are not product contracts. Shared development now uses the native runtime; Task 193 tracks remaining repeated-recovery acceptance and its forward fixes.

`SandboxIo` is the provider-local command/source/role port, not a replacement for the removed SDK interface. It exposes no process handles, shell sessions, terminal, generic process registry or arbitrary port capability. Native Files/shim launches pass through the same explicit environment owner as the supervisor. Finite source/image and snapshot-artifact reads drain stdout concurrently with SDK control metadata under the caller's existing byte cap, so a stdout-first local Docker frame cannot block opening control. Snapshot artifacts use the configured snapshot byte cap (10 MiB by default) at this native boundary before R2 transfer; the original bounded read failure remains authoritative. Generic native/RPC failures never prove non-execution; only an admitted supervisor's explicit launch-failure result can do so. Application error mapping keeps bounded private causes separate from public results.

Foreground native commands have a platform-issued execution ID, Project/effect ownership and physical generation before launch. The image-owned root supervisor stores intent and bounded output outside Project source, pins an execution PID namespace and protected proc view, and publishes the terminal receipt atomically. Customer commands, package scripts and managed dev/semantic roles run under the same unprivileged Project UID with groups and capabilities removed and `no_new_privs`; source and local home/cache are guest writable, while control files and image helpers are not. A repeated native launch with the same execution ID reads its existing claim rather than starting another command. The root admission decision also fences a late launch after its deadline. An exit, timeout or cancellation describes command outcome; matching dead namespace plus empty protected proc view describes only scoped local settlement. A missing or malformed receipt leaves command outcome unknown even when the kernel proves settlement. External effects remain unknown and require inspection.

The image copies `sandbox-native/*.mts` to `/opt/vibeeasy-runtime/`; Node 24 executes `process-supervisor.mts`, `command-owner.mts`, `guest-launcher.mts` and `file-pin.mts` directly. The command owner alone publishes protected claims and receipts. The supervisor handles managed role lifetimes and dispatches foreground command modes to that owner. Runtime parsers validate stdin, argv and protected records; compile-time types do not authorize a terminal result.

Private start/inspect/wait/cancel operations use that same protected execution identity; a caller supplies a platform-issued ID before asynchronous start so a lost reply can be inspected without replay. The DO stores only identity, generation, effect and output quota, not command input or secrets. Native cursor reads allocate at most 32 KiB per stream and the on-disk spool stops at the command's byte quota without a reader. Waiting uses one bounded native operation under one DO request; the private DO fetch path carries its abort signal because RPC methods do not receive one. Request expiry or disconnect releases observer capacity and does not cancel the command. Saturation returns immediate current evidence and retry guidance; cancellation writes the root-only request before signalling PID 1 inside the pinned namespace, then reobserves settlement. Cold or changed-generation inspection does not wake compute. Public command inspection and cancellation remain assigned to 499.

Supervisor identity inspection reobserves process birth/state after reading its command line. Missing processes or matching zombies settle exit; malformed live identity and PID reuse remain unknown. Role-stop `ESRCH` requires fresh proof of exit and no surviving group. The image supervisor retains unknown native infrastructure reasons in its existing bounded stderr pipe rather than replacing them with a category-only label. Supervisor failures retain the bounded redacted stderr reason, real exit status and launch/read/parse/exit phase. Arbitrary command output does not enter generic error telemetry. The native receiver captures originating stacks through the existing private projection before RPC and transports only bounded copied Errors with selected own fields and a server-issued origin reference. The trusted runtime adapter reconstructs canonical semantics from serialized code/context rather than custom prototypes. Source capture is console-only; the caller owns the single Sentry occurrence and links its summary through `origin_error_id`. The native receipt carries an allocated origin ID independently of delivery; only its `emitted` status authorizes `origin_error_id` linkage to a source console record, never a claim of hosted ingestion. A failed origin sink retains `not_emitted` and leaves caller capture available. Required receiver settlement rejection retains the initiating and secondary causes, returns inspect-first uncertainty and leaves the Sandbox admission and command evidence authoritative.

### Native workspace integration

`CloudflareWorkspaceRuntime` resolves `ProjectSandbox` through `getProjectSandbox` per operation and freshly for safe readiness observation after transport loss. `WorkspaceManager` owns ordered policy/admission/source/dependency/D1/runtime preparation. `SandboxIo` also owns bounded streamed snapshot artifact transfer; SDK Files responses, process handles and native ports remain inside the Durable Object. Initialization and prepared markers distinguish a newly hydrated checkout from arbitrary existing source. Prepared state is bound to physical generation; dependency invalidation retains D1 provenance.

Admission cleanup preserves primary and secondary exceptions in the bounded cause graph and retains canonical public classification. A failed required native settlement remains inspect-first unknown with its initiating cause. Expected stale ownership clears only the exact owned hold. Native origin records and diagnostics never grant admission. Typed destruction events retain owned reset, cleanup, operator retirement and checkpoint-covered idle retirement with validated correlation. Source continuity evidence remains sticky when destruction may have lost source.

## Checkpoint source boundary

The native Sandbox owner retains bounded continuity evidence beside existing
recovery/destruction receipts. The checkpoint service consumes only a narrow
generation/activity position and exact ready-pair acknowledgement through its
source-runtime port. It grants coverage after PostgreSQL finalization, never on
staged failure or ready-history replay. Native comparison/admission rejects stale
positions; lost acknowledgements use read-only exact receipt inspection. Missing
legacy evidence remains uncertainty; new Project admission supplies the only
trusted bootstrap provenance. These internal records are not public DTOs, source
history, a second business database or a distributed commit framework.
Its passive preparation projection distinguishes established warm source from a
required cold baseline, so an unfinished first stage cannot force a warm capture
to select or restore older source. An absent established directory requires covered
baseline admission even within the same compute generation.

DevelopmentCheckpointService owns the DirectoryBackup-source + optional D1-snapshot protocol under ProjectSandbox admission. Its trusted internal caller supplies a durable intent UUID and semantic reason; the UUID is also the source operation/backup identity. HeadlessIdeService retains fresh pre/post-admission authorization, and its admitted manual adapter generates the intent, records public telemetry and reports durable checkpoint plus public deployment identity/state. Internal callers must likewise construct DB-scoped capabilities after admission; no DB client may survive a queue wait.

The unselected `development-source/ledger.ts` is the new source publication application service. It owns Project-scoped claim, epoch handoff, publication, inspection and exact ready-revision pins over `source_revisions` and the Project head. The R2 store remains a narrow immutable-byte capability; the ledger has no provider callback or network operation inside a database transaction. Callers must supply the authorized actor and a complete store-verified manifest identity, then reconcile unknown responses through the same attempt. The active checkpoint service below remains the selected path until the later cutover.

Whole-intent inspection precedes runtime work. A ready checkpoint returns completion from immutable PostgreSQL history, even after a newer checkpoint or physical compute loss, without advancing the current pointer or restarting compute. A current staged intent reuses its exact source/DB pair and retains verification and sequence fencing; a superseded staged intent fails closed. Completed source receipts/metadata avoid recapture, while pending/retiring receipts remain inspect-first and failed receipts are terminal. Before a pair is staged, DB export continues through the existing content-addressed snapshot convergence, rather than a new intent store or storage protocol.

Authorized callers resolve Project-owned capability in the admitted DB scope. Internal workspace source context carries `databaseEnabled`; the native source detector determines usage only, never authorization. Quiesced checkpoint preparation returns the validated usage decision through the IDE-owned runtime port. The ledger treats null snapshot identity explicitly in staging/reconciliation/finalization and preserves non-null Project-scoped source ownership. A recorded non-null snapshot must still verify during recovery; failed detection or export cannot downgrade it.

The source runtime captures/inspects completed native receipts; immutable source metadata and bounded object verification are separate internal capabilities. The checkpoint ledger atomically advances PostgreSQL current-pair truth, enforcing Project-scoped artifact references and sequence fencing. Manual finalization calls the deployment-owned intent function in that transaction, creating the normalized checkpoint relation, advancing desired deployment and superseding queued work under the same Project lock. Automatic reasons never take that branch. A narrow deployment handoff capability runs after commit; provider failures retain the durable intent and are captured once at the application boundary. Replayed ready history cannot promote safety checkpoints or rewind desired state. Checkpoint orchestration never publishes to GitHub. Normal cold hydration consumes only the current internal source backup or exact immutable template. Architecture checks reject GitHub/Octokit imports and legacy repository identity reads in Platform code.

## Immutable template bootstrap boundary

Architecture checks reject the retired `scripts/sync-starter.ts` and `starter:sync` command. Only App, Basic, Website and Game source is retained in the executable registry; legacy Starter was retired with a zero-reference guarded migration. No GitHub publication path is supported.

ProjectsService admits new Projects using PostgreSQL only; REST and MCP composition supply no repository provisioner. The Projects-owned registry binds an immutable version ID and source descriptor to a retained bundled file manifest and exact initial Git revision. Sandbox bootstrap consumes that internal descriptor under the ProjectSandbox admission, writes only reserved staging, and verifies local source identity. The native command owner grants the guest ownership of that exact staging tree for Git while `/workspace` stays root-owned. On an inspected retry, the admitted native Files owner clears only that reserved staging tree. After verification, an admitted, fixed-path ProjectSandbox operation promotes staging with no-clobber semantics and waits for native exit settlement; an existing target remains untouched, and a lost result requires source-marker inspection before retry. Template lookup has no network/provider dependency. Prepared state records template provenance separately from legacy repository provenance. Legacy hydration remains until the next migration boundary; a recorded checkpoint never authorizes template fallback. Template eligibility is refreshed from PostgreSQL after ProjectSandbox admission, so a later submission cannot act on stale checkpoint absence.

## Project maintenance boundary

ProjectMaintenance owns only Project-keyed durable activity/dirty state and retirement scheduling (epochs, activity timestamps, retry deadlines and pending checkpoint/retirement identities), never source/DB bytes or provider checkpoint semantics. Its SQLite state is native coordination; PostgreSQL remains the source/checkpoint business authority. Activity hooks finish before runtime effects. The private WorkspaceMaintenance named WorkerEntrypoint has no HTTP route and accepts only validated internal Project/intent IDs. It composes AutomaticDevelopmentCheckpointService, which acquires the existing lease before opening a fresh DB scope and rechecking active Project truth. Both system and manual callers reuse DevelopmentCheckpointService, with the admitted lease passed through rather than reacquired. Do not move checkpoint orchestration into a Sandbox/Coordinator alarm, add a global scan or infer completion from a successful transport alone.

Automatic system checkpointing exists only for eligible idle retirement. The pre-quiescence physical veto returns a private deferred outcome without invoking DevelopmentCheckpointService or covering an epoch. A settled deferred attempt re-arms retirement at a bounded rate; uncertain effects retain their original intent.

Idle retirement uses a narrow binding-only WorkspaceOperations capability and the existing CloudflareWorkspaceComputeControl/ProjectSandbox owner. A checkpoint continuation runs after verified finalization and before controlled-writer restart, under the original ProjectSandbox admission; clean retirement uses fresh post-admission active Project checks. A veto is durably retained before restarting writers, so lost-response replay cannot retire from a checkpoint that predates resumed background work. ProjectSandbox consults maintenance coverage and synchronously fences before awaiting destruction. Native admissions, private HTTP response consumption and finite work holds participate in the final physical check. Durable retirement receipts and a persistent unknown-outcome fence prevent destructive replay or new writes into uncertain compute; passive cold inspection permits recovery. No epoch, cutoff, destruction purpose or correlation selector is added to public REST/MCP.

## Generated App identity boundary

App authoring owns its Better Auth server factory, React session client and
browser-safe signup/credential contracts inside `templates/app`. Application
users and their D1 sessions are separate from Platform Principals, ownership
Workspaces and VibeEasy login. Notes handlers resolve the server user before
querying and assign ownership themselves; browser user IDs cannot grant access.
Current authoring uses ordinary Better Auth registration with no admin plugin or
privileged provisioning endpoint; retained App v1 remains immutable.
Native Drizzle relations and provider error propagation keep raw exceptions out
of fallback logs; one Hono error handler supplies fixed safe responses. The
session provider gates private routes, and user-keyed Queries plus cancellation
and cache clearing prevent previous accounts' data from being reused. Generated
source imports no private Platform/auth/database package or control-plane secret.

Generated App auth/session lookup shares one app-owned origin admission function
before its request-aware Better Auth factory. Only the fixed Vite-serve capability
adds local origin admission; untrusted request/forwarded values never expand the
allowlist. The browser-safe development port/origin module has one config owner
and an exact standalone packaging copy, verified by registry tests.

Platform has no App-user administration domain or credential DTOs. Removed private
control-panel URLs reach canonical not-found middleware. The Sandbox native-effect
allowlist contains no account forwarding operation; generic preview activity and
Project writer fencing remain unchanged.

Deployment publication and read-only candidate inspection accept only supported
DB/auth bindings alongside exact artifact/provenance and total binding checks.
Retired account verifiers and unrelated extra bindings are rejected. Live receives
only the session secret and canonical origin auth inputs; the local capability is
injected solely by App Vite serve.


ProjectSandbox reconciles exact native identity and physical generation after eviction. A live or unknown local writer blocks conflicting claims; confirmed physical replacement settles only the prior generation and records source continuity risk. No admission path destroys compute to clear an unknown writer.

## Verification raster boundary

WorkspaceRuntime's narrow image read has no WorkspaceSource argument. The IDE
service reauthorizes after Project admission but does not mark development use.
ProjectSandbox checks existing compute and pins the fixed verification root and
regular file with no-follow descriptors, bounded byte reads and final inode
fingerprint validation. Generation checks reject replacement during the read.
The Sandbox adapter validates complete PNG/JPEG bytes and dimensions using exact
pinned decoders, with independent decompression/allocation guards. Adapters
reuse shared contracts and the MCP image renderer; only safe metadata enters
structured output. No remote browser acquisition, arbitrary filesystem root,
URL fetch, capture or durable artifact path is introduced.

Hosted-preview retirement is mechanically enforced: the retired deployment unit,
viewer-only cloud suites, navigation fixture and test-only host formatter cannot
return. Retained cloud verification uses finite image-owned Playwright scripts;
runner browsers belong to dashboard/Live consumers, with no shared profiles or
credentials. These checks prohibit removed owners rather than exempting old paths.


## Request database cleanup

Platform's `createDatabaseScope` delegates connection and close to the shared
connected scope. HTTP request owners report completed close failures through their
request telemetry; MCP tool invocations use actor telemetry, and Workflow uses its
operation telemetry. A close-only failure is captured without changing a completed
action. An escaping action-plus-close failure retains the primary cause and both
errors. MCP authenticates before opening a tool scope; each started tool owns its
client through action settlement, including response-stream cancellation. Source
archive selection closes its SQL scope before opening the immutable R2 body, so
stream callbacks hold only authorized record metadata. Later SQL actions open a
fresh scope. Existing long workspace/source and deployment-provider phases remain
assigned to 496/497/476 and 523. Auth owns a small adapter around the shared
connected database scope for its handler, readiness, credential dispatch and
pages; it does not import Platform. Better Auth is constructed within the
invocation from the connected Drizzle handle; no client enters module state.
Auth integration fixtures own explicit connected handles for their test lifetimes.
It collects originating framework-consumed failures before response conversion,
then captures after close so a secondary close joins the same occurrence. Nested
credential dispatch forwards evidence to its outer scope. An escaping action-plus-
close aggregate retains the original primary and shares identity with Hono capture.
Each independently created client closes once; completed response headers, session
cookies and OAuth redirects are returned exactly. Cleanup is not rollback proof,
and no cleanup diagnostic authorizes another mutation.


## Saved-source transfer diagnostics

The archive service retains checkpoint lookup failures under source.unavailable;
SourceBackupStore preserves selected R2 acquisition/read/open causes with fixed
source.archive_* phases and redacts known artifact key/ID/root before projection.
Immutable metadata absence, invalid record and size mismatch have distinct owned
reasons. Authorization, current checkpoint selection and exact-size streaming stay
read-only with no workspace wake or alternate source. The transfer never buffers,
tees or restarts archive bytes for diagnostics.

The HTTP composition supplies the existing request-family Telemetry and lifetime.
Request-Id/Operation-Id are set directly on the binary response before streaming;
these identify the transfer before a late failure has an error ID. The stream
captures its primary immediately, then fails the body without replacing HTTP
status/body with JSON. Independent cleanup failure is a distinct linked diagnostic;
origin_error_id is supplied only for an emitted primary console receipt. Cleanup
uses waitUntil after disconnect, under the existing shared Worker lifetime limit,
without delaying primary capture or keeping archive bytes alive. A private typed
cancellation marker retains the existing public source.unavailable shape while
normal abort/downstream cancellation stays quiet at its owning archive boundary.


## Owned public failure explanations

The canonical public mapper selects fixed state explanations for actual typed
VibeEasyError instances of recovery_required, source_continuity_unknown,
checkpoint_completion_unknown and workspace.outcome_unknown. Existing canonical
codes own those facts; there is no parallel reason enum or transport schema.
Selection never matches an arbitrary Error.message, class name or foreign coded
record. Other opaque code-only messages retain the existing punctuation filter.
Native messages remain bounded/redacted under the existing public selection rules.
REST and content-only modern/legacy MCP reuse this mapper with actual phase and
capture correlation. Known durable checkpoint and unresolved work remain distinct;
no explanation changes authorization, retry, next_action or source/lease fences.


