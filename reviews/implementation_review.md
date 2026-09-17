# Deep Implementation Review: VibeEasy Platform (Tasks 00 to 14)

**Repository:** `github.com/vibeeasy/platform`  
**Primary Source of Truth:** `AGENTS.md`  
**Target Milestone:** Checkpoint 1 Validation & Preparation for Checkpoint 2  

---

## Executive Verdict

**Assessment: `continue after a few fixes`**

The repository represents an impressive, high-discipline first pass that gets the foundational shape of the architecture right:
1. **The vertical-slice modular monolith structure is clean and respected.** There is no layer drift into generic horizontal patterns (`controllers/`, `repositories/`, `models/`).
2. **PostgreSQL is treated as the source of truth.** Foreign keys, partial indexes, unique constraints, and the transactional outbox commit atomically with domain state.
3. **The local development runtime is genuinely cross-process.** The PostgreSQL dev queue uses atomic `SKIP LOCKED` queries rather than in-memory channels.
4. **Content-addressed artifact ingestion is solid.** Gzip tarball streaming, hashing, manifest schema validation, and path traversal guards are well executed.
5. **The Testcontainers PostgreSQL harness is first-class.** The snapshot-isolated template database cloning (`TEMPLATE vibeeasy_template`) is clean, fast, and ensures zero shared state.

However, beneath the clean surface, there are **critical distributed-systems correctness bugs, tenant-isolation collisions, and boundary leaks** that must be resolved before proceeding to Checkpoint 2 and beyond. In particular:
- Cloudflare resource naming truncates UUIDv7 timestamp bits, causing separate applications to collide and overwrite each other's databases and scripts.
- Worker leases are never extended with heartbeats, queue errors ACK messages prematurely, and there is no lease recovery scanner.
- Mid-deployment failures and cancellations leave environments permanently locked (`is_busy = true`) or allow stale workers to unlock newer deployments.
- Several MCP tools discard idempotency keys, and the MCP agent documentation (`SKILL.md`) is out of sync with actual tool names.
- The Cloudflare WfP script deployment adapter assigns the script reader to `_` and sends an empty body to Cloudflare.

---

# 1. Findings Organized by Severity

---

## Critical Severity

