# AI-Native App Platform — Architecture Specification v0.4

**Status:** Working architecture  
**Date:** 2026-09-16  
**Purpose:** Define the product architecture, backend design, runtime model, sandbox iteration model, security boundaries, deployment lifecycle, operational model, and the remaining architectural decisions that still need to be resolved.

---

# 1. Product Definition

The platform is an **AI-native application operations platform** for applications created using coding agents and vibe-coding tools.

It is not primarily:

- an IDE
- a visual app builder
- a generic cloud console
- a BaaS exposed directly to developers
- a replacement for coding agents

Users may create code using:

- Claude Code
- Codex
- Cursor
- ChatGPT
- Lovable
- Bolt
- GitHub
- future AI coding tools

The platform becomes the **permanent operational home** of the resulting application.

The desired interaction is:

> “Make this app real.”

The platform and the user's coding agent determine what is required to accomplish that:

- deployment
- database
- authentication
- storage
- email
- payments
- jobs
- domains
- secrets
- logging
- monitoring
- budgets
- backups
- sandboxing
- production readiness

The human should operate in terms of **outcomes**, not infrastructure.

Example user mental model:

```text
BookingThing

LIVE
bookingthing.com

People can:
✓ create accounts
✓ pay
✓ upload files
✓ receive emails

Everything is working ✓
```

Not:

```text
Workers
D1
R2
SES
SQS
Cognito
IAM
CloudFront
```

The LLM understands the machinery.

The human should rarely need to.

---

# 2. Primary Product Principles

## 2.1 The app is the primary resource

The core product abstraction is:

```text
App
```

not:

```text
Worker
D1 database
R2 bucket
SES identity
SQS queue
```

An app owns a resource graph:

```text
App
├── source
├── sandbox
├── production
├── deployments
├── database
├── auth
├── files
├── email
├── payments
├── jobs
├── domains
├── secrets
├── logs
├── usage
└── billing
```

---

## 2.2 The LLM is a first-class operator

The platform is designed so that an LLM can:

```text
inspect app
deploy sandbox
deploy production
rollback
enable email
enable payments
configure auth
inspect logs
inspect errors
inspect usage
explain cost
search domains
purchase domains
manage secrets
reset sandbox
inspect operations
```

The human provides intent and approves actions with meaningful risk or cost.

---

## 2.3 The agent must follow an application contract

Agents should not improvise architecture from scratch for every app.

The platform defines a versioned **App Standard** that covers:

- supported runtime
- dependencies
- database patterns
- auth conventions
- logging conventions
- sandbox behavior
- build behavior
- deployment rules
- security rules
- secret handling
- background jobs
- email
- payments
- migrations

This is a core part of the product.

---

## 2.4 Infrastructure providers are implementation details

Human-facing concepts:

```text
database
email
files
jobs
payments
domain
deployment
```

Provider-specific details remain internal:

```text
D1
R2
SES
SQS
Cloudflare
AWS
Stripe
```

Do not expose provider names in the normal UX unless useful for advanced diagnostics.

---

## 2.5 Optimize for shipping, security, reliability, and simplicity

Architecture decisions are prioritized in this order:

1. fast to build and iterate
2. secure by default
3. reliable under failure
4. simple to operate and maintain
5. scalable without a fundamental rewrite
6. educational value as a secondary benefit

Learning is useful, but it is not the primary reason to choose complexity.

---

# 3. Architecture Style

The system combines four main patterns.

## 3.1 Control plane / data plane

```text
YourCo Control Plane
AWS

Customer Data Plane
Cloudflare
```

AWS runs the platform itself.

Cloudflare runs generated customer applications.

---

## 3.2 Modular monolith

The Go backend starts as a **modular monolith**.

Do not begin with microservices.

Initial deployable processes:

```text
api
worker
```

Possible later process:

```text
reconciler
```

if it becomes operationally useful to separate it.

The codebase remains one repository and one domain model.

---

## 3.3 Vertical slices

Product behavior is organized by feature/domain, not horizontal technical layers.

Preferred structure:

```text
internal/
├── apps/
├── workspaces/
├── environments/
├── builds/
├── deployments/
├── operations/
├── domains/
├── email/
├── payments/
├── secrets/
├── usage/
├── billing/
├── audit/
└── providers/
```

A slice owns:

- its domain model
- its business rules
- its queries
- its state transitions
- its HTTP/API surface
- its events

Example:

```text
internal/deployments/
├── api.go
├── service.go
├── model.go
├── queries.go
├── workflow.go
└── events.go
```

Avoid globally split directories such as:

```text
controllers/
repositories/
services/
models/
```

when they make domain ownership harder to understand.

Do not enforce arbitrary file-count limits.

---

## 3.4 Durable asynchronous operations

Slow, external, risky, or retryable actions are represented as durable **operations**.

Examples:

```text
deployment.create
deployment.rollback
domain.purchase
domain.attach
email.configure
app.delete
database.restore
payment.refund
```

Operations are persisted and resumable.

---

## 3.5 Reconciliation

The system stores:

```text
desired state
actual state
```

and periodically reconciles provider state.

This handles:

- missed webhooks
- process crashes
- provider timeouts
- partial success
- provider-side drift
- duplicate delivery
- external state changing after initial provisioning

---

# 4. High-Level Architecture

```text
                         HUMAN / AI AGENT
                               │
                ┌──────────────┴──────────────┐
                │                             │
         React Dashboard                  MCP Client
                │                             │
                └──────────────┬──────────────┘
                               │
                            Cognito
                               │
                               ▼

                 ┌──────────────────────────┐
                 │     GO CONTROL PLANE     │
                 │       Echo + Bun         │
                 │                          │
                 │ Apps                     │
                 │ Workspaces               │
                 │ Environments             │
                 │ Builds                   │
                 │ Deployments              │
                 │ Operations               │
                 │ Domains                  │
                 │ Email                    │
                 │ Payments                 │
                 │ Secrets                  │
                 │ Billing                  │
                 │ Audit                    │
                 │ MCP                      │
                 └────────────┬─────────────┘
                              │
             ┌────────────────┼─────────────────┐
             │                │                 │
             ▼                ▼                 ▼
        PostgreSQL           SQS             Providers
          RDS                                AWS
                                             Cloudflare
                                             Stripe
                                             GitHub
                              │
                              ▼

               ┌─────────────────────────────┐
               │     CLOUDFLARE DATA PLANE   │
               │                             │
               │ Dispatch Worker             │
               │ Outbound Worker             │
               │ Workers for Platforms       │
               └──────────────┬──────────────┘
                              │
             ┌────────────────┼────────────────┐
             ▼                ▼                ▼
           App A            App B            App C
           Worker           Worker           Worker
             │                │                │
         D1 + R2          D1 + R2          D1 + R2
       Better Auth      Better Auth      Better Auth
```

---

# 5. Technology Stack

## 5.1 Control plane

```text
Language             Go
HTTP                  Echo v5
Persistence           Bun
Postgres driver       Bun pgdriver
Database              PostgreSQL
Authentication        Amazon Cognito
Async                 Amazon SQS
Email                 Amazon SES
Artifacts             Amazon S3
Containers            ECS Fargate
Registry              Amazon ECR
Secrets               AWS Secrets Manager + KMS
Logging               slog JSON → CloudWatch Logs
Metrics/alarms        CloudWatch
IaC                   OpenTofu
```

