# Durable Operations & Workflow Engine

This document details VibeEasy's asynchronous operations model, fenced lease concurrency control, and crash recovery.

---

## 1. Durable Operations Model

Operations represent long-running or asynchronous mutations (such as sandbox deployments or database provisioning).

### Lifecycle States
```text
pending ──> running ──┬──> succeeded
                      ├──> failed
                      └──> cancelled
```

- **`pending`**: Operation record created; outbox event enqueued.
- **`running`**: Worker claimed operation lease; actively executing phases.
- **`succeeded`**: All workflow steps finished successfully.
- **`failed`**: A step encountered a non-retryable error; details recorded in `error_code`.
- **`cancelled`**: User or agent cancelled operation.

---

## 2. 7-Phase Deployment Workflow

The sandbox deployment workflow proceeds sequentially through 7 explicit phases:

```text
1. validate_artifact   Verify manifest schema, entrypoint existence, and SHA-256 hashes
         │
2. ensure_database     Provision Cloudflare D1 database for environment
         │
3. migrate             Apply pending D1 SQL migrations with ledger idempotency
         │
4. upload_assets       Upload and sync client static assets
         │
5. deploy_worker       Deploy and bind Cloudflare Worker script and D1 bindings
         │
6. health_check        Execute HTTP probe against deployed URL
         │
7. complete            Mark deployment active and operation succeeded
```

Every completed phase writes an `operation_steps` checkpoint row committing its status, inputs, and outputs atomically.

---

## 3. Concurrency Control via Fenced Leases

To guarantee that two workers never execute the same deployment concurrently:
1. Operations track `lease_owner`, `lease_generation`, and `lease_expires_at`.
2. When a worker claims an operation:
   - It increments `lease_generation`.
   - It sets `lease_expires_at = now + timeout`.
3. Workers periodically heartbeat to extend their lease.
4. **Fencing Token Invariant**:
   Every database checkpoint or state mutation includes:
   ```sql
   UPDATE operations
   SET current_phase = ?, ...
   WHERE id = ? AND lease_owner = ? AND lease_generation = ?;
   ```
   If a worker was stalled and another worker took over, the generation check fails (`0 rows affected`), and the stalled worker immediately terminates with `ErrFencedOut`.

---

## 4. Crash Recovery & Resumption

If a worker process crashes mid-deployment:
1. The operation's lease expires.
2. A new worker process acquires the operation with an incremented lease generation.
3. The new worker loads existing `succeeded` step checkpoints from `operation_steps`.
4. The workflow resumes from the first incomplete step, preserving prior outputs (e.g. `d1_database_id` from step 2) without duplicating work or re-running SQL migrations.
