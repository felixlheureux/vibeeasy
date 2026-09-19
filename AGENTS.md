# AGENTS.md

# VibeEasy Platform — Agent Engineering Contract

This file is the operating contract for coding agents working in `vibeeasy/platform`.

It is intentionally prescriptive.

The goal is not to describe every implementation detail. The goal is to prevent architectural drift, accidental duplication of patterns, unsafe shortcuts, brittle tests, and infrastructure decisions that conflict with the product.

If another document disagrees with this file, follow this precedence unless a human explicitly says otherwise:

1. Direct human instruction in the current task.
2. This `AGENTS.md`.
3. The current architecture documents in `docs/`.
4. Existing code patterns that are consistent with the above.
5. Your own preference.

Do not introduce a second architectural pattern because it feels cleaner locally.

If the requested change would violate a rule below, stop and explain the conflict instead of silently bypassing the rule.

---

# 1. Product Context

VibeEasy is an **agent-first full-stack application platform**. AI agents are the primary operational actors, while humans retain ownership, oversight, configuration, approvals, and control through a first-class dashboard.

The principal actor for day-to-day operations is not a developer manually configuring infrastructure.

The principal actor is an agent working on behalf of a human.

The intended model is:

```text
Human
  │
  │ intent / approval / judgment
  ▼
Agent
  │
  ├── Skill
  ├── MCP
  └── API
       │
       ▼
    VibeEasy
       │
       ▼
Application + infrastructure
```

Humans remain the owners and decision-makers.

VibeEasy has two first-class actor types with different primary responsibilities:

```text
AGENT
build
modify
deploy
diagnose
operate
verify
recover

HUMAN
own
configure
approve
inspect
govern
pay
manage
override
```

Humans use the dashboard for ownership, governance, configuration, approvals, billing, and observability.

Humans:

```text
define intent
manage workspaces and users
inspect apps and environments
connect integrations such as Stripe
manage domains
create/rotate/revoke secrets and keys
review billing and usage
inspect deployments and logs
approve sensitive/destructive actions
make judgment calls
intervene or override when needed
```

Agents:

```text
modify application code
provision/bind platform capabilities
deploy
inspect operations
search logs
diagnose failures
retry safely
verify outcomes
evolve the app over time
```

The platform should therefore expose machine-operable primitives:

```text
predictable APIs
stable prefixed resource IDs
structured errors
idempotent mutations
durable operations
machine-readable logs
explicit recovery states
safe defaults
constrained capabilities
deterministic application conventions
```

A request such as:

> "Add user uploads to this app."

should be executable by an agent end to end:

```text
understand supported capability
modify code
bind storage
build artifact
upload artifact
deploy
inspect operation
verify runtime
diagnose if needed
report completion
```

without requiring the human to understand:

```text
Workers for Platforms
D1 internals
R2 implementation details
SQS
IAM
SES
dispatch namespaces
provider-specific resource IDs
```

VibeEasy is not infrastructure exposed to developers with an AI layer added afterward.

It is an application framework and operating platform built for agents as first-class actors.

**Agent-first does not mean agent-only.** The codebase must remain concise, understandable, reviewable, and maintainable by a human engineer.

Provider details remain implementation details.

# 2. Product Priorities

When choosing between two reasonable designs, use this priority order:

1. Ship quickly.
2. Secure by default.
3. Reliable under realistic failures.
4. Simple to operate and maintain.
5. Scalable without a fundamental rewrite.
6. Good engineering and learning value.

Do not optimize the product as a research project.

Do not introduce infrastructure because it is interesting.

---

# 3. Architectural Style

The backend architecture is:

```text
modular monolith
+
vertical slices
+
control-plane / data-plane separation
+
durable operations
+
event-driven async execution
+
reconciliation
```

The control plane is VibeEasy.

The customer data plane is primarily Cloudflare.

Customer applications must continue serving traffic when the VibeEasy control plane is unavailable.

VibeEasy manages changes.

Cloudflare serves deployed customer applications.

---

# 4. Non-Negotiable Architecture Rules

The following are hard constraints.

```text
REST API is authoritative.

MCP is the primary agent interface.

Agent Skill defines correct usage.

CLI is optional.

Domain logic does not depend on Echo or HTTP.

MCP and HTTP call the same application services.

Human and agent surfaces are different presentations of the same platform capabilities.

Dashboard, REST, and MCP must not implement independent business rules.

Human UI should expose outcomes and governance; agent interfaces should expose precise machine-operable actions.

Both converge on the same application services and authorization model.

PostgreSQL owns durable control-plane state.

Bun is the normal persistence layer.

Goose owns VibeEasy PostgreSQL schema migrations.

SQS delivers production backend work.

A transactional outbox bridges PostgreSQL and queue delivery.

A PostgreSQL-backed development queue provides local cross-process delivery.

Operations own long-running workflow state.

Durable multi-step operations are implemented as explicit Go workflows. Simple asynchronous work should remain simple.

Workers execute operations only while holding a valid fenced lease.

SQS visibility timeout is not operation ownership.

GitHub is the sole source of truth for application source code.

Managed application repositories are owned and operated by VibeEasy. End users never need a GitHub account, GitHub authorization, repository configuration, branch management, or Git credentials. GitHub is an internal implementation detail of VibeEasy source persistence.

Do not expose GitHub repository URLs, provider IDs, branch names, commit SHAs, GitHub installation details, or credentials in normal user-facing APIs or UI unless explicitly required for an integration/export feature.

Managed repositories are deterministically named 'vibeeasy/app-<appID>' using the immutable app ID. Repository provisioning is idempotent: checks existence, creates private repo with initial commit on 'main', and initializes branch reference 'vibeeasy/dev'.

A VibeEasy app has exactly two runtime concepts:
1. Sandbox
2. Production

Sandbox is a mutable Git checkout (branch 'vibeeasy/dev' at '/workspace/app') running inside Cloudflare Sandbox. It provides coding agents a full remote development computer with filesystem, shell, processes, package manager, tests, and live Vite HMR preview.

The VibeEasy Sandbox is logically persistent but physically disposable. If physical compute sleeps or dies, VibeEasy recreates it by cloning/fetching 'vibeeasy/dev' from GitHub. Uncheckpointed Sandbox edits are ephemeral; milestone checkpointing is expected.

Production is an immutable deployment built from an exact commit SHA on 'main' and served via Cloudflare Workers for Platforms.

'workspace.checkpoint' commits and pushes current workspace changes to 'vibeeasy/dev'.

'production.deploy' merges 'vibeeasy/dev' into 'main' and initiates a deterministic build and deployment from that exact commit.

Strict prohibitions — do not introduce:
- source manifests
- source blobs
- VibeEasy-owned filesystem revisions
- Preview resources or prv_ identifiers
- revision-to-preview synchronization
- generic environments
unless architecture.md is explicitly changed first.

Artifacts must be durable and ready before deployment is accepted.

Provider SDK types must not leak into domain packages.

Customer D1 migrations are owned by the VibeEasy deployment workflow.

Application rollback does not imply database rollback.

Testcontainers PostgreSQL is mandatory for database/API integration tests.

Tests favor large realistic critical paths over duplicated mocked tests.

Local development must not require AWS or remote Cloudflare for ordinary backend work.

Real provider behavior is tested against real development provider environments.

Do not add infrastructure dependencies before they solve a concrete problem.
```

---

## Human Maintainability and Single Source of Truth

Agent-first must never become human-hostile.

The codebase should optimize for:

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

Do not accept duplicated behavior merely because it makes one agent task easier in isolation.

The core rule is:

> A concept should have one authoritative implementation and many callers, not many implementations that must stay synchronized.

This applies especially to:

```text
business rules
authorization rules
validation rules
error mappings
resource prefix registries
state transitions
provider capability mappings
artifact/manifest rules
migration compatibility rules
operation phase definitions
retry classifications
serialization contracts
```

Bad:

```text
HTTP handler validates deployment state
MCP handler repeats the same validation
```

Good:

```text
HTTP adapter ─┐
              ├── DeploySandbox service
MCP adapter  ─┘
```

Bad:

```text
apps package has one prefix map
API package has another
tests define a third copy
```

Good:

```text
platform/id
→ canonical prefix registry
→ reused by API, MCP, logs, and tests
```

Bad:

```text
Cloudflare adapter classifies provider failures
deployment workflow separately reclassifies the same SDK errors
```

Good:

```text
provider adapter
→ normalized provider outcome
→ workflow consumes normalized semantics
```

### Acceptable duplication

Not all duplication is harmful.

Small local duplication is acceptable when it reduces coupling and does **not** create two sources of truth.

Examples:

```text
two tiny request DTOs that happen to share fields
two local formatting helpers
similar test setup
simple glue code
```

Do not create an abstraction merely to remove a few repeated lines.

Use this test:

> If this behavior changes, will a human need to remember to update more than one place?

If yes, prefer one authoritative implementation.

If no, small duplication may be clearer than a shared abstraction.

### Avoid speculative DRY

Do not create:

```text
generic mapper frameworks
generic validation engines
shared "utils" dumping grounds
generic domain base classes
generic repository layers
generic cloud-resource abstractions
```

just to eliminate superficial repetition.

Prefer:

```text
domain-owned helper
small capability interface
canonical registry
single service method
explicit function
```

The objective is not minimum line count.

The objective is minimum **conceptual surface area** while preserving correctness, security, recovery, and testability.

A human should be able to answer:

```text
Where is this behavior defined?
What calls it?
What owns this state?
What test proves it?
```

without discovering competing implementations.

When changing an existing concept, modify the authoritative path instead of creating a second implementation beside it.

If the existing path is difficult to extend, improve the appropriate boundary rather than bypassing it with duplicate logic.


# 5. Approved Backend Stack

Use these choices unless a human explicitly changes them.

| Concern | Choice |
|---|---|
| Language | Go 1.27, pinned |
| HTTP | Echo v5 |
| Persistence | Bun |
| PostgreSQL driver | Bun `pgdriver` |
| Database | PostgreSQL |
| Platform migrations | Goose v3 |
| Production async delivery | AWS SQS |
| Reliable DB → queue bridge | Transactional outbox |
| Local durable delivery | PostgreSQL-backed dev queue |
| Cloudflare API | Official Cloudflare Go SDK |
| AWS API | AWS SDK for Go v2 |
| MCP | Official `modelcontextprotocol/go-sdk` |
| UUIDv7 | `google/uuid.NewV7` |
| Configuration | `caarlos0/env` |
| Validation | `go-playground/validator/v10` |
| Logging | Standard library `log/slog` |
| Database integration testing | Testcontainers for Go |
| API contract | OpenAPI |
| OpenAPI generation | `oapi-codegen` with Echo v5 support |
| Infrastructure | OpenTofu |

Do not replace these with personal preferences during unrelated work.

Examples of changes that require explicit approval:

```text
Echo → Chi/Fiber/Gin
Bun → GORM/sqlc
SQS → River/Kafka/NATS
Goose → another migration tool
PostgreSQL → another control-plane database
OpenTofu → Pulumi/Terraform/CDK
```

---

# 6. Technologies We Do Not Add Without a Concrete Requirement

Do not introduce these preemptively:

```text
Redis
Kafka
NATS
Temporal
River
Kubernetes
Step Functions
EventBridge
Elasticsearch
ClickHouse
service mesh
generic workflow DSL
generic repository framework
dependency injection framework
large mocking framework
```

A library or service must solve a demonstrated problem.

"Could be useful later" is not enough.

---

# 7. Repository Organization

Use a single Go module initially.

Expected high-level shape:

```text
cmd/
├── api/
├── worker/
├── mcp/
└── migrate/

internal/
├── bootstrap/
├── apps/
├── workspaces/
├── environments/
├── artifacts/
├── deployments/
├── operations/
├── domains/
├── email/
├── payments/
├── secrets/
├── usage/
├── billing/
├── audit/
├── providers/
│   ├── cloudflare/
│   ├── aws/
│   ├── github/
│   └── stripe/
├── apperror/
├── testapp/
└── platform/
    ├── database/
    ├── queue/
    ├── logging/
    ├── config/
    ├── http/
    ├── identity/
    ├── crypto/
    ├── id/
    └── clock/

migrations/

api/
└── openapi.yaml

agent/
└── skill/

infra/
└── opentofu/

docs/
```

