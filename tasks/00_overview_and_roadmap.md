# VibeEasy Platform: Tasks Overview & Master Roadmap

**Sources of Truth:**
1. [`AGENTS.md`](../AGENTS.md) — Authoritative Agent Engineering Contract (Highest Precedence)
2. [`docs/`](../docs/) — Architecture & Specifications (`docs/architecture.md`, `docs/backend.md`, etc.)

**Precedence Hierarchy (per `AGENTS.md`):**
1. Direct human instruction in the current task.
2. `AGENTS.md`.
3. Architecture documents in `docs/`.
4. Existing consistent code patterns.
5. Agent preference.

**Target Architecture:** Modular monolith + Vertical slices + Control/Data plane separation + Durable operations + Event-driven async execution + Reconciliation.  
**Language & Runtime:** Go 1.27 pinned, PostgreSQL, Cloudflare Workers for Platforms (WfP), AWS SQS (production) / PostgreSQL dev queue (local).

---

## 1. Executive Summary & Strategy

The VibeEasy platform backend is designed to ship quickly, remain secure by default, and be reliable under realistic cloud failure modes without requiring premature distributed workflow engines (like Temporal) or heavy message buses (like Kafka).

The core operational model relies on:
1. **API-First & Authoritative REST API:** HTTP is the contract boundary; MCP (Model Context Protocol) is the primary agent adapter sharing identical application services.
2. **PostgreSQL as Source of Truth:** Durable state, operations, steps, and the transactional outbox live in PostgreSQL.
3. **Fenced Lease Operations:** Background workers claim operations using monotonic `lease_generation` fencing tokens, preventing split-brain or stale worker writes after visibility or timeout lapses.
4. **Content-Addressed Ready Artifacts:** Build artifacts are streamed, hashed, manifest-validated, and finalized *before* deployment operations are accepted.
5. **D1 Authoritative Migration Ledger:** VibeEasy owns the customer D1 migration ledger (`_vibeeasy_migrations`) and validates checksums before applying changes.

---

## 2. Checkpoint Mapping

The implementation is broken down across explicit checkpoints as defined in Architecture Section 72 and `AGENTS.md` Section 150:

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ CHECKPOINT 1: Real, Recoverable Sandbox                                      │
│ • TestBoard application (React + Vite + Hono + Drizzle + D1)                │
│ • Local HTTP API + MCP stdio adapter                                        │
│ • Content-addressed artifact upload & versioned manifest validation         │
│ • PostgreSQL schema + Goose migrations + Transactional outbox               │
│ • PostgreSQL dev queue & worker loop with fenced lease claims               │
│ • Cloudflare WfP dispatcher + D1 migration ledger + static asset upload     │
│ • Cloudflare observability query / runtime log search spike                 │
│ • Testcontainers integration test harness & worker recovery proof           │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ CHECKPOINT 2: Agent Operation Loop                                          │
│ • Official Agent Skill (`agent/skill/SKILL.md`)                             │
│ • MCP mutation idempotency enforcement across all tools                     │
│ • End-to-end agent workflow (code edit -> migrate -> deploy -> debug)      │
│ • Live log search (`logs.search`) integration with tenant isolation         │
│ • Self-healing and automated diagnosis guidance                             │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ CHECKPOINT 3: Deployment Confidence                                         │
│ • Candidate deployment identity & pre-activation health probing             │
│ • Zero-exposure routing activation                                          │
│ • Prior deployment retention & instantaneous rollback                       │
│ • Advanced schema migration backward-compatibility gates                    │
│ • Artifact and deployment retention garbage collection                      │
└──────────────────────────────────────┬──────────────────────────────────────┘
                                       │
                                       ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ CHECKPOINT 4+: Production Cloud Platform                                    │
│ • AWS-hosted control plane + Cognito auth                                   │
│ • AWS SQS production transport + S3 durable artifact storage                │
│ • Customer background jobs via Cloudflare Queues                            │
│ • Better Auth, captured email, custom domains, billing (Stripe), usage      │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Master Task Index & Dependency Graph

