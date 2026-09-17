# Backend & Developer Experience Architecture

**Project name:** VibeEasy  
**Domain:** `vibeeasy.dev`  
**GitHub:** `vibeeasy/platform`  
**Status:** Working architecture  
**Scope:** Control-plane backend, agent interfaces, local development, testing, deployment infrastructure, and developer experience.

## 1. Goals

The backend should provide a strong foundation without turning the MVP into an infrastructure research project.

Priority order:

1. Ship quickly.
2. Be secure by default.
3. Be reliable under realistic failure modes.
4. Be simple to operate and maintain.
5. Scale without requiring a fundamental rewrite.
6. Preserve good engineering boundaries without unnecessary abstraction.

The system should support REST API, MCP tools, an Agent Skill, a web dashboard, durable asynchronous operations, Cloudflare sandbox deployment, an AWS-hosted control plane later, clean recovery after crashes or provider failures, structured errors, and simple local development.

The CLI is **optional** and is not part of the MVP critical path.

## 2. High-Level Architecture

Architecture style:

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

```text
HTTP API / MCP
       │
       ▼
Application Services
       │
       ▼
PostgreSQL
       │
       ├── domain state
       ├── operations
       ├── operation steps
       └── transactional outbox
       │
       ▼
Outbox Publisher
       │
       ▼
AWS SQS
       │
       ▼
Worker
       │
       ▼
Durable Workflow
       │
       ├── Cloudflare
       ├── AWS
       ├── Stripe
       ├── SES
       └── other providers
```

The Cloudflare-hosted customer application must continue running even if the control plane is offline. The control plane manages changes; Cloudflare serves the deployed application.

## 3. Core Backend Stack


| Concern | Choice |
|---|---|
| Language | Go 1.27, explicitly pinned |
| HTTP | Echo v5 |
| Persistence | Bun |
| PostgreSQL driver | Bun `pgdriver` |
| Database | PostgreSQL |
| Platform migrations | Goose v3 |
| Background jobs | AWS SQS |
| Reliable DB → queue delivery | Transactional outbox |
| Local durable queue | PostgreSQL-backed development transport |
| Cloudflare API | Official Cloudflare Go SDK |
| AWS API | AWS SDK for Go v2 |
| MCP | Official `modelcontextprotocol/go-sdk` |
| UUIDv7 | `google/uuid.NewV7` + VibeEasy prefix encoder/parser |
| Configuration | `caarlos0/env` |
| Validation | `go-playground/validator/v10` |
| Logging | Standard library `log/slog` |
| Database integration tests | Testcontainers for Go |
| API contract | OpenAPI |
| OpenAPI generation | `oapi-codegen`, pinned with Echo v5 support |
| Infrastructure | OpenTofu |

Pin the Go toolchain and meaningful infrastructure/library versions.

Do not add Redis, Kafka, Kubernetes, Temporal, River, Step Functions, EventBridge, or another workflow engine without a concrete requirement.

Generated OpenAPI types stop at the transport layer and do not replace runtime request validation.

## 4. Backend Processes


```text
cmd/
├── api/
├── worker/
├── mcp/
└── migrate/
```

### `cmd/api`

- HTTP API
- authentication and actor resolution
- request validation
- authorization
- application service invocation
- request IDs
- structured errors

### `cmd/worker`

Initially hosts the platform's background loops in one process:

- queue consumer
- transactional-outbox publisher
- scheduled-task scanner
- operation lease recovery
- reconciliation loops
- durable workflow execution

These are separate goroutines/components with explicit lifecycle management, not separate deployable services.

The worker:

- consumes SQS in AWS environments
- consumes the PostgreSQL-backed development queue locally
- obtains a fenced operation claim before executing durable work
- resumes durable operations from persisted checkpoints
- calls providers
- persists step progress
- schedules safe retries
- reconciles uncertain provider outcomes

### `cmd/mcp`

- exposes agent-facing tools
- uses the official MCP Go SDK
- calls the same application services as HTTP
- never duplicates domain logic

For the first local coding-agent integration, prefer **stdio MCP**. Remote Streamable HTTP MCP can be added when remote access is required.

### `cmd/migrate`

- runs Goose migrations
- performs explicit platform schema management
- remains separate from normal API startup

## 5. Package Structure

Use vertical slices.

```text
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
```

A slice owns its business rules, state transitions, database queries, workflows, and tests.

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

These filenames represent responsibilities, not a mandatory file count.

## 6. Service Boundaries

The service boundary matters more than the HTTP framework.

```go
func (s *Service) DeploySandbox(
    ctx context.Context,
    actor identity.Actor,
    cmd DeploySandboxCommand,
) (operations.Operation, error)
```

The same service should be callable from HTTP, MCP, integration tests, and a future CLI.

HTTP and MCP are adapters. They must not contain business logic.

## 7. Authorization


Authentication establishes identity. Authorization belongs in the application path.

```text
HTTP / MCP
    ↓
resolve actor
    ↓
Service
    ↓
authorize workspace/app/environment action
    ↓
perform operation
```

Do not rely only on HTTP middleware because MCP and future interfaces must enforce the same rules.

### Initial local authentication

Cognito can wait, but actor resolution cannot.

For the first local HTTP environment:

```text
bind HTTP API to 127.0.0.1
+
Authorization: Bearer <development-token>
+
strict development actor mapping
```

If browser-originated requests are accepted, validate allowed Origins rather than accepting arbitrary browser origins.

For local MCP, prefer stdio so the coding agent launches `cmd/mcp` directly and no local MCP HTTP authentication is required.

When remote Streamable HTTP MCP is introduced, require proper authentication and Origin validation.

The development mechanism is intentionally replaceable by Cognito later; application services receive an `identity.Actor`, not Cognito-specific types.

## 8. Persistence

Use Bun normally. Use raw SQL when needed for locking, concurrency-sensitive updates, advanced queries, or PostgreSQL-specific features.

Avoid fake repository abstractions unless they solve a real problem.

Each domain owns its queries. The shared database package should only own connection creation, pool configuration, transaction helpers, and common database utilities.

## 9. PostgreSQL Invariants

Use PostgreSQL constraints to protect important invariants:

- foreign keys
- unique constraints
- partial unique indexes
- conditional updates
- row locks where appropriate
- optimistic version columns where useful

Example invariant:

> Only one active deployment operation may mutate a given environment at a time.

## 10. Platform Database Migrations


Use Goose for the VibeEasy control-plane PostgreSQL schema.

```text
Bun
→ queries and persistence

Goose
→ platform schema migrations
```

Prefer explicit SQL migrations for the platform database.

Production should run migrations using the dedicated migration command before the new application version starts. Do not silently run platform schema migrations during ordinary API startup.

### Customer D1 migrations

Customer application D1 migrations are a separate deployment concern.

```text
Customer source
→ Drizzle generates migration SQL

VibeEasy deployment workflow
→ validates and applies migration SQL

_vibeeasy_migrations
→ authoritative deployment ledger
```