Do not create top-level global folders such as:

```text
controllers/
services/
repositories/
models/
```

Business code belongs to vertical slices.

---

# 8. Vertical Slice Ownership

A domain slice owns:

- business rules
- application services
- persistence queries
- state transitions
- workflows specific to that domain
- domain-specific API adapter code where appropriate
- domain tests

Example:

```text
internal/deployments/
├── api.go
├── service.go
├── database.go
├── model.go
├── workflow.go
├── events.go
└── *_test.go
```

These filenames are examples, not mandatory.

Do not enforce an arbitrary file count.

Each slice owns its database behavior.

The shared database package must not become a central repository for every query.

---

# 9. Shared Platform Packages

`internal/platform/*` contains small reusable infrastructure capabilities.

Good examples:

```text
database connection and tx helpers
queue interfaces/adapters
request IDs
logging helpers
configuration
clock abstraction
ID encoding
HTTP middleware
cryptographic primitives
```

Bad examples:

```text
generic business service framework
generic repository framework
god utility package
cross-domain query collection
domain state machines
```

Shared code should be shared because it is truly infrastructure, not because two files look similar.

---

# 10. Constructor Injection

Use explicit constructor injection.

Dependencies should be visible in Go.

Good:

```go
type Service struct {
    db         *bun.DB
    artifacts  ArtifactStore
    clock      clock.Clock
}

func NewService(
    db *bun.DB,
    artifacts ArtifactStore,
    clock clock.Clock,
) *Service {
    return &Service{
        db: db,
        artifacts: artifacts,
        clock: clock,
    }
}
```

Avoid:

```text
global service locators
magic registries
runtime DI containers
hidden package globals
```

---

# 11. Interfaces

Introduce interfaces at useful boundaries.

The preferred abstraction style is **capability-oriented**, owned by the consuming domain.

Good examples:

```text
deployment.Runtime
artifact.Store
email.Sender
payments.Provider
dns.Provider
queue.Publisher
clock.Clock
identity.Provider
```

A domain should depend on the capability it needs, not on a vendor SDK and not on a universal cloud abstraction.

Good:

```go
type Runtime interface {
    Deploy(ctx context.Context, req DeployRequest) (DeployResult, error)
    Inspect(ctx context.Context, deploymentID string) (DeploymentState, error)
}
```

Bad:

```go
type CloudProvider interface {
    CreateDatabase(...)
    CreateQueue(...)
    CreateWorker(...)
    CreateBucket(...)
    CreateDomain(...)
    SendEmail(...)
}
```

Do not build a lowest-common-denominator provider abstraction for hypothetical multi-cloud support.

Do not mirror vendor SDKs behind an interface one-for-one.

Do not create interfaces simply because a concrete service exists.

Bad:

```go
type DeploymentServiceInterface interface {
    Deploy(...)
}
```

when there is only one internal service and no meaningful substitution boundary.

Prefer concrete internal services.

Provider interfaces should be narrow enough that the consuming domain expresses **VibeEasy semantics**, while the adapter translates those semantics into provider-specific behavior.

The abstraction boundary should preserve provider differences that materially affect correctness.

Do not flatten important distinctions just to make providers look identical.

Example:

```go
type ProviderOutcome string

const (
    OutcomeSafeToRetry    ProviderOutcome = "safe_to_retry"
    OutcomeNeedsReconcile ProviderOutcome = "needs_reconciliation"
    OutcomeTerminal       ProviderOutcome = "terminal"
)

type ProviderError struct {
    Kind    string
    Outcome ProviderOutcome
    Err     error
}
```

The domain/workflow should reason about:

```text
safe to retry
needs reconciliation
terminal
```

not:

```text
Cloudflare SDK error type
AWS SDK error type
Stripe SDK error type
```

The provider adapter owns:

```text
provider request/response models
provider IDs
provider error types
provider retry quirks
provider request IDs
provider-specific reconciliation details
SDK configuration
```

The domain owns:

```text
VibeEasy capability semantics
authorization
workflow decisions
operation state
business invariants
```

Use this mental model:

```text
VibeEasy domain
    ↓
"What capability do I need?"
    ↓
narrow capability interface
    ↓
provider adapter
    ↓
"How does this provider implement it?"
```

Do not use this model:

```text
VibeEasy
    ↓
generic cloud abstraction
    ↓
vendor
```

Portability is a useful consequence of clean boundaries. It is not a reason to build speculative generic infrastructure.


# 12. Service Boundary

Application services are the reusable business boundary.

Example:

```go
func (s *Service) DeploySandbox(
    ctx context.Context,
    actor identity.Actor,
    cmd DeploySandboxCommand,
) (operations.Operation, error)
```

The same service should be callable from:

```text
HTTP
MCP
integration tests
future CLI
```

Do not place core business logic in:

```text
Echo handlers
MCP tool handlers
CLI commands
queue consumers
```

Those are adapters.

---

# 13. HTTP Handler Rules

HTTP handlers should be thin.

A handler generally does:

```text
parse request
validate transport shape
resolve actor
call application service
map result
return response
```

It should not:

```text
run database queries directly
call Cloudflare directly
implement authorization rules
perform workflow transitions
construct SQL
contain retry logic
```

Never return raw internal errors.

Never return provider error bodies.

---

# 14. MCP Rules

MCP is the primary agent-facing interface.

Use the official MCP Go SDK.

For the first local coding-agent integration, use stdio.

```text
coding agent
↓
cmd/mcp
↓
stdio
↓
application services
```

Do not invent a second business layer for MCP.

MCP tools call the same services as HTTP.

Initial conceptual tools include:

```text
apps.create
apps.inspect
apps.health

workspace.list
workspace.read
workspace.write
workspace.search
workspace.exec
workspace.processes
workspace.logs
workspace.preview
workspace.checkpoint

production.deploy
production.status

operations.get
logs.search
```

Mutating MCP tools require:

```text
idempotency_key
```

Long-running tools return an operation immediately.

Do not hold an MCP call open while waiting for a deployment to finish.

### Workspace & Production MCP Tool Rules

- `workspace.checkpoint` commits and pushes current workspace changes to `vibeeasy/dev` and returns the new commit SHA.
- `production.deploy` merges `vibeeasy/dev` into `main`, records the commit SHA, and triggers an asynchronous production deployment (returns `op_` operation).
- `workspace.exec` gives the agent standard command-line capabilities (e.g. `pnpm add`, `pnpm test`, `pnpm lint`, `pnpm build`) inside `/workspace/app`.
- `workspace.preview` returns the authenticated live development preview URL.
- Code changes flow natively inside the workspace via `workspace.write` or shell tools.

---

# 15. CLI Rules

CLI is optional.

Do not make any platform capability depend on a CLI.

If a CLI is introduced later, it must be a thin client over the same public API.

Do not place business logic in the CLI.

---


# Human Dashboard Contract

The human dashboard is a first-class product surface.

Agent-first does **not** mean dashboard-less.

The dashboard exists primarily for:

```text
ownership
governance
configuration
approvals
billing
user/workspace management
integration setup
secret/key management
observability
manual intervention
```

Expected human-facing capabilities include:

```text
Account & workspace
- sign in
- manage workspace
- invite/remove users
- manage roles/permissions

Apps
- list apps
- inspect health/status
- inspect environments
- inspect current deployment
- inspect deployment history
- archive/delete where allowed

Integrations
- connect Stripe
- configure domains
- configure email
- manage source integrations where applicable

Secrets & keys
- create
- replace/rotate
- revoke
- inspect bindings
- never re-display plaintext after creation

Billing & usage
- current spend
- usage by app
- invoices
- limits/budgets
- payment/account status

Observability
- recent deployments
- failed operations
- basic logs
- errors
- request/deployment correlation
- health and usage

Approvals / sensitive actions
- production deployment where required
- domain purchase
- Stripe onboarding
- destructive actions
- expensive capability enablement
```

The default dashboard should be **outcome-oriented**, not provider-oriented.

Good:

```text
BookingThing

Online
Production: Healthy

Last deployment
2 minutes ago · succeeded

Database
Healthy

Email
Configured

Payments
Connected

Usage this month
$3.82

Recent issues
None
```

Bad:

```text
SQS queue URL
D1 database UUID
Cloudflare dispatch namespace
SES configuration set
R2 bucket name
```

Provider internals may be visible in explicitly advanced/debug views when useful, but they are not the primary product language.

## Shared Capability Rule

Human and agent surfaces are different presentations of the same platform capabilities.

The intended architecture is:

```text
React Dashboard
      │
      ▼
REST API ───────────────┐
                        │
MCP Adapter ────────────┼── Application Services
                        │
future CLI ─────────────┘
```

The dashboard normally calls the REST API.

MCP calls the same application services through its adapter.

Do **not** create independent dashboard business logic.

Bad:

```text
dashboard Stripe-connect logic
+
MCP Stripe-connect logic
+
API Stripe-connect logic
```

Good:

```text
Dashboard → REST ─┐
                  ├── payments.ConnectAccount(...)
MCP ──────────────┘
```

The same rule applies to:

```text
secret rotation
domain configuration
deployment actions
user/workspace management
billing limits
integration enablement
app lifecycle actions
```

Authorization and idempotency must be consistent regardless of the initiating surface.

The dashboard is not a privileged shortcut around application services.

## Human UI vs Agent Interface

Optimize each surface for its principal actor.

Human UI should emphasize:

```text
status
outcomes
history
approvals
configuration
billing
governance
readability
safe manual controls
```

Agent interfaces should emphasize:

```text
precise actions
stable schemas
structured errors
idempotency
machine-readable state
operation IDs
recovery guidance
```

Both surfaces must operate on the same underlying platform concepts.

Do not create separate domain models for "dashboard behavior" and "agent behavior."


# 16. API Design Philosophy

The API should feel predictable and Stripe-like.

This means:

```text
stable resource conventions
opaque prefixed IDs
request IDs
idempotency
structured errors
cursor pagination
explicit action endpoints where appropriate
versioned API
```

It does not mean blindly copying every Stripe API decision.

---

# 17. API Versioning

Public REST routes start under:

```text
/v1/
```

Do not add version numbers to individual resource names.

Do not create `/v2` casually.

Breaking contract changes require deliberate API versioning decisions.

---

# 18. Public Resource IDs

Every externally visible resource uses an opaque prefixed ID.

Initial prefix registry:

```text
usr_   user
wsp_   workspace
app_   app
env_   environment
src_   source workspace
rev_   source revision
prv_   preview
bld_   build
art_   artifact
dep_   deployment
op_    operation
dom_   domain
sec_   secret
evt_   event
job_   job
req_   request
```

Underlying identifiers use UUIDv7.

Store UUIDs as native PostgreSQL `uuid`.

The API representation is:

```text
prefix + canonical encoded UUIDv7 bytes
```

Do not store the prefix string as the database primary key merely for convenience.

Do not create a second random public ID when the same UUIDv7 can back both internal and external representations.

### External Provider Resource Naming

When naming external cloud provider resources (such as Cloudflare Worker scripts, D1 databases, R2 buckets, SQS queues):

Use the entity's full unique identity (e.g. canonical Crockford Base32 `id.Encode(uuid)` or full hyphenless UUIDv7 string).

Never truncate UUIDv7 prefixes (e.g. `appID.String()[:8]`). In UUIDv7, the leading characters represent Unix millisecond timestamps; truncating to a prefix causes all resources created within the same minute to collide across apps and workspaces.

All external resource names must be deterministically generated via a single authoritative helper in the provider package.

---

# 19. ID Parsing

ID parsing must validate the resource prefix.

Example:

```text
GET /v1/apps/dep_...
→ INVALID_ID

GET /v1/apps/app_<valid-but-missing>
→ APP_NOT_FOUND
```

Do not silently accept the wrong resource type.

