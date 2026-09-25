# VibeEasy Platform — Agent Engineering Contract

This file is the operating contract for coding agents working in `vibeeasy/platform`.

It is intentionally prescriptive. Its purpose is to prevent architectural drift, duplicate sources of truth, unsafe shortcuts, brittle tests, accidental provider coupling, and infrastructure decisions that conflict with the product.

If instructions disagree, use this precedence unless a human explicitly says otherwise:

1. Direct human instruction in the current task.
2. This `AGENTS.md`.
3. Current architecture documents in `docs/`.
4. Existing code patterns that are consistent with the above.
5. Your own preference.

Do not create a second architectural pattern because it feels cleaner locally. If a requested change conflicts with a hard invariant below, surface the conflict instead of silently bypassing it.

---

# 1. Product Context

VibeEasy is an **agent-first remote application development platform**.

The product goal is a headless cloud IDE and application platform that any capable LLM or coding agent can use to build, run, inspect, debug, checkpoint, and eventually deploy an application without making the human understand cloud infrastructure.

The intended model is:

```text
Human
  │
  │ intent / approval / judgment
  ▼
Agent or LLM
  │
  ├── MCP
  └── REST
       │
       ▼
  VibeEasy Platform
       │
       ├── managed source
       ├── headless IDE / development workspace
       ├── production deployment
       └── runtime capabilities / SDK
```

Humans own workspaces, apps, approvals, billing, domains, integrations, and oversight. Agents perform development and operational work on their behalf.

VibeEasy does **not** provide or pay for LLM inference. Users bring their own model, agent, or provider. VibeEasy provides the remote development environment, application runtime, deployment path, and managed platform capabilities.

A human should be able to ask for an app in ordinary language. The agent should be able to:

```text
create the app
inspect its source
edit files
run commands
install dependencies
run tests
observe processes and logs
preview the app
checkpoint durable source
deploy an exact tested version
verify production
recover from failures
```

without exposing implementation details such as GitHub App credentials, Cloudflare dispatch namespaces, provider resource IDs, Hyperdrive internals, D1 IDs, or deployment plumbing.

**Agent-first does not mean agent-only.** The repository must remain concise, understandable, reviewable, and maintainable by a human engineer.

---

# 2. Product Priorities

When choosing between two reasonable designs, use this order:

1. Ship useful product behavior quickly.
2. Secure by default.
3. Correct under realistic failures and retries.
4. Simple to understand, test, and operate.
5. Efficient enough for real use.
6. Scalable without a fundamental rewrite.
7. Good engineering and learning value.

Do not optimize VibeEasy as a research project.

Do not introduce infrastructure because it is interesting.

Do not solve hypothetical scale before the current product path works end to end.

---

# 3. Current Architecture

The MVP is a modular TypeScript monolith deployed primarily on Cloudflare.

```text
agent / future console
        │
        ├── OAuth 2.0 / Session Auth
        ▼
apps/auth
Better Auth issuer + OAuth authorization server
        │
        ├── packages/db → Hyperdrive → Neon PostgreSQL
        │
        ▼ (tokens / RFC 9470 / session verification)
apps/platform
Hono REST + MCP Resource Server
        │
        ├── packages/db
        │      ↓
        │   Hyperdrive
        │      ↓
        │   Neon PostgreSQL
        │
        ├── GitHub App
        │      ↓
        │   private VibeEasy-managed repositories
        │
        ├── headless IDE domain
        │      ↓
        │   Cloudflare Sandbox runtime
        │      ↓
        │   isolated container
        │
        └── deployment domain
               ↓
          future Workflow
               ↓
          Workers for Platforms

production request
        ↓
apps/dispatch
        ↓
dispatch namespace
        ↓
customer Worker
```

There are three deployable Worker applications for the MVP:

- `apps/auth`: Better Auth issuer, OAuth 2.0 authorization server, human sign-in and consent pages, JWKS endpoint, PostgreSQL through Hyperdrive.
- `apps/platform`: REST, MCP Resource Server, PostgreSQL through Hyperdrive, GitHub, headless-IDE application services backed by direct Sandbox SDK access, preview routing, deployment application services, and future deployment workflows.
- `apps/dispatch`: production hostname routing to Workers for Platforms user Workers only.

Do not reintroduce a separate Sandbox Bridge HTTP service. The platform Worker calls the Cloudflare Sandbox SDK directly behind the headless-IDE runtime boundary.

Do not split the platform into microservices unless a concrete operational or security requirement justifies the boundary. If a future split is required, prefer Cloudflare-native bindings such as Service Bindings over public internal HTTP APIs.

Customer applications must continue serving production traffic when the VibeEasy control plane is unavailable.

---

# 4. Non-Negotiable Product and Architecture Invariants

## 4.1 One authoritative application-service path

REST is the authoritative public API surface. MCP is the primary machine interface for coding agents.

REST and MCP must call the same application services and enforce the same authorization and business rules.

Do not implement business behavior independently in:

```text
Hono route
MCP tool
future console action
Workflow step
```

Adapters parse/validate transport input, call application services, and map results to transport output.

## 4.2 PostgreSQL is the durable VibeEasy state store

Neon PostgreSQL is the authoritative database for VibeEasy platform state.

Keep platform entities together in PostgreSQL, including:

```text
auth state
workspaces
workspace membership
apps
repository metadata
deployments
idempotency records
future billing/usage metadata
future domains and capability metadata
```

Do not split related VibeEasy business state into D1 merely because execution happens on Cloudflare.

D1 is primarily a customer-application database primitive, not a second VibeEasy control-plane database.

Cloudflare Workflows, Durable Objects, Sandboxes, Workers for Platforms, D1, R2, KV, and Queues may own their native runtime state. PostgreSQL stores VibeEasy's durable business representation of those resources.

## 4.3 GitHub is the durable source of truth for customer source

A managed private GitHub repository is the authoritative durable source for each VibeEasy app.