VibeEasy owns the production migration runner and ledger. Do not maintain an independent production migration ledger through Wrangler at the same time.

Each artifact migration has:

```text
stable migration id
checksum
ordered position/path
```

The D1 ledger records at least:

```text
migration_id
checksum
artifact_id
applied_at
```

Rules:

```text
already applied + same checksum
→ skip safely

already applied + different checksum
→ fail deployment

new migration
→ validate compatibility
→ apply
→ record ledger
```

Applied migrations may never silently change.

Recovery must be able to determine whether a migration committed when the provider response was lost.

For the first deployment loop, support only migrations that preserve compatibility with the currently running application, such as safe additive changes. Destructive or incompatible migrations require later, stronger deployment handling.

Application rollback does **not** automatically reverse D1 migrations.

## 11. Durable Operations


Long-running actions are represented as operations.

Examples:

```text
deployment.deploy
domain.purchase
domain.attach
email.enable
payments.enable
```

Suggested fields:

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

Keep `status` separate from `phase`.

### Operation ownership

A worker must hold a current database claim before executing or checkpointing an operation.

The claim contains:

```text
lease_owner
lease_expires_at
lease_generation
```

`lease_generation` monotonically increases every time ownership is reacquired.

Heartbeat, checkpoint, phase transition, and completion updates must match both:

```text
lease_owner
lease_generation
```

This generation acts as a fencing token: a stale worker whose lease expired cannot later wake up and overwrite progress committed by the new owner.

Expired claims are recoverable.

SQS visibility timeout is transport behavior and is **not** the operation ownership mechanism.

## 12. Operation Steps


Persist completed work and recovery checkpoints.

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
validate_artifact    succeeded
ensure_database      succeeded
migrate              succeeded
upload_assets        running
deploy_worker        pending
health_check         pending
```

If a worker crashes, another worker can reacquire the operation and resume from persisted state.

Step/checkpoint writes from a durable worker must be fenced by the current operation claim. A stale lease generation must not be able to advance or complete the operation.

## 13. Workflow Design


Workflows remain explicit Go code. Do not create a YAML workflow DSL.

Artifacts are already durable and `ready` before a deployment operation is accepted.

Initial sandbox deployment:

```text
load + authorize ready artifact
      ↓
ensure D1
      ↓
validate migration ledger/checksums
      ↓
apply compatible pending migrations
      ↓
create asset upload session
      ↓
upload changed assets
      ↓
deploy Worker + platform-resolved bindings
      ↓
probe application
      ↓
complete
```

Each workflow phase must be idempotent or explicitly reconciled.

Prefer:

```text
ensure resource exists in desired state
```

over:

```text
blindly create resource
```

### Provider mutation outcomes

`Retryable: true` is not sufficient to decide whether an external mutation may simply be repeated.

Classify provider failures/outcomes as:

```text
safe_to_retry
needs_reconciliation
terminal
```

Examples:

```text
provider rate limit with no mutation
→ safe_to_retry

known network failure before request was sent
→ safe_to_retry

request may have reached Cloudflare but response was lost
→ needs_reconciliation

invalid Worker bundle
→ terminal
```

A database lease can stop stale workers from committing local progress, but it cannot cancel a Cloudflare mutation that was already issued.

When a provider mutation has an uncertain outcome, reconcile provider reality before issuing a conflicting mutation.

### Checkpoint-1 limitation

Workers for Platforms user Worker updates replace live traffic immediately. The first checkpoint therefore probes a deployment **after exposure**.

Candidate deployment, pre-activation probing, routing switches, and reliable code rollback remain checkpoint-3 work.

Basic database migration compatibility, however, is required from checkpoint 1 because D1 may be mutated before Worker deployment succeeds.

## 14. Waiting Operations

Do not keep workers occupied while waiting for external conditions such as DNS propagation, domain verification, Stripe onboarding, email-domain verification, future retries, or human approval.

Persist:

```text
status = waiting
```

and when the work should be checked again.

## 15. Cancellation

Cancellation is requested, not assumed:

```text
cancellation_requested = true
```

The workflow decides where cancellation can safely be honored.

## 16. Queue Architecture


The production platform backend uses AWS SQS.

```text
PostgreSQL
→ transactional outbox
→ SQS
→ Go worker
```

The queue is not the workflow state machine.

Authoritative state remains in:

```text
operations
operation_steps
deployments
```

SQS uses at-least-once delivery semantics. Duplicate delivery can occur, including while another consumer's message is invisible.

Therefore:

- workers must be idempotent
- duplicate messages must be safe
- an operation must be claimed/fenced in PostgreSQL before execution
- SQS visibility timeout must not be treated as the ownership lock
- message acknowledgement happens only after durable local state has been committed

## 17. Transactional Outbox


PostgreSQL and SQS cannot participate in one atomic transaction.

Use an outbox:

```text
BEGIN

INSERT deployment
INSERT operation
INSERT outbox_event

COMMIT
```

Then a publisher sends the event to the configured delivery transport.

After confirmed publication, record publication/acknowledgement state idempotently.

This prevents:

```text
database committed
but work notification lost
```

and avoids trying to coordinate database state and queue publication as an unsafe dual write.

The same outbox path is used locally and in production:

```text
development
outbox → PostgreSQL dev queue

production
outbox → SQS
```

The delivery adapter changes; application mutation semantics do not.

## 18. Platform Scheduling


SQS handles work delivery, not arbitrary long-term scheduling.

Begin with a small PostgreSQL-backed scheduler.

Example:

```text
scheduled_tasks

id
type
run_at
payload
status
attempt
```

The scheduler does **not** directly publish to SQS and then separately mark a task dispatched.

Instead:

```text
BEGIN

claim due scheduled occurrence
mark occurrence dispatched
insert outbox event

COMMIT
```

The normal outbox publisher then delivers the work.

This keeps scheduling on the same reliable delivery boundary as ordinary mutations and avoids recreating the dual-write problem.

Use this initially for:

- delayed reconciliation
- cleanup
- retry checks
- future customer-job dispatch

Do not add River merely for scheduling.

The scheduler, publisher, queue consumer, recovery loop, and reconciliation loops initially run inside `cmd/worker`.

## 19. Customer Background Jobs

Customer applications use Cloudflare Queues.

```text
VibeEasy backend jobs
→ AWS SQS

Customer application jobs
→ Cloudflare Queues
```

Keep the two concerns separate.

## 20. Artifact Model


Separate:

```text
Source Revision
→ Build
→ Artifact
→ Deployment
```

Artifacts are immutable and content-addressed.

### Artifact lifecycle

A deployment may reference only a durable artifact in `ready` state.

Required lifecycle:

```text
agent builds locally
      ↓
upload artifact through API
      ↓
stream to temporary durable location
      ↓
hash contents
      ↓
validate archive + manifest
      ↓
authorize artifact ownership
      ↓
atomically finalize storage
      ↓
artifact.status = ready
      ↓