ID generation and parsing are small deterministic logic and should have exhaustive unit tests.

---

# 20. Public Resource Shape

Top-level API resources should generally include:

```text
id
object
created_at
```

Include:

```text
updated_at
```

where it has meaningful semantics.

Example:

```json
{
  "id": "app_01K...",
  "object": "app",
  "name": "TestBoard",
  "created_at": "2026-09-16T23:12:04Z"
}
```

Prefer related resource IDs over deep object nesting by default.

---

# 21. Request IDs

Every public HTTP request gets a request ID.

Return:

```text
Request-Id: req_...
```

Error responses include the same request ID.

Propagate the identifier across:

```text
HTTP
→ service
→ operation
→ outbox
→ queue message
→ worker
→ provider call context where possible
→ logs
```

Request IDs exist in development and production.

---

# 22. Idempotency

Idempotency is an application-service contract.

Do not implement authoritative idempotency only in middleware.

Persist something conceptually like:

```text
idempotency_records

workspace_id
actor_id
action
key
request_fingerprint
result_type
result_id
created_at
expires_at
```

The fingerprint includes:

```text
target resource
semantically relevant request fields
action
```

Rules:

```text
same key + same request
→ return same logical result

same key + different fingerprint
→ IDEMPOTENCY_CONFLICT

simultaneous duplicate requests
→ one mutation occurs
→ both resolve to same logical result

replay after async operation started
→ return original operation
```

After authorization, resolve an existing matching idempotency result before rejecting the request because the environment is now busy.

This prevents:

```text
first request succeeds
response is lost
client retries
environment is busy
```

from becoming a false conflict.

Mutation + idempotency record must commit atomically.

---

# 23. Pagination

Use cursor pagination.

Initial convention:

```text
limit
starting_after
```

List response:

```json
{
  "object": "list",
  "data": [],
  "has_more": false,
  "url": "/v1/apps"
}
```

Use resource IDs as cursors where appropriate.

Do not default to offset pagination for mutable collections.

---

# 24. Action Endpoints

Do not force every operation into generic CRUD if an explicit action is clearer.

Good:

```text
POST /v1/environments/env_.../deployments
POST /v1/operations/op_.../cancel
```

or another explicit action route where the semantics are obvious.

Keep action semantics consistent across the API.

---

# 25. Error Philosophy

Error handling must be:

```text
idiomatic Go internally
structured externally
safe for humans
machine-readable for agents
useful for durable retries
transport-independent
```

Core rule:

> Domain and service code return application semantics. Infrastructure preserves technical causes. HTTP and MCP decide how errors are presented.

---

# 26. Application Error Type

Use `internal/apperror`.

Conceptual type:

```go
type Code string

type Error struct {
    Code      Code
    Message   string
    Cause     error
    Retryable bool
    Details   map[string]any
}

func (e *Error) Error() string {
    return e.Message
}

func (e *Error) Unwrap() error {
    return e.Cause
}
```

Meaning:

```text
Code
→ stable platform meaning

Message
→ safe public description

Cause
→ internal technical cause

Retryable
→ useful retry metadata where applicable

Details
→ safe structured context
```

---

# 27. Expected vs Unexpected Errors

Expected failures use typed application errors.

Examples:

```text
resource not found
invalid state
authorization denied
environment busy
validation failure
budget exceeded
```

Unexpected technical errors use normal Go wrapping.

Good:

```go
return fmt.Errorf("load app %s: %w", appID, err)
```

Do not convert every technical error into `apperror.Internal` deep in the call stack.

The outer boundary maps unknown errors to `INTERNAL`.

---

# 28. Stable Error Codes

Prefer product-specific codes.

Examples:

```text
APP_NOT_FOUND
WORKSPACE_NOT_FOUND
ENVIRONMENT_BUSY
ARTIFACT_NOT_FOUND
ARTIFACT_NOT_READY
ARTIFACT_INVALID
IDEMPOTENCY_CONFLICT
DEPLOYMENT_ALREADY_ACTIVE
DEPLOYMENT_FAILED
HEALTH_CHECK_FAILED
MIGRATION_FAILED
MIGRATION_CHECKSUM_MISMATCH
DOMAIN_NOT_VERIFIED
DOMAIN_UNAVAILABLE
EMAIL_NOT_CONFIGURED
PAYMENTS_NOT_CONFIGURED
SECRET_NOT_FOUND
SPENDING_LIMIT_REACHED
PROVIDER_UNAVAILABLE
PROVIDER_RATE_LIMITED
VALIDATION_FAILED
INVALID_ID
INTERNAL
```

HTTP status codes are transport mappings, not business error identities.

---

# 29. HTTP Error Mapping

One central HTTP error handler maps application errors.

Do not return Echo-specific HTTP errors from domain/services.

Example mappings:

```text
APP_NOT_FOUND          → 404
ENVIRONMENT_BUSY       → 409
ARTIFACT_INVALID       → 422
IDEMPOTENCY_CONFLICT   → 409
PROVIDER_RATE_LIMITED  → 429
PROVIDER_UNAVAILABLE   → 503
INTERNAL               → 500
```

Keep mapping centralized.

---

# 30. Error Response Shape

Use a predictable response.

Example:

```json
{
  "error": {
    "type": "conflict_error",
    "code": "ENVIRONMENT_BUSY",
    "message": "A deployment is already running.",
    "param": null,
    "request_id": "req_...",
    "retryable": false,
    "details": {
      "active_operation_id": "op_..."
    },
    "next_actions": [
      "operations.get"
    ]
  }
}
```

`type` is a broad category.

`code` is the stable VibeEasy-specific identifier.

`next_actions` may be used when it genuinely helps an agent recover.

Do not expose:

```text
SQL errors
stack traces
provider response internals
credentials
AWS/Cloudflare resource IDs unless part of the intended public contract
```

### Diagnostic Integrity: Public vs Internal Shielding

Transport adapters (HTTP and MCP) must **never return raw internal error strings (`err.Error()`)** for unexpected errors. Return a safe generic message (`"An internal error occurred"`) to the caller, and log the raw technical details with correlation IDs internally.

When an async operation fails, the workflow must persist a stable `error_code` and a safe, human-meaningful `error_message` directly on the `operations` table, and mark the deployment as `failed`. Never leave `operations.error_code` as NULL or deployments stranded in `pending`.

---

# 31. Validation Errors

Validation errors should be structured.

Example:

```json
{
  "error": {
    "type": "invalid_request_error",
    "code": "VALIDATION_FAILED",
    "message": "The request contains invalid fields.",
    "request_id": "req_...",
    "details": {
      "fields": {
        "slug": "must contain only lowercase letters, numbers and hyphens"
      }
    }
  }
}
```

Do not make agents parse one giant prose string to identify invalid fields.

---

# 32. PostgreSQL Error Mapping

Do not leak PostgreSQL messages.

Known constraints should have intentional names.

Map known violations to stable application errors.

Example:

```text
apps_workspace_slug_key
→ APP_SLUG_ALREADY_EXISTS
```

Unknown database errors remain technical errors and are wrapped with `%w`.

---

# 33. Provider Error Normalization

Provider adapters normalize provider-specific failures.

Useful categories include:

```text
rate_limited
unavailable
unauthorized
invalid_request
conflict
timeout
outcome_unknown
```

Domain/workflow code must not depend directly on Cloudflare SDK error types.

---

# 34. Provider Retry Semantics

Do not treat `Retryable bool` as sufficient for external mutation safety.

Every provider mutation failure must be reasoned about as one of:

```text
safe_to_retry
needs_reconciliation
terminal
```

Examples:

```text
provider rate limit before mutation
→ safe_to_retry

network failed before request was sent
→ safe_to_retry

request may have reached provider but response was lost
→ needs_reconciliation

invalid Worker bundle
→ terminal
```

If outcome is uncertain, reconcile provider reality before issuing a conflicting mutation.

Never assume a database lease can cancel an already-issued provider request.

---

# 35. PostgreSQL Usage

Use Bun for normal persistence.

Use raw SQL where it is the clearest tool for:

```text
locking
SKIP LOCKED
conditional updates
complex constraints
PostgreSQL-specific behavior
```

Do not avoid SQL for ideological reasons.

Do not move all queries into a generic repository layer.

---

# 36. Transactions

Keep transactions short.

Good:

```text
validate local state
BEGIN
persist intent / records / outbox
COMMIT
call provider
persist provider outcome
```

Bad:

```text
BEGIN
call Cloudflare
wait for upload
call Stripe
wait for DNS
COMMIT
```

Never hold a transaction open during remote network operations.

### Transaction Composition and bun.IDB

Store, repository, and workflow checkpoint methods must accept `bun.IDB` (matching both `*bun.DB` and `bun.Tx`) or provide an explicit `Tx` variant so callers can compose atomic operations.

**Never open nested transactions on `*bun.DB` inside an existing `RunInTx`.** Opening an inner `RunInTx` on `*bun.DB` while holding an outer transaction deadlocks connection pools with low `MaxOpenConns` limits and creates split-brain partial commits.

Finalizing an operation (marking it `succeeded` or `failed`), updating deployment status (`active` or `failed`), and releasing the environment lock (`is_busy = false WHERE active_operation_id = ?`) **must commit together in a single atomic database transaction**.

---

# 37. Database Invariants

Important correctness rules belong in PostgreSQL where possible.

Use:

```text
foreign keys
unique constraints
partial unique indexes
conditional UPDATEs
row locks
optimistic version columns where useful
```

Do not rely only on Go memory to enforce critical invariants.

---

# 38. Platform Schema Migrations

Use Goose for VibeEasy PostgreSQL.

```text
Bun
→ queries

Goose
→ schema migrations
```

Prefer explicit SQL migrations.

Use a dedicated migration command.

Do not silently migrate the platform database during ordinary API startup.

CI must prove:

```text
fresh Postgres
→ Goose up from zero
→ application boots
```

---

# 39. Customer D1 Migrations

Customer D1 migrations are separate from VibeEasy PostgreSQL migrations.

Drizzle generates SQL.

VibeEasy owns production migration execution.

Use an authoritative ledger:

```text
_vibeeasy_migrations
```

Each migration has:

```text
stable migration ID
checksum
ordered position/path
```

Ledger records at least:

```text
migration_id
checksum
artifact_id
applied_at
```

Rules:

```text
applied + same checksum
→ skip

applied + different checksum
→ fail

new
→ validate
→ apply
→ record
```

Applied migrations may not silently change.

Recovery must determine whether a migration committed if a response was lost.

---

# 40. Initial D1 Migration Safety

Checkpoint-1 migrations must preserve compatibility with the currently running application.

Prefer additive changes such as:

```text
new table
nullable column
safe defaulted column
index
```

Do not automatically accept destructive changes such as:

```text
DROP COLUMN
DROP TABLE
rename actively used column
incompatible type change
```

unless explicit safe handling has been designed.

Code rollback does not roll back D1 automatically.

---

# 41. Durable Operations

Long-running work is represented by operations.

Examples:

```text
deployment.deploy
domain.purchase
domain.attach
email.enable
payments.enable
```

Suggested operation state includes:

```text
id
type
workspace_id
app_id
environment_id

status
current_phase

idempotency_key

requested_by
requested_at
started_at
completed_at

waiting_reason

error_code
error_message

workflow_version

cancellation_requested

attempt
max_attempts
next_run_at

lease_owner
lease_expires_at
lease_generation
```

Statuses:

```text
pending
running
waiting
succeeded
failed
cancelled
```

Status and phase are separate concepts.

---

# 42. Operation Steps

Persist workflow checkpoints.

Conceptual fields:

```text
operation_steps

id
operation_id
name
status
attempt
started_at
completed_at
heartbeat_at
error_code
input
output
```

Example:

```text
validate_artifact   succeeded
ensure_database     succeeded
migrate             succeeded
upload_assets       running
deploy_worker       pending
health_check        pending
```

A worker restart resumes from durable state.

---

# 43. Workflow Code

Durable multi-step operations are implemented as explicit Go workflows. Simple asynchronous work should remain simple; a single delivery task does not need a multi-phase workflow merely because it runs in the background.