Managed repositories are VibeEasy-owned infrastructure. End users do not need to know GitHub exists.

Never require users to:

```text
connect GitHub
choose a repository
manage branches
manage tokens
understand commits
```

Do not expose repository URLs, provider IDs, installation IDs, branch names, raw commit SHAs, or credentials in ordinary user-facing APIs/UI unless an explicit integration/export feature requires them.

The current branch model is:

```text
main          = production-intended source
vibeeasy/dev  = durable development checkpoints
```

A managed repository is deterministically named:

```text
vibeeasy/project-<full internal project UUID>
```

Repository provisioning must be idempotent.

If the repository already exists and `vibeeasy/dev` exists, never reset or synchronize the development branch to `main`. Divergence is expected during development.

If `vibeeasy/dev` is missing, repair it from the current `main` SHA.

The canonical starter repository/template is infrastructure. Runtime application creation may generate from it, but must not mutate or auto-repair the template itself.

## 4.4 Development workspace is logically persistent and physical Sandbox compute is disposable

The ordinary product-level runtime concepts are:

```text
Workspace
Production
```

The headless IDE owns the logical development workspace contract. Cloudflare Sandbox is the current infrastructure implementation of its compute/runtime needs; do not make `Sandbox` the public product abstraction.

The current runtime uses a mutable checkout of `vibeeasy/dev` at:

```text
/workspace/app
```

inside Cloudflare Sandbox and provides filesystem, shell, processes, package management, tests, and live development preview.

Physical Sandbox compute is disposable.

The logical workspace must recover from durable GitHub source:

```text
app metadata
  ↓
managed repository
  ↓
create/wake physical runtime
  ↓
clone/fetch vibeeasy/dev
  ↓
install dependencies as needed
  ↓
start development server as needed
```

Uncheckpointed changes are intentionally ephemeral.

`workspace.checkpoint` commits and pushes development changes to `vibeeasy/dev`.

Every workspace operation that requires the checkout must behave correctly when the physical Sandbox is cold or newly recreated. Do not require callers to manually call `ensure` before `read`, `write`, `exec`, or `checkpoint` unless the public contract explicitly says so.

Observation-only operations should not wake compute when they can truthfully inspect runtime state without doing so.

Product-level REST/MCP/client contracts should use workspace/preview terminology, not Cloudflare Sandbox SDK concepts or provider identifiers.

## 4.5 Production is immutable and exact

Production is an immutable build/deploy of an exact commit on `main`.

The intended flow is:

```text
tested vibeeasy/dev SHA
  ↓
production.deploy
  ↓
advance/merge to main
  ↓
resolve exact resulting SHA
  ↓
clean deterministic build
  ↓
Workers for Platforms deployment
  ↓
health verification
  ↓
activate deployment
```

Never deploy an ambiguous moving branch reference and later pretend it represents an immutable deployment.

The database must record the exact source SHA used for every deployment.

Code rollback does not imply database rollback.

## 4.6 Infrastructure ownership is explicit

OpenTofu owns long-lived VibeEasy platform infrastructure such as:

```text
Neon project
Hyperdrive configuration
Workers for Platforms dispatch namespace
future long-lived DNS/R2/platform resources when needed
```

Worker code is deployed through Wrangler/CI.

Dynamic per-app resources are created through provider APIs/SDKs at runtime.

Runtime product code must never shell out to `tofu apply` to provision an app.

Do not commit OpenTofu state, plan files, secrets, or `.tfvars` containing credentials.

## 4.7 Dispatch remains tiny

`apps/dispatch` is a production routing Worker.

It may know:

```text
canonical app ID
production script naming
apps domain
dispatch namespace
```

It must not acquire:

```text
Neon/Hyperdrive
GitHub
Better Auth
Sandbox
billing
workspace business logic
```

Keep dispatch independently understandable and stable.

## 4.8 Headless IDE, deployment, and runtime capabilities are separate product domains

Treat these as three coherent product/domain boundaries even while they live in one repository and one control-plane deployable:

```text
Headless IDE
────────────
workspace lifecycle
files / edits
command execution
processes / logs
live preview
checkpointing
future code intelligence
future browser observation

Deployment
──────────
source revision selection
clean deterministic build
deployment state machine
resource provisioning
Workers for Platforms upload
health verification
activation / rollback

Runtime capabilities / @vibeeasy/sdk
────────────────────────────────────
application-facing capabilities
email / payments / storage / future runtime services
app-scoped runtime identity
provider-independent application API
```

The domains may share platform primitives such as:

```text
apps
auth / authorization
PostgreSQL
public IDs
canonical errors
observability
protocol/schema infrastructure
```

but they must not collapse into one application service or depend on each other's implementation internals.

### Headless IDE boundary

The headless IDE owns product-level `workspace.*`, editing, execution, preview, checkpoint, code-intelligence, and browser-observation semantics.

The current application service lives in `apps/platform/src/ide`; its runtime port is owned there and implemented by the Cloudflare adapter in `apps/platform/src/sandbox`. REST and MCP call the IDE service. Public workspace routes use `/v1/projects/:projectId/workspace` and live preview results use `preview_url`.

Cloudflare Sandbox is an infrastructure/runtime adapter behind that domain. REST, MCP, future control-panel code, and future public clients must not orchestrate the Sandbox SDK directly or expose Cloudflare Sandbox types/IDs as public contracts.

Prefer a narrow consuming-domain runtime interface owned by the IDE over a generic compute/cloud abstraction.

### Deployment boundary

Deployment is an independent durable business domain. It consumes a durable immutable source revision and exact SHA, not a live IDE workspace.

The intended handoff is:

```text
Headless IDE
    ↓ workspace.checkpoint
Durable source revision
    ↓ exact SHA / production source transition
Deployment
```

Deployment code must not depend on:

```text
HeadlessIdeService / WorkspaceService
live workspace files
preview state
HMR state
dev-server process state
dirty/uncheckpointed edits
IDE coordinator leases
```