deployment operation may be accepted
```

Do **not** accept a deployment operation and defer artifact persistence to its asynchronous workflow.

For the local MVP, durable artifact storage may be:

```text
.data/artifacts/<sha256>/
```

Later AWS deployment may use S3 without changing the artifact lifecycle.

### Versioned artifact manifest

Every artifact includes a versioned manifest describing deployable content.

Example:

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

The manifest contains **logical bindings**, never authoritative provider resource IDs.

VibeEasy resolves:

```text
primary_database
→ D1 owned by the target app/environment
```

Content addressing does not replace ownership checks.

### Agent upload path

The agent must be able to upload a locally built artifact through the REST API/MCP workflow without requiring a CLI.

Deployment accepts an authorized:

```text
artifact_id = art_...
```

whose bytes and manifest are already durable and validated.

## 21. Deployment Model

A deployment assigns an artifact to an environment.

An operation performs the work.

```text
Deployment
→ durable product entity

Operation
→ work being performed
```

Later, safe production deployment becomes:

```text
candidate deployment
→ probe
→ route activation
→ previous deployment retained
```

Rollback should switch routing to a retained deployment instead of rebuilding it.

## 22. Provider Boundaries


Wrap provider SDKs.

Examples:

```text
internal/providers/cloudflare/
internal/providers/aws/
```

Provider-specific types and errors must not leak throughout the application.

The Cloudflare adapter owns:

- Worker deployment
- D1 resource operations
- static assets
- bindings
- dispatch namespaces
- provider error normalization
- timeouts
- provider-specific retry behavior
- observability queries

Configure SDK timeouts deliberately so SDK retries do not multiply unexpectedly with durable workflow retries.

### Runtime log search

`logs.search` must have a concrete backing implementation.

The preferred MVP path is:

```text
MCP logs.search
      ↓
LogsService
      ↓
Cloudflare Workers Observability API
      ↓
tenant-scoped runtime log query
```

Queries should support useful correlation dimensions where available:

```text
app
environment
deployment
time range
request id
level
text
```

Before relying on this approach, prove through an integration spike that logs for one WfP app/environment cannot retrieve another tenant's logs.

If Cloudflare's query API cannot provide the required isolation or history, fall back to:

```text
Tail Worker
→ VibeEasy ingestion
→ retained log store
```

Do not build a custom log database until the direct Cloudflare observability path has been tested and shown insufficient.

## 23. Error Handling Philosophy

The error model should be idiomatic in Go internally, structured externally, safe for humans, machine-readable for agents, useful for retries, and transport-independent.

Core rule:

> Domain/services return application semantics. Infrastructure preserves technical causes. HTTP and MCP decide how errors are presented.

## 24. Application Error Type

Suggested package:

```text
internal/apperror/
```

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
→ stable machine-readable platform meaning

Message
→ safe public description

Cause
→ internal technical error

Retryable
→ worker retry semantics

Details
→ safe structured metadata
```

## 25. Error Codes

Prefer product-specific codes:

```text
APP_NOT_FOUND
WORKSPACE_NOT_FOUND
ENVIRONMENT_BUSY
ARTIFACT_NOT_FOUND
ARTIFACT_INVALID
DEPLOYMENT_ALREADY_ACTIVE
DEPLOYMENT_FAILED
HEALTH_CHECK_FAILED
MIGRATION_FAILED
DOMAIN_NOT_VERIFIED
DOMAIN_UNAVAILABLE
EMAIL_NOT_CONFIGURED
PAYMENTS_NOT_CONFIGURED
SECRET_NOT_FOUND
SPENDING_LIMIT_REACHED
PROVIDER_UNAVAILABLE
PROVIDER_RATE_LIMITED
VALIDATION_FAILED
INTERNAL
```

HTTP status is only a transport mapping.

## 26. Expected vs Unexpected Errors

Expected application failures return typed application errors.

Unexpected technical failures use normal Go wrapping:

```go
return fmt.Errorf("load app %s: %w", appID, err)
```

At the outer boundary:

```text
not an AppError
→ INTERNAL
```

The full cause is logged.

## 27. Central HTTP Error Mapping

Domain code must never return Echo HTTP errors.

One centralized Echo error handler maps application errors into HTTP responses.

Example mapping:

```text
APP_NOT_FOUND          → 404
ENVIRONMENT_BUSY       → 409
ARTIFACT_INVALID       → 422
PROVIDER_RATE_LIMITED  → 429
PROVIDER_UNAVAILABLE   → 503
INTERNAL               → 500
```

Suggested location:

```text
internal/platform/http/errors.go
```

## 28. API Error Shape

Recommended:

```json
{
  "error": {
    "code": "ENVIRONMENT_BUSY",
    "message": "A production deployment is already running.",
    "request_id": "req_01K...",
    "details": {
      "environment_id": "env_123",
      "active_operation_id": "op_456"
    },
    "next_actions": [
      "operations.get"
    ]
  }
}
```

`next_actions` is especially useful for agents.

## 29. Validation Errors

Return structured field-level validation:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "The request contains invalid fields.",
    "details": {
      "fields": {
        "slug": "must contain only lowercase letters, numbers and hyphens",
        "name": "must not be empty"
      }
    },
    "request_id": "req_..."
  }
}
```

## 30. Provider Errors

Normalize provider failures into categories such as:

```text
ProviderRateLimited
ProviderUnavailable
ProviderUnauthorized
ProviderInvalidRequest
ProviderConflict
ProviderTimeout
```

Retryability should be explicit.

## 31. PostgreSQL Error Normalization

Do not expose raw SQL errors.

Known constraint violations should become stable application codes such as:

```text
APP_SLUG_ALREADY_EXISTS
```

Important database constraints should have intentional names so they can be mapped reliably.

## 32. Async Operation Failures

Separate request failure from operation failure.

Immediate failure:

```text
POST /sandbox/deploy
artifact missing
→ HTTP 404 ARTIFACT_NOT_FOUND
```

Accepted operation:

```text
POST /sandbox/deploy
→ 202 Accepted
→ op_123
```

Later workflow failure belongs on the operation:

```json
{
  "id": "op_123",
  "status": "failed",
  "phase": "deploy_worker",
  "error": {
    "code": "PROVIDER_UNAVAILABLE",
    "message": "The sandbox could not be deployed.",
    "retryable": true
  }
}
```

## 33. Logging

Use `log/slog`.

Production uses JSON. Development uses readable text.

Useful context fields:

```text
timestamp
level
service
environment
version
request_id
workspace_id
app_id
environment_id
deployment_id
operation_id
user_id
agent_id
provider
error_code
duration_ms
message
```

Never log passwords, auth headers, cookies, JWTs, plaintext secrets, or payment-card data.

## 34. Request ID Propagation

Propagate request IDs across:

```text
HTTP
→ service
→ operation
→ outbox
→ SQS
→ worker
→ provider
→ logs
```

## 35. Audit Log

Audit events are separate from normal logs and persisted in PostgreSQL.

Actors:

```text
human
agent
system
```

Audit important actions such as deployment requests, secret changes, domain purchases, payment enablement, and production deployment.

## 36. API-First Design

The REST API is authoritative.

Use OpenAPI, stable error codes, request IDs, and idempotency keys.

Generated API types stop at the transport boundary.

### Stripe-like public API conventions

The API should aim for Stripe-like ergonomics without copying every historical Stripe protocol choice.

Core conventions:

```text
/v1/...                       explicit major API version