No default use of:

```text
sqlc
Squirrel
GORM
Kafka
Temporal
Kubernetes
```

unless a concrete requirement appears.

---

## 5.2 Frontend

```text
React
TypeScript
Vite
React Router
TanStack Query
Zustand only where genuinely useful
Tailwind
shadcn/ui
```

No Next.js.

Frontend hosting:

```text
Vite build
→ S3
→ CloudFront
```

---

## 5.3 Customer runtime

Strict v1 customer stack:

```text
TypeScript
React
Vite
Hono
Zod
Drizzle
Better Auth
YourCo SDK
```

Runtime:

```text
Cloudflare Workers for Platforms
```

Database:

```text
D1
```

Files:

```text
R2
```

Background work:

```text
Cloudflare Queues
```

Custom app infrastructure should not be arbitrary in v1.

---

# 6. Monorepo

One repository.

```text
platform/
│
├── apps/
│   ├── api/
│   ├── worker/
│   └── dashboard/
│
├── internal/
│   ├── apps/
│   ├── workspaces/
│   ├── environments/
│   ├── builds/
│   ├── deployments/
│   ├── operations/
│   ├── domains/
│   ├── email/
│   ├── payments/
│   ├── secrets/
│   ├── usage/
│   ├── billing/
│   ├── audit/
│   └── providers/
│       ├── aws/
│       ├── cloudflare/
│       ├── github/
│       └── stripe/
│
├── platform/
│   ├── database/
│   ├── queue/
│   ├── logging/
│   ├── config/
│   ├── http/
│   ├── crypto/
│   ├── id/
│   └── clock/
│
├── packages/
│   ├── app-sdk/
│   ├── runtime/
│   ├── app-standard/
│   └── ui/
│
├── agent/
│   └── skill/
│
├── api/
│   └── openapi.yaml
│
├── migrations/
│
├── infra/
│   └── opentofu/
│
└── docs/
```

The `platform/` package is intentionally small.

Product behavior belongs in vertical slices.

---

# 7. Shared Account / Workspace Model

The system is designed around shared accounts from day one without making the UX unnecessarily complex.

Core model:

```text
User
  ↓
Workspace
  ↓
Apps
```

Every user automatically receives a personal workspace.

To a solo user, the UI simply says:

```text
My Apps
```

not:

```text
Organization: Personal Workspace
```

Schema:

```text
users

workspaces

workspace_members
    workspace_id
    user_id
    role

apps
    workspace_id
```

Initial roles:

```text
owner
member
```

Later:

```text
admin
developer
billing
viewer
```

This avoids an ownership-model rewrite later.

---

# 8. Authentication and Authorization

## 8.1 Platform authentication

Use Amazon Cognito for YourCo users.

Cognito answers:

```text
Who is this?
```

The Go backend answers:

```text
What can this identity do?
```

JWT validation checks:

```text
signature
issuer
expiry
audience/client
token type
scope
```

---

## 8.2 Authorization

Authorization is stored in the control-plane domain.

Examples:

```text
workspace membership
app ownership
deployment permissions
billing permissions
domain purchase approval
agent permissions
```

Do not attempt to encode the entire authorization model inside Cognito groups.

---

# 9. HTTP API

The REST API is the authoritative programmatic surface.

Example:

```text
/v1/apps
/v1/builds
/v1/deployments
/v1/domains
/v1/email
/v1/payments
/v1/operations
/v1/logs
```

The dashboard, MCP server, future CLI, and internal automation all reuse the same application services.

Mutating requests that may produce side effects accept:

```http
Idempotency-Key: ...
```

Examples:

```text
deploy
send email
purchase domain
create checkout
delete app
restore database
```

---

# 10. OpenAPI

Maintain a real OpenAPI contract:

```text
api/openapi.yaml
```

Uses:

- public API documentation
- SDK generation
- MCP tool design
- agent documentation
- validation
- contract testing

The API specification is part of the product and should not be treated as generated documentation after the fact.

---

# 11. Error Model

Errors should be useful to humans and deterministic for agents.

Example:

```json
{
  "code": "DOMAIN_NOT_VERIFIED",
  "message": "The production domain is not ready.",
  "details": {
    "domain": "bookingthing.com"
  },
  "next_actions": [
    "domain.get_status"
  ]
}
```

Internal errors should carry:

```text
code
cause
retryable
provider
request_id
operation_id
```

Provider-specific errors are normalized into stable platform error codes.

---

# 12. MCP

MCP is a core product interface.

Good tools:

```text
apps.inspect
apps.health

sandbox.deploy
sandbox.reset

deployments.create
deployments.rollback

logs.search

email.enable
email.status

payments.enable

domain.search
domain.purchase

operations.get
operations.cancel

cost.explain
```

Bad tools:

```text
aws.create_sqs
cloudflare.create_d1
ses.create_identity
```

The agent should reason in product concepts, not cloud APIs.

---

# 13. Agent Skill

Ship an official Agent Skill.

```text
agent/skill/
├── SKILL.md
└── rules/
    ├── app-standard.md
    ├── dependencies.md
    ├── security.md
    ├── database.md
    ├── auth.md
    ├── sandbox.md
    ├── deployment.md
    ├── logging.md
    ├── email.md
    ├── payments.md
    └── jobs.md
```

The Skill tells the coding agent how to build applications that deploy cleanly on the platform.

---

# 14. App Standard

Apps conform to a versioned manifest.

Example:

```yaml
version: 1

runtime:
  language: typescript

capabilities:
  database: true
  auth: true
  files: true
  email: true
  jobs: true
  payments: false

production:
  healthcheck: /health

security:
  egress:
    - api.openai.com
```

The human normally does not edit this directly.

---

# 15. Dependency Policy

Agent rule:

```text
1. use platform capability if available
2. use standard platform/browser API
3. use blessed dependency
4. only then add another package
```

Initial supported dependencies include:

```text
react
vite
hono
zod
drizzle
better-auth
```

Builds should block:

```text
known malicious packages
unsupported native modules
known severe vulnerabilities
packages incompatible with Workers
```

Do not attempt to allowlist all of npm.

---

# 16. Customer Runtime Isolation

Every app environment receives independent resources.

Example:

```text
App A production
├── Worker
├── D1
├── R2
└── runtime secrets

App B production
├── Worker
├── D1
├── R2
└── runtime secrets
```

D1 is the **normal default database for supported customer apps**.

Its documented limits belong in internal capacity planning and monitoring, not in the normal user journey. Do not build a database-selection engine for v1.

Future graduation to Postgres/Neon/customer-owned infrastructure is a later platform operation triggered by an actual requirement. Preserve exportable data, versioned migrations, and identifiable integration boundaries so migration remains practical without introducing a generic database abstraction now.

Generated customer code never receives:

```text
AWS credentials
Cloudflare account credentials
Stripe platform secret
SES credentials
control-plane DB credentials
```

It only sees its own bindings and narrowly scoped platform capabilities.

---

# 17. Environment Model

Initial environments:

```text
sandbox
production
```

Do not add staging, branch previews, or arbitrary environment trees in v1 unless they become necessary.

Each environment has separate:

```text
Worker
D1
R2
secrets
configuration
deployments
```

---

