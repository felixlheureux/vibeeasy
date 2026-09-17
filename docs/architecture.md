# VibeEasy Platform Architecture

This document describes the high-level architecture of VibeEasy, its control-plane and data-plane separation, event-driven async model, and core design principles.

---

## 1. Architectural Style

The backend architecture is structured as:
```text
Modular Monolith
+ Vertical Slices
+ Control-Plane / Data-Plane Separation
+ Durable Operations
+ Event-Driven Async Execution (Transactional Outbox)
+ Reconciliation
```

### Control-Plane vs. Data-Plane
- **Control Plane (VibeEasy)**: Manages state, provisions infrastructure, validates artifacts, executes migrations, records durable operations, and provides agent/human APIs (HTTP & MCP).
- **Customer Data Plane (Cloudflare)**: Serves live end-user traffic for deployed customer applications. Deployed customer applications continue serving traffic uninterrupted even if the VibeEasy control plane is temporarily unavailable.

```text
                  VIBEEASY CONTROL PLANE
             ┌──────────────────────────────┐
             │  HTTP API   │   MCP Server   │
             └──────────────┬───────────────┘
                            │
               ┌────────────▼────────────┐
               │    Domain Services      │
               │ (Apps, Deploy, Artifact)│
               └────────────┬────────────┘
                            │
              ┌─────────────┴─────────────┐
              │ PostgreSQL 18 + Outbox    │
              └─────────────┬─────────────┘
                            │
              ┌─────────────▼─────────────┐
              │ Background Worker Engine  │
              └─────────────┬─────────────┘
                            │
                            ▼
               CLOUDFLARE CUSTOMER DATA PLANE
          ┌───────────────────────────────────┐
          │  Workers for Platforms (Runtime)  │
          │  D1 SQLite Databases (Per-App)    │
          │  R2 Assets Storage                │
          └───────────────────────────────────┘
```

---

## 2. Core Subsystems

### Vertical Domain Slices
Each business capability is self-contained in `internal/<domain>`:
- `apps`: Manages workspaces, applications, environments, and authorization.
- `artifacts`: Manages content-addressed uploads, manifest parsing, and deduplication.
- `deployments`: Coordinates the 7-phase deployment workflow, probe health checks, and rollbacks.
- `operations`: Manages durable operation records, step checkpoints, and heartbeat tracking.
- `audit`: Records security-sensitive mutation logs.

### Reliable Asynchronous Delivery: Transactional Outbox
To prevent dual-write inconsistencies between the control-plane database and message queues:
1. Mutations write business state and an `outbox_events` row within the same PostgreSQL transaction.
2. The `Publisher` background loop reads pending outbox events and dispatches them to the configured queue (AWS SQS in production, PostgreSQL-backed `DevQueue` locally).
3. The queue consumer claims events and dispatches them to registered workflow handlers.

### Durable Operations & Lease Fencing
Long-running background tasks (e.g. deployments) are represented as durable operations in PostgreSQL:
- Workers must acquire a leased lock with a monotonic `lease_generation` fencing token before executing a workflow.
- Workers periodically heartbeat to extend their lease.
- If a worker crashes or stalls, the lease expires. A subsequent worker claims the operation with an incremented lease generation.
- Stale workers that wake up after losing their lease are immediately fenced out (`ErrFencedOut`) when attempting to checkpoint.

---

## 3. Machine-Operable Primitives

The platform exposes deterministic primitives tailored for AI coding agents:
1. **Opaque Prefixed Identifiers**: Every resource uses Crockford Base32-encoded UUIDv7 with fixed canonical prefixes (`usr_`, `wsp_`, `app_`, `env_`, `art_`, `dep_`, `op_`, `req_`).
2. **Deterministic Error Responses**: Safe structured error envelopes containing stable codes (`APP_NOT_FOUND`, `MIGRATION_FAILED`, etc.) and request IDs.
3. **Strict Idempotency**: All mutating operations accept an `Idempotency-Key` header, guaranteeing safe replays during network disconnects or retries.