If deployment uses Cloudflare Sandbox as build compute, that is a deployment-scoped clean ephemeral build runtime, not the interactive development workspace.

A source revision may eventually come from the VibeEasy IDE, GitHub/CI, another agent, or another supported source integration without forking deployment semantics.

### Runtime SDK/capability boundary

`@vibeeasy/sdk` is the future application-facing runtime capability layer, not a control-plane client and not part of the headless IDE.

It must not depend on:

```text
Sandbox
workspace hydration
GitHub source management
checkpointing
preview
production deployment orchestration
Hyperdrive control-plane internals
dispatch namespace plumbing
```

Its public API should express VibeEasy runtime capabilities, not provider APIs. Provider selection/provisioning belongs behind the capability boundary.

A future control-plane package/client for creating apps, controlling workspaces, or deploying applications is a different concept from `@vibeeasy/sdk`.

### Extractability without premature services

These domains should be independently coherent and potentially extractable as standalone products, but **domain separation does not imply service separation**.

Keep them in the modular monolith until an actual requirement justifies a new deployable boundary, such as:

```text
independent scaling
security isolation
independent availability/SLO
independent release cadence
clear organizational ownership
runtime constraints that cannot coexist
```

Do not create separate Workers, databases, HTTP services, queues, or RPC layers merely because the code has separate `ide/`, `deployments/`, or `capabilities/` domains.

Extraction into separate services is an operational decision that may happen later; clean in-process boundaries come first.

---

# 5. Human Maintainability and Single Source of Truth

Agent-first must never become human-hostile.

Optimize for:

```text
one obvious implementation path
one source of truth
small local reasoning surface
clear ownership
explicit dependencies
minimal indirection
minimal behavioral duplication
predictable naming
straightforward tests
```

The core rule is:

> A concept should have one authoritative implementation and many callers, not many implementations that must stay synchronized.

This applies especially to:

```text
business rules
authorization
validation semantics
public ID encoding
production script naming
state transitions
provider capability mappings
retry classifications
GitHub source rules
workspace/runtime lifecycle rules
deployment activation
serialization contracts
```

Bad:

```text
REST validates an app transition
MCP repeats the same transition logic
```

Good:

```text
REST ─┐
      ├── application service
MCP  ─┘
```

Bad:

```text
platform Worker has one project-ID encoder
dispatch Worker has another
tests implement a third
```

Good:

```text
packages/protocol
→ canonical implementation
→ platform + dispatch + tests reuse it
```

## Acceptable duplication

Not all repeated lines deserve an abstraction.

Small local duplication is acceptable when it reduces coupling and does not create competing behavior.

Examples:

```text
tiny transport DTOs
small formatting helpers
similar test setup
simple adapter glue
```

Use this test:

> If this behavior changes, will a human need to remember to update more than one place?

If yes, prefer one authoritative implementation.

If no, local duplication may be clearer than a shared abstraction.

## Avoid speculative DRY

Do not create generic frameworks merely to remove a few repeated lines.

Avoid:

```text
generic repository layers
generic cloud-resource frameworks
base service classes
service locators
large utility dumping grounds
runtime dependency-injection containers
generic validation engines
universal provider abstractions
```

Prefer:

```text
small explicit function
consuming-domain interface
application service
canonical registry
narrow provider adapter
```

The objective is not minimum line count. The objective is minimum conceptual surface area while preserving correctness, security, recovery, and testability.

A human should be able to answer:

```text
Where is this behavior defined?
Who calls it?
What owns this state?
What test proves it?
```

without discovering competing implementations.

---

# 6. Approved Stack

Use these choices unless a human explicitly changes them.

| Concern | Choice |
|---|---|
| Runtime language | TypeScript |
| Package manager | pnpm 12.5.1 via Corepack; Node.js 24 LTS |
| Platform HTTP | Hono |
| Agent protocol | Official MCP TypeScript SDK |
| Authentication/OAuth | Better Auth |
| Validation | Zod where runtime validation is required |
| Platform database | PostgreSQL |
| Managed PostgreSQL | Neon |
| Worker-to-Postgres access | Cloudflare Hyperdrive |
| PostgreSQL driver | `pg` |
| ORM/query layer | Drizzle ORM |
| Schema migrations | Drizzle Kit migrations |
| Customer development compute | Cloudflare Sandbox behind headless-IDE runtime boundary |
| Customer production runtime | Cloudflare Workers for Platforms |
| Source persistence | VibeEasy-managed private GitHub repositories |
| GitHub API | Octokit + GitHub App auth |
| Infrastructure as code | OpenTofu |
| Worker deployment | Wrangler / CI |
| Tests | Vitest + PostgreSQL 18 Testcontainers integration + focused real-provider/cloud acceptance |
| Formatting/linting | Biome |

Worker binding and runtime API types for the platform Worker are derived from committed `wrangler types` output generated from the actual generated Wrangler configuration (`wrangler.generated.jsonc`). Do not re-add `@cloudflare/workers-types` to the platform Worker or introduce a second handwritten complete `Env` contract. The thin alias `export type Env = Cloudflare.Env` in `apps/platform/src/env.ts` preserves import compatibility; keep it as an alias only.

Do not replace these because of personal preference during unrelated work.

Examples requiring explicit architectural approval:

```text
Hono → another HTTP framework
Drizzle → Prisma/another ORM
Neon/Postgres → another control-plane database
Better Auth → another auth stack
Workers for Platforms → another production runtime
GitHub source → custom source manifests/blob store
OpenTofu → Pulumi/CDK/Terraform-specific workflow
pnpm → npm/yarn/bun package management
```

---

# 7. Technologies We Do Not Add Without a Concrete Requirement

Do not introduce these preemptively:

```text
Redis
Kafka
NATS
Temporal
Kubernetes
service mesh
Elasticsearch
ClickHouse
generic workflow engine
custom source storage engine
second control-plane database
second auth system
second internal RPC framework
generic provider abstraction layer
large mocking framework
```

