# Task 16: Milestone 3 — Real Sandbox Execution & Cloud E2E

**Target Milestone:** Milestone 3  
**Architecture References:** AGENTS.md Sections 14, 15, 110, 111, 112, 113, 130; docs/architecture.md; docs/app-standard.md  
**Prerequisites:** Task 08 (Cloudflare Provider), Task 09 (Workflows), Task 13 (TestBoard), Milestone 2 (Ephemeral Previews)  

## Status — hardening in progress; milestone not complete

Local verification now covers generation/fingerprint-fenced completion writes, process
checkpoint recovery, ambiguous provider response reconciliation, and TestBoard's
Vite + Hono + local D1 development loop. The public E2E requests now use the source
and preview API contracts and explicit mutation idempotency keys. Restart/reset
E2E assertions exercise actual D1 notes.

Deployment is explicitly on hold at the owner's request. Acceptance criterion 2
is **not met**: no successful live `make test-cloud` run has been recorded.
Before closing this task, record a deployed bridge's complete E2E result, including
cold startup, authenticated HTTP/assets/WebSocket routing, container replacement,
restart data preservation, reset data removal, and broken-app recovery. The bridge
logs endpoint still exposes lifecycle messages rather than process stdout/stderr;
that inspectability requirement also remains open.

---

## 1. Objective

Milestone 3 replaces the fake preview runtime (`FakeRuntime`) with the first real execution provider (`CloudflarePreviewRuntime`) and proves the complete preview path against real Cloudflare infrastructure.

The milestone establishes this end-to-end flow:

```text
source revision (rev_)
      │
      ▼
preview.start / preview.set_revision
      │
      ▼
durable operation (op_)
      │
      ▼
outbox
      │
      ▼
worker
      │
      ▼
previews.WorkflowEngine
      │
      ▼
Cloudflare PreviewRuntime (Go)
      │ HTTPS (Bearer Auth) + deterministic tar.gz snapshot
      ▼
Sandbox Bridge Worker (TypeScript / Cloudflare Worker)
      │ @cloudflare/sandbox@next (1.0 preview)
      ▼
Cloudflare Sandbox Container
      │ pnpm dev (workerd + local D1)
      ▼
Worker-fronted preview URL
  (https://<bridge-host>/p/<token>)
      │
      ▼
HTTP request succeeds (200 OK)
```

The primary question this milestone answers is:
> Can an exact durable VibeEasy revision become a fast, reliable, inspectable hosted preview through the architecture defined in Milestones 1 and 2?

---

## 2. Invariants & Architecture Rules

1. **Source Edit != Execution**:
   - Creating a new source revision (`rev_`) never starts, wakes, retargets, or synchronizes a preview.
   - Preview execution is strictly explicit: `preview.start(app_id, revision_id)` or `preview.set_revision(preview_id, revision_id)`.
2. **One Preview Per App**:
   - Strictly enforced at the database level.
3. **Generation Fence Storage Invariant**:
   - **Preview generation fence** lives in **Durable Object SQLite storage** (`ctx.storage.sql`), ensuring it survives container loss, replacement, idle stop, or destruction.
   - **Application files / process / .data** live in the disposable container.
4. **Deterministic Revision Snapshot**:
   - Revisions are packed as deterministic `.tar.gz` archives with alphabetized paths, normalized timestamps (0), standard permissions (0644/0755), and content digests.
   - The Bridge extracts each archive into `/workspace/revisions/<revision_id>/`, preserving the source manifest modes.
5. **Strict `pnpm` Only**:
   - `corepack enable` -> `pnpm install --frozen-lockfile` -> `pnpm dev`.
   - Requires `pnpm-lock.yaml`. Unsupported setups fail with terminal errors.
6. **Canonical App Preview**:
   - `pnpm dev` runs Vite with `@cloudflare/vite-plugin` running under `workerd` with local D1 database persistence configured under `/workspace/.data/`.
   - `preview.reset`: stops dev process, deletes `/workspace/.data/`, reapplies migrations, and restarts the dev server.
   - `preview.restart`: recycles the process handle without touching `/workspace/.data/`.
7. **Worker-Fronted Authenticated Preview URL**:
   - Accessible at `https://<bridge-host>/p/<opaque-preview-token>/...`.
   - The Bridge Worker proxies traffic to the sandbox container's exposed internal port, maintaining stable preview identity and token authentication.

---

## 3. Component Architecture

### 3.1 Sandbox Bridge Worker (`packages/sandbox-bridge/`)