| Task ID | Task Document | Target Milestone | Primary Architecture Sections | Dependencies |
|---|---|---|---|---|
| **01** | [`01_project_setup_and_dx.md`](./01_project_setup_and_dx.md) | Checkpoint 1 | 3, 4, 5, 40-49, 61, 76, 78 | None |
| **02** | [`02_error_handling_and_primitives.md`](./02_error_handling_and_primitives.md) | Checkpoint 1 | 23-32, 34, 36, 75 | 01 |
| **03** | [`03_database_and_migrations.md`](./03_database_and_migrations.md) | Checkpoint 1 | 8, 9, 10, 31, 63, 64 | 01, 02 |
| **04** | [`04_identity_and_authorization.md`](./04_identity_and_authorization.md) | Checkpoint 1 | 6, 7, 35 | 02, 03 |
| **05** | [`05_idempotency_and_outbox.md`](./05_idempotency_and_outbox.md) | Checkpoint 1 | 17, 35, 68 | 02, 03, 04 |
| **06** | [`06_queues_and_worker_runtime.md`](./06_queues_and_worker_runtime.md) | Checkpoint 1 | 11, 16, 17, 18, 50, 51, 69, 70 | 03, 05 |
| **07** | [`07_artifacts_service.md`](./07_artifacts_service.md) | Checkpoint 1 | 20, 37 | 02, 03, 04, 05 |
| **08** | [`08_cloudflare_provider_and_wfp.md`](./08_cloudflare_provider_and_wfp.md) | Checkpoint 1 | 3, 10, 13, 20, 22, 30, 54, 55 | 02, 07 |
| **09** | [`09_durable_operations_and_workflows.md`](./09_durable_operations_and_workflows.md) | Checkpoint 1 | 11, 12, 13, 14, 15, 69, 70 | 05, 06, 07, 08 |
| **10** | [`10_http_api_service.md`](./10_http_api_service.md) | Checkpoint 1 | 4, 27, 28, 29, 34, 36, 67 | 04, 05, 07, 09 |
| **11** | [`11_mcp_server.md`](./11_mcp_server.md) | Checkpoint 1 & 2 | 4, 37, 68 | 04, 05, 07, 09, 10 |
| **12** | [`12_testing_infrastructure.md`](./12_testing_infrastructure.md) | Checkpoint 1 | 58, 59, 60 | 06, 09, 10, 11 |
| **13** | [`13_testboard_acceptance_app.md`](./13_testboard_acceptance_app.md) | Checkpoint 1 & 2 | 71, 72 | 08, 09, 10, 11, 12 |
| **14** | [`14_agent_skill_and_documentation.md`](./14_agent_skill_and_documentation.md) | Checkpoint 2 | 38, 67, 74, 75, 76 | 10, 11, 13 |
| **15** | [`15_checkpoint3_and_later_features.md`](./15_checkpoint3_and_later_features.md) | Checkpoint 3+ | 19, 21, 72, 73 | 08, 09, 10, 14 |
| **16** | [`16_milestone_3_real_sandbox_execution.md`](./16_milestone_3_real_sandbox_execution.md) | Milestone 3 | 14, 15, 110, 111, 112, 113, 130 | 08, 09, 13 |

---

## 4. Execution Dependency Flowchart

```mermaid
flowchart TD
    T01[01: Project Setup & DX] --> T02[02: Errors & Primitives]
    T01 --> T03[03: Database & Migrations]
    T02 --> T03
    T02 --> T04[04: Identity & Auth]
    T03 --> T04
    T03 --> T05[05: Idempotency & Outbox]
    T04 --> T05
    T05 --> T06[06: Queues & Worker Runtime]
    T05 --> T07[07: Artifacts Service]
    T02 --> T08[08: Cloudflare & WfP Provider]
    T07 --> T08
    T06 --> T09[09: Durable Operations & Workflows]
    T07 --> T09
    T08 --> T09
    T04 --> T10[10: HTTP API Service]
    T09 --> T10
    T09 --> T11[11: MCP Stdio Server]
    T10 --> T11
    T09 --> T12[12: Testing Infrastructure]
    T10 --> T12
    T11 --> T12
    T12 --> T13[13: TestBoard Acceptance App]
    T13 --> T14[14: Agent Skill & Documentation]
    T14 --> T15[15: Checkpoint 3 & Later Features]
```

---

## 5. Architectural Principles to Preserve

All implementations across all tasks must strictly uphold the principles defined in Architecture Section 77 and `AGENTS.md` Section 4:
- **Authoritative REST API:** The REST API is the source of truth for platform control. HTTP and MCP are transport adapters. Domain services contain all business logic.
- **MCP Stdio First:** Agent interaction locally uses standard I/O MCP to eliminate premature remote authentication and networking overhead.
- **PostgreSQL Invariants:** Foreign keys, unique constraints, partial indexes, and conditional updates enforce consistency at the persistence layer.
- **Transactional Outbox:** Mutating operations commit state and outbox events in a single PostgreSQL transaction.
- **Fenced Execution:** Workers hold explicit leases with monotonically increasing generation numbers. Stale workers cannot checkpoint or finalize operations.
- **Content-Addressed Artifacts:** Artifacts are immutable, fully uploaded, verified, and in `ready` status before any deployment operation is accepted.
- **Customer Uptime Independence:** Customer Cloudflare Workers continue serving traffic independently of control plane availability.
- **Deterministic Testing:** Testcontainers PostgreSQL is mandatory for API tests. Mocking internal repositories or replacing PostgreSQL with SQLite is strictly prohibited.