A library or service must solve a demonstrated current problem.

"Could be useful later" is not enough.

---

# 8. Repository Ownership

Current high-level structure:

```text
apps/
├── platform/          # modular control plane: apps/auth/IDE/deployments/providers
└── dispatch/          # production hostname → user Worker routing only

packages/
├── db/                # PostgreSQL schema, migrations, database client
└── protocol/          # truly shared cross-runtime protocol primitives/contracts

templates/
└── starter/           # canonical customer application starter

infra/                 # OpenTofu long-lived platform infrastructure

docs/                  # active architecture and operational documentation

dicussions/            # preserved design discussions; do not casually rewrite
```

Within `apps/platform`, business behavior should be organized by product/domain ownership. The intended direction includes explicit domains such as:

```text
projects/
auth/
ide/
deployments/
capabilities/          # when runtime capabilities are implemented
```

while provider/runtime implementation details such as Cloudflare Sandbox and GitHub adapters stay behind those domains.

Do not create top-level generic folders such as:

```text
controllers/
services/
repositories/
models/
utils/
```

Business behavior belongs near the domain that owns it.

Do not extract a new workspace package solely because code is reusable in theory. Extract shared packages only when multiple real consumers need the same authoritative behavior.

`packages/protocol` must remain small and cross-runtime. Do not turn it into a dumping ground for platform-only business logic.

`packages/db` owns database infrastructure and schema. It must not become a centralized home for every application query or business rule.

---

# 9. Application Services and Boundaries

Keep business rules in application services or focused domain modules.

Examples:

```text
apps/platform/src/projects/
apps/platform/src/ide/
apps/platform/src/deployments/
apps/platform/src/capabilities/    # when implemented
apps/platform/src/sandbox/         # current IDE runtime/provider implementation
apps/platform/src/github/
```

A service may directly use Drizzle when the query is part of that domain's behavior. Do not add a generic repository layer simply to hide SQL/Drizzle.

Provider boundaries should be narrow and capability-oriented.

Good:

```ts
interface RepositoryProvisioner {
  ensureRepository(projectId: string, projectName: string): Promise<ManagedRepository>
}
```

Good IDE-side direction:

```ts
interface WorkspaceRuntime {
  inspect(...): Promise<WorkspaceState>
  ensure(...): Promise<WorkspaceState>
  exec(...): Promise<ExecutionResult>
}
```

when those operations are concrete capabilities the IDE domain currently consumes.

Bad:

```ts
interface GenericCloudProvider {
  createResource(...): Promise<any>
  updateResource(...): Promise<any>
}
```

Interfaces should generally be owned by the code that consumes the capability, not by the provider adapter.

Provider SDK types must not leak through business-service contracts unless they are intentionally part of a provider-specific module.

Keep dependencies explicit through constructors or function parameters. Avoid hidden mutable globals for business dependencies.

Caching immutable/provider client setup at Worker-isolate scope is acceptable when it does not create hidden business state or weaken testability.

---

# 10. Database and Transaction Rules

PostgreSQL stores durable platform state.

## Transactions

Use transactions for operations that must commit atomically inside PostgreSQL.

Do **not** keep a database transaction open across external network calls such as:

```text
GitHub API
Cloudflare API
Neon API
Stripe API
email provider
```

Preferred pattern:

```text
transaction: claim durable intent / create local state
commit
external provider call
transaction: persist provider result / advance state
```

Design recovery so a retry can continue safely after either transaction or provider failure.

## Foreign keys and constraints

Prefer real database constraints for real invariants:

```text
foreign keys
unique indexes
not-null constraints
check constraints
```

Do not enforce relational integrity only in TypeScript when PostgreSQL can enforce it directly.

## Migrations

Schema changes must be represented by committed Drizzle migrations.

Never edit an already-applied migration to change history. Add a new migration.

Review generated SQL before committing it.

For destructive or large data changes, describe rollback/recovery and migration ordering explicitly.

Do not assume application rollback reverses database changes.

## Connection handling

Workers access PostgreSQL through Hyperdrive using ordinary Postgres/Drizzle behavior.

Keep per-request/client connection usage bounded. Do not invent application-level connection pooling on top of Hyperdrive without evidence it is needed.

---

# 11. Idempotency and Durable Mutations

Every externally callable mutation must have intentional retry semantics.

Use durable idempotency for operations where clients/agents may retry after timeouts or network failures.

Idempotency keys are scoped by actor/workspace/operation and must detect reuse with a different request payload.

A mutation must never return fake success before the durable state needed to resume/reconcile it exists.

For provider-backed mutations:

```text
persist intent/claim
call provider outside DB transaction
persist provider identity/result
make retry resume safely
```

Do not add an MCP mutation before its retry behavior is understood.

Not every shell command can be made exactly-once. For arbitrary `workspace.exec`, explicitly document at-least-once/unknown-outcome behavior when a timeout can occur after side effects.

Do not pretend idempotency exists merely because a request contains an `Idempotency-Key` header.

Expired idempotency records need an intentional cleanup policy before scale makes them unbounded.

---

# 12. Public IDs and Contracts

Public VibeEasy IDs use prefixed UUIDv7 values with canonical Crockford encoding.

Examples:

```text
usr_...
wsp_...
app_...
dep_...
req_...
```

The canonical implementation belongs in `packages/protocol`.

Reject the wrong resource prefix.

Reject non-canonical alternate encodings. If an ID is parsed, re-encoding it should produce exactly the original public ID.

Do not expose raw internal UUIDs as public resource identifiers unless an explicit migration requires it.

Transport contracts should have one authoritative definition when multiple consumers must stay synchronized.

Do not maintain handwritten duplicate schemas in REST, MCP, tests, and clients when the same semantic contract can be shared safely.