- Built as a TypeScript Cloudflare Worker using `@cloudflare/sandbox@next` (1.0 preview).
- Uses `sandbox.exec(argv)` for command execution and process lifecycle management (returning process handles).
- Configuration (`wrangler.jsonc`):
  ```jsonc
  {
    "name": "vibeeasy-sandbox-bridge",
    "main": "src/index.ts",
    "compatibility_date": "2026-09-18",
    "compatibility_flags": ["nodejs_compat"],
    "containers": [
      {
        "class_name": "Sandbox",
        "image": "./Dockerfile"
      }
    ],
    "durable_objects": {
      "bindings": [
        {
          "name": "Sandbox",
          "class_name": "Sandbox"
        }
      ]
    },
    "migrations": [
      {
        "tag": "v1",
        "new_sqlite_classes": ["Sandbox"]
      }
    ]
  }
  ```
- **Internal API (Bearer Auth)**:
  - `POST /v1/previews/:preview_id/start`: Receives tarball snapshot stream + generation. Applies fence. Materializes an isolated revision directory. Executes `pnpm install --frozen-lockfile`. Starts `pnpm dev` via `sandbox.exec(['pnpm', 'dev', '--host', '0.0.0.0', '--port', '5173'])`. Probes `/health`. Returns Worker-fronted preview URL.
  - `POST /v1/previews/:preview_id/sync`: Applies fence. Extracts the snapshot into its isolated revision directory. Verifies health.
  - `POST /v1/previews/:preview_id/reset`: Applies fence. Stops process. Deletes `/workspace/.data/`. Reapplies migrations. Restarts process. Verifies health.
  - `POST /v1/previews/:preview_id/restart`: Applies fence. Recycles active process handle (`process.kill()`). Re-executes `pnpm dev`. Verifies health.
  - `POST /v1/previews/:preview_id/stop`: Applies fence. Terminates process. Marks status = `stopped`.
  - `GET /v1/previews/:preview_id`: Inspects state from SQLite fence table.
  - `GET /v1/previews/:preview_id/logs`: Reads process stdout/stderr output.
  - `GET /p/:preview_token/*`: Proxies web requests to the running sandbox port.

### 3.2 Cloudflare Provider Adapter (`internal/providers/cloudflare/`)

- Implements `previews.PreviewRuntime`:
  ```go
  type PreviewRuntime interface {
      Start(ctx context.Context, req StartRequest) (string, error)
      Inspect(ctx context.Context, previewID uuid.UUID) (RuntimeState, error)
      SyncRevision(ctx context.Context, req SyncRevisionRequest) error
      Reset(ctx context.Context, req ResetRequest) error
      Restart(ctx context.Context, req RestartRequest) error
      Stop(ctx context.Context, req StopRequest) error
  }
  ```
- `BridgeClient`: Communicates with Bridge Worker over HTTPS, sending tarball snapshots, bearer auth, and correlation headers (`X-Request-ID`, `X-Operation-ID`, `X-Preview-ID`, `X-Generation`).
- Provider error normalization:
  - `safe_to_retry`: Transient network drop before mutation accepted.
  - `needs_reconciliation`: Timeout when mutation state is uncertain; triggers `Inspect()`.
  - `terminal`: Generation conflict, missing lockfile, authentication failure, invalid preview command.

---

## 4. Testing Strategy (Three Layers)

### Layer A — Platform Integration Tests
- Real PostgreSQL (Testcontainers) + `FakeRuntime`.
- 100% cloud-free, runs on every `make test`.
- Validates authorization, outbox delivery, leases, workflow transitions, concurrent idempotency.

### Layer B — Provider Contract Tests
- Directly tests `CloudflarePreviewRuntime` against mock bridge and live bridge.
- Proves generation fencing, wire serialization, error classification, and state transitions.

### Layer C — Full Real-Cloud E2E Tests
- Gated by `VIBEEASY_CLOUD_TESTS=true`.
- Runs `TestE2E_RealCloudPreviewLifecycle` using `apps/testboard`:
  1. Create app + TestBoard source (rev_1).
  2. `POST /v1/previews` -> wait for `op_` -> verify preview `ready` -> hit live URL `/health`.
  3. Create rev_2 without calling preview -> verify preview desired=rev_1, current=rev_1, still serves rev_1.
  4. Explicit `preview.set_revision(rev_2)` -> wait for `op_` -> verify preview becomes rev_2.
  5. Create card data -> `restart` preserves card -> `reset` clears card.
  6. `stop` -> stopped -> `restart` returns conflict -> `start` resumes.
  7. Idempotency test: duplicate `set_revision` with same `Idempotency-Key` does not duplicate execution.
  8. Provider failure test: broken command -> safe failure, source intact.

---

## 5. Acceptance Criteria

1. `make test` passes cleanly without touching external cloud resources.
2. `make test-cloud` successfully runs the complete Cloudflare E2E suite when credentials are provided.
3. Durable source revisions remain authoritative; sandbox execution remains disposable.
4. Preview URLs are stable, worker-fronted, and token-authenticated.