# 18. Fast Iteration Is a Core Product Requirement

The production pipeline must **not** be the primary development feedback loop.

The product needs three paths:

```text
1. local hot preview
2. remote sandbox
3. production deployment
```

The user should be able to iterate on UI and bugs quickly enough that infrastructure disappears from the experience.

---

# 19. Local Hot Preview

For coding agents operating on a local repository:

```text
agent edits file
      ↓
Vite HMR
      ↓
workerd
      ↓
browser updates
```

Use the Cloudflare Vite development tooling so the local environment can simulate Workers and bindings.

Goals:

```text
near-instant feedback
no Git commit
no CI
no remote build
almost zero YourCo cost
```

This is the preferred loop for:

```text
change spacing
move button
fix modal
fix responsive layout
change color
debug UI state
```

---

# 20. Remote Sandbox

Every app gets a stable remote sandbox:

```text
https://random-name.sandbox.yourco.app
```

Sandbox resources are provisioned **once**, not on every code push.

Persistent sandbox resources:

```text
Worker identity
D1
R2
sandbox configuration
sandbox secrets
stable URL
```

A normal sandbox update should be:

```text
agent
 ↓
local build
 ↓
sandbox.push
 ↓
replace Worker bundle/assets
 ↓
apply sandbox migrations if needed
 ↓
smoke test
 ↓
done
```

Do not require:

```text
GitHub push
CodeBuild
full CI
full test suite
resource reprovisioning
```

for normal sandbox iteration.

---

# 21. Sandbox Deployment API

Expose a direct sandbox path:

```text
sandbox.push
```

Conceptually:

```http
POST /v1/apps/{app}/sandbox/deploy
```

Payload/artifact includes:

```text
Worker bundle
static asset manifest
migration manifest
build hash
metadata
```

Uncommitted code is allowed for sandbox deployments.

---

# 21A. Sandbox Push Security Boundary

Fast sandbox deployment is less strict than production CI, but it is **not trusted**.

The uploaded sandbox bundle may contain:

```text
code
assets
migration manifest
safe app metadata
```

It may not choose authoritative infrastructure bindings.

The server determines:

```text
app identity
workspace
environment
D1 binding
R2 binding
capability identity
secret bindings
resource ownership
```

A malicious or incorrect agent manifest must never be able to request another customer's resources.

Sandbox direct-push authentication is scoped to:

```text
one workspace
one app
sandbox environment only
```

and all pushes are audited.

# 22. Sandbox Database Behavior

Sandbox schema changes are optimized for iteration.

Normal flow:

```text
agent changes Drizzle schema
      ↓
migration generated
      ↓
migration applied automatically
      ↓
Worker updated
```

No human approval is required.

Sandbox may provide:

```text
sandbox.reset_database
sandbox.seed
```

Sandbox data is disposable.

Production migration rules remain much stricter.

---

# 23. Sandbox Authentication

Do not remove application auth in sandbox.

Instead provide a deterministic development identity.

Example:

```text
demo@preview.local
```

The sandbox may support safe auto-login so the human can immediately test authenticated application flows.

The auto-login mechanism must be structurally impossible to enable in production.

---

# 24. Sandbox Capability Behavior

Sandbox external capabilities are safe by default.

```text
email       captured, not publicly delivered
payments    Stripe test mode or simulation
AI          small hard quota
files       disposable/test storage
jobs        real but tightly limited
domain      sandbox subdomain
```

No production credentials are automatically copied into sandbox.

---

# 25. Sandbox Cost Model

Target:

```text
near-zero marginal cost per idle sandbox
```

Not necessarily literal absolute zero.

The design relies on:

```text
idle Workers
idle D1
small R2 usage
shared platform infrastructure
```

Avoid:

```text
one container per idle sandbox
one Postgres instance per app
one always-on process per app
```

Sandboxes may be represented as:

```text
ACTIVE
IDLE
ARCHIVED
```

but “sleeping” is primarily a product/accounting state, not necessarily a running-compute shutdown.

---

# 26. Production Deployment

Production is optimized for correctness rather than iteration speed.

Flow:

```text
Git commit
    ↓
clean source checkout
    ↓
build
    ↓
typecheck
    ↓
tests
    ↓
dependency/security checks
    ↓
artifact creation
    ↓
migration validation
    ↓
production deployment
```

Production requires immutable artifacts.

---

# 27. Builds, Artifacts, and Deployments Are Separate

Do not collapse these concepts.

```text
Source Revision
      ↓
Build
      ↓
Artifact
      ↓
Deployment
```

## Build

Represents compilation/validation work.

Fields include:

```text
id
source_type
source_revision
status
started_at
completed_at
logs
```

Sandbox local pushes may use:

```text
source_type = agent_local
```

---

## Artifact

Immutable output of a build.

```text
id
content_hash
storage_location
manifest
created_at
```

Prefer content-addressed identity:

```text
sha256:...
```

Benefits:

```text
immutability
deduplication
reproducibility
cacheability
```

---

## Deployment

A deployment represents an artifact assigned to an environment.

```text
id
app_id
environment_id
artifact_id
status
previous_deployment_id
created_at
```

A deployment is not the same thing as the operation that activates it.

---

# 28. Atomic Activation and Rollback

The desired product behavior is:

```text
current deployment
      ↓
create candidate deployment
      ↓
authenticated health probe
      ↓
candidate healthy
      ↓
single routing switch
      ↓
new deployment active
```

Workers for Platforms user-Worker updates currently replace the deployed Worker for all traffic, so this behavior cannot be implemented by simply overwriting one Worker and probing it afterward.

The likely implementation is **one Worker identity per retained deployment**, with a stable dispatcher selecting the active deployment:

```text
app_123 / production

dispatcher
   ├── dep_100   previous
   ├── dep_101   active
   └── dep_102   candidate
```

Flow:

```text
deploy dep_102
↓
probe dep_102 directly
↓
healthy
↓
atomically update dispatcher routing metadata
↓
dep_102 becomes active
```

Rollback becomes a routing change rather than a rebuild.

Deployment Workers may be garbage-collected only when they are:

```text
not active
not the rollback target
not referenced by pending jobs
outside the retention window
```

The exact Cloudflare implementation remains a required design spike before production rollout.

---

# 29. Durable Operation Engine

Operations are the central primitive for asynchronous control-plane work.

Examples:

```text
deployment.create
deployment.rollback
domain.purchase
domain.attach
email.configure
database.restore
app.delete
```

Operations are persisted in PostgreSQL.

---

# 30. Operation Status vs Phase

Do not encode every failure as a separate status.

Use:

```text
status:
pending
running
waiting
succeeded
failed
cancelled
```

and separately:

```text
phase:
validate
build
migrate
deploy
health_check
activate
...
```

Example:

```json
{
  "status": "failed",
  "phase": "health_check",
  "error_code": "HEALTH_CHECK_TIMEOUT"
}
```

This avoids unmanageable enums such as:

```text
BUILD_FAILED
MIGRATION_FAILED
HEALTHCHECK_FAILED
UPLOAD_FAILED
...
```

---

# 31. Operation Steps

Persist individual steps.

Example tables:

```text
operations
operation_steps
```

Possible `operations` fields:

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
```

Possible `operation_steps` fields:

```text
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

Example deployment:

```text
validate         succeeded
build            succeeded
migrate          succeeded
upload           succeeded
health_check     running
activate         pending
```

A worker crash does not erase workflow progress.

---

# 32. Explicit Go Workflows

Do not create a generic YAML workflow language or a homegrown Temporal clone.

Workflow definitions should be explicit Go code.

Conceptually:

```go
var ProductionDeployment = Workflow{
    ValidateArtifact,
    CheckMigrations,
    CreateRestorePoint,
    ApplyMigrations,
    UploadWorker,
    HealthCheck,
    Activate,
}
```

The workflow engine only needs to understand:

```text
step order
persistence
retry
wait
resume
timeout
cancellation
workflow version
```

Persist a workflow definition/version on each durable operation.

A waiting operation may resume hours or days after the platform has been redeployed. New workflow code must therefore either:

```text
remain backwards-compatible with in-flight operations
```

or:

```text
dispatch the operation to its persisted workflow version
```

Do not let a code deployment silently reinterpret an already-running durable workflow.

Keep the engine small.

---

# 33. Idempotent Steps

Every external step must tolerate being run more than once.

Critical failure case:

```text
provider operation succeeds
worker crashes before local success is recorded
```

The next worker may repeat the call.

Provider behavior should therefore resemble:

```text
ensure resource X exists in desired form
```

not blindly:

```text
create a new resource every time
```

Examples:

```text
ensure Worker deployment
ensure D1 database
ensure R2 bucket
ensure domain
ensure SES identity
```

Use stable external identities and idempotency keys wherever providers support them.

---

# 34. Waiting State

Some workflows must release workers while waiting for external conditions.

Examples:

```text
DNS propagation
domain verification
Stripe onboarding
email-domain verification
human approval
```

Represent this as:

```text
status = waiting
waiting_reason = provider
```

or:

```text
status = waiting
waiting_reason = human_approval
```

A webhook or reconciler later resumes the operation.

Do not hold a worker process open for minutes waiting on DNS.

---

# 35. Cancellation

Cancellation is not always immediate.

Represent:

```text
cancellation_requested = true
```

A step can declare whether cancellation is safe.

Examples:

```text
build            cancellable
waiting DNS      cancellable
DB migration     maybe not safely cancellable
activation       perhaps too late
```

The engine transitions to `cancelled` only when cancellation is safely completed.

---

# 36. Step Timeouts and Heartbeats

Running steps track:

```text
started_at
heartbeat_at
timeout
```

If a worker dies and the heartbeat becomes stale:

```text
reconciler
→ inspect operation
→ inspect provider state
→ retry / resume / fail
```

Operations should never remain stuck in `running` forever.

---

# 37. Operation Leases

Persist worker ownership:

```text
leased_by
lease_until
```

Flow:

```text
worker claims operation
      ↓
lease established
      ↓
worker heartbeats
      ↓
work executes
```

If the worker dies:

```text
lease expires
```

and another worker can continue.

SQS visibility timeout is useful but should not be the sole source of workflow ownership semantics.

---

# 38. Concurrency Control

Important invariant:

> Two workers must not independently mutate the same production environment at the same time.

Examples:

```text
deployment A
deployment B
```

must not both activate concurrently.

Possible mechanisms:

```text
row lock
optimistic version column
PostgreSQL advisory lock
active_operation_id
```

Exact mechanism can be chosen during implementation.

The invariant is part of the architecture.

Sandbox may allow more aggressive superseding behavior.

---

# 39. Optimistic Versioning

Important mutable records may have:

```text
version BIGINT
```

Updates can use:

```text
WHERE id = ?
AND version = ?
```

This detects concurrent modification between:

```text
user
agent
worker
webhook
reconciler
```

---

# 40. Compensation

Do not assume all operations are reversible.

Classify important workflow steps:

```text
reversible
irreversible
externally_reconciled
```

Examples:

```text
routing change      reversible
Worker upload       reversible
DROP COLUMN         potentially irreversible
domain purchase     effectively irreversible financially
```

Avoid magical generic `undo()` logic.

Workflow design should reduce irreversible changes and require approval where appropriate.

---

# 41. Reconciliation

The operation engine handles known workflows.

Reconciliation handles divergence between provider reality and local state.

Example:

```text
Postgres:
deployment = provisioning

Cloudflare:
deployment already active
```

Reconciler updates the local model.

Resource records may contain:

```text
desired_state
actual_state
provider_id
provider_metadata
last_reconciled_at
```

---

# 42. Webhook Inbox Pattern

Webhooks are inputs, not authoritative truth.

Webhook handler flow:

```text
receive
 ↓
verify provider signature
 ↓
deduplicate
 ↓
persist inbox event
 ↓
enqueue processing
 ↓
return 2xx quickly
```

Example table:

```text
provider_events

provider
external_event_id UNIQUE
received_at
processed_at
payload
```

Duplicate provider delivery becomes harmless.

---

# 43. Transactional Outbox

Internal state changes that require queue publication use an outbox.

Do not:

```text
commit DB
then send SQS
```

without coordination.

Instead:

```text
BEGIN

INSERT business state
INSERT operation
INSERT outbox

COMMIT
```

Publisher later drains:

```text
outbox
→ SQS
```

Consumers remain idempotent.

---

# 44. Resource Model

The platform behaves like a small control plane.

Conceptual model:

```text
App
  │
  ├── Environment
  │     ├── Runtime
  │     ├── Database
  │     ├── Storage
  │     ├── Auth
  │     ├── Domain
  │     └── Capabilities
  │
  └── Deployments
```

Generic resource lifecycle tracking may use:

```text
resources

id
app_id
environment_id
kind
provider
desired_state
actual_state
external_id
configuration
metadata
last_reconciled_at
```

Do not turn all product data into generic JSON resources.

Significant product concepts still get typed tables:

```text
deployments
builds
domains
operations
```

---

# 45. Capability Model

Capabilities should be explicit rather than random booleans.

Example:

```text
app_capabilities

app_id
environment_id
capability
status
configuration
```

Possible capabilities:

```text
email
payments
jobs
ai
storage
auth
```

Possible states:

```text
disabled
provisioning
ready
error
```

This lets the platform and agent answer:

> What can this app currently do?

---

# 46. Configuration Model

Separate:

```text
source configuration
environment configuration
secrets
```

Example:

```text
yourco.yaml
```

contains safe source-controlled configuration.

Environment-specific values live in the platform.

Secrets never belong in Git.

Potential inheritance:

```text
app defaults
  ↓
environment overrides
```

Keep inheritance rules simple and explicit.

---

# 47. Customer Secrets

Customer apps may need:

```text
OPENAI_API_KEY
SHOPIFY_TOKEN
CUSTOM_VENDOR_SECRET
```

Rules:

```text
never committed to Git
never exposed to browser code
never returned after creation through normal API reads
never logged
```

Platform secrets:

```text
AWS Secrets Manager
```

Customer app secrets:

```text
encrypted ciphertext in PostgreSQL
+
KMS envelope encryption
```

At deployment time, secrets are turned into appropriate Cloudflare secret bindings.

---

# 48. Browser / Server SDK Separation

Provide distinct entry points:

```text
@yourco/client
@yourco/server
```

Client-safe capabilities:

```text
analytics
auth client
public configuration
safe upload initiation
```