Do not create a heavy code-generation pipeline unless it solves a real synchronization problem.

---

# 13. GitHub Integration Rules

The GitHub App is privileged infrastructure. Treat it as a security boundary.

## Provisioning token

Control-plane repository provisioning may use the permissions required to generate/manage VibeEasy-owned repositories.

Keep provisioning credentials inside the platform Worker/secret environment only.

## Sandbox Git token

Sandbox Git operations must use a short-lived installation token restricted to exactly one managed repository with the minimum required permission, currently `contents:write`.

The token must never enter:

```text
/workspace/app
container environment variables
Git remote URL
Git config
process argv
logs
API responses
```

The trusted Worker outbound handler injects Git credentials outside the container.

Validate the exact managed smart-HTTP repository path, not merely a string prefix that could match another repository.

Never forward an authorization header through a GitHub redirect.

Do not trust `containerId` to be the VibeEasy app UUID. Pass explicit trusted repository policy from platform state.

Prefer using persisted repository identity (`full_name` + numeric provider repository ID) instead of rediscovering the same identity for every Git request.

GitHub failures must not expose credentials or raw sensitive provider payloads to users/agents.

Rate-limit handling must respect provider retry metadata. Do not retry earlier than `Retry-After` or hammer secondary limits.

---

# 14. Sandbox and Remote-IDE Rules

Cloudflare Sandbox is the current infrastructure/runtime implementation for the headless IDE. It is not the public product abstraction.

The Sandbox is untrusted customer/agent execution space.

Never place platform secrets into the container unless a specific product capability intentionally grants a scoped credential.

## Development server standard

The current MVP runtime contract is:

```text
cwd  = /workspace/app
argv = pnpm dev --host 0.0.0.0 --port 5173
port = 5173
```

The application framework owns HMR semantics. VibeEasy does not implement HMR itself.

VibeEasy only:

```text
edits files
runs commands
manages the dev process
proxies preview traffic
observes runtime state
```

Dev-server discovery must match the actual process contract, not merely guess that any process listening on 5173 is the application.

Readiness means the configured development port is actually ready, not merely that process creation returned successfully.

## Hydration

Operations requiring the checkout must transparently recover a cold workspace.

At minimum:

```text
read
write
list/search
exec
checkpoint
preview ensure
```

must not assume a previous request left `/workspace/app` hydrated.

Hydration configures the Git outbound policy before any clone/fetch/push.

## Dependency installation

Use the canonical lockfile and frozen installs.

The Sandbox image may pre-cache dependencies/stores as an optimization, but the Git repository remains authoritative source.

Do not claim a cold-start target until it is measured in the real cloud path.

## Keepalive and concurrency

`setKeepAlive()` is Sandbox-global, not an operation-scoped lease.

Until a stronger concurrency model exists, assume at most one active mutating/command operation per app Sandbox and enforce serialization where concurrent calls could corrupt workspace or Git state.

Do not rely only on comments to make unsafe concurrency correct.

## Output bounds

Shell output, logs, file reads, and browser/diagnostic output must be bounded. Avoid unbounded buffering into Worker memory.

Return explicit truncation metadata when output is truncated.

---

# 15. Preview Security

Preview traffic reaches untrusted generated application code.

Never forward platform credentials into customer preview code.

Before proxying to the Sandbox, strip or isolate at least:

```text
Authorization
Better Auth/session cookies
OAuth control cookies
VibeEasy preview-control cookies
internal platform headers
provider credentials
```

Prefer a dedicated preview hostname/domain from the platform API/auth hostname even if both hosts route to the same Worker implementation.

Preview access tokens must be:

```text
cryptographically signed
expiring
tamper-resistant
scoped to one app/workspace
```

Do not leak internal app UUIDs or secrets through insecure unsigned routing tokens.

Generated application responses must not be able to overwrite reserved VibeEasy control cookies.

Do not make arbitrary unknown platform routes fall through into a preview merely because a cookie exists.

Preview/proxy errors returned to users must not expose internal provider secrets or stack traces.

---

# 16. Authentication, Authorization, and MCP Security

Better Auth is the platform auth system.

Do not add a parallel auth mechanism for MCP, REST, or the future console.

Authorization is resource-based and must be checked before provider or Sandbox access.

For app operations:

```text
resolve authenticated actor
resolve app/workspace membership
only then contact GitHub/Cloudflare/Sandbox
```

Return resource-not-found style errors when appropriate to avoid leaking the existence of inaccessible resources.

MCP tools must enforce OAuth scopes as well as workspace/app authorization.

CIMD metadata retrieval remains fail-closed until the Workers implementation safely:

```text
resolves once
rejects special-use/private addresses
pins the selected address
preserves TLS verification for the original hostname
rejects unsafe redirects
```

Do not replace this with `fetch()` after a DNS pre-check; that reintroduces DNS rebinding/SSRF risk.

Sign-in and consent flows are human authorization surfaces. Do not silently auto-consent privileged scopes merely to simplify testing.

Secrets belong in Worker/CI secret stores or approved encrypted infrastructure state, never source control.

---

# 17. Deployment Rules

Deployment is a separate durable business domain, not a thin wrapper around a Cloudflare upload call and not a subroutine of the headless IDE.

The deployment domain consumes an immutable durable source revision/exact SHA. It must not build production from live IDE workspace state or uncheckpointed changes.

A deployment should record:

```text
app
exact source SHA
status/result
workflow/provider identity when relevant
production Worker identity
URL
failure classification
start/finish timestamps
```

Separate deployment execution outcome from which deployment is currently serving production.

Recommended semantic model:

```text
deployment.status = queued | building | deploying | succeeded | failed | cancelled
projects.active_deployment_id = currently serving successful deployment
```

Do not encode "currently active" redundantly in both a deployment row and the app pointer unless there is a very clear invariant and database enforcement.

A failed new deployment must leave the previous active production deployment serving traffic.

Activation happens only after successful build/upload and health verification.

