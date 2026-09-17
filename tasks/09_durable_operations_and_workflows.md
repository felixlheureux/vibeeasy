# Task 09: Durable Operations Engine & Sandbox Deployment Workflow

**Target Milestone:** Checkpoint 1  
**Architecture References:** Sections 11, 12, 13, 14, 15, 69, 70  
**Prerequisites:** Task 05, Task 06, Task 07, Task 08  

---

## 1. Objective

Implement the durable operations state machine (`internal/operations`), persistent step checkpoints (`operation_steps`), deployment tracking (`deployments`), the explicit Go sandbox deployment workflow engine, lease-fenced progress commits, post-deployment health probes, and reconciliation for ambiguous provider outcomes.

---

## 2. Technical Requirements & Invariants

### 2.1 Operations & Deployments Domain Separation
1. **Deployment (`dep_...`):** The durable platform product entity representing an artifact deployed to an environment.
2. **Operation (`op_...`):** The long-running asynchronous workflow executing the work.
3. **Environment Mutex Invariant:**
   - Only ONE active mutating operation may execute against an environment at any time.
   - Guarded by PostgreSQL transaction setting `environments.is_busy = true` and `environments.active_operation_id = op.id`.

### 2.2 Sandbox Deployment Workflow Execution Sequence
```text
Phase 1: validate_artifact    (Verify artifact exists, matches workspace, status == ready)
Phase 2: ensure_database      (Ensure Cloudflare D1 exists; resolve logical binding)
Phase 3: migrate              (Inspect D1 _vibeeasy_migrations, check hashes, apply SQL)
Phase 4: upload_assets        (Create asset session, stream delta static assets)
Phase 5: deploy_worker        (Deploy user Worker bundle with resolved bindings to WfP)
Phase 6: health_check         (Probe deployed sandbox URL with GET request, verify 200)
Phase 7: complete             (Mark deployment active, environment is_busy = false, operation succeeded)
```

### 2.3 Resilient Step Checkpointing & Lease Fencing
1. **Fenced Updates:** Every step completion and phase transition must execute under the active lease generation:
   ```sql
   UPDATE operations
   SET current_phase = ?, status = ?
   WHERE id = ? AND lease_owner = ? AND lease_generation = ?
   ```
2. **Resume From Checkpoint:** When a worker restarts after a crash, it reads `operation_steps` where `status = 'succeeded'` and skips already completed phases.
3. **Reconciliation:** If a Cloudflare mutation fails with `needs_reconciliation` (e.g. timeout after upload request was sent), the workflow probes Cloudflare script state before retrying.
4. **Cancellation:** Workflows check `cancellation_requested` at each step boundary. If true, safely exit with `status = 'cancelled'`.

---

## 3. Database Migration & Package Layout

```text
migrations/
├── 00008_create_operations_and_steps.sql
└── 00009_create_deployments.sql
internal/
├── operations/
│   ├── model.go
│   ├── service.go
│   ├── store.go
│   └── store_test.go
└── deployments/
    ├── model.go
    ├── service.go
    ├── workflow.go
    ├── probe.go
    └── workflow_test.go
```

---

## 4. Implementation Subtasks

- [x] **9.1 Create Migrations `00008` and `00009`:**
  ```sql
  -- +goose Up
  CREATE TABLE operations (
      id UUID PRIMARY KEY,
      type VARCHAR(100) NOT NULL,
      workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      app_id UUID NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
      environment_id UUID NOT NULL REFERENCES environments(id) ON DELETE CASCADE,
      status VARCHAR(50) NOT NULL DEFAULT 'pending',
      current_phase VARCHAR(100) NOT NULL DEFAULT 'initialized',
      idempotency_key VARCHAR(255),
      requested_by VARCHAR(100) NOT NULL,
      requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      started_at TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      waiting_reason VARCHAR(255),
      error_code VARCHAR(100),
      error_message TEXT,
      workflow_version INT NOT NULL DEFAULT 1,
      cancellation_requested BOOLEAN NOT NULL DEFAULT FALSE,
      attempt INT NOT NULL DEFAULT 0,
      max_attempts INT NOT NULL DEFAULT 5,
      next_run_at TIMESTAMPTZ,
      lease_owner VARCHAR(100),
      lease_expires_at TIMESTAMPTZ,
      lease_generation INT NOT NULL DEFAULT 0
  );
  CREATE INDEX idx_operations_env_active ON operations (environment_id)
  WHERE status IN ('pending', 'running', 'waiting');

  CREATE TABLE operation_steps (
      id UUID PRIMARY KEY,
      operation_id UUID NOT NULL REFERENCES operations(id) ON DELETE CASCADE,
      name VARCHAR(100) NOT NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'pending',
      attempt INT NOT NULL DEFAULT 0,
      started_at TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      heartbeat_at TIMESTAMPTZ,
      error_code VARCHAR(100),
      input JSONB,
      output JSONB,
      CONSTRAINT uq_operation_steps_op_name UNIQUE (operation_id, name)
  );

  CREATE TABLE deployments (
      id UUID PRIMARY KEY,
      workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      app_id UUID NOT NULL REFERENCES apps(id) ON DELETE CASCADE,
      environment_id UUID NOT NULL REFERENCES environments(id) ON DELETE CASCADE,
      artifact_id UUID NOT NULL REFERENCES artifacts(id),
      status VARCHAR(50) NOT NULL DEFAULT 'pending',
      url VARCHAR(500),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      deployed_at TIMESTAMPTZ
  );
  -- +goose Down
  DROP TABLE deployments;
  DROP TABLE operation_steps;
  DROP TABLE operations;
  ```

- [x] **9.2 Implement Operations Service (`internal/operations/service.go`):**
  - Query operation by ID: `Get(ctx, actor, id) (*Operation, error)`.
  - List operation steps: `GetSteps(ctx, actor, operationID) ([]Step, error)`.
  - Enforce tenant workspace isolation.

- [x] **9.3 Implement Deployment Workflow Engine (`internal/deployments/workflow.go`):**
  - Implement sequential execution of phases:
    1. `ExecutePhaseValidateArtifact`
    2. `ExecutePhaseEnsureDatabase`
    3. `ExecutePhaseMigrate`
    4. `ExecutePhaseUploadAssets`
    5. `ExecutePhaseDeployWorker`
    6. `ExecutePhaseHealthCheck` (probing deployed URL)
    7. `ExecutePhaseFinalize`
  - Fenced checkpoint helper committing step status, updating `operations.current_phase`, and pulsing heartbeat.

- [x] **9.4 Implement Health Probe (`internal/deployments/probe.go`):**
  - HTTP GET with timeout (e.g. 5 seconds), retrying up to 3 times.
  - Return `CodeHealthCheckFailed` if endpoint returns non-2xx status code.

- [x] **9.5 Implement Crash Recovery Logic:**
  - Upon lease acquisition, load all existing step records for the operation.
  - Resume from the first step where `status != 'succeeded'`.

---

## 5. Verification & Acceptance Criteria

1. **Happy Path Workflow Test:**
   - Execute workflow against mock Cloudflare provider.
   - Verify all 6 steps transition from `pending` -> `running` -> `succeeded`.
   - Verify deployment status becomes `active` and operation status becomes `succeeded`.
2. **Crash & Resumption Test:**
   - Run workflow up to Step 3 (`migrate`), commit step, then simulate process crash / kill.
   - Start fresh worker, re-acquire lease.
   - Verify worker resumes directly from Step 4 (`upload_assets`) without re-applying migrations.
3. **Stale Lease Fencing Test:**
   - Worker holding expired generation cannot commit step completion.