Server-only:

```text
email
jobs
payments
privileged data operations
secret-backed integrations
```

The build should fail if server-only packages enter the browser bundle.

---

# 49. Background Jobs for Customer Apps

Generated apps use:

```text
YourCo SDK
→ shared job infrastructure
```

Do not expose arbitrary per-app queue provisioning.

Conceptual flow:

```text
customer Worker
      ↓
@yourco/jobs
      ↓
platform job gateway
      ↓
shared Cloudflare Queue
      ↓
trusted consumer
      ↓
dispatch app job handler
```

Job metadata:

```text
job_id
app_id
environment_id
deployment_id
job_name
payload
attempt
```

Including `deployment_id` allows a queued job to execute against the code version that created it.

Old deployment artifacts must therefore be retained while pending jobs reference them.

---

# 49A. Scheduled Jobs and Reminders

Cloudflare Queues are appropriate for asynchronous work but are not a complete scheduler for future work.

The public app API should expose scheduling as a platform capability:

```ts
app.jobs.schedule(...)
```

Initial control-plane implementation:

```text
customer app
   ↓
YourCo scheduling capability
   ↓
scheduled_jobs in PostgreSQL
   ↓
scheduler worker claims due jobs
   ↓
Cloudflare Queue
   ↓
customer Worker job handler
```

Suggested `scheduled_jobs` fields:

```text
id
app_id
environment_id
deployment_id
job_name
payload
run_at
status
attempts
created_at
```

This supports:

```text
send reminder tomorrow
run every morning
renew monthly
follow up in 3 days
```

without exposing queue-delay limitations to generated apps.

The internal scheduler implementation can be replaced later without changing the SDK contract.

# 50. Customer Email

Generated apps call:

```text
app.email.send(...)
```

They do not call SES directly.

Flow:

```text
customer Worker
      ↓
YourCo capability API
      ↓
operation
      ↓
SQS
      ↓
email worker
      ↓
SES
```

Sandbox email is captured.

Production uses SES.

Email delivery events are normalized into product events.

SES does not provide a Stripe-style client idempotency token for `SendEmail`. Therefore the platform must represent an **uncertain outcome** when SES may have accepted a message but the response was lost.

Suggested internal states:

```text
queued
sending
accepted
delivered
failed
unknown
```

Do not blindly retry an ambiguous send and claim exactly-once delivery.

Use internal message IDs and SES event metadata/tags to resolve ambiguous outcomes where possible.

---

# 51. Payments

YourCo uses Stripe for its own subscription and usage billing.

Generated applications use Stripe Connect.

Generated app code calls the YourCo payment capability rather than receiving platform-level Stripe secrets.

Sandbox:

```text
Stripe test mode
```

Production:

```text
human onboarding
human approval
live capability
```

---

# 52. Domains

Default production domain:

```text
my-app.yourco.app
```

Sandbox:

```text
my-app.sandbox.yourco.app
```

Custom domains use Cloudflare.

Domain purchase flow:

```text
search
 ↓
show exact price
 ↓
human approval
 ↓
purchase
 ↓
DNS
 ↓
TLS
 ↓
attach
 ↓
live
```

Cloudflare Registrar is behind a provider abstraction because the API may evolve or another reseller provider may later be better.

Before offering in-app registration broadly, the product must define:

```text
customer ownership
renewal responsibility
transfer/exit path
provider fallback
what happens if YourCo disappears
```

Cloudflare's Registrar API is still evolving and must not become an irreversible product dependency.

Domain purchases always require explicit approval.

---

# 53. Production Database Migration Safety

Sandbox migrations are permissive.

Production migrations are not.

Production flow:

```text
detect migration set
      ↓
classify safety
      ↓
record D1 recovery bookmark
      ↓
apply compatible migration
      ↓
deploy candidate
      ↓
health check
      ↓
activate
```

A **code rollback does not imply a database rollback**.

D1 Time Travel restores overwrite the database in place and may discard legitimate writes that happened after the restore point. Automatic restoration after a failed code deployment is therefore unsafe.

Production migrations must remain compatible with:

```text
currently active deployment
candidate deployment
supported rollback deployment
outstanding background jobs
```

Potentially destructive operations:

```text
DROP TABLE
DROP COLUMN
destructive type changes
```

should require stronger validation and possibly explicit approval.

Agents should prefer:

```text
expand
migrate data
contract later
```

Database restoration is a separate recovery operation with its own human-facing consequences and approval rules.

---

# 54. Backend Database

Start with:

```text
RDS PostgreSQL
```

Do not choose Aurora by default purely because it sounds more scalable.

Aurora remains an option if its real cost/availability profile later justifies it.

Core tables likely include:

```text
users
workspaces
workspace_members

apps
environments

builds
artifacts
deployments

resources
app_capabilities

operations
operation_steps
operation_attempts

domains

app_secrets

provider_resources
provider_events

usage_daily

subscriptions

audit_events

outbox
```

---

# 55. Bun Persistence

Use Bun for normal persistence.

Benefits:

```text
faster development
typed Go models
query builder ergonomics
transactions
relations where useful
escape hatch to SQL
```

Important database guarantees belong in PostgreSQL:

```text
UNIQUE
FOREIGN KEY
CHECK
NOT NULL
transaction boundaries
locking
```

Do not move all correctness into application code.

---

# 56. Backend Logging

Backend logging is part of MVP.

Use:

```text
log/slog
JSON output
stdout/stderr
ECS awslogs
CloudWatch Logs
```

Every relevant log should include contextual fields when available:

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

---

# 57. Logging Rules

Never log:

```text
Authorization headers
cookies
passwords
Cognito JWTs
Stripe secrets
Cloudflare tokens
customer secrets
payment-card data
```

Do not log full HTTP request/response bodies by default.

Use structured redaction before logging.

---

# 58. Request IDs

Every inbound request receives or accepts:

```text
X-Request-ID
```

The ID propagates through:

```text
HTTP
database operation
SQS message
operation
provider request
worker log
```

This provides a useful debugging chain even before distributed tracing is introduced.

---

# 59. Audit Log

Audit history is separate from system logs.

Persist important actions:

```text
member invited
production deployed
domain purchased
secret created
billing changed
database restored
app deleted
agent action approved
```

Audit record:

```text
actor
actor_type
workspace
action
resource
timestamp
request_id
metadata
```

Normal application paths should not mutate past audit events.

---

# 60. Metrics

MVP does not require OpenTelemetry or Grafana.

Start with:

```text
CloudWatch AWS metrics
CloudWatch alarms
small set of custom app metrics
```

Monitor:

```text
API 5xx rate
API latency
ECS task restarts
CPU/memory
RDS connections
RDS CPU/storage
SQS depth
SQS oldest-message age
DLQ depth
build failures
deployment failures
provider failures
```

Later:

```text
OpenTelemetry
Grafana
distributed traces
```

can be layered on.

---

# 61. Customer Application Logs

Customer log access is an **early product requirement**, because the agent must be able to diagnose broken sandbox and production apps.

The preferred MVP path is Cloudflare-native observability if it can satisfy:

```text
strict tenant-scoped retrieval
fast enough queries for debugging
sufficient retention
acceptable cost
programmatic access from the Go control plane
```

Target UX:

```text
dashboard / MCP
   ↓
Go API
   ↓
tenant-filtered Cloudflare logs
```

Before committing to this implementation, build a small proof:

```text
two user Workers
generate distinct logs
query only app A
verify isolation
measure retrieval latency
verify retention/cost
```

If Cloudflare's direct query path is insufficient, use:

```text
Tail Worker / Logpush
→ cheap retained store
```

as the MVP log-ingestion path.

ClickHouse remains a later optimization/feature, not an MVP dependency.

---

# 62. Future ClickHouse Path

Introduce ClickHouse when there is a concrete reason such as:

```text
longer retention
high query volume
cross-provider logs
analytics
cost attribution
large customer traffic
```

Potential path:

```text
Cloudflare logs
    ↓
Logpush / Tail Worker
    ↓
R2
    ↓
ClickHouse
```

---

# 63. Structured Customer Logging

Generated apps should emit event-oriented structured logs.

Good:

```text
payment.failed
invoice.created
booking.cancelled
```

Bad:

```text
something weird happened
```

Runtime logging automatically enriches:

```text
app_id
environment
deployment_id
request_id
timestamp
```

This makes logs easier for both humans and agents to diagnose.

---

# 64. Health and Readiness

Go API endpoints:

```text
/healthz
/readyz
```

`/healthz`:

```text
process exists and is responsive
```

`/readyz`:

```text
database available
critical initialization complete
safe to receive traffic
```

Readiness should not fail just because Stripe or Cloudflare has a temporary outage.

---

# 65. Graceful Shutdown

On ECS termination:

```text
mark unready
stop new HTTP traffic
finish in-flight HTTP requests
stop claiming new SQS messages
finish/release active jobs
close DB pool
flush logs
exit
```

Reliability must come from idempotency and persisted state, not the assumption that processes never die.

---

# 66. Retry Policy

Retry only retryable failures:

```text
timeouts
429
temporary network errors
selected 5xx
```

Do not retry:

```text
invalid request
permission denied
payment declined
schema validation failure
```

Use:

```text
exponential backoff
+
jitter
```

Every queue has:

```text
max attempts
DLQ
alarm on DLQ depth
```

---

# 67. Provider Rate Limiting

Provider adapters should support throttling.

Examples:

```text
Cloudflare limiter
Stripe limiter
GitHub limiter
SES limiter
```

Start in-process.

Provider adapters should also batch or pace control-plane operations where the provider supports it so deploy bursts do not become cascading API-limit failures.

Do not add Redis purely for distributed rate limiting until multiple workers make it necessary.

---

# 68. Agent Approval Model

Risk classes:

## Automatic

```text
inspect app
read logs
read usage
deploy sandbox
reset sandbox
```

## Reversible production actions

Potentially configurable:

```text
production deployment
restart
rollback
```

## Explicit approval

Always:

```text
buy domain
refund payment
increase spending limit
delete production data
delete app
transfer domain
```

Approval is represented by a server-issued short-lived capability tied to the exact action.

The agent cannot approve itself.

---

# 69. Spending and Abuse Protection

Limits exist at multiple layers.

## Account

```text
monthly platform budget
```

## App

```text
requests
CPU
email
AI
jobs
storage
```

## User/IP

```text
login attempts
anonymous traffic
expensive actions
```

For capabilities YourCo directly mediates, enforce **admission control before cost is incurred**.

Examples:

```text
AI
email
paid external operations
large uploads
```

Infrastructure usage such as Worker CPU, requests, D1, and R2 may be reported asynchronously by providers. Therefore the product should not promise impossible cent-perfect hard caps unless the platform can enforce them directly.

Preferred product policy:

```text
controlled paid capabilities stop at the configured limit

small provider-reporting overshoot is bounded
and may be absorbed by YourCo
```

An expensive capability may pause while the rest of the app remains online.

---

# 70. Usage Metering

Do not create one PostgreSQL row per customer HTTP request.

Use provider-native high-volume analytics.

Aggregate usage periodically into:

```text
usage_daily
```

Examples:

```text
requests
CPU
D1 usage
storage
email
jobs
AI
```

Provider billing data should be used for reconciliation.

---

# 71. Platform Billing

Account model:

```text
one subscription
many apps
```

Target pricing:

```text
base subscription
+
included usage
+
overage
```

Do not charge a significant fixed monthly amount per idle app.

Portfolio economics are central to the product.

---

# 72. Infrastructure as Code

All AWS foundation infrastructure uses OpenTofu.

Example:

```text
infra/opentofu/
├── environments/
│   ├── dev/
│   └── prod/
│
└── modules/
    ├── network/
    ├── ecs/
    ├── rds/
    ├── sqs/
    ├── s3/
    ├── ecr/
    ├── ses/
    ├── cognito/
    ├── kms/
    ├── cloudwatch/
    └── iam/
```

OpenTofu owns **YourCo infrastructure**.

It does not produce one IaC stack per customer app.

Customer resources are provisioned through provider APIs by the Go control plane.

---

# 73. Backend Deployment Topology

AWS:

```text
Internet
   ↓
CloudFront / WAF
   ↓
ALB
   ↓
ECS Fargate
   ├── api
   └── worker

RDS PostgreSQL
SQS
S3
ECR
SES
Cognito
KMS
Secrets Manager
CloudWatch
```

Single AWS region initially.

No multi-region active-active in v1.

---

# 74. CI/CD for YourCo

Platform CI:

```text
Go fmt/lint
Go tests

frontend lint/tests
frontend build

OpenTofu fmt/validate

security scanning

container build
```

Deployment:

```text
build image
→ ECR
→ ECS rolling deploy
```

Database migrations are a controlled deployment step and should not be triggered independently by every API instance on startup.

---

# 75. GitHub Integration

GitHub is the first source provider.

Use a GitHub App rather than personal access tokens.

Architecture should still use generic source-provider fields:

```text
provider
repository_id
owner
repository
default_branch
installation_id
```

Do not hard-code GitHub-specific naming throughout the entire domain model.

Future:

```text
GitLab
Bitbucket
```

can be added if necessary.

---

# 76. Local Development

Target:

```text
make dev
```

or equivalent.

Local environment:

```text
PostgreSQL in Docker
Go API
Go worker
Vite dashboard
```

Provider integrations should have safe dev/test modes.

Examples:

```text
email → capture
payments → Stripe test
Cloudflare → development namespace
```

Avoid requiring many manual terminals and commands.

---

# 77. Testing Strategy

## Unit

```text
business rules
authorization
operation transitions
billing calculations
workflow logic
```

## Database integration

Real PostgreSQL container.

Test:

```text
Bun queries
transactions
constraints
outbox
inbox
locks
operation claiming
```

## Provider contract tests

Sandbox accounts:

```text
Cloudflare
SES
Stripe
GitHub
```

## End-to-end

Example:

```text
GitHub fixture repo
→ sandbox build
→ deploy
→ HTTP request
→ D1
→ sandbox email
```

## Failure tests

Explicitly test:

```text
duplicate SQS message
provider timeout after success
worker crash mid-step
webhook duplicate
webhook missing
migration failure
health-check failure
outbox publisher crash
lease expiry
concurrent deploy attempt
```

---

# 78. Agent Evaluations

Agent behavior needs separate testing.

Scenarios:

```text
Deploy this repo.
Add email verification.
Add a $12/month subscription.
Why is email failing?
Make this public.
Buy this domain.
Add a background job.
Roll back production.
```

Measure:

```text
correct tool usage
tool-call count
human interruptions
security violations
unsupported dependencies
deployment success
recovery quality
```

Agent success rate is a product metric.

---

# 79. Backups and Recovery

## Control-plane PostgreSQL

```text
automated backups
point-in-time recovery
```

## D1

Use D1 recovery/Time Travel capabilities.

## R2

Do not promise native bucket versioning: R2's S3 compatibility does not currently provide S3 bucket versioning.

For v1, treat R2 as durable primary object storage without promising user-visible file-history recovery.

If deleted-file recovery becomes a product promise, implement a concrete mechanism such as:

```text
soft-delete metadata
+
retained object keys or retained copies
+
lifecycle cleanup
```

or a verified export/backup strategy.

## Artifacts

S3 lifecycle policies:

```text
recent deployments retained
older artifacts archived/deleted
```

---

# 80. Data Retention

Define explicit retention per category.

Example:

```text
backend logs              ~30 days initially
customer runtime logs     Cloudflare-native initially
audit logs                long retention
build logs                e.g. 90 days
deleted-app recovery      e.g. 30 days
billing records           financial retention policy
```

Retention should be intentional and configurable.

---

# 81. App Deletion

App deletion is an asynchronous workflow.

```text
mark deleting
   ↓
disable routing
   ↓
stop new jobs
   ↓
retain recovery snapshot
   ↓
delete Worker
   ↓
delete D1
   ↓
delete R2
   ↓
remove domains
   ↓
remove secrets
   ↓
mark deleted
```

Human confirmation required.

Soft-delete first.

Permanent destruction happens after the retention period.

---

# 82. What Is Intentionally Not MVP

Do not build initially:

```text
ClickHouse
Grafana
OpenTelemetry deployment
Kafka
Kubernetes
Temporal
multi-cloud customer runtime
arbitrary Docker apps
SMS
enterprise SSO
multi-region active-active
visual app builder
custom identity provider
custom payment processor
custom email transport
custom database
generic workflow DSL
```

These are not forbidden forever.

They require a real reason.

---

# 83. Current MVP Infrastructure

```text
AWS
├── ECS Fargate
├── RDS PostgreSQL
├── SQS
├── S3
├── ECR
├── SES
├── Cognito
├── Secrets Manager
├── KMS
├── CloudWatch
└── OpenTofu

Cloudflare
├── Workers for Platforms
├── D1
├── R2
├── Workers Logs / Observability
├── Queues
├── Outbound Worker
├── DNS
└── custom domains

External
├── GitHub
└── Stripe
```

---

# 84. Recommended Build Order

## Phase 1 — Control plane foundation

```text
Go
Echo
Bun
PostgreSQL

Cognito
workspaces
apps
environments

operations
operation steps
SQS
outbox/inbox

structured logs
audit

OpenTofu AWS foundation
```

---

## Phase 2 — Cloudflare runtime

```text
dispatch namespaces
dispatch Worker
user Worker deployment
sandbox URL
D1 provisioning
R2 provisioning
bindings
```

Goal:

> Hello-world app deploys into a stable sandbox.

---

## Phase 3 — Fast sandbox loop

```text
Vite/workerd local dev
sandbox.push
persistent sandbox resources
automatic sandbox migrations
smoke test
sandbox reset/seed
sandbox logs
```

Goal:

> Agent can make repeated UI/backend changes without GitHub or CI.

---

## Phase 4 — App Standard + GitHub

```text
GitHub App
yourco.yaml
blessed dependency validation
clean production builds
artifact store
```

Goal:

> Repo can produce a reproducible production artifact.

---

## Phase 5 — Data + Auth

```text
Drizzle
D1 migrations
Better Auth
sandbox development identity
production auth path
```

---

## Phase 6 — Capabilities

```text
files
email
jobs
custom secrets
```

---

## Phase 7 — Production deployment

```text
production environment
production deployment workflow
health check
atomic activation
rollback
migration safety
concurrency control
```

---

## Phase 8 — Domains + budgets

```text
custom domain
domain purchase
usage metering
hard budgets
abuse controls
```

---

## Phase 9 — Payments

```text
Stripe Connect
checkout
webhook inbox
sandbox/test flow
```

---

## Phase 10 — Agent-first polish

```text
MCP completeness
Skill completeness
logs.search
operations.inspect
cost.explain
app.health
diagnostics
agent evals
```

---

# 85. Important Remaining Architecture Topics to Design

The architecture is not fully finished.

The following areas should be discussed explicitly before they become implementation accidents.

## 85.1 Operation engine details

Need to define:

```text
workflow interfaces
step result types
retry policy
waiting/resume model
lease duration
heartbeat model
cancellation semantics
timeout handling
operation superseding
```

---

## 85.2 Cloudflare activation and rollback

Validate the proposed retained-deployment topology:

```text
stable dispatcher
→ active deployment Worker
→ previous deployment Worker
→ candidate deployment Worker
```

Need to prove:

```text
candidate addressability before activation
authenticated health probe
routing switch semantics
routing convergence time
rollback behavior
asset retention
deployment garbage collection
pending-job references
```

This is one of the highest-priority technical design spikes.

---

## 85.3 Sandbox push protocol

Need to define:

```text
artifact format
local build output
upload protocol
authentication
delta vs full bundle
migration manifest
asset synchronization
failure response
```

Goal:

> Fast enough that remote sandbox does not feel like a traditional deployment.

---

## 85.4 App manifest

Need to finalize the exact `yourco.yaml` schema:

```text
runtime
capabilities
routes
health check
jobs
environment config
egress
build commands
schema version
```

Keep it small.

---

## 85.5 Runtime SDK

Need to define exact SDK ergonomics:

```text
app.email
app.jobs
app.files
app.payments
app.ai
app.log
```

Questions:

```text
request authentication
error model
browser/server packages
versioning
local development behavior
sandbox behavior
```

---

## 85.6 Capability identity

Critical security design.

Need to decide how YourCo knows:

```text
this request came from
app_123
production
deployment_456
```

without giving generated code a master credential.

Potential ingredients:

```text
Outbound Worker
signed internal headers
short-lived tokens
runtime binding metadata
```

This should be designed before capability APIs are implemented.

---

## 85.7 Sandbox auto-login

Need a concrete design for:

```text
safe development identity
automatic login
session bootstrap
no production leakage
agent usability
```

---

## 85.8 Secrets lifecycle

Need to define:

```text
create
replace
rotate
revoke
deployment binding
agent access
masked display
audit
deletion
```

---

## 85.9 Production migration classification

Need a policy for:

```text
safe
potentially destructive
blocked
requires approval
```

and whether classification is:

```text
static
agent-assisted
database-inspected
```

---

## 85.10 Reconciliation ownership

Need to determine:

```text
one generic reconciler
slice-specific reconcilers
schedule frequency
provider API budget
backoff
repair policy
```

Likely:

> slice-specific reconciliation logic executed by shared worker infrastructure.

---

## 85.11 Usage metering and billing

Need to map provider usage into:

```text
per workspace
per app
per capability
```

Need to decide how frequently:

```text
Cloudflare usage
SES usage
storage
AI
jobs
```