Production script naming must use the canonical helper in `packages/protocol`; do not rebuild naming logic inside deployment code.

Workers for Platforms runtime/API types belong in a provider/deployment boundary, not throughout business services.

Customer resource provisioning such as D1/R2/KV should use runtime provider APIs, not OpenTofu.

If clean build execution uses Cloudflare Sandbox, create/use a deployment-scoped build runtime that checks out the exact source SHA into a clean environment. Do not reuse the mutable interactive development workspace as the production build context.

The deployment service must remain usable without depending on headless-IDE application-service internals. The IDE-to-deployment handoff is durable source, not an in-memory workspace object.

---

# 18. Customer Application Standard

`templates/starter` is the executable source of truth for the current supported app shape.

`docs/app-standard.md` must describe what the canonical starter and deployment path actually support today.

Do not document future dependencies/capabilities as if they are already part of the starter.

The initial standard intentionally favors explicit, stable primitives that are easy for agents to inspect and debug.

Current product direction:

```text
TypeScript
React + Vite
Hono
Cloudflare Worker runtime
D1 + Drizzle for standard-v1 customer database
pnpm
```

Additional UI/router/SDK/capability dependencies are added only when the starter actually adopts them.

Do not create multiple customer app architectures in the MVP.

A future Postgres upgrade path for successful customer apps is allowed, but SQLite/D1 → Postgres is a real engine migration with schema/query/data semantics. Never pretend it is only a provider configuration switch.

## Runtime SDK boundary

A future `@vibeeasy/sdk` is an application-facing runtime capability API. It is independent from the headless IDE and deployment control plane.

Its purpose is to let customer applications consume stable VibeEasy capabilities such as email, payments, storage, jobs/events, or other managed runtime services without coupling application source to provider-specific APIs.

Do not make `@vibeeasy/sdk` the client used to control workspaces/deployments. A future control-plane client package is a separate concept.

For VibeEasy-hosted applications, runtime capabilities may use native bindings or app-scoped credentials. External applications may eventually use HTTPS/service credentials. Both paths should preserve the same capability semantics where practical.

Production runtime capability calls should not require the VibeEasy development workspace or IDE to be alive.

---

# 19. Testing Philosophy

Tests should maximize confidence in real product behavior, not maximize isolation or mock count.

Prefer the highest-fidelity dependency that remains deterministic, reasonably fast, safe, and useful when a test fails. Exercise multiple real components together when doing so gives meaningful additional confidence.

Do not introduce mocks merely to make a test fit a textbook definition of a unit test. Do not mock internal VibeEasy collaborators by default when the real implementation can be exercised cheaply and deterministically.

Use test doubles only when the real dependency is genuinely impractical for that test because of factors such as:

```text
nondeterminism
destructive side effects
external cost
rate limits
provider availability
unsafe production effects
excessive runtime
```

When a test double is necessary, keep the mocked boundary narrow. Maintain focused real-provider or real-system tests for important assumptions hidden behind that boundary.

Assertions should focus on externally meaningful behavior and durable invariants rather than implementation details. A test may exercise a broad realistic slice of the system while asserting only the behavior it is responsible for proving.

## Focused local tests

Pure/local tests remain valuable when the behavior is naturally deterministic and does not benefit from infrastructure.

Examples:

```text
ID encoding/parsing
path validation
request/response mapping
production script naming
token signing/verification
provider error normalization
state-transition rules
```

Do not start infrastructure when it adds no confidence.

## PostgreSQL-backed tests

Any test that exercises code needing PostgreSQL uses real PostgreSQL 18 through Testcontainers, including focused application-service tests. Initialize it from committed migrations.

Do not fake or mock:

```text
PostgreSQL
Drizzle
repositories
database-facing services
```

merely to keep a test free of Docker or make it look like a pure unit test.

Use the real database for behavior involving:

```text
application services that read/write platform state
foreign keys
unique constraints
transactions
rollback behavior
isolation/locking
idempotency conflicts
SQL semantics
Drizzle queries
migration correctness
provider-failure recovery that persists/reloads database state
membership/authorization backed by database state
```

A narrow fake remote-provider boundary may be combined with real PostgreSQL when the test specifically proves local persistence/recovery around the remote call.

## Provider contract tests

Critical assumptions about GitHub/Cloudflare APIs must have focused tests against development provider environments.

Examples:

```text
GitHub template generation permissions
repo-scoped installation token behavior
Sandbox outbound Git auth
Workers for Platforms deployment/upload behavior
Hyperdrive connectivity
```

Do not replace a real provider-contract test with a mock when the provider behavior itself is what matters.

Keep these focused enough that failures identify a provider-contract problem instead of re-running the entire product.

## Real cloud golden E2E

The core VibeEasy product requires a real cloud acceptance path proving at least:

```text
create app
managed repository exists
ensure real Sandbox
clone durable dev branch
start real dev server
load rendered preview
edit source
observe HMR without dev-process replacement
checkpoint
verify remote dev SHA
destroy physical Sandbox
recover from GitHub
verify recovered app
```

Also maintain a destructive recovery invariant:

```text
uncheckpointed edit
→ verify visible
→ destroy Sandbox
→ recover
→ edit is gone
```

Do not claim cloud parity from mocked tests, local Wrangler, bundling, Docker image build, or dry-run deployment.

## Production acceptance

Before production deployment is considered complete, prove:

```text
exact source SHA build
Workers for Platforms upload
health check
activation
production dispatch routing
failed deployment preserves previous active version
```

## Test speed and scope

Ordinary PR CI should stay fast enough for active development, but speed is not a reason to replace meaningful real-system coverage with mocks.

Prefer improving:

```text
fixture reuse
shared Testcontainers
state reset strategy
test parallelism
provider call count
test scope
```

before lowering fidelity.

Expensive, destructive, rate-limited, or genuinely slow real-cloud suites should be explicit, targeted, and run manually/nightly/pre-release as appropriate rather than making every edit wait on them.