Do not create:

```text
YAML workflow DSL
JSON state machine language
generic mini-Temporal
```

A deployment workflow can be ordinary Go with explicit persisted phases.

The operation engine may provide generic mechanisms for:

```text
claim
lease
retry
waiting
resume
timeout
cancellation
workflow version
```

The domain slice owns the actual workflow semantics.

### Never Substitute User Code with Stubs

Workflow and deployment engines must never deploy synthetic "OK" fallback scripts or empty bundles when user code is unreadable, corrupted, or missing an entrypoint.

If an artifact is invalid, fail the workflow phase immediately with a descriptive, typed `INVALID_ARTIFACT` error and mark the deployment failed. Silent substitution masks deployment errors and produces false-positive health checks.

---

# 44. Worker Ownership

SQS delivery does not grant exclusive operation ownership.

Before executing durable work, a worker must claim the operation in PostgreSQL.

Use:

```text
lease_owner
lease_expires_at
lease_generation
```

Every acquisition increments `lease_generation`.

Heartbeat, checkpoint, phase, and completion writes must verify:

```text
lease_owner
lease_generation
```

This is a fencing token.

A stale worker must not be able to commit after another worker takes ownership.

---

# 45. Lease Rules

Expired leases are recoverable.

Do not rely on process death detection alone.

Do not rely on SQS visibility timeout as the lease.

A worker executing an operation that involves external network calls or migrations **must run a managed background heartbeat loop** that extends the lease in PostgreSQL.

If the heartbeat fails or the worker loses the lease fence, it must immediately cancel execution context and stop committing local workflow state.

A background recovery scanner must periodically discover expired running operations and re-enqueue them.

Never return `nil` (eagerly ACKing queue messages) on transient lease acquisition errors.

If a worker queue consumer terminates unexpectedly, supervise loops and fail the worker process fast so the container orchestrator can restart it. Never leave a worker process running as a zombie when its consumer loop has died.

---

# 46. Retry Budget

Operations should have an explicit retry budget.

Use:

```text
attempt
max_attempts
next_run_at
```

Do not retry forever.

Retry policy should consider:

```text
error class
provider semantics
operation phase
attempt count
backoff
```

Do not make all retries immediate.

---

# 47. Waiting Operations

Do not occupy workers while waiting for slow external conditions.

Examples:

```text
DNS verification
email-domain verification
human approval
Stripe onboarding
future retry time
provider eventual consistency
```

Persist:

```text
status = waiting
next_run_at = ...
```

Release execution capacity.

---

# 48. Cancellation

Cancellation is requested.

Use:

```text
cancellation_requested = true
```

The workflow decides where cancellation is safe.

Do not assume every remote operation can be cancelled.

---

# 49. Concurrency

Protect both kinds of concurrency:

```text
different operations competing for one environment
```

and:

```text
multiple workers executing the same operation
```

For environment mutation, enforce one active mutating operation per environment with PostgreSQL.

For operation execution, enforce fenced worker leases.

Do not solve one and assume the other is covered.

---

# 50. Transactional Outbox

PostgreSQL and SQS cannot commit atomically.

Use a transactional outbox.

```text
BEGIN

insert/update domain state
insert operation
insert outbox event

COMMIT
```

The publisher delivers the outbox event afterward.

Do not directly publish to SQS inside a transaction and assume success is atomic.

Do not implement application mutations as unsafe dual writes.

---

# 51. Production Queue

Production background delivery uses SQS.

```text
PostgreSQL
→ outbox
→ SQS
→ worker
```

SQS is at-least-once.

Therefore duplicate delivery must be safe.

Acknowledge/delete messages only after durable local state is committed.

---

# 52. Local Queue

The API and worker are separate processes.

Do not use a Go channel as the normal local queue.

Use PostgreSQL-backed local delivery.

Conceptual table:

```text
dev_queue_messages

id
type
payload
available_at
claimed_by
claim_expires_at
attempts
created_at
acknowledged_at
```

Local path:

```text
API
→ PostgreSQL transaction + outbox
→ outbox publisher
→ PostgreSQL dev queue
→ worker
```

The local transport does not need to emulate every SQS feature.

It must preserve:

```text
cross-process delivery
durability across restart
at-least-once-compatible semantics
claim/ack behavior
delayed availability where needed
```

---

# 53. Test Queue

Tests may use a deterministic in-memory queue transport.

But keep:

```text
real outbox
real publisher
real worker
real workflow
```

where possible.

Only replace the delivery transport when SQS itself is not the behavior under test.

---

# 54. Scheduler

Long-term scheduling begins with PostgreSQL.

Conceptual table:

```text
scheduled_tasks

id
type
run_at
payload
status
attempt
```

The scheduler must not directly publish and then separately update the task.

Use:

```text
BEGIN

claim due occurrence
mark dispatched
insert outbox event

COMMIT
```

Then the normal publisher delivers it.

---

# 55. Worker Process

Initially `cmd/worker` hosts:

```text
queue consumer
outbox publisher
scheduler
lease recovery
reconciliation loops
workflow execution
```

These may be separate goroutines/components.

Do not split them into separate deployable services unless operational evidence justifies it.

---

# 56. Source Workspace, Preview, Build, Artifact, and Deployment Model

VibeEasy has two application execution loops:

```text
Source Workspace (src_)
  │
  └── Revision (rev_)
        │
        ┌──────┴──────┐
        │             │
        ▼             ▼
     Preview        Build
      prv_          bld_
     mutable          │
    ephemeral         ▼
    fast/HMR       Artifact
                     art_
                      │
                      ▼
                  Deployment
                     dep_
                 authoritative
```

### Core Invariants

> **Source is truth. Preview is experimentation. Artifact is reproducibility. Deployment is reality.**

1. **Two Execution Loops**:
   - **Fast Loop (Preview, `prv_`)**: Mutable, ephemeral projection of an explicitly selected durable revision, optimized for rapid iteration, sub-second HMR where supported, and local simulated resources. Source edits do not trigger execution.
   - **Release Loop (Build → Artifact → Deployment)**: Immutable, auditable projection of a specific source revision, materialized through an isolated build sandbox, content-addressed artifact packaging, migration ledger checks, and authoritative deployment to Cloudflare Workers for Platforms.
2. **Sole Durable Source of Truth**: Source revisions (`rev_`) are the sole durable source of truth for application code. Source mutation must remain independent of preview availability.
3. **No Independent Mutation Path**: Preview runtimes never provide an independent source-code mutation path. Code changes flow exclusively through `source.apply_changes`.
4. **Managed vs. Unmanaged Development**:
   - Every VibeEasy-managed `prv_` resource may execute only code represented by a durable VibeEasy `rev_`.
   - Local unmanaged development using `pnpm dev` may naturally execute uncommitted local working-tree changes on a developer or agent's local filesystem and is not a `prv_` resource.
5. **Separation of Concerns**: Never weaken deployment guarantees to accelerate preview, and never burden preview with release machinery unnecessary for experimentation.

---

### Concept Distinctions

```text
SOURCE WORKSPACE (src_)
actual editable codebase
persistent
human-readable
agent-editable
versioned

REVISION (rev_)
immutable snapshot of the codebase at a specific point in time
sole source of truth bridging both preview and release loops

PREVIEW (prv_)
mutable, ephemeral development session pinned to an explicitly selected revision
Vite HMR + workerd runtime
isolated simulated resources (.data/ for D1, R2, KV, queues)
disposable development data

BUILD (bld_)
isolated execution of build against a specific immutable source revision
produces a content-addressed artifact bundle

ARTIFACT (art_)
immutable, content-addressed deployable package
manifest, bundled worker, client assets, migration SQL files

DEPLOYMENT (dep_)
immutable artifact running in a live Cloudflare WfP environment
authoritative environment migration ledger
post-deploy health probe verification
audited durable operation
```

---

### Asynchronous Convergence & Reconciliation

Creating a durable source revision must never depend on an ephemeral preview runtime being healthy.

When an agent or human updates code:
1. `source.apply_changes` validates base revision, commits `rev_n+1`, writes an outbox event, and returns success immediately.
2. Source revision events never start, wake, synchronize, or change the target of a preview. Source writes also do not implicitly request checks, builds, or deployments.
3. Once a change is coherent enough to inspect, the agent explicitly requests `preview.start` with an initial revision or `preview.set_revision` for an existing preview. This creates a durable operation to execute the selected revision.
4. If the preview runtime is unreachable or broken, source revisions continue to succeed uninterrupted.

The reconciler operates on a desired-state model:
- **Source Head**: Newest committed source revision (`source.head_revision_id`), independent of preview state.
- **Desired State**: Explicitly selected preview revision (`desired_revision_id`).
- **Observed State**: Preview active revision (`current_revision_id`)

If multiple preview targets are explicitly selected while a preview is offline or restarting, the reconciler converges to the latest accepted target upon recovery. Merely committing newer source revisions never changes that target. Restart and reset use the selected target, never workspace head. An explicitly stopped preview stays stopped until an explicit start or target-selection request resumes it.

#### Preview Resource Model (`prv_`)

```text
prv_
├── id
├── app_id
├── source_workspace_id
├── desired_revision_id
├── current_revision_id
├── status (starting | ready | syncing | error | stopping | stopped)
├── last_error_code
├── access_policy (private | shareable | public)
├── created_at
├── last_activity_at
└── expires_at
```

When an update is in progress, the resource clearly exposes convergence state:
```json
{
  "id": "prv_01k7...",
  "status": "syncing",
  "desired_revision_id": "rev_01k7...43",
  "current_revision_id": "rev_01k7...42",
  "last_error_code": null
}
```

If convergence fails (e.g. invalid syntax crashing the worker on start or broken migrations), the preview moves to `status: "error"` with an explicit `last_error_code` and durable operation details rather than remaining permanently ambiguous.

---

### Preview MCP & Mutation Lifecycle

Preview operations follow standard platform idempotency and durable operation rules:

| Tool | Mutation Type | Parameters | Semantics |
|---|---|---|---|
| `preview.start` | Mutating (asynchronous `op_`) | `app_id`, `revision_id`, `idempotency_key` | Creates and starts a workspace-scoped preview at the explicitly selected revision. For an existing preview, use `preview.set_revision` to select a target or resume it. Never infers workspace head. |
| `preview.set_revision` | Mutating (asynchronous `op_`) | `preview_id`, `revision_id`, `expected_generation`, `idempotency_key` | Selects the revision to execute and inspect; resumes a stopped preview if necessary. Advances the target generation and reconciles only toward this target. |
| `preview.inspect` | Read-only | `preview_id` | Returns preview state, current/desired revision, status, last error code, URL, access policy. |
| `preview.restart` | Mutating (asynchronous `op_`) | `preview_id`, `idempotency_key` | Restarts compute/runtime processes at the selected target; **preserves** simulated data (`.data/`), `src_`, and `rev_`. Never selects workspace head. |
| `preview.reset` | Mutating (asynchronous `op_`) | `preview_id`, `idempotency_key` | Clears derived/simulated runtime state (`.data/` D1, R2, KV, queues, caches); recreates local bindings; reapplies migrations; executes optional standard seed hook if defined by the app; converges to `desired_revision_id`; **preserves** `src_` and `rev_`. Never mutates source code. |
| `preview.stop` | Mutating (asynchronous `op_`) | `preview_id`, `idempotency_key` | Shuts down compute and releases resources; preserves source workspace and revisions. |

All preview logs are queried through the canonical logging interface: `logs.search({ preview_id: "prv_...", ... })`.

---

### Capability Abstraction vs. Provider Implementation

Untrusted customer code runs inside isolated preview sandboxes and must never execute directly inside the VibeEasy control-plane process or share control-plane credentials.

Capability interfaces are controlled replacement boundaries: they contain provider dependencies, but do not promise interchangeable implementations. Replacement must preserve isolation, lifecycle, networking, logging, and recovery guarantees. Checks, builds, and previews may share provider mechanics while retaining their separate domain semantics. Do not add speculative provider implementations.