resource-specific opaque IDs
app_...
env_...
dep_...
op_...

object                         resource type in response bodies

Request-Id                    response header on every request

Idempotency-Key               supported on mutating POST requests

stable machine error codes

cursor pagination

POST action endpoints          for explicit state transitions
```

Example resource:

```json
{
  "id": "app_01K5M8Q5V9Y8E4J7TB2M7G6Y2A",
  "object": "app",
  "name": "TestBoard",
  "created_at": "2026-09-16T23:12:04Z"
}
```

Example action:

```text
POST /v1/environments/env_.../deploy
```

or another explicit action route when the operation is not naturally represented as CRUD.

Stripe itself uses explicit POST action endpoints such as `POST /v1/payment_intents/:id/confirm`. The goal is similarly predictable resources and actions, while still using JSON and conventional HTTP semantics where they are clearer.

### Public ID design

Every externally visible resource ID must contain a stable resource prefix.

Initial registry:

```text
usr_   user
wsp_   workspace
app_   app
env_   environment
art_   artifact
bld_   build
dep_   deployment
op_    operation
dom_   domain
sec_   secret
evt_   event
job_   job
req_   request
```

The prefix is part of the API contract.

Benefits:

```text
app_... clearly identifies an app
dep_... clearly identifies a deployment

wrong-resource IDs can be rejected before a database query

logs become easier to scan

agent/tool calls become easier to inspect

copy/paste mistakes are easier to diagnose
```

A recommended implementation is:

```text
PostgreSQL storage
→ UUIDv7 in a native uuid column

API representation
→ resource prefix + encoded UUIDv7 bytes
```

UUIDv7 is standardized and time ordered. The public encoder can use a compact URL-safe/Base32 representation while the database continues to store the native UUID.

Do not create a separate random database identifier merely to obtain the prefix.

ID parsing should validate the expected resource type:

```text
GET /v1/apps/dep_...
→ INVALID_ID

GET /v1/apps/app_<valid-but-missing>
→ APP_NOT_FOUND
```

ID generation/parsing is small deterministic logic and should have exhaustive unit tests.

### Resource responses

Top-level resources should normally include:

```text
id
object
created_at
updated_at where meaningful
```

Use IDs for related resources by default instead of deeply nesting entire objects.

Response expansion can be added later if it becomes useful; it is not required for the MVP.

### Request IDs

Every API request receives a request ID.

Return it in:

```text
Request-Id: req_...
```

and include it in error responses.

The same ID propagates through logs, operations, outbox work, SQS messages, workers, and provider calls where possible.

### Idempotency

Mutating POST endpoints should accept:

```text
Idempotency-Key
```

The key is scoped to the workspace/actor/action.

Rules:

```text
same key + same request
→ same logical result

same key + different request
→ idempotency conflict

validation rejected before execution begins
→ key may be retried