Do not make every test an end-to-end test. Choose the smallest realistic scope that proves the invariant while keeping important integration boundaries real.

Do not weaken a meaningful integration/E2E test merely to make it faster.

## No fabricated success

If a test was skipped because credentials/environment were missing, say it was skipped.

If Wrangler bundled successfully, say it bundled successfully. Do not call that a deployed or working cloud test.

If a provider test has not run, do not claim provider behavior is verified.

---

# 20. CI and Local Validation

Use the pinned workspace tooling.

Primary local validation:

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm db:migrate
corepack pnpm check
corepack pnpm --filter vibeeasy-starter build
```

PostgreSQL integration tests use a PostgreSQL 18 Testcontainer and apply committed Drizzle migrations automatically. Docker or another Testcontainers-supported container runtime must be running; no external test database URL is needed. Database-backed tests are integration tests, while focused unit tests run without PostgreSQL.

When changing infrastructure, also run formatting/validation for the affected OpenTofu environment(s). Validation must never provision resources.

When changing Cloudflare Worker configuration, use Wrangler local/dry-run checks as syntax/configuration evidence only.

When changing the Sandbox SDK or image, keep the `@cloudflare/sandbox` package and copied `cloudflare/sandbox` container-server version exactly paired, then rerun the real cloud golden E2E before considering the upgrade accepted.

Do not add production deployment or OpenTofu apply side effects to ordinary unit/integration tests.

---

# 21. Errors, Logging, and Observability

Errors, logs, traces, and external reporting must share one coherent platform contract.

## Canonical error semantics

REST, MCP, the future control panel, Workflows, and internal callers must use the same underlying VibeEasy error definitions. Do not implement independent error taxonomies per transport.

Keep stable machine-readable error codes separate from human-readable messages. Error messages may improve without changing the code clients/agents reason about.

Every externally meaningful failure must have intentional retry/recovery semantics. The canonical classifications must be able to express at least:

```text
never
safe
backoff
inspect_first
after_user_action
```

Unknown outcome is a real state, not a synonym for failure. If `workspace.exec` times out after execution may have begun, preserve an unknown/inspect-first outcome and do not encourage blind retry of side-effectful commands.

Provider-specific failures should normally map to VibeEasy semantic error codes. Provider names, request IDs, status codes, and raw causes belong in safe internal diagnostic context, not in the stable public error namespace.

External errors must be safe and structured. Never return raw exceptions, provider payloads, stack traces, secrets, SQL, internal configuration, or provider credentials to users/agents.

## Correlation identities

Use distinct identities for distinct scopes:

```text
request_id   = one inbound HTTP/MCP request
trace_id     = one execution trace/attempt
operation_id = one logical VibeEasy operation across retries/async boundaries
error_id     = one concrete error occurrence
```

A retry may receive a new `request_id` and `trace_id` while retaining the same `operation_id` when it is continuing the same logical operation.

Public HTTP requests should carry a request ID where appropriate. User/agent-facing failures should expose safe correlation references such as `error_id` and `operation_id` when they materially help support/recovery.

## Capture once, enrich through boundaries

Errors may be normalized/enriched as they cross provider and application-service boundaries, but they should be logged/captured as an error once at the top-level platform boundary.

Do not use catch-log-rethrow patterns that produce duplicate logs/Sentry events for the same failure.

Expected domain outcomes such as validation errors, authorization failures, not-found results, conflicts, setup-required states, and handled rate limits are not automatically platform defects.

## Structured logging contract

Platform business code must use the canonical VibeEasy logger/observability helper once it exists. Do not scatter raw `console.log`, `console.warn`, or `console.error` calls through business code.

The Cloudflare Worker logger should remain thin and emit structured objects through the Worker runtime console path so Cloudflare Workers Logs can ingest/index them directly.

Do **not** add Pino or another Node-oriented logging framework by default. Add a logging dependency only when a concrete runtime/service requirement demonstrates value that the thin Worker logger does not provide.

Prefer structured fields over embedding operational context in free-form strings. Use one canonical field naming convention for emitted telemetry.

Logs should describe meaningful events/state transitions. Use tracing spans for duration-bearing operations instead of noisy start/complete log pairs for every internal function.

Examples:

```text
span: workspace.ensure
span: sandbox.start
span: deployment.build

