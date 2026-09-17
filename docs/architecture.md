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
- **Control Plane (VibeEasy)**: Manages state, provisions infrastructure, validates artifacts, executes migrations, records durable operations, and provides agent/human APIs (HTTP & MCP) and the human dashboard (see [Human Dashboard Specification](dashboard.md)).
- **Customer Data Plane (Cloudflare)**: Serves live end-user traffic for deployed customer applications. Deployed customer applications continue serving traffic uninterrupted even if the VibeEasy control plane is temporarily unavailable.

```text
                  VIBEEASY CONTROL PLANE
             ┌──────────────────────────────┐
             │    Human Dashboard (React)   │
             └──────────────┬───────────────┘
                            │
             ┌──────────────▼───────────────┐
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
- `source`: Manages durable code workspaces, immutable revisions (`rev_`), and atomic changeset mutations with optimistic concurrency.
- `previews`: Manages ephemeral, workspace-scoped preview sessions (`prv_`), asynchronous convergence to desired source revisions, and runtime lifecycle via `PreviewRuntime`.
- `builds`: Coordinates isolated build executions (`bld_`) transforming source revisions into deployable artifacts.
- `artifacts`: Manages content-addressed uploads, manifest parsing, and deduplication (`art_`).
- `deployments`: Coordinates the 7-phase deployment workflow, post-deploy health check verification, and environment ledger updates (`dep_`).
- `operations`: Manages durable operation records, step checkpoints, and heartbeat tracking (`op_`).
- `audit`: Records security-sensitive mutation logs.

### Reliable Asynchronous Delivery: Transactional Outbox
To prevent dual-write inconsistencies between the control-plane database and message queues:
1. Mutations write business state and an `outbox_events` row within the same PostgreSQL transaction.
2. The `Publisher` background loop reads pending outbox events and dispatches them to the configured queue (AWS SQS in production, PostgreSQL-backed `DevQueue` locally).
3. The queue consumer claims events and dispatches them to registered workflow handlers.

### Durable Operations & Lease Fencing
Long-running background tasks (e.g. deployments, builds, preview lifecycle actions) are represented as durable operations in PostgreSQL:
- Workers must acquire a leased lock with a monotonic `lease_generation` fencing token before executing a workflow.
- Workers periodically heartbeat to extend their lease.
- If a worker crashes or stalls, the lease expires. A subsequent worker claims the operation with an incremented lease generation.
- Stale workers that wake up after losing their lease are immediately fenced out (`ErrFencedOut`) when attempting to checkpoint.

---

## 3. Application Lifecycle: Two Execution Loops

VibeEasy organizes execution around two decoupled application loops, bridged by immutable source revisions:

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

1. **Fast Loop (Preview, `prv_`)**: Mutable, ephemeral development session tracking a source workspace. Runs Vite HMR + `workerd` with local simulated resources (`.data/` for D1, R2, KV, queues). Warm incremental edits can be sub-second where HMR/reload permits, without packaging artifacts or triggering cloud deployments.
2. **Release Loop (Build → Artifact → Deployment)**: Immutable, auditable progression from code revision to content-addressed artifact bundle, followed by deployment to Cloudflare Workers for Platforms with migration ledger verification.
3. **Sole Durable Source of Truth**: Source revisions (`rev_`) are the sole durable source of truth. Creating a source revision must never depend on preview availability.
4. **No Independent Mutation Path**: Preview runtimes never provide an independent source-code mutation path. Code changes flow exclusively through `source.apply_changes`.
5. **Separation of Concerns**: Never weaken deployment guarantees to accelerate preview, and never burden preview with release machinery unnecessary for experimentation.

### Asynchronous Convergence
Creating a source revision commits immediately to the database and emits an outbox event. An asynchronous reconciler operates on a desired-state model:
- **Desired State**: Workspace current revision (`desired_revision_id`)
- **Observed State**: Preview active revision (`current_revision_id`)

If multiple revisions arrive while a preview is offline or restarting (e.g. `rev_11 → rev_12 → rev_13`), the reconciler converges directly to the latest desired revision (`rev_13`) upon recovery.

```json
{
  "id": "prv_01k7...",
  "status": "syncing",
  "desired_revision_id": "rev_01k7...43",
  "current_revision_id": "rev_01k7...42",
  "last_error_code": null
}
```

Preview statuses: `starting`, `ready`, `syncing`, `error`, `stopping`, `stopped`. If a revision fails to start, the preview moves to `status: "error"` with an explicit `last_error_code` and durable operation details rather than remaining ambiguous.

### Complete Provenance Chain
Every authoritative deployment remains strictly traceable back to the exact code revision that produced it:
```text
dep_... → art_... → bld_... → rev_...
```

### Source Workspace & Atomic Changesets
For headless and web-based LLMs without a local filesystem:
- Source code is a durable control-plane resource with revision history and diffing.
- Mutations are submitted as atomic changesets targeting a `base_revision_id`.
- If concurrent edits have moved the head revision, the mutation is rejected with `SOURCE_REVISION_CONFLICT`, providing optimistic concurrency across the entire codebase.
- Git serves as an interoperability mechanism (clones, push, GitHub sync, MCP), not a forced internal persistence model.

### Remote Isolated Builds
- Customer build execution (`npm run build`, `vite build`) executes untrusted code.
- **Customer builds never run inside the control-plane API or worker process.**
- Builds are scheduled as durable operations and executed in an isolated build runner sandbox.
- Standardized conventions (TypeScript, Vite, React, Hono, Drizzle) keep remote builds predictable and reproducible.

---

## 4. Machine-Operable Primitives

The platform exposes deterministic primitives tailored for AI coding agents:
1. **Opaque Prefixed Identifiers**: Every resource uses Crockford Base32-encoded UUIDv7 with fixed canonical prefixes (`usr_`, `wsp_`, `app_`, `env_`, `src_`, `rev_`, `prv_`, `bld_`, `art_`, `dep_`, `op_`, `req_`).
2. **Deterministic Error Responses**: Safe structured error envelopes containing stable codes (`APP_NOT_FOUND`, `SOURCE_REVISION_CONFLICT`, `INVALID_ARTIFACT`, etc.) and request IDs.
3. **Strict Idempotency**: All mutating operations accept an `Idempotency-Key` header, guaranteeing safe replays during network disconnects or retries.