execution started
→ result is associated with that key
```

For asynchronous endpoints, repeated requests should resolve to the same operation rather than enqueueing duplicate work.

### List endpoints and pagination

Use cursor pagination rather than offset pagination.

Recommended first version:

```text
limit
starting_after
```

Response:

```json
{
  "object": "list",
  "data": [],
  "has_more": false,
  "url": "/v1/apps"
}
```

The cursor is an existing resource ID.

`ending_before` can be added when reverse navigation is actually needed.

### Errors

Keep the existing application error model, but make the public representation Stripe-like and agent-friendly.

Example:

```json
{
  "error": {
    "type": "invalid_request_error",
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

`code` is the stable platform-specific error identifier.

Possible broad error types:

```text
invalid_request_error
authentication_error
authorization_error
conflict_error
rate_limit_error
provider_error
api_error
```

Do not expose provider/database implementation details.

### API behavior tests are contract tests

The public API conventions above are not documentation-only rules.

Tests must verify:

```text
ID prefixes
resource object field
Request-Id
idempotency behavior
error codes
pagination behavior
status codes
response shape
authorization boundaries
```

Breaking one of these intentionally should require an explicit API-contract change.

## 37. MCP


MCP is the primary agent-facing interface.

Use the official:

```text
github.com/modelcontextprotocol/go-sdk
```

and pin a supported SDK/protocol version.

MCP calls the same application services as HTTP.

```text
MCP sandbox.deploy
        │
        ▼
DeploymentService.DeploySandbox()
        ▲
        │
REST deployment endpoint
```

Initial tools:

```text
apps.create
apps.inspect
apps.health
artifacts.create/upload/finalize
sandbox.deploy
sandbox.reset
operations.get
logs.search
```

### Local transport

For the first local coding-agent integration, use stdio MCP:

```text
coding agent
↓ launches
cmd/mcp
↓
stdio
```

This keeps the first agent loop local and avoids introducing a remote MCP authentication problem before it is needed.

### Mutation contract

Every mutating MCP tool requires an explicit:

```text
idempotency_key
```

and uses the same application-service idempotency implementation as REST.

Long-running MCP mutations return an operation immediately rather than waiting for deployment completion.

MCP adapter tests should cover at least:

```text
actor/authorization propagation
idempotent duplicate mutation
structured application errors
operation result shape
```

## 38. Agent Skill

The Agent Skill teaches the agent how to use the API, MCP tools, supported stack, migrations, deployment workflow, debugging workflow, security rules, dependencies, and sandbox conventions.

```text
agent/
└── skill/
    ├── SKILL.md
    └── rules/
```

Treat the Skill as product code.

## 39. CLI

A CLI is optional.

It is not required for deployment, logs, operations, MCP, or agent workflows.

If added later, it remains a thin API client.

## 40. Local Developer Experience

Desired flow:

```text
clone
↓
configure environment
↓
run one script
↓
full local platform
```

Prefer native tools and a small repo-owned script.

## 41. Development Script

Use:

```bash
./dev.sh
```

It starts:

```text
[1] API
[2] Worker
[3] Dashboard
[4] MCP
[5] PostgreSQL
```

Example:

```text
VibeEasy dev

● API        :8080
● Worker
● Dashboard  :5173
● MCP        :8081
● PostgreSQL

Showing: API + Worker

[api]    POST /v1/apps/... 202
[worker] op_123 phase=validate
[worker] op_123 phase=upload_assets

[1 API] [2 Worker] [3 Web] [4 MCP] [5 DB]
[a All] [r Restart] [q Quit] [h Help]
```

## 42. Live Log Toggles

Single-key controls:

```text
1 → toggle API logs
2 → toggle worker logs
3 → toggle dashboard logs
4 → toggle MCP logs
5 → toggle PostgreSQL logs
a → show all
c → clear
r → restart selected process
q → quit
h → help
```

No Enter should be required.

A Bash implementation can use:

```bash
read -rsn1 key
```

Do not build a large TUI.

## 43. Development Process Management

Do not require Air, Foreman, Overmind, or another process manager.

The script starts native processes in the background:

```text
go run ./cmd/api
go run ./cmd/worker
go run ./cmd/mcp
pnpm --dir apps/dashboard dev
docker compose up -d postgres
```

Use cleanup traps so child processes do not remain running.

## 44. Go Reloading

Do not require automatic Go hot reload initially.

Vite handles frontend HMR.

For Go:

```text
r → restart selected process
R → restart all Go processes
```

Add file watching only if manual restart becomes a real annoyance.

## 45. PostgreSQL Local Behavior

PostgreSQL runs in Docker.

Normal dev exit should not destroy the database. Keep local state warm.

Explicit commands can handle:

```text
db-stop
db-reset
db-clean
```

## 46. Root Development Commands

Keep the surface small:

```text
./dev.sh

make setup
make test
make check

make migrate
make migration NAME=...

make db-reset
```

Rare operations should use native tools directly.

## 47. Setup

`make setup` should:

```text
verify required tools
download Go modules
install frontend packages
start PostgreSQL
run Goose migrations
seed minimal development data
```

Do not automatically install system software.

## 48. Configuration

Use:

```text
.env.example
.env
```

Typed Go configuration validates at startup.

Optional providers should not prevent the local platform from booting.

Example:

```text
Postgres       local
Queue          local
Cloudflare     disabled
AWS            disabled
Stripe         test
Email          capture
```

## 49. Provider Environment Safety

Cloud access must be explicit.

Example:

```text
CF_ENV=development
AWS_ENV=development
```

Production provider identifiers should not be present in the normal local `.env`.

Log the selected provider environment at startup.

## 50. Local AWS Strategy

Do not make LocalStack mandatory.

Normal local development should use local/dev queue implementations and small provider fakes where appropriate.

Use real AWS selectively for provider integration tests.

## 51. Local Queue Strategy


The API and worker are separate processes, so the default local queue must be cross-process and durable.

Do not use a Go channel as the development delivery transport.

Use a small PostgreSQL-backed development queue.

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

Normal local development:

```text
API
↓
PostgreSQL transaction + outbox
↓
outbox publisher
↓
PostgreSQL dev queue
↓
worker
```

Production:

```text
API
↓
PostgreSQL transaction + outbox
↓
publisher
↓
SQS
↓
worker
```

Tests may use a deterministic in-memory delivery adapter when the queue transport itself is not under test:

```text
real outbox
→ real publisher
→ deterministic test queue
→ real worker
```

The queue interface hides transport from workflow logic.

The local transport does not need to emulate every SQS feature; it must preserve the important delivery contract:

```text
cross-process
durable across process restart
at-least-once compatible
claim/ack semantics
delayed availability where needed
```

## 52. AWS Integration Testing

Use a dedicated AWS development account for provider-specific tests.

Examples:

```text
real SQS dev queue
real S3 dev bucket
SES sandbox later
```

Normal:

```text
go test ./...
```

must not require AWS credentials.

Provider integration tests run separately, for example:

```text
make test-aws
```

## 53. LocalStack

LocalStack is optional.

Only revisit it if the project eventually uses enough AWS services that a local AWS emulator materially improves development.

## 54. Cloudflare Local Development

Generated applications use Cloudflare's local Worker runtime tooling.

```text
React
Vite
Hono
Drizzle
D1
R2
Cloudflare Queues
```

Local runtime:

```text
Vite
↓
Cloudflare Vite integration
↓
workerd
```

D1, R2, and Queues use supported local development behavior.

## 55. Workers for Platforms Testing

Workers for Platforms behavior must also be tested against real Cloudflare infrastructure.

Local emulation is not enough to validate:

- dispatch namespaces
- user Worker deployment
- dynamic dispatch
- platform routing
- WfP isolation
- real deployment behavior

Use a dedicated Cloudflare development environment.

```text
dispatch namespaces

platform-dev
platform-prod
```

Local control-plane processes point only to `platform-dev`.

## 56. Development Modes

### Mode 1 — Fully local

```text
Go API
Go worker
PostgreSQL
Dashboard
MCP

Generated app:
workerd
local D1
local R2
local Queues

AWS:
disabled/local

Cloudflare API:
disabled
```

### Mode 2 — Real Cloudflare development

```text
local Go API
local worker
local PostgreSQL
        ↓
real Cloudflare development account
real WfP dev namespace
real user Worker
real D1
real R2
```

### Mode 3 — AWS integration

Used selectively for real SQS, S3, eventual SES, and other AWS adapters.

## 57. Development Script Provider Modes

Default:

```bash
./dev.sh
```

Real Cloudflare integration:

```bash
./dev.sh --cloudflare
```

Real AWS integration:

```bash
./dev.sh --aws
```

Cloud access should never happen simply because credentials happen to exist.

## 58. Testing Philosophy

Testing is **critical-path integration first**.

The default question is not:

> Can this function be unit tested?

The default question is:

> What is the largest realistic path we can test deterministically and quickly?

For backend behavior exposed through the API, the preferred test boundary is:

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
request validation
      ↓
application service
      ↓
Bun
      ↓
real PostgreSQL
      ↓
response serialization
```

For asynchronous behavior, extend the path:

```text
HTTP request
      ↓
PostgreSQL transaction
      ↓
operation + outbox
      ↓
outbox publisher
      ↓
test queue
      ↓
real worker code
      ↓
workflow
      ↓
provider boundary
      ↓
persist result
      ↓
GET /v1/operations/op_...
```

The provider boundary is normally the first place where a fake is introduced.

This means most backend behavior is tested through API endpoints rather than directly through handlers, repositories, or services.

### Testcontainers is mandatory for PostgreSQL-backed tests

Do not mock PostgreSQL.

Do not substitute SQLite.

Do not maintain a separate hand-built test database implementation.

Database/API tests use Testcontainers for Go with the same PostgreSQL major version as production.

The harness should:

```text
start PostgreSQL with Testcontainers
      ↓
wait for actual readiness
      ↓
run the real Goose migrations
      ↓
establish a clean migrated baseline
      ↓
run API tests
```

Use Testcontainers' explicit PostgreSQL wait strategies to avoid races between a container process being started and PostgreSQL actually accepting connections.

### Container lifecycle

Do not start a new PostgreSQL container for every individual API test unless isolation problems force us to.

Preferred initial strategy:

```text
one PostgreSQL Testcontainer per test suite/package
      ↓
run Goose migrations once
      ↓
snapshot clean migrated state
      ↓
restore clean state between tests
```

Testcontainers' PostgreSQL module supports snapshot/restore specifically for returning tests to a clean database without recreating the container.

Because restoring a shared database conflicts with parallel access, database-backed API tests should initially run serially.

If the suite later becomes too slow, move to isolated per-test databases/schemas or database cloning so tests can run concurrently.

Do not sacrifice deterministic isolation just to enable `t.Parallel()` early.

Before restoring a PostgreSQL snapshot, the test harness must shut down all components that may still touch the database:

```text
stop accepting new work
↓
cancel worker/publisher/scheduler/recovery contexts
↓
join background goroutines
↓
close application database pools
↓
restore PostgreSQL snapshot
↓
create fresh application instance for next test
```

Serial tests alone are not sufficient if background goroutines from the previous test are still running against the database being restored.

### Use the production bootstrap path

Tests should assemble the application through the same constructors/bootstrap code as production.

Avoid a second "test application" architecture.

The test harness may replace only explicit external boundaries such as:

```text
identity provider
Cloudflare provider
AWS transport
Stripe
email provider
clock
```

Everything else should be the real implementation.

### HTTP is the default test interface

Use a real `net/http` test server (`httptest.Server`) around the Echo application for API tests.

Prefer:

```text
HTTP client
→ localhost httptest server
```

over calling:

```text
handler function directly
service method directly
database method directly
```

when testing API behavior.

This exercises routing, middleware ordering, headers, serialization, validation, error mapping, and HTTP semantics in addition to the business path.

### Test setup should use the API when useful

When a prerequisite is itself part of the behavior we care about, create it through the API.

Example critical path:

```text
POST /v1/apps
      ↓
POST /v1/artifacts
      ↓
POST /v1/environments/:id/deploy
      ↓
GET /v1/operations/:id
```

For unrelated setup data, a small test factory may insert records directly to keep tests focused and fast.

The rule is:

> Use the public API for the path under test; use factories only for irrelevant preconditions.

### Do not duplicate coverage at every layer

If an API integration test already proves:

```text
request validation
authorization
service logic
database query
constraint behavior
response mapping
```

do not automatically create separate handler, service, and repository unit tests for the same happy path.

That produces more tests without proportionally increasing confidence.

### Unit tests are targeted

Unit tests remain useful for small deterministic logic with many edge cases.

Examples:

```text
prefixed ID encode/decode
state transition rules
retry classification
migration safety classification
domain validation algorithms
cost calculations
cryptographic helpers
pure scheduling calculations
```

Do not use unit tests primarily to achieve a coverage percentage.

### Never mock our own database layer

Avoid tests shaped like:

```text
mock repository
mock service
mock transaction
mock query result
```

Those tests mostly prove that mocks were configured correctly.

Use real Bun queries against real PostgreSQL instead.

### Fake external systems only at deliberate boundaries

Default API tests may use small handwritten fakes for:

```text
Cloudflare
AWS delivery transport
Stripe
SES
GitHub
```

Fakes should model only behavior needed by tests, including failure modes.

Examples:

```text
success
rate limit
timeout
conflict
ambiguous provider result
provider succeeds but local persistence fails
```

Avoid large mocking frameworks.

### Queue testing

The default API suite should test the real outbox publisher and real worker code.

Only the transport between publisher and consumer is replaced with a deterministic test queue.

```text
real PostgreSQL outbox
→ real publisher
→ test queue
→ real worker
→ real workflow
```

This keeps SQS itself out of every test while preserving almost the entire control-plane path.

A separate AWS integration suite validates that the SQS adapter really sends, receives, retries, and acknowledges messages as expected.

### Async assertions should prefer the API

For an asynchronous operation, tests should normally observe completion the same way a client or agent would:

```text
POST deployment
→ receive op_...

run/drain worker

GET /v1/operations/op_...
→ succeeded
```

Use direct database assertions only for invariants that are not public, such as:

```text
outbox uniqueness
foreign keys
partial unique indexes
lease/concurrency state
```

### Critical path tests

The most important suite should test entire user-visible workflows.

Example local deployment critical path:

```text
create app through API
      ↓
create/upload artifact
      ↓
request sandbox deployment
      ↓
operation persisted
      ↓
outbox persisted atomically
      ↓
publisher dispatches work
      ↓
worker resumes operation
      ↓
workflow runs
      ↓
Cloudflare fake records deployment
      ↓
operation succeeds
      ↓
retrieve operation through API
```

The same scenario should have failure variants:

```text
provider timeout
worker restart after a persisted checkpoint
lease expires and another worker acquires a higher generation
stale worker attempts to checkpoint with old lease generation
duplicate API request
duplicate queue delivery
database conflict
provider succeeds but recording result fails
uncertain provider response requires reconciliation
invalid resource ID
cross-workspace access
```

A critical recovery test must deliberately kill/restart the worker during deployment and prove that persisted operation progress and D1 data survive.

### Real Cloudflare critical path

Some behavior cannot be proven with a fake.

Maintain a separate real-provider suite against the dedicated Cloudflare development namespace:

```text
local/test API
      ↓
real PostgreSQL Testcontainer
      ↓
real operation/outbox/worker
      ↓
real Cloudflare WfP
      ↓
real Worker
      ↓
real D1/assets/bindings
      ↓
probe deployed URL
```

This suite validates:

```text
Worker upload
asset upload
D1 binding
migrations
dispatch routing
stable sandbox URL
redeployment
data persistence
Tail Worker/runtime logging
```

Do not run this on every local edit.

Run it intentionally in CI on protected branches, before releases, or when Cloudflare integration code changes.

### Real AWS provider tests

Keep a narrow suite against the AWS development account for:

```text
SQS
S3
eventual SES
```

The purpose is to verify our adapter against actual AWS semantics, not to rerun the whole application suite.

### Test suite layers

The resulting test model is intentionally integration-heavy:

```text
many
API integration tests
(real HTTP + real PostgreSQL)

some
workflow/async integration tests
(real DB + outbox + worker + provider fake)

few
pure unit tests
(edge-heavy deterministic logic)

few but important
real-provider critical-path tests
(Cloudflare/AWS dev environments)
```

This is not a traditional unit-heavy testing pyramid.

The goal is confidence per test, especially along paths that users and agents actually execute.

### API test harness

Provide a small shared harness, for example:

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

Conceptually:

```go
func TestCreateApp(t *testing.T) {
    app := testapp.New(t)

    client := app.ClientAs(testapp.User("user@example.test"))

    res := client.Post("/v1/apps", map[string]any{
        "name": "TestBoard",
    })

    res.RequireStatus(t, http.StatusCreated)

    created := res.Decode[AppResponse](t)

    require.True(t, strings.HasPrefix(created.ID, "app_"))
    require.Equal(t, "app", created.Object)
    require.NotEmpty(t, res.Header.Get("Request-Id"))

    fetched := client.Get("/v1/apps/" + created.ID)
    fetched.RequireStatus(t, http.StatusOK)
}
```

Helpers should remove repetitive HTTP/JSON ceremony without hiding what request is being made or what public behavior is being asserted.

### Database migration tests

At minimum, CI must prove:

```text
fresh PostgreSQL
→ Goose up from zero
→ application boots
```

Do not test against a schema manually created by test code.

The tests must consume the same migrations production uses.

### Contract-focused assertions

API integration tests should assert behavior visible to clients:

```text
HTTP status
response schema
resource ID prefix
object type
Request-Id header
error type/code
authorization result
idempotency
pagination
operation state
```

Avoid assertions tied to private implementation details unless they protect an important database invariant.

### Test naming

Name tests after behavior:

```text
TestCreateApp_ReturnsPrefixedID
TestCreateApp_IdempotentRetryReturnsSameApp
TestDeploySandbox_DuplicateDeliveryDoesNotDuplicateDeployment
TestDeploySandbox_CrossWorkspaceReturnsNotFound
TestDeploySandbox_ProviderTimeoutRetries
```

Avoid names tied to individual method internals.

### CI expectations

`make test` should run the normal Go/API suite and automatically create PostgreSQL through Testcontainers.

Developers should not manually start a special test database.

A practical split:

```text
make test
→ unit + API integration + async integration
→ Testcontainers PostgreSQL

make test-cloudflare
→ real Cloudflare critical paths

make test-aws
→ real AWS adapter tests

make check
→ formatting + lint + normal tests + API/OpenAPI/migration checks + govulncheck
```

## 59. Test Utilities

Use a small shared test package:

```text
internal/testutil/
├── postgres.go
├── factories.go
├── clock.go
└── providers.go
```

Prefer small factories over giant fixtures.

## 60. High-Value Backend Tests

Prioritize:

```text
authorization across workspaces/apps
transaction rollback leaves neither deployment nor outbox work
duplicate idempotent request returns same operation
provider succeeds but recording success fails
worker crashes mid-deployment
retry resumes from correct phase
concurrent deployments cannot activate incompatible versions
outbox safely handles retries
provider error mapping
safe API error responses
```

## 61. Local Logging

Development logs are readable text. Production logs are JSON.

Request IDs exist in both.

## 62. Local Error Debugging

Do not leak stack traces through HTTP.

Public response:

```json
{
  "error": {
    "code": "INTERNAL",
    "message": "An unexpected error occurred.",
    "request_id": "req_123"
  }
}
```

Terminal:

```text
ERROR request failed
request_id=req_123
error="load deployment: connection reset"
```

## 63. Database Reset

Provide:

```bash
make db-reset
```

It may drop/recreate the local DB, run Goose migrations, and seed minimal dev data.

The implementation must enforce:

```text
environment == development
```

## 64. Development Seed

Keep it small and deterministic:

```text
workspace:
  Personal

app:
  TestBoard

environment:
  sandbox
```

## 65. CI

CI should call the same commands used locally.

Primary entry point:

```bash
make check
```

Expected checks:

```text
format
lint
Go tests
frontend tests
typecheck
migration validation
OpenAPI validation
govulncheck
race tests where practical
```

## 66. Pre-Commit

Keep pre-commit fast.

Possible checks:

```text
gofmt
frontend formatting
fast static checks
```

Expensive integration suites belong in `make check` and CI.

## 67. OpenAPI

Use OpenAPI from the beginning.

Requirements:

```text
stable error codes
request IDs
idempotency keys
transport schemas
```

Generated types remain at the transport boundary.

## 68. Idempotency


Idempotency is an application-service contract shared by REST and MCP.

Do not implement the authoritative behavior only in HTTP middleware.

Persist records such as:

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

The normalized request fingerprint must include the target resource and semantically relevant request fields.

Mutation and idempotency result are committed atomically.

Rules:

```text
same key + same request
→ same logical result

same key + different fingerprint
→ IDEMPOTENCY_CONFLICT

simultaneous duplicate requests
→ one mutation wins; both resolve to same logical result

successful async mutation replay
→ return original op_... / dep_...
```

After authorization, resolve a matching prior idempotency result **before** rejecting a replay because the environment is now busy.

Otherwise a request whose first response was lost could incorrectly receive `ENVIRONMENT_BUSY` on retry instead of its original operation.

Define and document a retention window. Expired idempotency keys may eventually be reused only according to the documented API contract.

Mutating MCP tools receive `idempotency_key` explicitly and use this same service-level mechanism.

## 69. Concurrency


Configure together:

```text
worker concurrency
database pool
provider rate limits
SQS consumer concurrency
```

### Two separate concurrency problems

Protect both:

```text
different operations competing for one environment
```

and:

```text
multiple workers executing the same operation
```

For environment mutation, enforce an authoritative PostgreSQL invariant allowing only one active mutating operation per environment.

For operation execution, use the fenced lease:

```text
lease_owner
lease_expires_at
lease_generation
```

Every lease acquisition increments `lease_generation`.

All worker checkpoint/completion writes compare the generation they acquired.

An expired/stale worker may continue executing code briefly, but it cannot commit progress after ownership has moved.

Provider-side requests already issued by a stale worker are handled through idempotent provider identities and/or reconciliation rather than relying on the database lease to cancel them.

## 70. Contexts and Deadlines

HTTP work uses request contexts.

Durable work uses worker lifecycle contexts plus per-step deadlines.

Provider calls should never run indefinitely.

## 71. Initial MVP Acceptance Test


Use TestBoard:

```text
React
Vite
Hono
Drizzle
D1
```

Initial features:

```text
create note
list notes
delete note
```

The first infrastructure path to prove is:

```text
authenticated request
      ↓
upload + finalize durable art_...
      ↓
POST deployment with Idempotency-Key
      ↓
dep_... + op_... + outbox
in one PostgreSQL transaction
      ↓
development queue / SQS
      ↓
worker obtains fenced lease
      ↓
validate/apply compatible D1 migrations
      ↓
real Cloudflare WfP deployment
      ↓
probe sandbox URL
      ↓
operation succeeds
      ↓
GET /v1/operations/op_...
```

Then ask the agent:

> Add a completed checkbox to each note, deploy it, and verify my existing notes are still there.

This exercises:

```text
UI change
schema change
Drizzle migration generation
artifact manifest/checksums
artifact upload/finalization
idempotent deployment request
outbox
worker ownership
D1 migration ledger
static asset upload
Worker deployment
D1 persistence
operation inspection
runtime verification
```

Then deliberately introduce a runtime error.

The agent should:

```text
inspect operation
search runtime logs
diagnose failure
fix code
upload new artifact
redeploy
verify
```

Finally, deliberately restart/kill the worker during deployment and prove:

```text
operation progress is recoverable
a stale worker cannot overwrite the new owner
D1 data remains intact
duplicate queue delivery is safe
the operation reaches the correct final state
```

## 72. Initial Implementation Checkpoints


### Checkpoint 1 — Real, recoverable sandbox

Build:

```text
TestBoard

authenticated local API
MCP stdio adapter

artifact upload/finalization
versioned artifact manifest

Go API
Go worker
PostgreSQL

operations
operation steps
fenced leases
retry budget / next_run_at

transactional outbox
PostgreSQL local dev queue
SQS adapter

WfP dispatcher
D1
VibeEasy migration ledger + checksum validation
static assets

Cloudflare runtime-log query spike
```

Done when:

```text
a ready artifact deploys to a stable sandbox URL

notes survive a migration and redeployment

duplicate delivery cannot execute the same operation concurrently

worker restart resumes from persisted progress

stale lease generations cannot checkpoint

the deployed app remains available when the local control plane stops

the operation can be inspected through the API/MCP

runtime failure information can be retrieved for diagnosis
```

Checkpoint-1 deployments are not yet zero-exposure: WfP user Worker updates become live immediately, so the post-deploy probe may detect a bad update after it has briefly been exposed.

### Checkpoint 2 — Agent operation loop

Build/refine:

```text
Agent Skill
MCP mutation idempotency
artifact upload through agent tools
operation inspection
logs.search
deployment/recovery guidance
```

Done when an agent can:

```text
change TestBoard
generate a compatible migration
build artifact
upload/finalize artifact
deploy
verify existing data
inspect a failure
search logs
repair
redeploy
```

without manual infrastructure intervention.

### Checkpoint 3 — Deployment confidence

Add:

```text
candidate deployment identity
pre-activation probing
routing activation
previous deployment retention
rollback
stronger migration compatibility handling
garbage collection of old deployments/artifacts
```

Done when a failed update does not destroy the currently working application and a known-good prior deployment can be reactivated safely.

## 73. Later Additions

After the first three checkpoints:

```text
Better Auth
captured email
customer background jobs
production environments
AWS-hosted control plane
Cognito
SES
Stripe Connect
domains
billing
usage
```

Do not introduce these simultaneously before the sandbox loop works.

## 74. Repository Documentation

Keep docs focused:

```text
README.md
AGENTS.md
CONTRIBUTING.md

docs/
├── architecture.md
├── backend.md
├── local-development.md
├── errors.md
├── operations.md
└── app-standard.md
```

## 75. AGENTS.md Error Rules

```text
- Domain/services must never return Echo HTTP errors.
- Expected failures use apperror.Error with a stable code.
- Unexpected failures use fmt.Errorf("context: %w", err).
- Never expose raw database/provider errors.
- Provider adapters normalize provider failures.
- HTTP errors are mapped only by the centralized HTTP error handler.
- MCP maps the same application errors into structured tool errors.
- Public errors include a request_id where applicable.
- Async operation failures belong on the operation.
- Retryability must be explicit.
- Never log credentials, tokens, secrets, or payment data.
```

## 76. AGENTS.md DX Rules

```text
- Do not introduce a new dev tool unless it solves a demonstrated problem.
- ./dev.sh is the default local launcher.
- Vite handles frontend HMR.
- Go processes are manually restartable from dev.sh.
- PostgreSQL runs in Docker.
- Normal local development must not require AWS or Cloudflare credentials.
- Cloud access must be explicitly enabled.
- Production provider identifiers must never be used by default locally.
- make check should approximate CI.
- Keep Make targets small and obvious.
- Prefer native Go/Node/Docker/OpenTofu commands over unnecessary wrappers.
```

## 77. Architectural Principles to Preserve


```text
REST API is authoritative.

MCP is the primary agent interface.

Local MCP uses stdio first.

Agent Skill defines correct usage.

CLI is optional.

Domain logic does not depend on HTTP.

Idempotency lives in application services
and is shared by HTTP and MCP.

Provider SDKs do not leak into domain code.

PostgreSQL owns durable control-plane state.

SQS delivers production backend work.

A PostgreSQL-backed queue delivers local
cross-process backend work.

Transactional outbox bridges committed
database state and delivery transports.

Operations own long-running workflow state.

Workers execute operations only while holding
a current fenced lease generation.

SQS visibility is not operation ownership.

Uncertain provider mutations are reconciled
before conflicting mutations proceed.

Artifacts are durable and ready before
a deployment operation is accepted.

Artifacts contain versioned manifests with
logical bindings, not provider resource IDs.

VibeEasy owns the production D1 migration
ledger and migration checksums.

Checkpoint-1 D1 migrations remain compatible
with the currently running application.

Code rollback does not imply database rollback.

Workflows are explicit Go code.

Customer apps remain available independently
of control-plane uptime.

Local development does not require AWS or
remote Cloudflare for ordinary backend work.

Real provider behavior is tested against
real development provider environments.

Testcontainers PostgreSQL is mandatory for
database/API integration tests.

Tests favor the largest deterministic critical
path rather than duplicating mocked tests per layer.

Do not add infrastructure dependencies
before they solve a concrete problem.
```

## 78. Target Developer Experience

```bash
git clone ...
cd platform

cp .env.example .env

make setup
./dev.sh
```

Expected terminal:

```text
VibeEasy dev

● PostgreSQL   ready
● API          :8080
● Worker       running
● Dashboard    :5173
● MCP          :8081

Cloudflare     local/off
AWS            local/off

[1 API] [2 Worker] [3 Web] [4 MCP] [5 DB]
[a All] [r Restart] [q Quit]
```

Then:

```bash
make test
make check
```

For real Cloudflare integration:

```bash
./dev.sh --cloudflare
```

For real AWS integration:

```bash
./dev.sh --aws
```

The guiding principle is:

> **The common path should be boring, fast, explicit, and safe.**

## Research Basis

The design above was checked against the current documentation for the tools and API style being adopted:

- Testcontainers for Go describes integration/end-to-end testing as a primary use case and provides a PostgreSQL module with readiness strategies and snapshot/restore support.
- Stripe's API uses stable resource IDs such as `cus_...`, `pi_...`, `evt_...`, and `file_...`, exposes a `Request-Id` response header, supports `Idempotency-Key` for mutating POST requests, and uses cursor pagination with resource IDs.
- Stripe's error objects separate broad error type, stable error code, message, and offending parameter.
- Stripe also uses explicit action endpoints such as `POST /v1/payment_intents/:id/confirm`.
- UUIDv7 is standardized by RFC 9562 and provides time-ordered UUID values suitable for database identifiers.

Primary references:

- https://golang.testcontainers.org/quickstart/
- https://golang.testcontainers.org/modules/postgres/
- https://docs.stripe.com/api/request_ids
- https://docs.stripe.com/api/idempotent_requests
- https://docs.stripe.com/api/pagination
- https://docs.stripe.com/api/errors
- https://docs.stripe.com/api/payment_intents/confirm
- https://www.rfc-editor.org/rfc/rfc9562.html

### Additional implementation references

- AWS SQS visibility and duplicate-delivery behavior: https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html
- AWS transactional-outbox guidance: https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html
- Cloudflare D1 migrations: https://developers.cloudflare.com/d1/reference/migrations/
- Cloudflare Workers for Platforms limits/deployment behavior: https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/reference/limits/
- Cloudflare WfP observability: https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/observability/
- Official MCP Go SDK: https://github.com/modelcontextprotocol/go-sdk
- Google UUID package / UUIDv7: https://pkg.go.dev/github.com/google/uuid#NewV7
- oapi-codegen: https://github.com/oapi-codegen/oapi-codegen