#### Locked Architecture Contract
The domain defines a narrow capability interface:

```go
type SyncPreviewCommand struct {
    PreviewID          string
    ExpectedRevisionID string
    TargetRevisionID   string
    SyncGeneration     int64
    Diff               FileDiff
}

type PreviewRuntime interface {
    Start(ctx context.Context, cmd StartPreviewCommand) (PreviewState, error)
    Sync(ctx context.Context, cmd SyncPreviewCommand) error
    Inspect(ctx context.Context, previewID string) (PreviewState, error)
    Reset(ctx context.Context, previewID string) error
    Restart(ctx context.Context, previewID string) error
    Stop(ctx context.Context, previewID string) error
}
```

#### Runtime Fencing & Correctness Invariants
- **Single Mutating Operation**: Only one mutating runtime operation may execute against a preview at a time.
- **Sync Generation Fencing**: Runtime synchronization is fenced by a monotonic preview sync generation (`SyncGeneration`), independent of database operation leases. The provider adapter or bridge worker rejects any sync request carrying a stale generation.
- **Snapshot Convergence Fallback**: When recovering from errors, lease loss, or multi-revision desynchronization, the adapter converges directly to a target revision snapshot rather than applying stale incremental diffs.

#### Current Provider Implementation (Cloudflare Sandbox)
- Cloudflare Sandbox on Cloudflare Containers serves as the initial `PreviewRuntime` implementation.
- Because the Sandbox SDK (`@cloudflare/sandbox`) is a TypeScript Worker API, the Go backend communicates via HTTP with a VibeEasy-owned Sandbox Bridge Worker.
- The TypeScript Worker contains provider mechanics only (container lifecycle, file sync, process management), not VibeEasy business logic.
- Outbound egress proxying mediates external service requests (e.g. Stripe, Resend), preventing plaintext production credentials from leaking into untrusted agent code.

---

### Preview URL & Access Control

1. **Routing Identity**: The public API identifier (`prv_...`) and the network routing token are independent. Routing URLs follow `https://<token>.preview.vibeeasy.dev`.
2. **Access Policies**:
   - `private` (default): Accessible only to authenticated dashboard sessions or authorized agents presenting a scoped authorization header.
   - `shareable` (explicit opt-in): Accessible via an unguessable signed routing token.
   - `public` (explicit opt-in): Accessible without authentication for external review.
3. **No Query-String Bearer Tokens**: Access tokens must never be placed in query parameters (`?token=...`) to prevent token leakage in browser history, logs, analytics, and referrers.
4. **WebSocket Support**: The preview gateway transparently proxies WebSocket connections (`/@vite/client`) with authentication headers intact to support Vite HMR.

---

### Latency Taxonomy

- **Cold Preview Startup**: Seconds / implementation-dependent (allocating the sandbox, restoring workspace snapshot, lockfile-aware dependency check, and launching Vite + workerd).
- **Warm Incremental Edit**: Typically sub-second where HMR/reload permits (filesystem diff applied to running sandbox; Vite client HMR or server worker reload).
- **Authoritative Deployment**: Slower than preview; measured and optimized separately (full isolated build, tarball packaging, content-addressed artifact upload, Cloudflare WfP dispatch script upload, migration ledger check, and post-deploy health probe verification).

---

### Git as Interoperability, Not Mandatory Storage Engine

The domain contract for source code is:
- source workspace (`src_`)
- immutable revision history (`rev_`)
- atomic changesets
- diff calculation
- optimistic concurrency (`SOURCE_REVISION_CONFLICT`)

Whether the internal persistence layer is implemented via Git, PostgreSQL metadata with R2 content objects, or a hybrid, is an internal implementation choice.

Git is an interoperability mechanism (cloning, push, GitHub sync, MCP export), not a requirement that dictates domain boundaries.

---

### Complete Provenance Chain

Every deployment remains strictly traceable back to the exact code revision that produced it:

```text
dep_... → art_... → bld_... → rev_...
```

### Atomic Changesets & Optimistic Concurrency

The primary mutation mechanism for source code is an atomic changeset, not individual ad-hoc file writes:

```json
{
  "base_revision_id": "rev_...",
  "message": "Add completed state to notes",
  "changes": [
    { "op": "write", "path": "src/components/Note.tsx", "content": "..." },
    { "op": "delete", "path": "src/old.ts" }
  ]
}
```

If `base_revision_id` does not match the app's current revision, the mutation is rejected with `SOURCE_REVISION_CONFLICT`. This provides optimistic concurrency across the entire codebase and prevents agents or humans from silently overwriting concurrent changes.

### Remote Isolated Builds

Build execution runs customer/untrusted code (`npm run build`, `vite build`).

**Never execute customer builds inside the control-plane API or worker process.**

Remote builds must execute inside an isolated build runner sandbox. The narrow VibeEasy App Standard (TypeScript, Vite, React, Hono, Drizzle) ensures builds remain deterministic and predictable.

### Local-First Compatibility

Local coding agents with filesystem access may continue to build locally and upload finalized artifacts directly, attaching the corresponding `source_revision_id` for full provenance and traceability.

Artifacts are immutable.

Artifacts are content-addressed.

An artifact is not a deployment.

---

# 57. Artifact Lifecycle

A deployment may reference only a durable artifact in `ready` state.

Required lifecycle:

```text
agent builds locally
↓
upload artifact
↓
stream to temporary durable location
↓
hash contents
↓
validate archive
↓
validate manifest
↓
authorize ownership
↓
atomically finalize storage
↓
artifact.status = ready
↓
deployment may be accepted
```

Do not accept a deployment and hope artifact upload succeeds later.

---

# 58. Artifact Manifest

Every artifact contains a versioned manifest.

Example shape:

```json
{
  "manifest_version": 1,
  "runtime": "cloudflare-worker",
  "entrypoint": "worker/index.js",
  "assets": {
    "directory": "assets"
  },
  "bindings": [
    {
      "name": "DB",
      "type": "d1",
      "logical_resource": "primary_database"
    }
  ],
  "migrations": [
    {
      "id": "0002_completed_notes",
      "path": "migrations/0002_completed_notes.sql",
      "sha256": "..."
    }
  ]
}
```

The manifest contains logical bindings.

It must not contain authoritative provider-owned resource IDs.

VibeEasy resolves:

```text
primary_database
→ actual D1 owned by target app/environment
```

---

# 59. Artifact Authorization

Content addressing does not replace ownership checks.

Before deployment, verify:

```text
artifact belongs to authorized workspace/app
artifact is ready
artifact is valid for target runtime
target environment belongs to same app/workspace
```

Do not accept arbitrary artifact IDs merely because they exist.

---

# 60. Deployment Workflow

Initial sandbox deployment flow:

```text
authorize ready artifact
↓
ensure D1
↓
validate migration ledger/checksums
↓
apply compatible pending migrations
↓
create asset upload session
↓
upload missing/changed assets
↓
deploy Worker with platform-resolved bindings
↓
probe application
↓
complete operation
```

Every phase must be:

```text
idempotent
or
explicitly reconcilable
```

---

# 61. Deployment Limitation in Checkpoint 1

Workers for Platforms user Worker updates become live immediately.

Checkpoint 1 does not yet provide true candidate-before-activation deployment.

The post-deploy probe may detect a broken Worker after brief exposure.

Do not misrepresent this as zero-downtime safe activation.

Candidate deployments, routing switches, and reliable code rollback belong to the later safe-deployment milestone.

Before selecting a routing mechanism, define observable activation behavior: which deployment new requests may reach, whether in-flight requests complete on the old deployment, the permitted stale-routing interval, failure outcomes, the authoritative routing state after a control-plane crash, and exactly what rollback changes. Do not describe activation as "atomic-enough" or lock a Durable Object/KV design before establishing and validating these guarantees.

---

# 62. Provider Adapters

All provider calls go through provider adapters.

Examples:

```text
internal/providers/cloudflare
internal/providers/aws
internal/providers/stripe
```

Provider adapters implement narrow capability interfaces defined around VibeEasy behavior.

They must **not** expose vendor SDK types to domain code.

They must **not** form one giant universal `Provider` interface.

Provider packages own:

```text
SDK calls
provider-specific request/response translation
timeouts
provider-specific retries
provider IDs
provider request IDs
error normalization
reconciliation helpers
vendor-specific quirks
```

They do not own:

```text
authorization
workflow state
business invariants
operation ownership
cross-provider orchestration
```

Prefer interfaces owned by the consuming domain.

Example:

```text
deployments.Runtime
    ↓
cloudflare.RuntimeAdapter
```

rather than:

```text
providers.CloudProvider
    ↓
Cloudflare
AWS
FutureVendor
```

When a provider has semantics that cannot be safely represented by a common interface, preserve that distinction rather than hiding it.

Do not force providers into fake symmetry.


# 63. Cloudflare Adapter

The Cloudflare adapter may handle:

```text
Workers for Platforms
D1
static assets
bindings
dispatch namespace operations
observability queries
provider-specific errors
provider-specific request IDs
```

Do not spread Cloudflare SDK calls across deployment services.

---

# 64. Cloudflare Timeouts and Retries

Configure provider timeouts deliberately.

Be careful that:

```text
SDK retries
×
workflow retries
```

do not multiply unexpectedly.

Durable workflow retries are authoritative at the application level.

Keep provider-internal retries bounded.

---

# 65. Customer Application Standard (v1)

The supported customer application stack is intentionally narrow and low-magic:

```text
TypeScript
React + Vite SPA
TanStack Router (file-based in src/routes/)
Tailwind CSS + shadcn/ui
Hono on Cloudflare Workers
Hono RPC + Zod
Drizzle ORM
Cloudflare D1 (SQLite)
@vibeeasy/sdk
Vitest + pnpm
```

Runtime:

```text
Cloudflare Workers for Platforms
D1
R2
Cloudflare Queues
Workers Observability
```

### Application Principles
1. **Explicit Client/Server Boundary**: React is a client SPA; Hono is the worker API. Client calls use typed Hono RPC (`hc<AppType>('/api')`).
2. **Narrow Search Space**: An agent must be able to inspect the tree in seconds and know where UI (`src/routes/`, `src/components/`), server behavior (`src/server/`), schema (`src/db/schema.ts`), and migrations (`migrations/`) live.
3. **No SSR by Default**: VibeEasy applications (SaaS tools, dashboards, portals, CRUD apps) run as edge-hosted SPAs. Avoid SSR hydration, React Server Components, and bundler-level server function magic.
4. **Single Full-Stack Directory**: Avoid frontend/backend monorepos (`apps/web`, `apps/api`, `packages/db`).
5. **Canonical Starter**: Local scaffolding (`npx create-vibeeasy-app`) and remote cloud workspace provisioning (`apps.create`) consume the identical `packages/app-template` starter.

Do not turn VibeEasy into a generic arbitrary-runtime platform during MVP work.

The database capability distinguishes logical identity (`primary_database`), application-visible engine semantics (`sqlite` or, in a future standard, `postgres`), and provider implementation (D1 or a managed PostgreSQL host). Standard v1 supports D1/SQLite only. Keep database setup in `src/db/`, queries in explicit server modules, and migrations engine-specific; do not scatter raw D1 access throughout routes. PostgreSQL support is a future managed capability, not a promised configuration-only switch. Do not build a universal database abstraction or a second provider until required. See `docs/app-standard.md` for the growth-path contract.

---

# 66. Customer Background Jobs

Customer jobs use Cloudflare Queues.

VibeEasy backend jobs use AWS SQS.

These are different systems.

```text
VibeEasy backend work
→ SQS

customer app background work
→ Cloudflare Queues
```

Do not route customer jobs through the internal VibeEasy SQS queue by default.

---

# 67. Logging

Use `log/slog`.

Development:

```text
human-readable text
```

Production:

```text
JSON
```

Use the same structured fields across both.

---

# 68. Logging Context

Useful fields include:

```text
service
environment
version
request_id
workspace_id
app_id
environment_id
artifact_id
deployment_id
operation_id
user_id
agent_id
provider
provider_request_id
error_code
duration_ms
```

