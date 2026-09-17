# Task 03: Platform Database, Schema Migrations & Invariants

**Target Milestone:** Checkpoint 1  
**Architecture References:** Sections 8, 9, 10, 31, 63, 64  
**Prerequisites:** Task 01, Task 02  

---

## 1. Objective

Implement the platform database layer (`internal/platform/database`) using Bun with `pgdriver`, manage PostgreSQL schema migrations using Goose v3 (`cmd/migrate`), define the initial platform schemas for workspaces, users, apps, and environments, enforce database invariants, normalize SQL errors to typed `apperror.Error`, and implement development database reset and seed scripts.

---

## 2. Technical Requirements & Invariants

1. **Explicit Schema Migrations:**
   - Platform database schema migrations must use Goose with plain SQL (`.sql` files).
   - Migrations live in `migrations/*.sql` and run via `cmd/migrate`.
   - Normal API startup must NEVER silently apply platform schema migrations.
2. **PostgreSQL Invariants:**
   - All primary keys are PostgreSQL native `uuid` columns storing UUIDv7.
   - Foreign key constraints with explicit `ON DELETE CASCADE` or `ON DELETE RESTRICT`.
   - Unique constraints on `(workspace_id, slug)` for apps.
   - Unique constraint on `(app_id, name)` for environments.
   - Concurrency Invariant: Only one mutating operation can mutate a given environment at a time.
3. **Database Error Normalization (`internal/platform/database/errors.go`):**
   - Intercept PostgreSQL error codes (e.g. `23505` unique_violation, `23503` foreign_key_violation).
   - Normalize specific constraint names to stable `apperror.Code`:
     - `uq_apps_workspace_slug` -> `CodeAppSlugAlreadyExists`
     - `uq_workspaces_slug` -> `CodeWorkspaceSlugAlreadyExists`
     - `fk_apps_workspace_id` -> `CodeWorkspaceNotFound`
   - Raw database errors must never leak outside the repository/database boundary.
4. **Environment Safety for Resets:**
   - `make db-reset` must explicitly check that `ENVIRONMENT == "development"`. If run in staging or production, it must immediately abort with a fatal exit code.

---

## 3. Package & Migration Structure

```text
migrations/
├── 00001_create_workspaces_and_users.sql
└── 00002_create_apps_and_environments.sql
cmd/
└── migrate/
    └── main.go
internal/
└── platform/
    └── database/
        ├── db.go
        ├── errors.go
        ├── transaction.go
        └── seed.go
```

---

## 4. Implementation Subtasks

- [x] **3.1 Implement Database Connection Pool (`internal/platform/database/db.go`):**
  - Initialize Bun DB with `pgdriver.NewConnector(...)`.
  - Set sane pool settings from configuration: `MaxOpenConns`, `MaxIdleConns`, `ConnMaxLifetime`.
  - Provide helper `RunInTx(ctx context.Context, fn func(ctx context.Context, tx bun.Tx) error) error`.

- [x] **3.2 Create Initial Goose Migrations (`migrations/`):**
  - **`00001_create_workspaces_and_users.sql`**:
    ```sql
    -- +goose Up
    CREATE TABLE workspaces (
        id UUID PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        slug VARCHAR(100) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_workspaces_slug UNIQUE (slug)
    );

    CREATE TABLE users (
        id UUID PRIMARY KEY,
        email VARCHAR(255) NOT NULL,
        name VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'member',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_users_email UNIQUE (email)
    );

    CREATE TABLE workspace_members (
        workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role VARCHAR(50) NOT NULL DEFAULT 'member',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (workspace_id, user_id)
    );
    -- +goose Down
    DROP TABLE workspace_members;
    DROP TABLE users;
    DROP TABLE workspaces;
    ```
  - **`00002_create_apps_and_environments.sql`**:
    ```sql
    -- +goose Up
    CREATE TABLE apps (
        id UUID PRIMARY KEY,
        workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        slug VARCHAR(100) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_apps_workspace_slug UNIQUE (workspace_id, slug)
    );

    CREATE TABLE environments (
        id UUID PRIMARY KEY,
        app_id UUID NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
        name VARCHAR(50) NOT NULL, -- e.g. 'sandbox', 'production'
        is_busy BOOLEAN NOT NULL DEFAULT FALSE,
        active_operation_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_environments_app_name UNIQUE (app_id, name)
    );
    -- +goose Down
    DROP TABLE environments;
    DROP TABLE apps;
    ```

- [x] **3.3 Implement Migration CLI (`cmd/migrate/main.go`):**
  - Integrate Goose v3 with standard PostgreSQL driver.
  - Support commands: `up`, `down`, `status`, `version`, `create <name> sql`, `seed`.

- [x] **3.4 Implement PostgreSQL Error Normalization (`internal/platform/database/errors.go`):**
  - Extract Postgres `fieldError` (compatible with `pgdriver.Error`).
  - Check error code `23505` (unique constraint) and parse constraint name.
  - Check error code `23503` (foreign key) and parse constraint name.
  - Map to appropriate `*apperror.Error`.

- [x] **3.5 Implement Database Seed & Reset (`internal/platform/database/seed.go`):**
  - Implement `SeedDevData(ctx, db)`:
    - Default workspace: `Personal` (slug `personal`).
    - Default user: `Dev User` (`dev@vibeeasy.local`).
    - Default app: `TestBoard` (slug `testboard`).
    - Default environment: `sandbox`.
  - Wire into `Makefile` target `make db-reset`.

---

## 5. Verification & Acceptance Criteria

1. **Clean Migration Cycle:**
   - Running `go run ./cmd/migrate up` against a clean database applies all migrations.
   - Running `go run ./cmd/migrate down` rolls them back cleanly.
2. **Error Normalization Unit Tests:**
   - Attempting to insert two apps with the same slug under the same workspace returns `CodeAppSlugAlreadyExists`.
3. **Safety Guard:**
   - Running `make db-reset` with `ENVIRONMENT=production` errors out without modifying the database.