### 1. Cross-Tenant Cloudflare Resource Collision via UUIDv7 Prefix Truncation
- **File / Package:** [`internal/deployments/workflow.go:259`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L259), [`internal/providers/cloudflare/d1.go:15`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/d1.go#L15), [`internal/providers/cloudflare/fake_client.go:49`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/fake_client.go#L49)
- **Specific Implementation Issue:**
  Cloudflare D1 database names and Worker script names are generated using:
  ```go
  scriptName := fmt.Sprintf("app_%s_sandbox", dep.AppID.String()[:8])
  dbName := fmt.Sprintf("d1_vibeeasy_%s_%s", appID.String()[:8], envName)
  ```
  `appID` is a UUIDv7. In the string representation of UUIDv7 (`0191eb73-xxxx-7xxx-...`), the first 32 bits (the first 8 hex characters) are the high bits of the Unix millisecond timestamp.
- **Why It Matters & Failure Scenario:**
  Two applications created within the same **65.5-second timestamp window** share the exact same 8-character prefix. If Workspace A creates an app and Workspace B creates an app 10 seconds later, both apps get identical D1 database names (`d1_vibeeasy_0191eb73_sandbox`) and identical Worker script names (`app_0191eb73_sandbox`). When Workspace B deploys, it **overwrites Workspace A's live Worker code** and binds to **Workspace A's D1 database**, causing total data leakage and corruption across workspaces.
- **Recommended Fix:**
  Provider resource names must use the full, unique entity identity (e.g., using canonical Crockford Base32 ID encoding without prefix, or the full UUIDv7 stripped of hyphens):
  ```go
  dbName := fmt.Sprintf("d1_%s_%s", id.Encode(appID), envName)
  scriptName := fmt.Sprintf("app_%s_%s", id.Encode(appID), envName)
  ```
- **Must be fixed before continuing:** **YES (Mandatory before any multi-app or cloud deployment).**

---

### 2. Stale Worker Clears Newer Worker's Environment Lock on Failure
- **File / Package:** [`internal/deployments/workflow.go:392-408`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L392-L408)
- **Specific Implementation Issue:**
  In `failOperation`:
  ```go
  op := new(operations.Operation)
  if err := e.db.NewSelect().Model(op).Where("id = ?", ec.OperationID).Scan(ctx); err == nil {
      _, _ = e.db.NewUpdate().
          Table("environments").
          Set("is_busy = false").
          Set("active_operation_id = NULL").
          Where("id = ?", op.EnvironmentID).
          Exec(ctx)
  }
  _ = e.operationsStore.CheckpointStep(...)
  ```
- **Why It Matters & Failure Scenario:**
  1. Worker A claims generation 1 for `op_1` on environment `env_1`.
  2. Worker A pauses (GC pause or network stall). Its 30-second lease expires.
  3. Worker B claims generation 2 for `op_1` (or another deployment begins). `env_1.active_operation_id` is now held by Worker B.
  4. Worker A wakes up and encounters a network failure on Cloudflare. Worker A calls `failOperation`.
  5. Worker A executes `UPDATE environments SET is_busy = false, active_operation_id = NULL WHERE id = op.EnvironmentID` **without checking lease generation or active operation ID**.
  6. The environment lock is now released while Worker B is actively mutating Cloudflare. A third deployment (`op_2`) can now be accepted and run concurrently against the same environment.
  7. Furthermore, the error returned by `CheckpointStep` on line 403 is discarded with `_ =`, completely ignoring fence rejections.
- **Recommended Fix:**
  Unlocking the environment upon operation failure must be conditional on matching `active_operation_id = op.ID` and must occur inside the same atomic, fenced transaction that marks the operation `failed`:
  ```sql
  UPDATE environments 
  SET is_busy = false, active_operation_id = NULL 
  WHERE id = ? AND active_operation_id = ?;
  ```
- **Must be fixed before continuing:** **YES.**

---

### 3. Nested, Non-Atomic Completion Transaction Causes Environment Deadlock
- **File / Package:** [`internal/deployments/workflow.go:320-370`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L320-L370), [`internal/operations/store.go:44`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go#L44)
- **Specific Implementation Issue:**
  In Phase 7 (`complete`):
  ```go
  return database.RunInTx(ctx, e.db, func(ctx context.Context, tx bun.Tx) error {
      // 1. Update deployment to active
      // 2. Mark previous deployments superseded
      // 3. Set environments.is_busy = false
      // 4. Checkpoint operation complete
      err = e.operationsStore.CheckpointStep(...) // <--- BUG
  })
  ```
  `e.operationsStore.CheckpointStep` does **not** accept `tx`. Inside `CheckpointStep`:
  ```go
  return database.RunInTx(ctx, s.db, func(ctx context.Context, tx bun.Tx) error { ... })
  ```
  It opens a second, independent transaction on `s.db`!
- **Why It Matters & Failure Scenario:**
  - **Connection pool starvation / deadlock:** If the database connection pool has 1 max open connection (common in tests or low-concurrency worker configurations), the outer transaction holds the only connection, and the inner `RunInTx` deadlocks waiting for a free connection.
  - **Dual-write split brain:** The inner transaction commits `operation.status = 'succeeded'` independently. If the process crashes or the outer transaction fails before committing, the operation is committed as `succeeded`, but the deployment is still `pending` and `environments.is_busy` is still `true`. Because `AcquireLease` filters on `status IN ('pending', 'running')`, the operation can never be re-claimed. The environment is permanently jammed.
- **Recommended Fix:**
  Refactor `CheckpointStep` to accept an optional `bun.IDB` (or `bun.Tx`) so the operation completion, deployment status update, and environment unlock commit in a single, atomic database transaction.
- **Must be fixed before continuing:** **YES.**

---

## High Severity

### 4. Absence of Heartbeat Loop Causes Operations >30s to Be Stolen
- **File / Package:** [`internal/worker/consumer.go:92-106`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/consumer.go#L92-L106), [`internal/worker/lease.go:88`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/lease.go#L88), [`internal/operations/store.go:46-52`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go#L46-L52)
- **Specific Implementation Issue:**
  `LeaseManager.ExtendLease` exists, but has **zero production callers**—it is only invoked in unit tests. Furthermore, intermediate phase checkpoints in `CheckpointStep` do not update `lease_expires_at`:
  ```go
  upd := tx.NewUpdate().Model((*Operation)(nil)).
      Set("current_phase = ?", currentPhase).
      Where("id = ?", opID).
      Where("lease_owner = ?", leaseOwner).
      Where("lease_generation = ?", leaseGen)
  ```
- **Why It Matters & Failure Scenario:**
  The lease acquired by the worker is pinned to 30 seconds (`NewLeaseManager(db, ..., 30*time.Second)`). If building/migrating/deploying/probing takes 31 seconds, the lease expires. A second worker claims the operation with generation 2. When Worker 1 finishes its final step, it is fenced out.
- **Recommended Fix:**
  1. Start a managed background heartbeat goroutine in `consumer.go` during workflow execution that calls `ExtendLease` every 10 seconds.
  2. Have `CheckpointStep` also refresh `lease_expires_at = NOW() + duration`.
- **Must be fixed before continuing:** **YES.**

---

### 5. Missing Lease Recovery Loop & Premature Queue Acknowledgment
- **File / Package:** [`internal/worker/consumer.go:66-73`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/consumer.go#L66-L73), [`internal/worker/engine.go:51-84`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/engine.go#L51-L84)
- **Specific Implementation Issue:**
  In `consumer.go`:
  ```go
  gen, err := c.leaseManager.AcquireLease(ctx, opID)
  if err != nil {
      c.logger.Debug("could not acquire lease ...")
      return nil // <--- Returns nil, ACK-ing message!
  }
  ```
  And in `engine.go`, only 3 loops are started: Publisher, Scheduler, and Consumer. `recovery.go` (planned in Task 06 §3) was never created.
- **Why It Matters & Failure Scenario:**
  If a duplicate queue message arrives while Worker 1 is still running, Worker 2 receives the message, fails to acquire the lease (because Worker 1 still holds it), and returns `nil`. The message is acknowledged and deleted from the queue. If Worker 1 crashes 2 seconds later, the lease will eventually expire in PostgreSQL, but **no message remains in the queue, and there is no background recovery scanner to resurrect expired operations**. The operation stays stuck in `running` forever.
- **Recommended Fix:**
  1. Implement `internal/worker/recovery.go`: a periodic loop (every 30s) scanning `SELECT id FROM operations WHERE status IN ('pending', 'running') AND lease_expires_at < NOW()`, re-enqueuing an outbox event.
  2. Do not return `nil` in `processMessage` if the error is transient.
- **Must be fixed before continuing:** **YES.**

---

### 6. Cloudflare WfP Dispatch Adapter Drops Script Body and Bindings
- **File / Package:** [`internal/providers/cloudflare/dispatch.go:27-35`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/dispatch.go#L27-L35)
- **Specific Implementation Issue:**
  ```go
  reader := io.NopCloser(bytes.NewReader(req.ScriptContent))
  _ = reader

  _, err := c.client.WorkersForPlatforms.Dispatch.Namespaces.Scripts.Update(
      ctx,
      req.DispatchNamespace,
      req.ScriptName,
      params,
  )
  ```
- **Why It Matters & Failure Scenario:**
  `req.ScriptContent` is converted to a reader and discarded (`_ = reader`). `params` is passed with only `AccountID`. The actual Worker JavaScript code and the `req.D1Databases` bindings are **never transmitted to Cloudflare**. Against real Cloudflare, script updates fail or deploy blank scripts without database bindings.
- **Recommended Fix:**
  Construct the multipart upload payload using the Cloudflare SDK's multipart script update methods, attaching both the script content and metadata bindings (D1 bindings, compatibility flags).
- **Must be fixed before continuing:** **YES (Before Checkpoint 1 Real Cloudflare validation).**

---

### 7. Fake Cloudflare Client Duplicates Migration Ledger Logic
- **File / Package:** [`internal/providers/cloudflare/migrations.go:107-112`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/migrations.go#L107-L112), [`internal/providers/cloudflare/fake_client.go:124-175`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/fake_client.go#L124-L175)
- **Specific Implementation Issue:**
  `getAppliedMigrations` checks:
  ```go
  sdkClient, ok := client.(*SDKClient)
  if !ok {
      return nil, nil
  }
  ```
  Because `client.ExecuteSQL` does not support querying rows, `getAppliedMigrations` refuses to run against any non-SDK client. To make tests pass, `FakeClient` implemented a completely separate, duplicate copy of `ApplyMigrations` in `fake_client.go`.
- **Why It Matters & Maintenance Problem:**
  This directly violates `AGENTS.md §4` ("no duplicate sources of truth"). Checksum verification, ledger recording, and error strings are implemented twice. If migration ledger behavior is updated, tests running against `FakeClient` will not test the real ledger verification algorithm in `migrations.go`.
- **Recommended Fix:**
  Add `QuerySQL(ctx, dbID, sql string) ([]map[string]any, error)` to the `cloudflare.Client` interface. Have `getAppliedMigrations` consume `client.QuerySQL`. Remove the custom `ApplyMigrations` override from `FakeClient`.
- **Must be fixed before continuing:** **YES.**

---

### 8. `sandbox.reset` MCP Tool Breaks Fencing and Disregards Idempotency
- **File / Package:** [`internal/mcp/tools_deploy.go:60-93`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_deploy.go#L60-L93)
- **Specific Implementation Issue:**
  `sandbox.reset`:
  1. Accepts `idempotency_key` but throws it away.
  2. Directly executes raw SQL on the database from inside an MCP handler:
     ```go
     _, err = s.db.NewUpdate().Table("environments").
         Set("is_busy = false").
         Set("active_operation_id = NULL").
         Where("id = ?", env.ID).Exec(ctx)
     ```
  3. Does **not** cancel or fence the currently active operation.
  4. Does **not** reset the D1 database or drop tables.
  5. Returns `status: "reset_completed"` to the agent.
- **Why It Matters & Failure Scenario:**
  If an operation is hanging, an agent calls `sandbox.reset`. The environment is unlocked in the database, but the worker is still actively running. The agent immediately calls `sandbox.deploy`. Now two workers are concurrently migrating and deploying to the exact same environment.
- **Recommended Fix:**
  Remove `sandbox.reset` from the MCP server until it is implemented as a proper application service (`deployments.Service.ResetSandbox`) that fences the active lease, marks the active operation cancelled, drops/resets the D1 database, and records an audit log.
- **Must be fixed before continuing:** **YES.**

---

### 9. Operation Cancellation Permanently Strands the Environment
- **File / Package:** [`internal/deployments/workflow.go:373-382`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L373-L382), [`internal/operations/service.go:63-86`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/service.go#L63-L86)
- **Specific Implementation Issue:**
  When `operations.Service.Cancel` is called, it sets `cancellation_requested = true`. At step boundaries in `workflow.go`, `checkCancellation` runs:
  ```go
  if op.CancellationRequested {
      return apperror.New(apperror.CodeInvalidState, "workflow execution cancelled")
  }
  ```
  The workflow returns an error without setting `operation.status = 'cancelled'`, without setting `deployment.status = 'cancelled'`, and without unlocking `environments.is_busy = false`.
- **Why It Matters & Failure Scenario:**
  The worker consumer receives an error, so the message is retried or abandoned. The operation remains in `running` or `pending` with `cancellation_requested = true`, and the environment remains permanently locked (`is_busy = true`). No further deployments can be initiated.
- **Recommended Fix:**
  When cancellation is detected, transition the operation to `StatusCancelled`, set deployment to `StatusCancelled`, and release `environments.is_busy = false` within an atomic fenced transaction.
- **Must be fixed before continuing:** **YES.**

---

## Medium Severity

### 10. `SKILL.md` Agent Contract Is Out of Sync with Implemented MCP Tools
- **File / Package:** [`agent/skill/SKILL.md:26-36`](file:///Users/felix/Workspace/vibeeasy/platform/agent/skill/SKILL.md#L26-L36)
- **Specific Implementation Issue:**
  - `SKILL.md` documents `artifacts.create` and `artifacts.finalize`. The actual MCP tool is named `artifacts.upload` ([`internal/mcp/tools_artifacts.go:27`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_artifacts.go#L27)).
  - `SKILL.md` documents `apps.health` as taking no arguments (`None`). The actual tool implementation requires `app_id` and `environment_id` ([`internal/mcp/tools_apps.go:26-29`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_apps.go#L26-L29)).
  - `SKILL.md` documents `apps.create` taking `{name, slug}` without `idempotency_key`, but [`internal/mcp/tools_apps.go:36`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_apps.go#L36) rejects the call if `idempotency_key` is missing.
- **Why It Matters:** An AI coding agent reading `SKILL.md` will fail on its first attempt to interact with the platform.
- **Recommended Fix:** Update `SKILL.md` to reflect the actual tool registry and required argument schemas.

---

### 11. Idempotency Key Ignored in `apps.create` and `artifacts.upload`
- **File / Package:** [`internal/mcp/tools_apps.go:36-43`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_apps.go#L36-L43), [`internal/mcp/tools_artifacts.go:30-57`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_artifacts.go#L30-L57), [`internal/apps/service.go:38`](file:///Users/felix/Workspace/vibeeasy/platform/internal/apps/service.go#L38)
- **Specific Implementation Issue:**
  Both MCP tools check `if args.IdempotencyKey == "" { return error }`, but then pass the request to underlying services (`apps.Service.Create` and `artifacts.Service.Upload`) that do not take or use the key.
- **Why It Matters:** If an agent retries `apps.create` with the same key, it receives a 409 `APP_SLUG_ALREADY_EXISTS` error rather than replaying the created app response.
- **Recommended Fix:** Pass `IdempotencyKey` into `apps.CreateAppCommand` and execute via `idempotency.Execute`.

---

### 12. Log Search Bypasses Application Service Layer
- **File / Package:** [`internal/providers/cloudflare/api.go:35-78`](file:///Users/felix/Workspace/vibeeasy/platform/internal/providers/cloudflare/api.go#L35-L78), [`internal/mcp/tools_logs.go:24-56`](file:///Users/felix/Workspace/vibeeasy/platform/internal/mcp/tools_logs.go#L24-L56)
- **Specific Implementation Issue:**
  There is an HTTP handler registered inside `internal/providers/cloudflare/api.go`. Both the HTTP handler and the MCP tool handler in `tools_logs.go` independently perform app lookup, tenant authorization, parameter validation, and call `cfClient.SearchLogs`.
- **Why It Matters:** Violates `AGENTS.md §4 & §13`: HTTP and MCP must call the same domain application service. Providers must not contain HTTP handlers.
- **Recommended Fix:** Create a domain service in `internal/apps` (or `internal/observability`): `func (s *Service) SearchLogs(...) ([]LogEntry, error)`. Point both HTTP and MCP to this service.

---

### 13. Acceptance Test JSON Mismatch Masked Silent Assertion Failures
- **File / Package:** [`tests/acceptance/crash_recovery_test.go:141-157`](file:///Users/felix/Workspace/vibeeasy/platform/tests/acceptance/crash_recovery_test.go#L141-L157)
- **Specific Implementation Issue:**
  The test struct decodes:
  ```go
  var stepsList struct {
      Data []struct {
          StepName string `json:"step_name"`
          ...
      }
  }
  ```
  The API response JSON emits `"name"`, not `"step_name"`. As a result, `s.StepName` was always `""`. The assertion `if s.StepName == "ensure_database"` never fired, and the test passed without validating step preservation.
- **Why It Matters:** The test was a false positive and did not prove checkpoint preservation.
- **Recommended Fix:** Correct the struct tag to `json:"name"`. Also fix the key check to `"d1_database_id"`.

---

### 14. Phase 4 (`upload_assets`) Is an Unimplemented Stub
- **File / Package:** [`internal/deployments/workflow.go:220-235`](file:///Users/felix/Workspace/vibeeasy/platform/internal/deployments/workflow.go#L220-L235)
- **Specific Implementation Issue:**
  Phase 4 executes no code; it immediately marks `PhaseUploadAssets` as succeeded.
- **Why It Matters:** While acceptable as an interim stub for Checkpoint 1, the manifest inspection verifies static assets, but the assets are never uploaded to Cloudflare.
- **Recommended Fix:** Explicitly document this as an intended Checkpoint 1 simplification or implement Cloudflare KV / Workers static asset upload.

---

### 15. Local Dev API Binds to All Interfaces (`:8080`) with Permissive Dev Auth
- **File / Package:** [`cmd/api/main.go:73`](file:///Users/felix/Workspace/vibeeasy/platform/cmd/api/main.go#L73), [`internal/platform/identity/dev_auth.go:73`](file:///Users/felix/Workspace/vibeeasy/platform/internal/platform/identity/dev_auth.go#L73)
- **Specific Implementation Issue:**
  The HTTP server binds to `fmt.Sprintf(":%d", cfg.Port)` (all interfaces, `0.0.0.0`), and development auth accepts arbitrary actor strings (`test-actor:<workspace>:<user>:<role>`).
- **Why It Matters:** Anyone on the local network (LAN) can send unauthenticated requests with admin privileges to the local API.
- **Recommended Fix:** Bind to `127.0.0.1:8080` by default in development mode.

---

## Low Severity / Cleanup

### 16. Duplicate `Operation` and `OperationStatus` in `internal/worker`
- **File / Package:** [`internal/worker/lease.go:18-39`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/lease.go#L18-L39), [`internal/operations/model.go:24-60`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/model.go#L24-L60)
- **Specific Implementation Issue:**
  `internal/worker/lease.go` defines its own `type Operation struct` and `type OperationStatus string`, duplicating the authoritative model in `internal/operations/model.go`.
- **Recommended Fix:** Have `internal/worker` import and use `operations.Operation` and `operations.Status*`.

### 17. Duplicate Sentinel Error `ErrFencedOut`
- **File / Package:** [`internal/worker/lease.go:16`](file:///Users/felix/Workspace/vibeeasy/platform/internal/worker/lease.go#L16), [`internal/operations/store.go:15`](file:///Users/felix/Workspace/vibeeasy/platform/internal/operations/store.go#L15)
- **Specific Implementation Issue:** Two identical `var ErrFencedOut = errors.New(...)` declarations exist in separate packages.

### 18. Dead Code in `internal/artifacts/service.go`
- **File / Package:** [`internal/artifacts/service.go:97-105`](file:///Users/felix/Workspace/vibeeasy/platform/internal/artifacts/service.go#L97-L105)
- **Specific Implementation Issue:** `service.go` directly calls `os.Open(tempPath)` instead of using `s.storage.Open(ctx, tempPath)`, bypassing the injected `Storage` interface.

---

# 2. Architecture Drift Report (`AGENTS.md` Compliance)

| Rule / Principle | Status | Notes |
|---|---|---|
| **Authoritative REST API & MCP Parity (§4, §13, §14)** | **Partially Followed** | REST and MCP share services for Deploy, Apps, and Operations. However, `sandbox.reset` exists only in MCP; `logs.search` logic is duplicated across both adapters; `apps.create` and `artifacts.upload` discard idempotency keys. |
| **No Duplicate Sources of Truth (§4)** | **Violated** | 1) `Operation` model duplicated in `worker` and `operations`. 2) Migration ledger logic duplicated in `migrations.go` and `fake_client.go`. 3) `ErrFencedOut` declared in two packages. 4) NextActions error mappings duplicated in `http/errors.go` and `mcp/errors.go`. |
| **Durable Operations & Fenced Leases (§4, §11, §12)** | **Partially Followed** | Lease generation monotonic increment works on acquisition and is verified during checkpoints. However, no heartbeat loop exists (leases expire after 30s during long tasks), and stale workers can clear environment locks upon failure. |
| **Transactional Outbox Bridge (§4, §13)** | **Followed Well** | Mutating operations (`DeploySandbox`, `Scheduler`) commit state and outbox events within the exact same database transaction. |
| **PostgreSQL Dev Queue (§4, §14)** | **Followed Well** | Truly cross-process, uses `FOR UPDATE SKIP LOCKED`, durable across process restarts. |
| **Content-Addressed Ready Artifacts (§4, §17, §18)** | **Followed Well** | Artifacts are streamed, hashed, inspected, and marked `ready` before any deployment can be accepted. Logical bindings are enforced. |
| **Database Integration Testing with Testcontainers (§4, §26)** | **Followed Well** | Integration tests use real Testcontainers PostgreSQL with Goose migrations from zero. No repository mocks or SQLite substitutes. |
| **Domain Logic Independence from HTTP/Echo (§4)** | **Followed Well** | Domain packages return pure Go errors or typed `apperror.Error`. No Echo types leak into services. |
| **Provider Capability Abstraction (§11)** | **Partially Followed** | `cloudflare.Client` is capability-oriented, but `deployments/workflow.go` hardcodes provider strings (`platform-dev`, `vibeeasy.dev`) and truncated ID logic. |

---

# 3. Human Maintainability Report

- **Single Source of Truth:**
  The codebase has high adherence in data storage and schema migrations. However, maintenance problems exist where business logic has drifted into multiple copies:
  - **Migration ledger checking:** If the migration checksum comparison changes, an engineer must remember to update both `internal/providers/cloudflare/migrations.go` and `internal/providers/cloudflare/fake_client.go`.
  - **Error NextActions:** `internal/platform/http/errors.go` and `internal/mcp/errors.go` contain diverging copies of remediation actions.
- **Conceptual Surface Area:**
  The conceptual surface area is **very small and appropriate**. There are no heavy DI containers, reflection engines, or dynamic workflow DSLs. A Go engineer can read `internal/bootstrap/bootstrap.go` and trace the entire dependency graph in under 5 minutes.
- **Naming & ID Conventions:**
  Resource prefixing (`app_`, `env_`, `art_`, `dep_`, `op_`) is consistent across all API and MCP boundaries. ID parsing cleanly rejects invalid prefixes with `INVALID_ID`.
- **Package Ownership:**
  Package responsibilities are intuitive:
  - `internal/apps` owns apps and environments.
  - `internal/artifacts` owns archives, manifests, and tarball inspection.
  - `internal/deployments` owns deployment mutations, probes, and the workflow engine.
  - `internal/operations` owns durable steps and operations queries.
  The only boundary violation is `internal/providers/cloudflare/api.go` hosting an HTTP handler.

---

# 4. Critical Path Trace (Deployment Execution)

Let us trace a sandbox deployment from entry to completion:

```text
1. POST /v1/environments/env_.../deploy (or MCP sandbox.deploy)
   ├── Handler parses and validates IDs (env_..., art_...)
   ├── Resolves actor from Bearer auth context
   └── Calls deployments.Service.DeploySandbox
```
- **Idempotency & DB Transaction:**
  - `DeploySandbox` computes the request fingerprint (incorporating `target_resource_id: env_...`).
  - Queries `idempotency_records` table. If found, replays the cached `DeployResult` **before** evaluating environment busy state. (Robust).
  - Starts PostgreSQL transaction:
    - Atomically sets `environments.is_busy = true, active_operation_id = op_... WHERE is_busy = false`. If 0 rows, returns 409 `ENVIRONMENT_BUSY`. (Robust).
    - Inserts `deployments` row (`status = 'pending'`).
    - Inserts `operations` row (`status = 'pending'`, `current_phase = 'initialized'`).
    - Enqueues event into `outbox_events` (`operation.created`).
    - Saves `idempotency_records` row.
  - Transaction commits. Returns 202 Accepted with `op_...` immediately. (Robust).

```text
2. Outbox & Queue Transport
   ├── Background Publisher scans outbox_events (status = 'pending')
   ├── Dispatches payload to DevQueue (or SQS)
   └── Updates outbox_events (status = 'published')
```
- **Delivery:**
  - `DevQueue.Consume` claims message using `SELECT ... FOR UPDATE SKIP LOCKED` and sets 30s claim expiry. (Robust).

```text
3. Worker Lease Claim & Workflow Execution
   ├── Consumer calls LeaseManager.AcquireLease
   ├── UPDATE operations SET lease_generation = lease_generation + 1, status = 'running' ...
   └── Dispatches to deployments.WorkflowEngine.Execute
```
- **Failure/Recovery Gaps in Workflow:**
  - **No Heartbeat:** If the workflow takes >30s, the lease expires. A second worker steals the job.
  - **Phase 1 (`validate_artifact`):** Checks artifact status is `ready` and workspace matches. (Robust).
  - **Phase 2 (`ensure_database`):** Ensures D1 database. Stores `d1_database_id` in step output. (Robust, but uses truncated UUID prefix).
  - **Phase 3 (`migrate`):** Applies SQL migrations. Checkpoints succeeded step. (Robust).
  - **Phase 4 (`upload_assets`):** Unimplemented stub. Checkpoints succeeded immediately.
  - **Phase 5 (`deploy_worker`):** Cloudflare WfP SDK call discards script content reader. The script becomes live immediately on Cloudflare without pre-activation isolation.
  - **Phase 6 (`health_check`):** Probes URL 3 times with 200ms backoff. If failed, calls `failOperation`.
  - **Phase 7 (`complete`):** Outer transaction updates deployment active and unlocks environment; calls `CheckpointStep`, which starts a **nested inner transaction on the database pool**, risking pool deadlocks or split-brain commits.

---

# 5. Tests Audit

### What is covered through HTTP & Real Postgres:
- `TestAPI_AppsLifecycle`: Creation, unique slug conflicts, ID prefix validation, cursor pagination.
- `TestAPI_ArtifactsLifecycleAndDeduplication`: Gzip upload, SHA256 deduplication, manifest validation.
- `TestDeploySandbox_HappyPath`: End-to-end HTTP deployment, outbox flush, worker execution, step checkpoints polling.
- `TestDeploySandbox_IdempotentRetry`: Concurrent duplicate deployment requests returning identical operation IDs without busy-state errors.
- `TestDeploySandbox_CrossWorkspaceIsolation`: Cross-tenant 404 access restrictions.
- `TestAcceptance_Scenario2_SchemaEvolutionAndMigrationPreservation`: TestBoard v1 deployment, seeding note data, v2 deployment with column addition, verifying data preservation.

### Where Mocks / Fakes are Introduced:
- **Cloudflare API:** `FakeClient` is used for all tests. This is appropriate for local testing, but `FakeClient` duplicated the migration ledger checking instead of letting `migrations.go` run against simulated SQL.
- **Probe Client:** `newMockProbeClient()` intercepts all HTTP requests and returns 200 OK. This masks broken routing or failed Workers.

### Are We Mocking Our Own Layers?
- **No.** The integration and acceptance tests execute real Echo routes, real middleware, real domain services, real Bun queries, and real PostgreSQL via Testcontainers. There are no repository mocks.
- Exception: `internal/platform/idempotency/idempotency_test.go` re-implemented `Execute` inside the test with an in-memory map rather than testing the real `idempotency.Execute` function.

### Recommended Smallest Set of Tests for Maximum Confidence:
1. **Concurrent Same-Key HTTP Deployment Test:** Two goroutines simultaneously posting `/v1/environments/:id/deploy` with identical keys. Assert exactly one operation created and both receive identical 202 responses.
2. **UUIDv7 Tenant Isolation Test:** Create App 1 in Workspace A and App 2 in Workspace B within the same second. Verify they receive completely different Cloudflare database names and script names.
3. **Mid-Workflow Lease Takeover Test:** Run a workflow with an artificial 35-second sleep in Phase 3. Verify that Worker 1 heartbeats and retains ownership, or that a stale worker cannot checkpoint if preempted.
4. **Real Cloudflare WfP Smoke Test:** A test enabled only when `CLOUDFLARE_ENABLED=true` that deploys a real script and D1 database to a development dispatch namespace and probes the live Worker.

---

# 6. Simplification Opportunities

1. **Eliminate `internal/worker/Operation` Model:**
   Delete `Operation` and `OperationStatus` in `internal/worker/lease.go`. Directly use `operations.Operation` and `operations.Status*`. Eliminates 30 lines of duplicate code.
2. **Remove `internal/providers/cloudflare/api.go`:**
   Move log searching into `internal/apps/service.go`. Eliminates provider-level HTTP handlers and removes duplicate authorization in `tools_logs.go`.
3. **Remove `sandbox.reset` from MCP Until Implemented:**
   The current tool does not reset anything; it just runs an unsafe `UPDATE environments SET is_busy = false`. Removing it prevents agents from inducing split-brain states.
4. **Unify `ErrFencedOut`:**
   Consolidate into `internal/operations/store.go` and delete the declaration in `internal/worker/lease.go`.

---

# Summary Checklist Before Checkpoint 2

| Task | Item | Urgency |
|---|---|---|
| **08 / 09** | Replace `appID.String()[:8]` with unique ID encoding in database/script naming | **Immediate** |
| **09** | Make Phase 7 completion checkpoint participate in the outer database transaction | **Immediate** |
| **09** | Make `failOperation` conditional on matching `active_operation_id` | **Immediate** |
| **06 / 09** | Add background lease heartbeat loop to worker consumer | **Immediate** |
| **06** | Implement `internal/worker/recovery.go` scanner for expired operations | **High** |
| **08** | Attach script content and D1 bindings in `cloudflare/dispatch.go` | **High** |
| **14** | Sync `SKILL.md` tool names (`artifacts.upload`, `apps.health` args) | **High** |
| **08** | Remove duplicate migration ledger checking from `FakeClient` via `QuerySQL` | **Medium** |
| **05 / 10** | Wire `idempotency.Execute` into `apps.Service.Create` | **Medium** |
| **12** | Fix JSON struct tags in acceptance test `crash_recovery_test.go` | **Medium** |
