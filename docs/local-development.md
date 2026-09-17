# Local Development & Toolchain Guide

This document covers running, testing, and developing VibeEasy locally.

---

## 1. Local Architecture

Local development is designed to be self-contained:
- **No cloud credentials required**: Local development does not require active AWS or Cloudflare accounts.
- **Real PostgreSQL 18**: Runs locally via Docker or Testcontainers.
- **Durable Dev Queue**: Simulates message queue delivery using PostgreSQL `dev_queue_messages` with `FOR UPDATE SKIP LOCKED`.
- **In-Memory Cloudflare Provider**: Simulates Workers for Platforms, D1 database provisioning, migration ledgers, and log indexing deterministically.

---

## 2. Interactive Development (`./dev.sh`)

The recommended way to develop locally is `./dev.sh`:

```bash
./dev.sh
```

### What `dev.sh` Does:
1. Validates prerequisites (Go 1.27+, Docker, Node.js).
2. Starts the PostgreSQL 18 Alpine Docker container (`docker/docker-compose.yml`).
3. Executes official Goose migrations to bring the database schema up to date.
4. Seeds baseline development data (Dev Workspace, Dev Admin, TestBoard app).
5. Concurrently launches the HTTP API server (`cmd/api`) and background Worker engine (`cmd/worker`).
6. Provides an interactive terminal with real-time log multiplexing.

### Interactive Controls:
| Key | Action |
|---|---|
| `1` | Toggle API server logs |
| `2` | Toggle Worker engine logs |
| `a` | Show all logs |
| `c` | Clear log screen |
| `r` | Restart all Go processes |
| `q` | Gracefully terminate all processes |

---

## 3. Database Management & Migrations

PostgreSQL is managed using Goose v3:

```bash
# Start/stop database container
make db-start
make db-stop

# Apply pending schema migrations
make migrate

# Create a new SQL migration
make migration NAME=add_feature_table

# Safe development reset (drops and re-seeds development database)
make db-reset
```

`make db-reset` enforces a strict guard requiring `ENVIRONMENT=development` to prevent accidental execution against production databases.

---

## 4. Integration Testing with Testcontainers

Integration tests execute against real PostgreSQL 18 instances spawned via Testcontainers for Go:

```bash
# Run integration tests
go test -v ./tests/integration/...

# Run customer acceptance scenarios
go test -v ./tests/acceptance/...
```

### Template Database Lifecycle
To achieve sub-second test execution without restarting containers between tests:
1. Testcontainers boots a single `postgres:18-alpine` container per package suite.
2. Goose applies all schema migrations to a baseline database named `vibeeasy_template`.
3. Each test creates an isolated, clean database via:
   ```sql
   CREATE DATABASE test_<uuid> TEMPLATE vibeeasy_template;
   ```
4. On test completion, `app.Drain()` stops HTTP listeners, terminates background worker loops, and drops the test database.