---

## 6. AGENTS.md Implementation Checklists

Every PR and task implementation must satisfy the relevant checklist from `AGENTS.md`:

### 6.1 New Endpoint Checklist (AGENTS.md §120)
- [ ] OpenAPI contract updated in `api/openapi.yaml`
- [ ] Opaque prefixed UUIDv7 IDs used (`app_...`, `dep_...`, etc.)
- [ ] Actor resolved from authentication context
- [ ] Authorization enforced within application service
- [ ] Structured request validation using `validator/v10`
- [ ] Idempotency supported on mutating endpoints
- [ ] Stable error codes mapped via central error handler
- [ ] `Request-Id: req_...` response header returned
- [ ] API integration test added using Testcontainers PostgreSQL
- [ ] Cross-workspace tenant isolation verified

### 6.2 New MCP Tool Checklist (AGENTS.md §121)
- [ ] Calls existing application service (zero duplicated business logic)
- [ ] Actor and authorization context propagated
- [ ] Mutating tools accept mandatory `idempotency_key`
- [ ] Asynchronous mutating actions return operation (`op_...`) immediately
- [ ] Structured application errors preserved in tool response
- [ ] MCP adapter test added
- [ ] Agent Skill updated if tool signature or behavior changed

### 6.3 New Provider Call Checklist (AGENTS.md §122)
- [ ] Capability boundary is narrow and expresses VibeEasy semantics
- [ ] Provider adapter owns SDK calls; SDK types stay inside adapter
- [ ] SDK timeouts explicitly configured
- [ ] Provider errors normalized into `safe_to_retry`, `needs_reconciliation`, or `terminal`
- [ ] Idempotency / provider identity considered
- [ ] Unknown outcome reconciliation path defined
- [ ] Integration test added covering provider semantics

### 6.4 New Workflow Step Checklist (AGENTS.md §123)
- [ ] Step name is stable and recorded in `operation_steps`
- [ ] Step is idempotent or reconcilable
- [ ] Resume behavior defined from persisted step state
- [ ] Per-step timeout and retry budget configured
- [ ] Fenced lease checks (`lease_owner` + `lease_generation`) applied on every checkpoint write
- [ ] Cancellation flag (`cancellation_requested`) checked at step boundaries

### 6.5 New Database Query Checklist (AGENTS.md §124)
- [ ] Query belongs to owning vertical slice
- [ ] Bun used for standard queries; raw SQL used where locking or Postgres features require it
- [ ] Transaction boundaries kept short (never span remote network calls)
- [ ] Constraints enforce critical invariants at the database level
- [ ] Database errors normalized to typed `apperror.Code`

---

## 7. Forbidden Shortcuts (AGENTS.md §161)

The following shortcuts are strictly forbidden across all tasks:
1. Returning raw `err.Error()` or SQL error strings to clients.
2. Returning Echo HTTP errors from domain/services.
3. Calling provider SDKs directly from HTTP or MCP handlers.
4. Publishing SQS directly as part of a DB mutation without the transactional outbox.
5. Treating SQS visibility timeout as exclusive operation ownership.
6. Retrying an uncertain external mutation blindly without reconciliation.
7. Accepting a deployment operation before the artifact is durable and `ready`.
8. Letting artifacts specify authoritative provider resource IDs (must use logical bindings).
9. Mocking PostgreSQL or using SQLite for backend integration tests.
10. Writing duplicate handler/service/repository unit tests for the same happy path.
11. Introducing a CLI dependency for core platform functionality.
12. Storing `context.Context` in structs.
13. Holding database transactions open across network calls.
14. Spawning unmanaged background goroutines from request paths.
15. Adding Redis, Kafka, Temporal, or Kubernetes without a demonstrated requirement.
16. Hiding business authorization only in HTTP middleware.

---

## 8. Definition of Done (AGENTS.md §162)

A backend task is not done simply because it compiles. For every relevant task, "Done" requires:
- [ ] Vertical slice boundary and constructor injection respected
- [ ] Typed error semantics defined (`internal/apperror`)
- [ ] Tenant authorization enforced in service
- [ ] Idempotency implemented for mutating operations
- [ ] PostgreSQL invariant and migration included
- [ ] Lease fencing verified for async worker steps
- [ ] Critical-path integration test passing via Testcontainers PostgreSQL
- [ ] Request ID and context fields preserved in logs
- [ ] Zero secret leakage in logs or API responses