Only attach fields that are relevant to the current log.

---

# 69. Never Log Secrets

Never log:

```text
Authorization headers
cookies
JWTs
passwords
plaintext secrets
API tokens
payment-card data
full sensitive request bodies
provider credentials
```

Do not log a secret temporarily "for debugging."

---

# 70. Audit Logging

Audit logs are separate from ordinary operational logs.

Persist important actor actions.

Actor types include:

```text
human
agent
system
```

Examples:

```text
deployment requested
secret changed
domain purchased
production deployment started
payment capability enabled
```

Audit events should be append-oriented.

---

# 71. Runtime Logs Search

`logs.search` must search a real source.

Preferred MVP implementation:

```text
MCP logs.search
↓
LogsService
↓
Cloudflare Workers Observability API
↓
tenant-scoped query
```

Useful filters:

```text
app
environment
deployment
time range
request ID
level
text
```

Before depending on it, integration-test tenant isolation.

If direct Cloudflare querying cannot meet isolation/history requirements, fall back to:

```text
Tail Worker
→ VibeEasy ingestion
→ retained store
```

Do not build a custom log database before proving Cloudflare observability is insufficient.

---

# 72. Authentication

Production platform auth will use Cognito.

Do not leak Cognito-specific types into application services.

Services receive:

```text
identity.Actor
```

Local HTTP development may use:

```text
127.0.0.1 binding
Bearer development token
deterministic development actor mapping
```

Browser-originated requests require explicit Origin validation.

---

# 73. Authorization

Authorization is application logic.

HTTP middleware may authenticate.

It must not be the only authorization barrier.

The service must verify access to:

```text
workspace
app
environment
artifact
deployment
operation
```

because the same service is callable from MCP.

---

# 74. Secrets

Never return plaintext secrets after creation unless a specific one-time creation flow explicitly requires it.

Never log secrets.

Secret ownership and environment binding must be checked server-side.

Agents may reference logical secret names.

Agents must not choose another customer's underlying provider secret binding.

---

# 75. Configuration

Use typed startup configuration.

Use:

```text
.env.example
.env
```

for local development.

Avoid an uncontrolled maze of `.env.*` files.

Fail fast on invalid required configuration.

Optional cloud integrations may remain disabled locally.

---

# 76. Safe Local Provider Defaults

Local startup should clearly report provider mode.

Example:

```text
PostgreSQL   local
Queue        PostgreSQL dev queue
Cloudflare   disabled
AWS          disabled
Stripe       test
Email        capture
```

Do not contact real cloud accounts merely because credentials happen to exist.

Cloud access should be explicitly enabled.

---

# 77. Testing Philosophy

Testing is critical-path integration first.

The default question is:

> What is the largest realistic path we can test deterministically and quickly?

The default is not:

> How can I unit test this function?

For API-exposed behavior, prefer testing:

```text
real HTTP request
↓
Echo router
↓
middleware
↓
authentication test adapter
↓
authorization
↓
validation
↓
application service
↓
Bun
↓
real PostgreSQL
↓
response serialization
```

---

# 78. Testcontainers Is Mandatory

Do not mock PostgreSQL for normal persistence tests.

Do not use SQLite as a substitute.

Database/API integration tests must use Testcontainers PostgreSQL with the same major PostgreSQL version as production.

### Local Development Database Protection

Tests must **never execute destructive queries (`DELETE FROM workspaces`, `TRUNCATE`) against the default local development database (`vibeeasy_dev`)**.

Running package tests (`go test ./...`) must never wipe out or alter a developer's local development environment.

Database-backed unit or integration tests must strictly run against disposable Testcontainers PostgreSQL or an explicitly isolated test database URL.

The test harness should:

```text
start PostgreSQL container
↓
wait for actual readiness
↓
run real Goose migrations
↓
establish clean migrated baseline
↓
run tests
```

---

# 79. Test Database Lifecycle

Preferred initial model:

```text
one PostgreSQL container per test suite/package
↓
Goose migrations once
↓
snapshot clean migrated state
↓
restore between tests
```

Do not start a full PostgreSQL container for every individual test unless needed.

Database-backed API tests may run serially initially.

Correct isolation matters more than premature parallelism.

---

# 80. Test Shutdown Ordering

Before snapshot restore:

```text
stop accepting new work
↓
cancel worker/publisher/scheduler/recovery contexts
↓
join background goroutines
↓
close application DB pools
↓
restore snapshot
↓
construct fresh application
```

Serial tests alone are not sufficient if a previous test left goroutines touching the database.

---

# 81. Test Through HTTP

Use a real `httptest.Server` around the Echo application.

Prefer:

```text
HTTP client
→ test server
```

over:

```text
call handler directly
call service directly
call repository directly
```

when validating public API behavior.

This tests:

```text
routing
middleware
headers
validation
authorization
serialization
error mapping
HTTP semantics
database behavior
```

---

# 82. Do Not Duplicate Tests Across Layers

If an API integration test already proves:

```text
validation
authorization
service logic
database query
constraint behavior
response mapping
```

do not automatically create equivalent:

```text
handler unit test
service mock test
repository mock test
```

More tests are not automatically more confidence.

Prefer high-confidence paths.

---

# 83. Unit Tests

Unit tests are appropriate for pure deterministic logic with many edge cases.

Examples:

```text
prefixed ID encode/decode
state transition rules
retry classification
migration compatibility classification
cost calculations
scheduling math
cryptographic helpers
pure parsing/normalization
```

Do not unit-test trivial getters and pass-through methods.

Do not chase coverage percentage with meaningless tests.

---

# 84. Provider Fakes

Fake external systems only at deliberate provider boundaries.

Good fake targets:

```text
Cloudflare
AWS transport
Stripe
SES
GitHub
```

Use small handwritten fakes.

Avoid giant mocking frameworks.

Fakes should support failure modes that matter:

```text
success
rate limit
timeout
conflict
outcome unknown
provider succeeds but local persistence fails
```

### Provider Interface Parity

Provider interfaces must be designed so that `SDKClient` and `FakeClient` implement the exact same Go methods.

Do not use runtime type assertions (`if c.sdk == nil`) to branch between real and fake provider behaviors.

Domain logic (such as SQL migration ledger tracking) must live in the domain package and call the provider interface uniformly. Never duplicate domain logic inside fakes.

---

# 85. Async Integration Tests

For async behavior, test:

```text
HTTP request
↓
real PostgreSQL transaction
↓
operation + outbox
↓
real outbox publisher
↓
test delivery transport
↓
real worker
↓
real workflow
↓
provider fake
↓
persisted result
↓
GET operation through HTTP
```

The provider boundary is normally the first fake.

---

# 86. Observe Async Results Through API

Prefer:

```text
POST deploy
→ op_...

drain/run worker

GET /v1/operations/op_...
→ succeeded
```

over reading database internals directly.

Use direct DB assertions only for private invariants such as:

```text
outbox uniqueness
partial unique indexes
lease generation
foreign keys
```

---

# 87. Critical Path Tests

The most important suite should exercise full user-visible workflows.

Example:

```text
create app via API
↓
upload/finalize artifact
↓
request deployment
↓
operation + outbox transaction
↓
publisher
↓
worker claim
↓
workflow
↓
provider fake or real provider
↓
operation completion
↓
GET operation via API
```

---

# 88. Failure Cases That Must Be Tested

High-value failure tests include:

```text
duplicate API request
same idempotency key with different payload
duplicate queue delivery
worker restart after checkpoint
lease expires and new worker acquires higher generation
stale worker attempts checkpoint with old generation
provider timeout
provider rate limit
provider succeeds but local success recording fails
provider response lost after possible mutation
migration checksum mismatch
cross-workspace access
wrong resource ID prefix
concurrent deployments against same environment
outbox retry
database conflict
```

---

# 89. Worker Restart Test

A critical deployment recovery test must intentionally restart/kill the worker at difficult points.

Examples:

```text
after D1 migration
during provider request
after provider success before local checkpoint
after local checkpoint before queue acknowledgement
```

Verify:

```text
no lost operation
no stale checkpoint overwrite
D1 data survives
duplicate delivery is safe
workflow reconciles uncertain provider state
operation reaches correct final state
```

---

# Test-First Engineering: New Capabilities and Defect Reproduction

Do not treat tests as an afterthought written after code is complete. In this repository, tests are the authoritative executable specification of platform invariants.

### 1. When Implementing New Capabilities

When adding a new API endpoint, MCP tool, workflow phase, or domain capability, follow the **Contract-First → Test-First** lifecycle:

```text
1. Contract & Invariants:
   - Define the endpoint in api/openapi.yaml or MCP tool schema.
   - Define stable error codes in internal/apperror.

2. Write the Integration Test First (The Specification):
   - Write a realistic Testcontainers API integration test in tests/integration/.
   - Assert:
     * successful execution and returned prefixed resource IDs
     * idempotency replay (same key returns same entity without re-running)
     * multi-tenant boundary (foreign workspace access is hidden)
     * durable operation creation (for async/long-running workflows)
   - Verify the test compiles and fails (e.g. endpoint not found or unimplemented).

3. Implement the Vertical Slice:
   - Implement the application service method.
   - Connect the thin HTTP/MCP adapter.
   - Execute database queries and transactional outbox emission.

4. Failure & Concurrency Hardening:
   - Add tests for edge cases: duplicate payload conflict, environment busy, or cancellation.
   - Run tests and verify the entire suite passes.
```

### 2. When Repairing Existing Defects

When fixing a defect involving:

```text
lease fencing or worker takeover
transaction deadlocks or connection pool exhaustion
race conditions or concurrent idempotency collisions
cross-tenant data or provider resource leakage
operation or environment lock stranding
state machine transitions or cancellation
```

**do not modify implementation code until you have written a failing reproduction test.**

The workflow is strictly:

```text
1. Write an integration or acceptance test exercising the realistic failure condition.
2. Run the test and verify it FAILS against the current codebase (proving the defect exists).
3. Apply the targeted, minimal fix in the authoritative service or workflow.
4. Run the test and verify it PASSES.
5. Ensure the full test suite remains green.
```

A bug fix for a distributed invariant is not complete without an automated test proving it cannot happen again.

### Exceptions (When Test-First Is Not Required)

Do not write pre-tests for:

```text
trivial typos or wording changes
code deduplication and dead-code deletion
static schema or documentation updates
simple error code mappings verified by existing HTTP suites
```

---

# 90. Real Cloudflare Tests

Maintain a separate real-provider critical-path suite.

It may use:

```text
local/test API
real Testcontainers PostgreSQL
real operation/outbox/worker
real Cloudflare development account
real WfP namespace
real D1
real Worker
real assets
real probe
```

Validate:

```text
Worker upload
asset upload
D1 binding
D1 migration
dispatch routing
stable sandbox URL
redeployment
data persistence
runtime logs
```

Do not run this on every local edit.

Run it intentionally when Cloudflare integration changes and in appropriate CI/release stages.

---

# 91. Real AWS Tests

Keep a narrow real-AWS suite for provider semantics.

Examples:

```text
SQS send/receive/delete/redelivery
S3 artifact behavior
eventual SES integration
```

Do not rerun the entire backend suite against AWS.

Normal `go test ./...` must not require AWS credentials.

---

# 92. API Contract Tests

API integration tests must verify client-visible conventions.

Examples:

```text
resource ID prefix
object field
Request-Id
status code
stable error code
idempotency replay
idempotency conflict
pagination
authorization boundary
operation state
```

These are contract rules, not documentation suggestions.

---

# Automated Contract Parity and Anti-Drift

Every public surface, documentation guide, and agent interface must be backed by an automated verification gate to prevent drift:

1. **Agent Skills (`SKILL.md`)**:
   Must have an automated contract test (`tests/contract/skill_parity_test.go`) asserting:
   - every MCP tool registered in Go is documented
   - no obsolete or renamed tools are documented
   - all required input schema properties (including `idempotency_key`) appear in examples

