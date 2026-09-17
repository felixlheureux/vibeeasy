# Task 05: Idempotency Engine, Transactional Outbox & Audit Logging

**Target Milestone:** Checkpoint 1  
**Architecture References:** Sections 17, 35, 68  
**Prerequisites:** Task 02, Task 03, Task 04  

---

## 1. Objective

Implement the service-level idempotency engine (`idempotency_records`), the transactional outbox pattern (`outbox_events`) to eliminate dual-write hazards between PostgreSQL and async job queues, and the persistent audit logging system (`audit_logs`).

---

## 2. Technical Requirements & Invariants

### 2.1 Idempotency Engine
1. **Contract Boundary:** Idempotency is an application-service contract, NOT solely an HTTP middleware feature. Mutating MCP tools supply an explicit `idempotency_key` and must utilize the exact same service logic as HTTP.
2. **Fingerprint Validation:**
   - Compute SHA-256 fingerprint over: `workspace_id` + `target_resource_id` + canonical serialized request payload.
   - Same key + matching fingerprint -> Replay original result (e.g. return same `op_...` / `dep_...`).
   - Same key + differing fingerprint -> Return `apperror.CodeIdempotencyConflict` (`409 Conflict`).
3. **Replay vs Environment Busy Order:**
   - **CRITICAL:** When processing a mutating request, resolve existing idempotency records *after* authorization but *before* checking if the environment is busy (`is_busy`).
   - If an agent's initial request started an operation and the response was dropped by a network timeout, an immediate retry must safely return the running `op_...` instead of falsely failing with `ENVIRONMENT_BUSY`.
4. **Atomic Commit:** The business mutation and the idempotency record are inserted within the same PostgreSQL transaction.

### 2.2 Transactional Outbox
1. **No Dual Writes:** Direct publishing to SQS or the dev queue during a request transaction is forbidden.
2. **Atomic Ingestion:**
   ```sql
   BEGIN;
   INSERT INTO deployments (...);
   INSERT INTO operations (...);
   INSERT INTO outbox_events (id, aggregate_type, aggregate_id, event_type, payload, headers) VALUES (...);
   COMMIT;
   ```
3. **Delivery Independence:** The publisher reads pending outbox events asynchronously and dispatches to the active queue transport (PostgreSQL dev queue locally, AWS SQS in cloud).

### 2.3 Audit Logging
1. Record high-impact actions: deployments, environment configuration changes, secret rotations, domain bindings.
2. Capture `actor_id`, `actor_type` (`human`, `agent`, `system`), `workspace_id`, `request_id`, and structured metadata.

---

## 3. Database Migration & Package Layout

```text
migrations/
├── 00003_create_idempotency_and_outbox.sql
└── 00004_create_audit_logs.sql
internal/
├── platform/
│   ├── idempotency/
│   │   ├── store.go
│   │   ├── fingerprint.go
│   │   └── store_test.go
│   └── outbox/
│       ├── event.go
│       ├── writer.go
│       └── writer_test.go
└── audit/
    ├── service.go
    └── model.go
```

---

## 4. Implementation Subtasks

- [x] **5.1 Create Migration `00003_create_idempotency_and_outbox.sql`:**
  ```sql
  -- +goose Up
  CREATE TABLE idempotency_records (
      id UUID PRIMARY KEY,
      workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      actor_id VARCHAR(100) NOT NULL,
      action VARCHAR(100) NOT NULL,
      key VARCHAR(255) NOT NULL,
      request_fingerprint VARCHAR(64) NOT NULL,
      result_type VARCHAR(50) NOT NULL,
      result_id UUID NOT NULL,
      response_payload JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL,
      CONSTRAINT uq_idempotency_workspace_action_key UNIQUE (workspace_id, action, key)
  );
  CREATE INDEX idx_idempotency_expires ON idempotency_records (expires_at);

  CREATE TABLE outbox_events (
      id UUID PRIMARY KEY,
      aggregate_type VARCHAR(100) NOT NULL,
      aggregate_id UUID NOT NULL,
      event_type VARCHAR(100) NOT NULL,
      payload JSONB NOT NULL,
      headers JSONB,
      status VARCHAR(50) NOT NULL DEFAULT 'pending',
      attempts INT NOT NULL DEFAULT 0,
      published_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX idx_outbox_pending ON outbox_events (created_at) WHERE status = 'pending';
  -- +goose Down
  DROP TABLE outbox_events;
  DROP TABLE idempotency_records;
  ```

- [x] **5.2 Create Migration `00004_create_audit_logs.sql`:**
  ```sql
  -- +goose Up
  CREATE TABLE audit_logs (
      id UUID PRIMARY KEY,
      workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      actor_id VARCHAR(100) NOT NULL,
      actor_type VARCHAR(50) NOT NULL,
      action VARCHAR(100) NOT NULL,
      resource_type VARCHAR(50) NOT NULL,
      resource_id VARCHAR(100) NOT NULL,
      metadata JSONB,
      request_id VARCHAR(100),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX idx_audit_workspace_created ON audit_logs (workspace_id, created_at DESC);
  -- +goose Down
  DROP TABLE audit_logs;
  ```

- [x] **5.3 Implement Idempotency Manager (`internal/platform/idempotency`):**
  - Fingerprint generator: SHA-256 over normalized JSON payload.
  - Store interface:
    ```go
    type Store interface {
        Get(ctx context.Context, workspaceID, action, key string) (*Record, error)
        Save(ctx context.Context, tx bun.Tx, record *Record) error
    }
    ```
  - Execution helper `ExecuteIdempotent[T any](ctx context.Context, store Store, params IdempotentParams, executeFn func(tx bun.Tx) (T, error)) (T, error)`.

- [x] **5.4 Implement Outbox Writer (`internal/platform/outbox`):**
  - Helper to append events within any existing Bun transaction:
    ```go
    func Enqueue(ctx context.Context, tx bun.Tx, aggregateType string, aggregateID uuid.UUID, eventType string, payload any, headers map[string]string) error
    ```

- [x] **5.5 Implement Audit Service (`internal/audit`):**
  - Record audit entries during business transactions.

---

## 5. Verification & Acceptance Criteria

1. **Idempotency Conflict Test:**
   - Call with Key `K1` and Payload `{"name": "AppA"}` -> creates record.
   - Call with Key `K1` and Payload `{"name": "AppB"}` -> returns `CodeIdempotencyConflict`.
2. **Idempotency Replay Test:**
   - Call with Key `K1` and Payload `{"name": "AppA"}` -> returns cached result without re-executing business logic.
3. **Pre-Busy Resolution Test:**
   - Verify that an idempotent replay succeeds even when the target environment has `is_busy = true`.
4. **Outbox Atomicity Test:**
   - Verify that if a transaction rolls back, neither the domain entity nor the outbox event is saved.
