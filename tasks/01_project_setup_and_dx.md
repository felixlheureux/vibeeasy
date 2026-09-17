# Task 01: Project Setup, Toolchain & Developer Experience

**Target Milestone:** Checkpoint 1  
**Architecture References:** Sections 3, 4, 5, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 61, 76, 78  
**Prerequisites:** None  

---

## 1. Objective

Establish the core repository structure, Go 1.27 toolchain, typed environment configuration, structured logging, Docker Compose PostgreSQL environment, root Makefile automation, and the custom `./dev.sh` local development process supervisor with single-key live log filtering.

---

## 2. Technical Requirements & Invariants

1. **Go Version:** Explicitly pinned to Go 1.27 in `go.mod`.
2. **Process Separation:** Four discrete executables in `cmd/`:
   - `cmd/api`: HTTP API service (Echo v5)
   - `cmd/worker`: Background loops (queue consumer, outbox publisher, scheduler, recovery)
   - `cmd/mcp`: Local stdio MCP server for coding agents
   - `cmd/migrate`: Goose database schema migration runner
3. **Package Architecture:** Vertical slices in `internal/` with shared infrastructure in `internal/platform/`.
4. **Configuration Safety:**
   - Use `caarlos0/env/v11` for strongly typed config.
   - Startup fails fast on invalid configuration.
   - Optional external providers (Cloudflare, AWS, Stripe) must not block local booting when disabled.
   - Guard against accidental production provider credentials in development (`CF_ENV=development`, `AWS_ENV=development`).
5. **Structured Logging:**
   - Standard library `log/slog`.
   - Text output with colored level in local development; JSON output in production.
   - Contextual attributes: `request_id`, `workspace_id`, `app_id`, `environment_id`, `operation_id`, `error_code`, `duration_ms`.
   - Never log passwords, tokens, secrets, or raw authorization headers.
6. **Local Launcher (`./dev.sh`):**
   - Pure Bash script, no heavy external supervisors (no Air, Foreman, Overmind).
   - Starts PostgreSQL (via Docker Compose), API, Worker, MCP, and Dashboard.
   - Handles graceful shutdown of all spawned processes on `SIGINT`/`SIGTERM` via traps.
   - Interactive single-key log controls using `read -rsn1` (no Enter required):
     - `1`: Toggle API logs
     - `2`: Toggle Worker logs
     - `3`: Toggle Dashboard logs
     - `4`: Toggle MCP logs
     - `5`: Toggle PostgreSQL logs
     - `a`: Show all logs
     - `c`: Clear terminal
     - `r`: Restart selected process
     - `R`: Restart all Go processes
     - `q`: Quit all processes cleanly
     - `h`: Display keymap help

---

## 3. Directory Layout to Create

```text
.
├── cmd/
│   ├── api/
│   │   └── main.go
│   ├── worker/
│   │   └── main.go
│   ├── mcp/
│   │   └── main.go
│   └── migrate/
│       └── main.go
├── internal/
│   ├── bootstrap/
│   ├── platform/
│   │   ├── config/
│   │   │   ├── config.go
│   │   │   └── config_test.go
│   │   ├── logging/
│   │   │   ├── logger.go
│   │   │   └── context.go
│   │   ├── clock/
│   │   └── database/
│   └── apperror/
├── docker-compose.yml
├── Makefile
├── dev.sh
├── .env.example
└── .gitignore
```

---

## 4. Implementation Subtasks

- [x] **1.1 Initialize Go Module & Toolchain:**
  - Create `go.mod` with Go 1.27.
  - Pin key dependencies: Echo v5 (`github.com/labstack/echo/v5`), Bun (`github.com/uptrace/bun`), Bun pgdriver (`github.com/uptrace/bun/driver/pgdriver`), Goose (`github.com/pressly/goose/v3`), Env (`github.com/caarlos0/env/v11`), Google UUID (`github.com/google/uuid`), Validator (`github.com/go-playground/validator/v10`).

- [x] **1.2 Create Docker Compose for PostgreSQL:**
  - PostgreSQL 16 Alpine container in `docker/docker-compose.yml`.
  - Port `5432:5432`, user `postgres`, password `postgres`, database `vibeeasy_dev`.
  - Persistent volume `postgres_data` (kept warm across runs).
  - Healthcheck using `pg_isready -U postgres`.

- [x] **1.3 Create Typed Configuration (`internal/platform/config`):**
  - Define `Config` struct with tags for `env:"PORT" envDefault:"8080"`, `DATABASE_URL`, `ENVIRONMENT` (`development` | `staging` | `production`), `LOG_LEVEL` (`debug` | `info` | `warn` | `error`), `LOG_FORMAT` (`text` | `json`).
  - Provider configurations: `CloudflareConfig`, `AWSConfig` with explicit `Enabled` booleans and environment safety guards.
  - Unit tests verifying environment parsing and validation defaults.

- [x] **1.4 Implement Structured Logging (`internal/platform/logging`):**
  - Implement `NewLogger(cfg Config) *slog.Logger`.
  - Text handler for local development; `slog.NewJSONHandler` for production.
  - Context helpers: `WithLogger(ctx, logger)`, `FromContext(ctx) *slog.Logger`, `WithFields(ctx, ...slog.Attr) context.Context`.
  - Redaction filter preventing sensitive keys (`password`, `token`, `secret`, `authorization`, `cookie`, `api_key`) from logging values.

- [x] **1.5 Implement Development Launcher (`dev.sh`):**
  - Verify dependencies (`docker`, `go`, `pnpm`).
  - Spawn background jobs with individual log pipes/FIFO or temporary log files.
  - Real-time interactive loop with `read -rsn1`.
  - Dynamic status banner showing port status and toggled log streams.
  - Process termination trap killing all child PIDs and process groups cleanly.

- [x] **1.6 Implement Root `Makefile`:**
  - `make setup`: Check tools, copy `.env.example` -> `.env` if missing, `go mod download`, start Docker Postgres, run Goose migrations, seed minimal data.
  - `make test`: Run `go test ./...`.
  - `make check`: Run `golangci-lint run`, `go vet ./...`, `make test`.
  - `make migrate`: Run `go run ./cmd/migrate up`.
  - `make migration NAME=...`: Create new SQL migration file.
  - `make db-reset`: Drop/recreate dev DB, run migrations (strictly blocked if `ENVIRONMENT != development`).

- [x] **1.7 Skeleton Entrypoints:**
  - Create minimal `main.go` for `cmd/api`, `cmd/worker`, `cmd/mcp`, and `cmd/migrate` loading config, configuring logger, and waiting on shutdown signals.

---

## 5. Verification & Acceptance Criteria

1. **Commands Succeed:**
   - `make setup` completes without errors and starts a healthy PostgreSQL container.
   - `go build ./cmd/...` builds all 4 binaries without warnings.
   - `make check` executes linter and tests cleanly.
2. **Interactive dev.sh:**
   - Running `./dev.sh` displays the status banner:
     ```text
     VibeEasy dev
     ● PostgreSQL   ready
     ● API          :8080
     ● Worker       running
     ● Dashboard    :5173
     ● MCP          stdio
     ```
   - Toggling keys `1`, `2`, `a`, `c` alters log visibility instantly without requiring Enter.
   - Pressing `q` or `Ctrl+C` terminates all child processes cleanly without orphaned background jobs.