2. **OpenAPI**:
   - HTTP route adapters must implement `oapi-codegen` generated `ServerInterface` so contract breaking changes cause compile-time failures (`go build ./...`).
   - CI must verify `git diff --exit-code api/openapi.gen.go` after regeneration.
   - API integration tests must validate live JSON responses against `api/openapi.yaml`.

3. **HTTP and MCP Parity**:
   - Semantic validation lives in application services, never in transport handlers.
   - Error recovery guidance (`next_actions`) must come from a single canonical helper in `internal/apperror`.

4. **Client Application Schemas**:
   - Customer app manifests (e.g. `apps/testboard/manifest.json`) must be validated against `schema/manifest.schema.json` in automated tests.

---

# 93. Test Naming

Name tests after behavior.

Good:

```text
TestCreateApp_ReturnsPrefixedID
TestCreateApp_IdempotentRetryReturnsSameApp
TestDeploySandbox_DuplicateDeliveryDoesNotDuplicateDeployment
TestDeploySandbox_CrossWorkspaceIsHidden
TestDeploySandbox_StaleLeaseCannotCheckpoint
TestDeploySandbox_ProviderTimeoutReconcilesBeforeRetry
```

Avoid test names coupled to private method internals.

---

# 94. Test Helpers

Use a small shared harness.

Expected shape:

```text
internal/testapp/
├── app.go
├── postgres.go
├── client.go
├── auth.go
├── queue.go
├── providers.go
└── factories.go
```

Helpers may reduce repetitive HTTP/JSON ceremony.

They must not hide the public behavior being tested.

---

# 95. Test Setup Through API

Use the public API to create prerequisites when that prerequisite is part of the behavior under test.

Use direct test factories for unrelated setup data.

Rule:

> Use the API for the path under test. Use factories only for irrelevant preconditions.

---

# 96. Local Development Philosophy

The common development path should be:

```text
boring
fast
explicit
safe
```

Do not add developer tooling simply because it is popular.

---

# 97. Development Launcher

Default local launcher:

```bash
./dev.sh
```

It starts:

```text
API
worker
dashboard
MCP
PostgreSQL
```

No Air.

No Foreman.

No Overmind.

No process manager dependency unless a demonstrated need appears later.

---

# 98. dev.sh Behavior

The launcher should:

```text
start native processes
prefix logs
clean up child processes
show process status
allow manual restart
```

A minimal interactive log toggle is acceptable.

Possible keys:

```text
1 API logs
2 worker logs
3 dashboard logs
4 MCP logs
5 PostgreSQL logs
a all
c clear
r restart selected
q quit
h help
```

Do not turn the launcher into a complex custom TUI.

Reliable startup/cleanup matters more than UI polish.

---

# 99. Go Reloading

Frontend uses Vite HMR.

Go processes may be manually restarted from the dev launcher.

Do not introduce automatic Go file watching until manual restart is demonstrably annoying.

---

# 100. PostgreSQL Development

PostgreSQL runs in Docker.

Normal `dev.sh` exit should not destroy development state.

Use explicit commands for:

```text
db-stop
db-reset
db-clean
```

---

# 101. Local AWS Strategy

Do not require LocalStack.

Normal local backend work uses:

```text
PostgreSQL dev queue
provider fakes/local adapters
```

Use a real AWS development account for targeted integration testing.

Revisit LocalStack only if enough AWS dependencies accumulate that it materially improves DX.

---

# 102. Cloudflare Local Development

Generated customer apps should use Cloudflare-supported local tooling.

Typical local runtime:

```text
Vite
↓
Cloudflare Vite integration
↓
workerd
```

Use local:

```text
D1
R2
Cloudflare Queues
```

where Cloudflare supports them.

---

# 103. Workers for Platforms Development

Workers for Platforms behavior must also be tested against real Cloudflare development infrastructure.

Local emulation is not enough for:

```text
dispatch namespaces
user Worker upload
real dynamic dispatch
WfP isolation
real routing behavior
```

Use a dedicated development namespace/account configuration.

Never point ordinary local development at production WfP resources.

---

# 104. Provider Modes

Cloud access must be explicit.

Examples:

```bash
./dev.sh
./dev.sh --cloudflare
./dev.sh --aws
```

Do not infer cloud activation merely from credentials existing in the environment.

---

# 105. Root Commands

Keep the common command surface small.

Expected examples:

```text
./dev.sh

make setup
make test
make check

make migrate
make migration NAME=...

make db-reset
```

Rare tasks can use native tooling directly.

Do not wrap every command in Make.

---

# 106. Makefile Rules

Make targets are entry points.

They should not contain large amounts of application logic.

Good:

```make
migrate:
	go run ./cmd/migrate up
```

Bad:

```make
migrate:
	# 70 lines implementing migration semantics
```

Complex behavior belongs in Go or a focused script.

---

# 107. Setup

`make setup` may:

```text
verify required tools
download Go modules
install frontend packages
start PostgreSQL
run Goose migrations
seed small dev data
```

Do not automatically install system software.

Report missing tools clearly.

---

# 108. CI

`make check` should approximate CI.

Expected checks include:

```text
format
lint
Go tests
frontend tests
typecheck
Goose migration validation
OpenAPI validation
govulncheck
race tests where practical
```

Avoid CI-only commands that developers cannot reproduce locally.

---

# 109. Pre-Commit

Keep pre-commit fast.

Suitable checks:

```text
gofmt
frontend formatting
fast static checks
```

Do not run expensive integration/provider suites on every commit.

---

# 110. Go Style

Prefer ordinary readable Go.

Do not over-engineer abstractions.

Use:

```text
small explicit structs
clear constructors
explicit errors
context.Context
standard library when sufficient
```

Avoid:

```text
clever generics with no clear benefit
reflection-heavy frameworks
magic registries
unnecessary builder patterns
deep inheritance-like interface hierarchies
```

---

# 111. Context Usage

Pass `context.Context` as the first parameter for operations that perform I/O or can be cancelled.

HTTP work uses the request context.

Durable workers use worker lifecycle contexts and per-step deadlines.

Do not store context in structs.

Do not use `context.Background()` deep inside request/workflow code to escape cancellation.

---

# 112. Deadlines

Remote calls must have bounded execution.

Do not rely on provider SDK defaults.

Use deliberate deadlines appropriate to the operation.

Long-running workflow steps should persist enough state that cancellation or timeout does not destroy recovery information.

---

# 113. Time

When domain logic depends on current time, prefer an injected clock abstraction.

Do not spread `time.Now()` through business logic that needs deterministic tests.

Use real time directly where determinism is irrelevant, such as basic log timestamps.

---

# 114. Naming

Use names that reflect domain meaning.

Good:

```text
DeploySandbox
Artifact
Operation
Environment
ReconcileDeployment
```

Avoid vague names:

```text
Manager
Processor
Helper
HandlerService
Util
Common
Thing
```

---

# 115. Comments

Comments should explain:

```text
why
invariant
non-obvious failure mode
provider quirk
security constraint
recovery assumption
```

Do not comment obvious syntax.

Bad:

```go
// increment attempt
attempt++
```

Good:

```go
// leaseGeneration fences workers that resume after their lease has expired.
// Every durable checkpoint must compare the generation acquired at claim time.
```

---

# 116. Documentation

Update documentation when changing an architectural contract.

Especially update docs when changing:

```text
public API behavior
MCP tools
artifact manifest
operation phases
migration policy
queue semantics
error codes
provider behavior
supported app stack
```

Do not create a new documentation file for every small implementation detail.

---

# 117. OpenAPI

OpenAPI is part of the API contract.

Update it when public HTTP behavior changes.

Generated types stop at the transport boundary.

Do not use generated transport types directly as:

```text
domain models
Bun persistence models
workflow state
```

---

# 118. OpenAPI Code Generation

Use pinned `oapi-codegen` tooling.

Generated code should be reproducible.

Do not manually edit generated files.

If generated code changes, update the source OpenAPI contract and regenerate.

---

# 119. Schema Changes

When changing VibeEasy PostgreSQL schema:

1. Add a Goose migration.
2. Use explicit constraint/index names.
3. Consider rollback/compatibility.
4. Update Bun models/queries.
5. Update integration tests.
6. Verify fresh migration from zero.
7. Avoid breaking running code during staged rollout where relevant.

Do not mutate production schema ad hoc from application code.

---

# 120. New Endpoint Checklist

Before considering a new endpoint complete:

```text
OpenAPI updated
prefixed IDs used
actor resolved
authorization enforced in service
validation structured
idempotency considered
stable errors defined
request ID propagated
API integration test added
cross-workspace case tested where relevant
```

---


# New Dashboard Feature Checklist

Before considering a dashboard feature complete:

```text
uses REST API/application services rather than duplicating business logic
uses VibeEasy concepts rather than provider internals
authorization matches API/MCP semantics
sensitive actions require appropriate confirmation/approval
secret values are not re-displayed after creation unless explicitly designed
errors preserve stable platform codes/messages
loading/async operation state is represented clearly
long-running actions surface operation status rather than blocking
human-readable outcome/status is prioritized over infrastructure detail
API integration tests cover the underlying behavior
UI tests focus on important interaction/state behavior, not duplicating backend tests
```

Ask:

> Is this merely another presentation of an existing platform capability?

If yes, extend the existing service/API path instead of creating new business logic in the dashboard.


# 121. New MCP Tool Checklist

Before considering a new MCP tool complete:

```text
calls existing application service
no duplicated business logic
actor/auth context propagated
mutation accepts idempotency_key
long-running action returns operation
structured errors preserved
adapter test added
Skill updated if agent behavior changes
```

---

# 122. New Provider Call Checklist

Before adding a new provider mutation:

```text
capability boundary is narrow and domain-oriented
provider adapter owns SDK call
provider SDK types stay inside adapter
provider-specific semantics are not flattened incorrectly
timeout configured
provider error normalized
idempotency/provider identity considered
safe retry semantics defined
unknown outcome reconciliation defined
request/provider IDs logged safely
no provider types leak into domain
integration test added where provider semantics matter
```

Ask:

```text
Is this abstraction expressing a VibeEasy capability?
```

If instead it is expressing:

```text
"a generic cloud resource API"
```

the abstraction is probably too broad.

---

# 123. New Workflow Step Checklist

Before adding a workflow phase:

```text
phase name is stable
state is persisted
step is idempotent or reconcilable
resume behavior defined
timeout defined
retry behavior defined
cancellation behavior considered
lease fencing applies to checkpoint writes
provider unknown-outcome case considered
test covers restart/retry where meaningful
```

---

# 124. New Database Query Checklist

Before adding persistence logic:

```text
query belongs to owning slice
Bun used unless raw SQL is clearer
transaction boundary explicit
constraint enforces critical invariant where possible
error mapping considered
real PostgreSQL integration test covers behavior
```

---

# 125. Dependency Policy

Add a dependency only when:

```text
standard library is insufficient
the dependency solves a concrete recurring problem
maintenance quality is acceptable
the API surface is small enough to control
the dependency does not replace a core domain concept we should own
```

Do not add dependencies to save five lines of straightforward Go.

Pin important infrastructure/tooling versions.

---

# 126. Security Defaults

Assume every externally supplied identifier and payload is untrusted.

Always verify:

```text
workspace ownership
app ownership
environment ownership
artifact ownership
resource type/prefix
logical binding resolution
secret access
provider target
```

Never trust an artifact manifest to choose another tenant's provider resource.

---

# 127. Tenant Isolation

All tenant-scoped queries must include an authorization boundary.

Never fetch by raw resource ID and assume possession of the ID grants access.

For resources where information disclosure matters, consider returning not-found semantics for inaccessible objects rather than confirming existence.

Test cross-workspace access explicitly.

---

# 128. SQL Injection

Use Bun parameterization or explicit PostgreSQL parameters.

Never construct SQL using untrusted string concatenation.

Dynamic identifiers require controlled allowlists, not string interpolation from user input.

---

# 129. Secret Handling

Do not:

```text
print secrets
return them in normal GET responses
store plaintext secrets casually
include them in artifact manifests
copy production secrets into sandbox by default
```

