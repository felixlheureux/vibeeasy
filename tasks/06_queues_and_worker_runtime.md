# Task 06: Queue Architecture, Worker Runtime & Fenced Leases

**Target Milestone:** Checkpoint 1  
**Architecture References:** Sections 11, 16, 17, 18, 50, 51, 69, 70  
**Prerequisites:** Task 03, Task 05  

---

## 1. Objective

Implement the queue transport abstraction (`internal/platform/queue`), the cross-process PostgreSQL-backed development queue (`dev_queue_messages`), the AWS SQS production transport adapter, the outbox publisher loop, the background worker runtime in `cmd/worker`, the monotonic fenced lease claim mechanism, and the platform scheduler (`scheduled_tasks`).

---

## 2. Technical Requirements & Invariants

### 2.1 Transport Abstraction & Local Dev Queue
1. **Cross-Process Local Transport:**
   - The API and Worker run as separate operating system processes.
   - Using in-memory Go channels as the local queue is strictly prohibited.
   - Local development uses a durable PostgreSQL table: `dev_queue_messages`.
   - Message claiming uses `SELECT ... FOR UPDATE SKIP LOCKED` with visibility timeout expiry.
2. **At-Least-Once Delivery Semantics:**
   - Both SQS and the dev queue guarantee at-least-once delivery.
   - Duplicate message delivery is expected and must be safe.
   - SQS visibility timeout is a delivery detail, **not** the operation ownership lock.
   - Acknowledge messages only after local durable progress is committed.

### 2.2 Operation Ownership & Fenced Leases
1. **Two Distinct Concurrency Problems:**
   - Competing operations for one environment -> Solved by PostgreSQL environment lock (`is_busy` / partial unique index).
   - Multiple workers executing the same operation -> Solved by **fenced leases**.
2. **Fencing Tokens (`lease_generation`):**
   - Operations maintain: `lease_owner`, `lease_expires_at`, `lease_generation`.
   - Every lease acquisition monotonically increments `lease_generation`.
   - All step writes, phase transitions, heartbeats, and completion updates must execute:
     ```sql
     UPDATE operations
     SET phase = ?, lease_expires_at = ?
     WHERE id = ? AND lease_owner = ? AND lease_generation = ?
     ```
   - If 0 rows are affected, the worker was fenced out by a newer owner and must terminate immediately without committing further changes.

### 2.3 Scheduled Tasks Loop
1. `scheduled_tasks` manages delayed work (retries, reconciliation, cleanup).
2. The scanner claims due tasks and inserts outbox events atomically:
   ```sql
   BEGIN;
   SELECT * FROM scheduled_tasks WHERE run_at <= NOW() AND status = 'pending' FOR UPDATE SKIP LOCKED;
   UPDATE scheduled_tasks SET status = 'dispatched';
   INSERT INTO outbox_events (...);
   COMMIT;
   ```

---

## 3. Database Migration & Package Layout

```text
migrations/
├── 00005_create_dev_queue.sql
└── 00006_create_scheduled_tasks.sql
internal/
├── platform/
│   └── queue/
│       ├── queue.go
│       ├── dev_queue.go
│       ├── sqs_queue.go
│       └── dev_queue_test.go
└── worker/
    ├── engine.go
    ├── lease.go
    ├── publisher.go
    ├── scheduler.go
    └── recovery.go
cmd/
└── worker/
    └── main.go
```

---

## 4. Implementation Subtasks

- [x] **6.1 Create Migrations `00005_create_dev_queue.sql` and `00006_create_scheduled_tasks.sql`:**
  ```sql
  -- +goose Up
  CREATE TABLE dev_queue_messages (
      id UUID PRIMARY KEY,
      queue_name VARCHAR(100) NOT NULL,
      payload JSONB NOT NULL,
      available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      claimed_by VARCHAR(100),
      claim_expires_at TIMESTAMPTZ,
      attempts INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      acknowledged_at TIMESTAMPTZ
  );
  CREATE INDEX idx_dev_queue_available ON dev_queue_messages (queue_name, available_at)
  WHERE acknowledged_at IS NULL;

  CREATE TABLE scheduled_tasks (
      id UUID PRIMARY KEY,
      task_type VARCHAR(100) NOT NULL,
      payload JSONB NOT NULL,
      run_at TIMESTAMPTZ NOT NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'pending',
      attempts INT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
  CREATE INDEX idx_scheduled_tasks_due ON scheduled_tasks (run_at)
  WHERE status = 'pending';
  -- +goose Down
  DROP TABLE scheduled_tasks;
  DROP TABLE dev_queue_messages;
  ```

- [x] **6.2 Implement Queue Interface & Dev Queue (`internal/platform/queue`):**
  - Define:
    ```go
    type Message struct {
        ID       string
        Body     []byte
        Attempts int
        Ack      func(ctx context.Context) error
    }

    type Queue interface {
        Publish(ctx context.Context, queueName string, body []byte, delay time.Duration) error
        Consume(ctx context.Context, queueName string, handler func(ctx context.Context, msg Message) error) error
    }
    ```
  - Implement `DevQueue` with Postgres transaction locking (`FOR UPDATE SKIP LOCKED`).
  - Unit tests for concurrent consumer claiming and visibility expiration.

- [x] **6.3 Implement Outbox Publisher Loop (`internal/worker/publisher.go`):**
  - Query `outbox_events WHERE status = 'pending' ORDER BY created_at ASC LIMIT 50`.
  - Dispatch to active `Queue`.
  - Mark `status = 'published'` and `published_at = NOW()`.
  - Exponential backoff on dispatch failure.

- [x] **6.4 Implement Fenced Lease Manager (`internal/worker/lease.go`):**
  - Acquire lease:
    ```sql
    UPDATE operations
    SET lease_owner = ?, lease_expires_at = NOW() + INTERVAL '30 seconds',
        lease_generation = lease_generation + 1, status = 'running'
    WHERE id = ? AND (lease_expires_at IS NULL OR lease_expires_at < NOW())
    RETURNING lease_generation;
    ```
  - Heartbeat loop extending `lease_expires_at` while matching `lease_owner` and `lease_generation`.
  - Release lease on completion.

- [x] **6.5 Implement Worker Runtime Assembly (`cmd/worker/main.go`):**
  - Start publisher, queue consumer, scheduler scanner, and recovery loop in managed goroutines.
  - Handle `SIGINT`/`SIGTERM` with clean context cancellation and drain timeout.

---

## 5. Verification & Acceptance Criteria

1. **Dev Queue Concurrency Test:**
   - Publish 20 messages.
   - Run 3 concurrent worker goroutines claiming messages.
   - Verify every message is processed exactly once without lock contention or race conditions.
2. **Fencing Token Rejection Test:**
   - Worker A claims operation `op_1` with generation `1`.
   - Lease expires; Worker B claims `op_1` with generation `2`.
   - Worker A wakes up and attempts to checkpoint step progress.
   - Verify Worker A's update is rejected (0 rows affected) and Worker A terminates execution safely.
3. **Outbox -> Worker End-to-End:**
   - Insert outbox event in DB -> Publisher picks up -> Dev Queue receives -> Worker consumer processes.