is aggregated and reconciled against provider invoices.

---

## 85.12 Abuse prevention

This is a major product risk.

Need dedicated design for:

```text
spam
phishing
credential theft
malware
proxy abuse
AI abuse
email reputation
payment fraud
free-tier farming
```

Likely needs progressive trust:

```text
new anonymous/free account
→ strict sandbox

verified account
→ production capabilities

established account
→ higher limits
```

---

## 85.13 Notifications

Need to decide how users learn about:

```text
deployment failed
domain ready
payment setup incomplete
budget reached
email reputation problem
sandbox archived
```

Possible channels:

```text
in-app
email
agent-visible events
```

---

## 85.14 API and SDK versioning

Need policy for:

```text
REST API versions
SDK versions
App Standard versions
agent Skill versions
MCP tool evolution
runtime compatibility
```

This matters because old generated apps may live for years.

---

## 85.15 Platform-driven app upgrades

Eventually need a strategy for thousands of old apps using:

```text
older Better Auth
older Drizzle
older runtime SDK
older app-standard version
```

Potential capability:

```text
upgrade app to standard v2
```

This should be anticipated even if not implemented early.

---

## 85.16 GitHub independence

GitHub is v1, but the architecture should survive:

```text
GitHub outage
GitHub API changes
future GitLab support
direct archive upload
agent-local source
```

The product should not conceptually require a GitHub repository for sandbox use.

---

## 85.17 Provider account sharding

Need future plan for provider limits.

Examples:

```text
Cloudflare account D1 limits
Workers namespace limits
R2/account limits
SES tenant limits
```

The application domain model should not expose provider account IDs to users.

Provider accounts may eventually become an internal sharding layer.

---

## 85.18 App export / graduation

Not MVP, but should remain possible:

```text
export source
export D1 data
export files
transfer domain
transfer Stripe ownership
```

A successful app should not become trapped.

---

## 85.19 SES ambiguous-send policy

Define the exact behavior for:

```text
SES accepted email
network response lost
```

Need to specify:

```text
unknown-state timeout
event-based resolution
retry policy
user-visible status
duplicate-risk policy
```

---

## 85.20 Workflow versioning

Define how durable operations resume after backend code changes.

Need to choose between:

```text
strict backwards-compatible workflow evolution
```

and/or:

```text
explicit versioned workflow handlers
```

Operations must persist the workflow version used at creation.

---

## 85.21 Scheduled jobs

Finalize:

```text
scheduler polling/claim algorithm
recurrence representation
timezone behavior
missed-run behavior
cancellation
deployment-version pinning
```

The public abstraction should remain `app.jobs.schedule(...)`.

---

## 85.22 Reference application

Maintain one representative end-to-end application as a permanent architecture fixture.

Suggested capabilities:

```text
Better Auth sign-in
D1 persistent records
R2 upload
transactional email
background reminder
sandbox
production
logs
```

Use it to validate:

```text
local iteration
remote sandbox push
production deployment
intentional runtime failure
log-based diagnosis
rollback
migration behavior
recovery
MCP permissions
```

Measure:

```text
time to working app
agent task success
human interruptions
failure recovery quality
```

# 86. Backend Design Summary

The control plane should be thought of as:

```text
                    Go Modular Monolith

┌────────────────────────────────────────────────────┐
│                                                    │
│  Vertical Slices                                   │
│                                                    │
│  apps      builds      deployments     domains     │
│  email     payments    secrets         billing     │
│                                                    │
├────────────────────────────────────────────────────┤
│                                                    │
│  Durable Operation / State Machine Layer           │
│                                                    │
│  steps / retry / wait / lease / resume / timeout   │
│                                                    │
├────────────────────────────────────────────────────┤
│                                                    │
│  Transactional Outbox + Provider Inbox             │
│                                                    │
├────────────────────────────────────────────────────┤
│                                                    │
│  Reconciliation                                    │
│                                                    │
├────────────────────────────────────────────────────┤
│                                                    │
│  Bun / PostgreSQL / SQS / Provider APIs            │
│                                                    │
└────────────────────────────────────────────────────┘
```

The operation engine is infrastructure.

The workflows remain owned by the vertical slices.

Example:

```text
deployments/
→ deployment workflow

domains/
→ purchase/attach workflow

email/
→ domain-configuration workflow

apps/
→ deletion workflow
```

Do not centralize product-specific workflow knowledge into a generic engine.

---

# 87. Sandbox Design Summary

```text
                         EDIT
                           │
                           ▼
                ┌────────────────────┐
                │ Local Hot Preview  │
                │ Vite + workerd     │
                │ HMR                │
                │ near-zero cost     │
                └──────────┬─────────┘
                           │
                     share / remote
                           │
                           ▼
                ┌────────────────────┐
                │ Remote Sandbox     │
                │ persistent Worker  │
                │ persistent D1/R2   │
                │ direct push        │
                │ stable URL         │
                └──────────┬─────────┘
                           │
                      make it live
                           │
                           ▼
                ┌────────────────────┐
                │ Production         │
                │ clean build        │
                │ tests/security     │
                │ immutable artifact │
                │ safe migration     │
                └────────────────────┘
```

The production pipeline must never become the normal vibe-coding feedback loop.

---

# 88. Final Architecture Summary

```text
Architecture
    modular monolith
    +
    vertical slices
    +
    control-plane / data-plane
    +
    durable operations
    +
    reconciliation
    +
    event-driven async

YourCo control plane
    AWS
    Go
    Echo
    Bun
    PostgreSQL
    SQS
    scheduled-job coordinator
    Cognito
    SES
    CloudWatch
    OpenTofu

Customer data plane
    Cloudflare Workers for Platforms
    D1 as the default app database
    R2
    Cloudflare Queues
    Workers Observability
    Better Auth
    Drizzle

Frontend
    React
    Vite
    TypeScript

Source
    GitHub first
    agent-local sandbox source allowed

Agent interfaces
    MCP
    Agent Skill
    REST/OpenAPI

Payments
    Stripe
    Stripe Connect

Logging
    CloudWatch for control plane
    Cloudflare native logs for customer apps
    ClickHouse later if justified

Sandbox
    local HMR first
    remote direct-push second
    full CI only for production

Primary goals
    fast to build
    fast to iterate
    secure by default
    reliable under failure
    very low idle-app cost
    simple for humans
    deterministic for agents
```

---

# 89. North Star

The user says:

> Build me a booking app where users can create accounts, pay $10/month, upload files, and receive reminders.

The coding agent:

```text
writes code
uses the blessed stack
creates schema
uses Better Auth
uses YourCo email
uses YourCo payments
uses YourCo jobs
launches local preview
```

The user iterates:

> Make this button smaller.

The UI updates almost immediately.

Then:

> Let me open it on my phone.

The agent:

```text
sandbox.push
```

The stable remote sandbox updates.

Later:

> Make it live and find me a domain.

The platform:

```text
creates clean production build
validates dependencies
validates migrations
creates immutable artifact
asks approval for domain
deploys production
health checks
activates
configures domain
```

The human sees:

```text
BookingThing

LIVE

bookingthing.com

People
184

Money
$1,842 this month

Emails
1,271 sent

Cost
$3.82 this month

Everything is working ✓
```

The infrastructure can be complex.

The product should not feel complex.