event: workspace.ready
event: checkpoint.completed
event: deployment.failed
event: maintenance.orphan_detected
```

Metrics/timings must describe what they actually measure. Do not label a partial phase as end-to-end readiness.

## Safe-by-default telemetry

Telemetry is allowlist-driven. Log enough safe context to diagnose failures, but do not emit by default:

```text
Authorization headers
session cookies
OAuth tokens
GitHub installation tokens
Sandbox/provider credentials
private keys
Better Auth secrets
Hyperdrive credentials
customer secrets or environment-variable values
request bodies
user prompts or LLM conversations
customer source code
raw workspace stdout/stderr
email addresses or personal names
full URLs containing sensitive query strings
```

`workspace.exec` platform telemetry should capture safe operational metadata such as executable name, duration, exit code/outcome, truncation, and correlation IDs when useful—not arbitrary command text/output that may contain secrets.

Customer-application logs, browser console output, and generated-app exceptions are a separate trust/observability domain from VibeEasy platform telemetry. Do not send arbitrary customer-app failures into the platform error stream by default.

## Durable state vs diagnostics

Logging, tracing, Sentry, and future exporters are diagnostics, not durable business state.

PostgreSQL/provider-native runtime state remains authoritative for deployments, operations, resources, idempotency, and recovery. A successful telemetry export must never be required for a business operation to be considered committed.

Sentry/OpenTelemetry/export wiring is allowed to sit behind this contract. Vendor-specific integration must not redefine public error semantics or become a second source of truth.

---

# 22. Security Rules

Assume customer source and code are untrusted.

Security boundaries that must remain explicit:

```text
platform Worker secrets vs Sandbox container
platform auth cookies vs preview app
one app repository vs another app repository
one workspace membership vs another workspace
control-plane provider credentials vs customer runtime
OpenTofu state vs source control
```

Use least privilege.

Never solve a credential problem by broadening a Sandbox token to the entire organization/account.

Never accept user-controlled provider identities without validating they belong to the authorized VibeEasy resource.

Validate path traversal and repository routing strictly.

Avoid open redirects and credential-forwarding redirects.

Use HTTPS to providers.

Do not add SSRF-capable URL fetch features without explicit URL/IP/TLS/redirect controls.

When a security boundary is uncertain, prefer fail-closed behavior and document the missing capability.

---

# 23. Performance and Cost Discipline

Optimize measured bottlenecks, not imagined ones.

Useful areas to instrument:

```text
Git hydration time
dependency installation time
dev-server readiness time
total Sandbox ensure time
GitHub provider calls per operation
build/deploy phase durations
```

Do not claim performance targets until measured in the real environment.

Avoid repeated provider calls for information already held in trusted durable state.

Cache stable setup or short-lived provider credentials only when scope and invalidation are clear.

Do not keep Sandboxes alive for an entire human session. Keepalive is for bounded operations, then release it.

VibeEasy cost is primarily platform runtime/infrastructure, not model tokens. Do not add architecture around token metering as a platform-core concern unless the business model changes.

---

# 24. Documentation Rules

Active documentation must match the code that exists now.

Keep these aligned:

```text
README.md
docs/architecture.md
docs/platform-infrastructure.md
docs/app-standard.md
AGENTS.md
```

Historical migration logs and design discussions should not masquerade as current architecture.

If a migration/status document becomes stale after completion, archive it or replace it with a concise current-status document.

Do not leave dead architecture instructions such as references to removed Go services, removed Sandbox Bridge clients, removed OpenAPI contracts, or deleted commands in active docs.

`dicussions/` contains preserved project discussions/notes. Keep it intact unless a human explicitly asks to reorganize or rewrite it.

When a substantial architecture or provider assumption changes, update the relevant current doc in the same change.

---

# 25. Change Discipline for Agents

Before editing:

1. Read this file.
2. Read the relevant current architecture doc.
3. Inspect the existing implementation and tests.
4. Identify the authoritative path for the behavior being changed.
5. Identify every material external dependency, protocol, SDK, provider, runtime, or security mechanism involved. If any are involved, follow [`docs/external-dependency-research.md`](docs/external-dependency-research.md) before coding.
6. Inspect the exact pinned versions/configuration in this repository and verify the current official upstream implementation guidance. Check changelogs/migration notes and authoritative source/types when behavior may have changed or documentation is ambiguous.
7. Establish the implementation-relevant research conclusion before changing code. **Do not implement fast-moving external behavior from model memory alone.**

External research is mandatory for material work involving Cloudflare, MCP, Better Auth/OAuth, GitHub APIs/Octokit, Wrangler/Vite/Miniflare, Neon/Hyperdrive, OpenTofu/provider APIs, OpenAI/ChatGPT, Claude/Anthropic, Gemini/Google, or security-sensitive networking/auth/persistence/deployment behavior.

The detailed source-priority, security, reconciliation, testing, and reporting rules are defined in [`docs/external-dependency-research.md`](docs/external-dependency-research.md) and are part of this engineering contract.

If current verified upstream behavior contradicts a task's implementation wording, preserve the task's product invariant and adapt to the current supported mechanism. Report the discrepancy and update the relevant tests/docs; do not blindly implement stale APIs or unsupported assumptions.

While editing:

```text
preserve unrelated user work
prefer the smallest correct change
reuse the established path
keep dependencies explicit
do not introduce parallel architectures
add/adjust tests for the invariant being changed
```

After editing:

```text
run the narrow relevant tests first
run broader checks when the change warrants it
state exactly what passed, failed, or was skipped
for externally researched tasks, report a concise Research summary
update active docs when behavior/architecture changed
remove dead code/dependencies made obsolete by the change
```

Do not respond to a failing production-path test by weakening the assertion until it passes.

Do not silently replace a real provider path with a mock in order to claim completion.

Do not make speculative cleanup across unrelated modules while implementing a focused feature.

If the existing architecture makes the feature awkward, first determine whether the problem is a real missing boundary or merely local inconvenience.

---

# 26. Current Near-Term Priorities

Before continuing the normal product queue, establish the canonical error contract and structured logging/correlation foundation defined by the current P1 observability tasks. Sentry/export wiring and end-to-end observability validation may follow later before beta, but new product work must reuse the canonical error/logging conventions rather than invent local ones.

Unless a human changes the plan, finish the product foundation in this order:

1. Make all workspace operations recover correctly from a cold/disposable Sandbox.
2. Harden the preview trust boundary so platform auth/credentials never reach customer code.
3. Restore and pass the real TypeScript cloud golden development-loop E2E.
4. Complete authenticated MCP OAuth/CIMD and scope acceptance.
5. Enforce per-app workspace/Sandbox mutation serialization.
6. Establish the headless-IDE application boundary so public workspace semantics do not expose Sandbox implementation details.
7. Establish deployment as an independent exact-source-revision domain before production deployment implementation expands.
8. Expose the complete headless-IDE REST/MCP surface needed to build an app.
9. Reduce unnecessary GitHub API calls while preserving repo-scoped credentials.
10. Tighten public-ID canonicalization and deployment database invariants before production data exists.
11. Provision and verify the development Neon/Hyperdrive/dispatch infrastructure with OpenTofu.
12. Implement exact-SHA production deployment and real dispatch acceptance.
13. Add browser/console observability and the human console after the core agent loop is proven.

Do not restart macro-architecture design unless a concrete blocker invalidates one of the hard invariants above.

The next source of truth should come from running the real product path, not from adding another abstraction.
