# VibeEasy Platform

**VibeEasy** is an **agent-first application platform** designed from the ground up for AI coding agents to build, deploy, operate, diagnose, and evolve full-stack customer applications seamlessly.

The principal actor is not a human developer manually clicking through cloud dashboards; the principal actor is an AI agent working on behalf of a human.

---

## 1. Operating Model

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
    VibeEasy (Control Plane)
       │
       ▼
Cloudflare + Infrastructure (Customer Data Plane)
```

- **Humans**: Define high-level intent, approve sensitive mutations, inspect outcomes, and intervene when needed.
- **Agents**: Modify application code, provision and bind capabilities, build and upload artifacts, deploy to environments, inspect operations, search logs, and heal runtime failures.

---

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Language | Go 1.27 (pinned) |
| HTTP Framework | Echo v5 |
| Persistence & ORM | Bun with `pgdriver` |
| Database | PostgreSQL 18 |
| Schema Migrations | Goose v3 |
| Asynchronous Delivery | AWS SQS (Production), Transactional Outbox + PostgreSQL Dev Queue (Local) |
| Customer Data Plane | Cloudflare Workers for Platforms, D1 (SQLite), R2 Storage |
| Agent Protocol | Official `modelcontextprotocol/go-sdk` (MCP stdio & SSE) |
| Identifier System | UUIDv7 with Crockford Base32 and canonical type prefixes (`usr_`, `app_`, `op_`, etc.) |
| Testing Harness | Testcontainers for Go (Real PostgreSQL 18, zero mocks for database tests) |

---

## 3. Repository Layout

```text
vibeeasy/platform/
├── cmd/
│   ├── api/             # HTTP REST API server
│   ├── worker/          # Background worker runtime & workflow engine
│   ├── mcp/             # MCP server over stdio
│   └── migrate/         # Platform schema migration binary
├── internal/
│   ├── bootstrap/       # Centralized wiring (Single Source of Truth for services)
│   ├── apps/            # Applications and environments domain slice
│   ├── repositories/    # Managed Git repository integration (GitHub)
│   ├── sandbox/         # Development sandbox runtime (Cloudflare Sandbox)
│   ├── artifacts/       # Content-addressed artifact storage and manifest engine
│   ├── deployments/     # Deployment workflow engine and phase coordination
│   ├── operations/      # Durable operations, step checkpoints, and recovery
│   ├── testapp/         # Test harness with Testcontainers PostgreSQL 18
│   ├── providers/       # Cloudflare and AWS provider adapters
│   └── platform/        # Shared infrastructure (database, queue, outbox, clock, id, auth)
├── apps/
│   └── testboard/       # Reference customer application (React, Vite, Hono, D1, Drizzle)
├── agent/
│   └── skill/           # Authoritative Agent Skill for external coding agents
├── docs/                # Comprehensive architecture and operations documentation
├── migrations/          # Platform PostgreSQL migrations (Goose)
├── tests/
│   ├── integration/     # Platform integration test suites
│   └── acceptance/      # End-to-end customer acceptance scenarios
├── dev.sh               # Interactive multi-process supervisor
└── Makefile             # Developer automation commands
```

---

## 4. Quickstart Guide

### Prerequisites
- **Go 1.27+**
- **Docker Desktop** (for PostgreSQL 18 container)
- **Node.js 24+** & **npm 11+** (for TestBoard customer application)

### Setup & Local Development
1. Clone the repository and initialize tools:
   ```bash
   make setup
   ```
2. Start the interactive process supervisor:
   ```bash
   ./dev.sh
   ```
   `dev.sh` automatically launches the PostgreSQL 18 container, runs schema migrations, seeds development data, and streams logs from the API and background worker engines with interactive single-key toggles (`1`-`5`, `r`, `q`).

### Running Tests
Execute unit, integration, and end-to-end acceptance tests:
```bash
# Run all platform tests
make test

# Or run specific test packages
go test -v ./tests/integration/...
go test -v ./tests/acceptance/...
```

---

## 5. Architectural Invariants & Single Source of Truth

- **Single Source of Truth**: All service wiring and route registration is defined in `internal/bootstrap`. Never maintain separate initializations for tests versus production.
- **Real Database Integration**: Persistence tests strictly use real PostgreSQL 18 via Testcontainers for Go. SQLite is never used as a control-plane substitute.
- **Strict Tenant Isolation**: Workspaces strictly isolate apps, artifacts, deployments, and logs. Cross-tenant access returns 404 to eliminate resource enumeration.
- **Durable Machine Primitives**: Every resource uses a canonical prefixed UUIDv7 (`app_...`, `op_...`, `req_...`). All mutating APIs require idempotency keys.

For in-depth guides, see:
- [Architecture Overview](docs/architecture.md)
- [Backend Engineering Contract](docs/backend.md)
- [Error Handling](docs/errors.md)
- [Operations & Workflows](docs/operations.md)
- [Customer Application Standard](docs/app-standard.md)
