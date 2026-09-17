# Task 08: Cloudflare Provider, Workers for Platforms & D1 Migration Engine

**Target Milestone:** Checkpoint 1  
**Architecture References:** Sections 3, 10, 13, 20, 22, 30, 54, 55  
**Prerequisites:** Task 02, Task 07  

---

## 1. Objective

Implement the Cloudflare provider adapter (`internal/providers/cloudflare`) using the official Cloudflare Go SDK, manage Workers for Platforms (WfP) user Worker deployments in dispatch namespaces, handle D1 database provisioning and dynamic binding resolution, implement the authoritative VibeEasy D1 migration runner and ledger (`_vibeeasy_migrations`), handle static asset uploads, and integrate runtime log querying (`logs.search`).

---

## 2. Technical Requirements & Invariants

### 2.1 Provider Boundary Isolation
1. **SDK Encapsulation:** Cloudflare SDK structs and HTTP errors must NEVER leak beyond `internal/providers/cloudflare`.
2. **Outcome Classification:** Classify all Cloudflare mutation responses into three distinct categories:
   - `safe_to_retry`: Rate limits (HTTP 429), network failures before request transmission.
   - `needs_reconciliation`: Network timeouts or dropped connections after transmission where Cloudflare may or may not have applied the mutation.
   - `terminal`: Invalid JavaScript/WASM bundle, malformed binding, syntax error.

### 2.2 Workers for Platforms (WfP) Deployment
1. **Dispatch Namespaces:**
   - Development points to `platform-dev`.
   - Production points to `platform-prod`.
2. **Dynamic Binding Resolution:**
   - Resolve logical manifest binding `primary_database` to the tenant's concrete D1 database ID.
   - Attach asset manifest bindings and environment variables.
3. **Sandbox Exposure (Checkpoint 1):**
   - User Worker updates take effect immediately in WfP. Post-deployment health probes verify the sandbox after exposure.

### 2.3 Authoritative D1 Migration Runner & Ledger
VibeEasy is the authoritative migration ledger for customer D1 databases. Never allow Wrangler and VibeEasy to manage migrations concurrently.
1. **Ledger Table in Customer D1 (`_vibeeasy_migrations`):**
   ```sql
   CREATE TABLE IF NOT EXISTS _vibeeasy_migrations (
       migration_id TEXT PRIMARY KEY,
       checksum TEXT NOT NULL,
       artifact_id TEXT NOT NULL,
       applied_at TEXT NOT NULL
   );
   ```
2. **Ledger Evaluation Rules:**
   - **Already Applied + Same Checksum:** Skip safely (idempotent no-op).
   - **Already Applied + Different Checksum:** FAIL deployment immediately with `CodeMigrationFailed` (destructive drift).
   - **New Migration:** Validate compatibility, execute SQL via D1 API in order, record ledger entry.
3. **Rollback Principle:** Rolling back code does NOT automatically reverse applied database migrations.

### 2.4 Observability & Log Search Spike
1. Primary integration: Query Cloudflare Workers Observability API scoped strictly by user script / environment tag.
2. Mandatory Tenant Isolation Spike: Prove that queries for `app_a` cannot return logs belonging to `app_b`.
3. Fallback Design: If query isolation is insufficient, implement a Tail Worker route feeding a VibeEasy log ingestion store.

---

## 3. Package Structure

```text
internal/
└── providers/
    └── cloudflare/
        ├── client.go
        ├── config.go
        ├── errors.go
        ├── dispatch.go
        ├── d1.go
        ├── migrations.go
        ├── assets.go
        ├── logs.go
        └── fake_client.go
```

---

## 4. Implementation Subtasks

- [x] **8.1 Implement Cloudflare SDK Client & Error Normalization (`client.go`, `errors.go`):**
  - Initialize Cloudflare API client with token and account ID.
  - Map Cloudflare errors into `*apperror.Error`:
    - Rate limits -> `CodeProviderRateLimited` (`Retryable: true`)
    - Service unavailable / 5xx -> `CodeProviderUnavailable` (`Retryable: true`)
    - Syntax / compilation errors -> `CodeDeploymentFailed` (`Retryable: false`)

- [x] **8.2 Implement D1 Provisioning & Query Execution (`d1.go`):**
  - `EnsureDatabase(ctx, appID, envName) (databaseID string, err error)`.
  - Check if database exists; if not, create `d1_vibeeasy_<appID>_<envName>`.
  - `ExecuteSQL(ctx, databaseID string, statements []string) error`.

- [x] **8.3 Implement Authoritative D1 Migration Runner (`migrations.go`):**
  - `EnsureLedgerTable(ctx, databaseID) error`.
  - `GetAppliedMigrations(ctx, databaseID) (map[string]string, error)` (id -> checksum).
  - `ApplyMigrations(ctx, databaseID string, artifactID string, migrations []ManifestMigration) error`:
    - Check ledger; detect checksum mismatches; apply pending migrations in order; insert ledger records.

- [x] **8.4 Implement Static Asset Upload Sessions (`assets.go`):**
  - Implement asset upload protocol via Cloudflare Workers static asset bindings.
  - Calculate file hashes and upload delta files.

- [x] **8.5 Implement Worker Script Deployment (`dispatch.go`):**
  - Build script metadata with resolved bindings (D1 ID, static assets).
  - Upload user Worker script to the configured dispatch namespace (`platform-dev`).

- [x] **8.6 Implement Observability & Runtime Log Search (`logs.go`):**
  - Spike the Cloudflare Observability query endpoint.
  - Provide `SearchLogs(ctx, filter LogFilter) ([]LogEntry, error)` supporting app, environment, time range, search text, and log level.

- [x] **8.7 Implement High-Fidelity In-Memory Provider Fake (`fake_client.go`):**
  - Deterministic in-memory fake supporting D1 execution, ledger tracking, script uploads, asset uploads, and simulated network/rate-limit errors for integration tests.

---

## 5. Verification & Acceptance Criteria

1. **D1 Migration Ledger Test:**
   - Apply Migration `0001` (checksum `c1`) -> applied and recorded in `_vibeeasy_migrations`.
   - Re-run with Migration `0001` (checksum `c1`) -> skipped safely without error.
   - Re-run with Migration `0001` (checksum `c2`) -> fails with `CodeMigrationFailed`.
2. **Provider Error Classification:**
   - Verify rate-limit errors return `Retryable: true`.
   - Verify script bundle syntax errors return `Retryable: false`.
3. **Observability Tenant Isolation Spike:**
   - Execute integration test against real or mock Cloudflare logs confirming query filters strictly isolate log streams by app identifier.
