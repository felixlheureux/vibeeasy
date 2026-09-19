# VibeEasy Platform Architecture

This document describes the architecture of VibeEasy, its control-plane and data-plane separation, event-driven async model, and core design principles.

---

## 1. Product Thesis & Architectural Model

VibeEasy is a **remote application development runtime for AI agents**.

Any coding agent with Internet access can attach to a VibeEasy app, obtain an isolated development environment, edit code, install packages, run commands, execute tests, inspect errors, launch the application, and show the human a live Sandbox. When the application is ready, VibeEasy turns that workspace into an immutable commit on `main` and deploys it to Production.

### Persistent Product Concept

```text
App
│
├── Managed Git Repository (GitHub)
│    ├── main              (production-approved source)
│    └── vibeeasy/dev      (development branch)
│
├── Sandbox (Cloudflare Sandbox)
│    ├── mutable working tree (/workspace/app)
│    ├── shell
│    ├── filesystem
│    ├── processes
│    ├── package manager (pnpm)
│    ├── tests & typechecker
│    └── live Vite HMR dev server & preview
│
└── Production (Cloudflare Workers for Platforms)
     └── immutable deployment from exact commit SHA
```

### Core Invariants

1. **GitHub is the sole durable source of truth** for application source code.
2. **Every App has exactly two runtime concepts**:
   - **Sandbox** (`vibeeasy/dev`): A mutable Git checkout running inside Cloudflare Sandbox.
   - **Production** (`main`): An immutable deployment materialized from an exact commit SHA on `main`.
3. **The Sandbox is logically persistent but physically disposable**:
   - If physical compute dies or sleeps, VibeEasy wakes it, runs `git clone/fetch` for `vibeeasy/dev`, runs `pnpm install`, and resumes the dev server.
4. **Agent Workflow is Native Software Engineering**:
   - The agent reads and writes files directly in `/workspace/app`, runs shell commands (`pnpm add`, `pnpm test`, `pnpm lint`), and verifies outcomes against live preview.
   - `workspace.checkpoint(message)` commits and pushes changes to `vibeeasy/dev`.
   - `production.deploy` merges `vibeeasy/dev` into `main` and triggers an immutable build and deployment from that exact commit SHA.

---

## 2. High-Level Architecture

```text
                       ANY AI AGENT
              Claude / Codex / OpenCode / ...
                           │
                      MCP / HTTP
                           │
                           ▼
┌─────────────────────────────────────────────────────┐
│                 VIBEEASY CONTROL PLANE              │
│                                                     │
│   App                                               │
│    │                                                │
│    ├── Managed SourceRepository (GitHub)            │
│    │       ├── main                                 │
│    │       └── vibeeasy/dev                         │
│    │                                                │
│    ├── Development Sandbox                          │
│    │       └── /workspace/app                       │
│    │                                                │
│    ├── resources / secrets                          │
│    │                                                │
│    └── Production environment                       │
│                                                     │
│ PostgreSQL 18 · Operations · Outbox · Auth · Audit  │
└───────────────┬───────────────────┬─────────────────┘
                │                   │
       Development compute      Production
                │                   │
                ▼                   ▼
      Cloudflare Sandbox     Workers for Platforms
                │                   │
         /workspace/app          D1 / R2 / etc.
                │
       ┌────────┴────────┐
       │                 │
    agent             human
 filesystem           preview
 shell/tests            URL
 processes/HMR
```

---

## 3. Core Subsystems

Each business capability is self-contained in `internal/<domain>`:
- `apps`: Manages workspaces, applications, environments (`sandbox`, `production`), and authorization.
- `repositories`: Manages Git repository linkages, installation tokens, and branch merges (`vibeeasy/dev` -> `main`).
- `sandbox`: Orchestrates the development container runtime (`Ensure`, `Exec`, `ReadFile`, `WriteFile`, `Search`, `Processes`, `Logs`, `PreviewURL`, `Checkpoint`).
- `deployments`: Coordinates the production deployment workflow, verifying build output, executing automated HTTP GET health probes against the deployed worker, and tracking release history.
- `artifacts`: Manages content-addressed production bundles (`art_`) uploaded to Cloudflare Workers for Platforms.
- `operations`: Manages durable operation records, step checkpoints, heartbeat tracking, and lease fencing (`op_`).
- `audit`: Records security-sensitive mutation logs.

### Reliable Asynchronous Delivery: Transactional Outbox
To prevent dual-write inconsistencies between the control-plane database and message queues:
1. Mutations write business state and an `outbox_events` row within the same PostgreSQL transaction.
2. The `Publisher` background loop reads pending outbox events and dispatches them to the configured queue (AWS SQS in production, PostgreSQL-backed `DevQueue` locally).
3. The queue consumer claims events and dispatches them to registered workflow handlers.

### Durable Operations & Lease Fencing
Long-running background tasks (such as production deployments) are represented as durable operations in PostgreSQL:
- Workers must acquire a leased lock with a monotonic `lease_generation` fencing token before executing a workflow.
- Workers periodically heartbeat to extend their lease.
- If a worker crashes or stalls, the lease expires and another worker claims it.
- Stale workers that wake up after losing their lease are immediately fenced out (`ErrFencedOut`).

---

## 4. Prohibitions & Architectural Discipline

To prevent architectural drift:
- Do NOT introduce custom source manifests, content blobs, or VibeEasy-owned filesystem revisions.
- Do NOT introduce separate Preview resources or `prv_` identities; an application has a single unified Sandbox.
- Do NOT introduce revision-to-preview tarball synchronization.
- Do NOT bypass Git as the source of truth for production code.