Treat logs and error details as externally visible from a security standpoint.

---

# 130. Sandbox Safety

Sandbox is fast, but still untrusted.

The uploaded artifact may specify logical requirements.

The server decides:

```text
app identity
workspace
environment
D1 binding
R2 binding
capabilities
secrets
resource ownership
```

A malicious manifest must not be able to bind another app's resources.

---

# 131. Production vs Sandbox

Do not let sandbox shortcuts leak into production semantics.

Examples:

```text
sandbox auth bypass
email capture
Stripe test mode
tiny AI quota
disposable data reset
```

must be structurally scoped to sandbox/development.

Production must never accidentally inherit them because of a forgotten environment flag.

---

# 132. Reconciliation

Workflows handle known process progression.

Reconcilers repair divergence between VibeEasy state and provider reality.

Use reconciliation when:

```text
provider response was lost
external state may have changed
operation outcome is uncertain
provider resource exists but local checkpoint is missing
```

Do not blindly retry unknown mutations.

---

# 133. Desired vs Actual State

Where provider resources can drift, model:

```text
desired_state
actual_state
provider metadata/id
last_reconciled_at
```

Do not treat a successful historical API response as permanent proof of current provider state.

---

# 134. Workflow Versions

Persist workflow version for durable operations that may survive deploys.

A waiting operation may resume after code changes.

Do not assume the current binary can interpret every historical operation without a compatibility strategy.

Keep early workflow evolution backward compatible where practical.

---

# 135. Compensation

Do not create a generic magical rollback engine.

Classify side effects as:

```text
reversible
irreversible
externally reconciled
```

Implement compensation explicitly where it is truly safe.

Database restoration and code rollback are separate concepts.

---

# 136. Observability

The minimum observability contract includes:

```text
structured logs
request IDs
operation IDs
deployment IDs
provider error classification
queue depth/age in production
worker failures
database health
provider integration failures
```

Do not add OpenTelemetry/Grafana/ClickHouse before there is a concrete need.

---

# 137. Metrics

Prefer native CloudWatch metrics/alarms for the AWS control plane initially.

Useful early metrics:

```text
API 5xx
API latency
worker failures
SQS depth
SQS oldest message age
DLQ depth
RDS health
deployment failure count
provider failure count
```

Keep custom metric cardinality bounded.

---

# 138. Performance

Do not prematurely optimize.

Do:

```text
bound concurrency
bound DB pools
bound provider concurrency
avoid N+1 queries
avoid loading huge blobs into memory unnecessarily
stream artifact uploads
```

Measure before introducing complex caches.

---

# 139. Resource Pools

Configure together:

```text
worker concurrency
database max open connections
SQS consumer concurrency
Cloudflare API rate limits
AWS API limits
```

Do not let each subsystem independently choose aggressive defaults.

---

# 140. Artifact Streaming

Large artifact uploads should be streamed.

Do not read arbitrary artifact bodies fully into memory.

Hash while streaming where practical.

Finalize only after complete validation succeeds.

---

# 141. File/Blob Storage

Local development may use local durable filesystem storage for artifacts.

Production may use S3.

The domain should depend on an artifact storage boundary, not raw filesystem or S3 calls.

Do not create a generic blob abstraction more complex than necessary.

---

# 142. Database Models vs Transport Models

Keep transport and persistence models separate.

Do not bind HTTP JSON directly into a Bun model containing internal fields.

Avoid mass assignment of:

```text
workspace_id
owner_id
status
provider_id
created_at
```

from external input.

---

# 143. Validation Layers

Transport validation handles shape:

```text
required fields
format
length
basic enum membership
```

Application/domain validation handles meaning:

```text
artifact belongs to app
environment supports action
migration is compatible
deployment is allowed
```

Do not bury business rules in struct tags.

---

# 144. Background Goroutines

Every long-lived goroutine must have:

```text
owner
context
shutdown path
join/wait path
error reporting
```

Do not launch unmanaged goroutines from request handlers.

Use explicit lifecycle management in bootstrap/worker.

---

# 145. Panic Handling

Panics should not be normal error control flow.

HTTP middleware may recover unexpected panics, log them, and return `INTERNAL`.

Workers should isolate durable job execution so one panic does not kill unrelated work silently.

Fix panic causes rather than treating recovery middleware as a substitute for correctness.

---

# 146. HTTP Status Semantics

Use status codes consistently.

Examples:

```text
200 successful retrieval/action result
201 resource created synchronously
202 durable async operation accepted
204 successful empty response
400 malformed request / invalid ID form
401 unauthenticated
403 authenticated but forbidden when disclosure is acceptable
404 resource missing or intentionally hidden
409 state/idempotency conflict
422 semantically invalid request
429 rate limited
500 unexpected platform error
503 provider/platform temporarily unavailable
```

Do not encode every failure as `400`.

---

# 147. Async HTTP Semantics

If a request successfully creates a durable operation:

```text
return 202
return op_...
```

Do not keep the HTTP connection open until deployment completes.

Later workflow failure belongs on the operation.

---

# 148. State Transitions

State transitions must be explicit and validated.

Do not allow arbitrary assignment:

```go
operation.Status = input.Status
```

from external input.

Use service/workflow methods that enforce legal transitions.

Important transitions should be protected with conditional database updates where concurrency matters.

---

# 149. Partial Failures

Always consider these cases for multi-step changes:

```text
DB succeeds, queue delivery delayed
provider succeeds, response lost
provider succeeds, DB update fails
worker crashes after side effect
duplicate queue delivery
retry arrives after success
stale worker resumes
```

If the code does not define behavior for these cases, the workflow is not complete.

---

# 150. First-Milestone Critical Path

The first implementation must prove:

```text
authenticated request
↓
durable artifact upload/finalization
↓
deployment request with idempotency key
↓
deployment + operation + outbox in one PostgreSQL transaction
↓
local PostgreSQL queue or SQS
↓
worker acquires fenced lease
↓
D1 migration validation/application
↓
real Cloudflare WfP deployment
↓
probe sandbox URL
↓
operation inspection
```

Then prove worker restart recovery.

Do not build five unrelated platform capabilities before this path works.

---

# 151. Reference Application

Use TestBoard as the initial reference application.

Initial behavior:

```text
create note
list notes
delete note
```

Then agent task:

> Add a completed checkbox to each note, deploy it, and verify my existing notes are still there.

This deliberately exercises:

```text
UI
schema
migration
artifact
deployment
D1 persistence
operation tracking
runtime verification
agent workflow
```

---

# 152. Failure Exercise

After the happy path works, deliberately break the runtime.

The agent should:

```text
inspect operation
search logs
identify failure
modify code
build artifact
upload/finalize
redeploy
verify
```

This is a product acceptance test, not just a developer demo.

---

# 153. Scope Discipline

When implementing a task, do not opportunistically refactor unrelated areas.

Do not turn a narrow change into:

```text
rewrite package architecture
introduce generic framework
rename every type
replace existing dependency
```

unless required for correctness.

Prefer incremental coherent changes.

---

# 154. Avoid Premature Generalization

Do not build:

```text
generic database abstraction for all future databases
generic cloud provider framework for every cloud
generic workflow language
generic message bus
generic plugin architecture
generic capability registry
```

until the product actually requires multiple implementations.

Create small seams at real boundaries.

---

# 155. Avoid CRUD-Centric Design Where Domain Actions Are Clearer

Do not reduce meaningful platform actions to generic CRUD.

Deployment is an operation.

Domain purchase is an operation.

Payment enablement is an operation.

Use domain language.

---

# 156. Keep Provider Complexity Hidden

Public contracts should use VibeEasy concepts.

Bad public API:

```text
cloudflare_dispatch_namespace_id
aws_sqs_queue_url
d1_database_uuid
ses_configuration_set
```

Good:

```text
environment_id
database capability
deployment
email capability
```

Provider details stay behind adapters.

---

# 157. Agent Behavior Before Coding

Before making a non-trivial change:

1. Read this file.
2. Identify the owning vertical slice.
3. Check existing implementation and tests.
4. Determine whether the change affects:
   - public API
   - MCP
   - schema/migrations
   - durable operations
   - provider behavior
   - security boundary
   - artifact format
5. Identify the authoritative implementation of the behavior being changed.
6. Reuse that implementation path instead of creating a duplicate.
7. Reuse existing patterns.
8. Do not invent a second pattern.

Do not produce code first and discover architecture later.

---

# 158. Agent Behavior During Coding

While implementing:

```text
keep changes scoped
preserve service boundaries
keep adapters thin
keep provider SDKs contained
write migration when schema changes
write critical-path tests with implementation
preserve structured errors
propagate request/operation context
consider restart/retry/duplicate delivery
```

If a durable workflow changes, explicitly reason about crash points.

---

# 159. Agent Behavior After Coding

Before declaring completion:

```text
run formatting
run relevant tests
run make test/check where feasible
verify migrations
verify OpenAPI if changed
verify generated code if changed
verify no secrets/logging leaks
verify no direct provider SDK leak
verify no new architecture pattern was introduced
verify no duplicate source of truth was created
verify a human has one obvious place to change the behavior later
verify docs/Skill updated if contract changed
```

Summarize:

```text
what changed
why
tests run
remaining limitations
```

Do not claim tests passed if they were not run.

---

# 160. When Unsure

When choosing between approaches:

Prefer:

```text
existing pattern
explicit code
PostgreSQL invariant
small interface at real boundary
real integration test
provider reconciliation
boring implementation
```

over:

```text
new framework
hidden magic
mock-heavy tests
generic abstraction
optimistic assumptions about distributed failure
```

---

# 161. Forbidden Shortcuts

Do not:

```text
return raw err.Error() to clients

return Echo HTTP errors from domain/services

call provider SDKs directly from HTTP/MCP handlers

publish SQS directly as part of a DB mutation without outbox

treat SQS visibility as exclusive operation ownership

retry an uncertain external mutation blindly

accept deployment before artifact is durable

let artifacts specify authoritative provider resource IDs

mock PostgreSQL for critical persistence behavior

use SQLite instead of Postgres in backend integration tests

write duplicate handler/service/repository tests for the same happy path

create a second implementation of the same business rule for convenience

duplicate behavior across HTTP and MCP adapters instead of sharing application services

implement business rules directly in the dashboard that differ from API/MCP behavior

create separate dashboard-only domain semantics for an existing platform capability

duplicate canonical mappings/registries that must remain synchronized

create parallel code paths without a migration/removal plan

introduce a CLI dependency for core functionality

build a universal cloud/provider abstraction for hypothetical portability

mirror provider SDKs one-for-one behind generic interfaces

flatten provider-specific failure semantics that affect correctness

require LocalStack for normal local development

silently target production cloud resources locally

run schema migrations implicitly during ordinary API startup

log credentials/secrets

store context.Context in structs

hold DB transactions open across network calls

spawn unmanaged goroutines from request paths

add Redis/Kafka/Temporal/Kubernetes "for later"

hide business authorization only in HTTP middleware
```

---

# 162. Definition of Done for Backend Work

A backend change is not done because it compiles.

For relevant changes, "done" means:

```text
architecture boundary respected
error semantics defined
authorization considered
idempotency considered
DB invariant considered
retry/recovery considered
public API contract updated
MCP updated if needed
Goose migration included if needed
critical-path integration test added
real PostgreSQL used
provider fake/real provider test used appropriately
logs/context fields preserved
documentation/Skill updated if behavior changed
```

---

# 163. Guiding Principle

When in doubt, optimize for this:

> A coding agent should be able to make a change, deploy it, observe the operation, understand a failure, retry safely, and recover from process/provider failure without a human needing to understand the underlying cloud machinery.

And for the implementation itself:

> The common path should be boring, fast, explicit, safe, and testable through the same API our users and agents rely on.

And:

> Agent-first must never become human-hostile. Keep one source of truth, one obvious code path, and the smallest conceptual surface area that preserves correctness.

And:

> Agents are the primary operational actors; humans are first-class owners and governors. Dashboard, REST, MCP, and any future CLI are different presentations of the same platform capabilities, not separate implementations of them.
