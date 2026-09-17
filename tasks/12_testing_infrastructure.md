# Task 12: Testcontainers Harness & Critical-Path Integration Tests

**Target Milestone:** Checkpoint 1  
**Architecture References:** Sections 58, 59, 60  
**Prerequisites:** Task 06, Task 09, Task 10, Task 11  

---

## 1. Objective

Implement the integration test harness using Testcontainers for Go with real PostgreSQL, migration snapshot/restore lifecycle management, background goroutine drain shutdown protocols, the `internal/testapp` HTTP test client, and the high-value critical-path test suites proving end-to-end sandbox deployment, crash recovery, and lease fencing.

---

## 2. Technical Requirements & Invariants

### 2.1 Critical-Path Integration Testing Philosophy
1. **No SQLite, No Mock PostgreSQL:** All database-backed tests MUST execute against a real PostgreSQL 16 instance spawned via Testcontainers for Go.
2. **Snapshot & Restore Lifecycle:**
   - Container boots once per package suite.
   - Run official Goose migrations up from zero.
   - Capture clean migrated database snapshot.
   - Restore database snapshot between tests to keep tests fast and deterministic.
3. **Mandatory Drain Protocol Before Restore:**
   - To avoid database race conditions during snapshot restore, the test harness must execute:
     ```text
     Stop accepting new HTTP/queue work
           ↓
     Cancel worker / publisher / recovery contexts
           ↓
     Wait for background goroutines to join
           ↓
     Close database connection pools
           ↓
     Restore PostgreSQL snapshot
           ↓
     Instantiate fresh application instance for next test
     ```
4. **Real HTTP Boundary (`httptest.Server`):** API integration tests send real HTTP requests against a local test server, exercising routing, middleware, headers, error serialization, and status codes.

---

## 3. Package Layout

```text
internal/
├── testapp/
│   ├── app.go
│   ├── client.go
│   ├── postgres.go
│   ├── auth.go
│   ├── queue.go
│   └── factories.go
└── testutil/
    ├── clock.go
    └── providers.go
tests/
├── integration/
│   ├── api_apps_test.go
│   ├── api_artifacts_test.go
│   ├── api_deploy_test.go
│   ├── worker_recovery_test.go
│   ├── lease_fencing_test.go
│   └── cross_workspace_test.go
```

---

## 4. Implementation Subtasks

- [x] **12.1 Implement Testcontainers PostgreSQL Harness (`internal/testapp/postgres.go`):**
  - Use `github.com/testcontainers/testcontainers-go/modules/postgres`.
  - Wait strategy: wait for port readiness and `SELECT 1`.
  - Run Goose migrations.
  - Implement `Snapshot()` and `Restore()`.

- [x] **12.2 Implement Test Application Harness (`internal/testapp/app.go`, `client.go`):**
  - Boot complete production Echo application and worker runtime.
  - Attach in-memory test queue and mock Cloudflare provider.
  - Start `httptest.Server`.
  - Provide authenticated test client: `app.ClientAs(actor)`.
  - Assertion helpers: `res.RequireStatus(t, code)`, `res.Decode[T](t)`.

- [x] **12.3 Implement Core Critical-Path Test Suites (`tests/integration/`):**
  - **`TestDeploySandbox_HappyPath`:**
    - Create app via `POST /v1/apps`.
    - Upload artifact via `POST /v1/artifacts`.
    - Call `POST /v1/environments/:id/deploy` with `Idempotency-Key: K1` -> receive `202 Accepted` + `op_1`.
    - Drain outbox publisher and worker queue.
    - Assert `GET /v1/operations/op_1` returns `status = succeeded`.
    - Assert all steps (`ensure_database`, `migrate`, `deploy_worker`, etc.) are `succeeded`.
  - **`TestDeploySandbox_IdempotentRetry`:**
    - Call deployment API twice with same idempotency key.
    - Verify identical `op_1` is returned.
    - Verify environment busy state does not cause false rejection.
  - **`TestDeploySandbox_WorkerCrashAndResumption`:**
    - Simulate worker crash after Step 3 (`migrate`).
    - Start fresh worker.
    - Verify operation resumes from Step 4 (`upload_assets`) without re-running Step 3 migrations.
  - **`TestDeploySandbox_StaleWorkerFencedOut`:**
    - Force worker lease expiration.
    - Secondary worker acquires operation with generation `2`.
    - Primary worker wakes up and attempts to update checkpoint with generation `1`.
    - Assert write is rejected and primary worker exits cleanly.
  - **`TestDeploySandbox_CrossWorkspaceIsolation`:**
    - User in Workspace A attempts to deploy or inspect App in Workspace B.
    - Assert request returns `404 Not Found` without disclosing app existence.

---

## 5. Verification & Acceptance Criteria

1. **Automated Suite Execution:**
   - `make test` starts PostgreSQL via Testcontainers, executes all integration tests serially, and tears down cleanly.
2. **Deterministic Resiliency:**
   - Run the test suite 5 times sequentially (`go test -count=5 ./tests/integration/...`). All runs must pass without flakiness or orphaned containers.
3. **Contract Checks:**
   - All tests assert public resource ID prefixes (`app_...`, `op_...`, `dep_...`) and `Request-Id` response headers.
