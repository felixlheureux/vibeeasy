# VibeEasy Remote Workspace & Execution Contract

This document is the **authoritative, normative specification** for remote workspaces, editing, isolated execution, previews, and releases in VibeEasy.

REST APIs and MCP tool interfaces are derived directly from this specification to guarantee behavioral parity.

---

## 1. Shared Types, Conventions & Transport Mapping

### 1.1 Resource Identifiers & Prefixes
All resources in VibeEasy utilize lowercase UUIDv7 identifiers with fixed, machine-readable prefixes:

| Prefix | Domain Entity | Mutability | Ownership & Lifecycle |
|---|---|---|---|
| `src_` | Source Workspace | Mutable | 1:1 with an Application; tracks `head_revision_id`. |
| `rev_` | Source Revision | **Immutable** | Content-addressed root hash of code tree; durable in PostgreSQL/R2. |
| `prv_` | Preview Session | Mutable | Ephemeral development runtime tracking a targeted `desired_revision_id`. |
| `bld_` | Isolated Build | **Immutable** | Record of compiling a specific `rev_...` into deployable bundles. |
| `art_` | Build Artifact | **Immutable** | Content-addressed storage bundle (`manifest.json` + code assets). |
| `dep_` | Production Deployment | **Immutable** | Authoritative production release referencing an `art_...`. |
| `op_`  | Durable Operation | Mutable | Long-running asynchronous workflow tracking progress and lease fencing. |

### 1.2 Idempotency & Reentrancy
All mutating requests (`source.apply_changes`, `revision.execute_change_generator`, `preview.set_revision`, `deployments.create`) require a client-supplied idempotency key.

* **REST Transport:** Specified via HTTP request header: `Idempotency-Key: <string>`.
* **MCP Transport:** Specified via required tool argument: `idempotency_key: "<string>"`.
* **Retention & Storage:** Idempotency records are held in the control plane for a minimum of 24 hours with the SHA-256 hash of the normalized request payload.
* **Semantics:**
  1. **In-Flight:** A concurrent or duplicate request with an identical key while an operation is running returns the active operation handle (`op_...`) or HTTP 409 `IDEMPOTENCY_CONCURRENT_REQUEST`.
  2. **Completed:** Re-executing with the same key returns the previously recorded response without re-executing side effects.
  3. **Payload Mismatch:** Submitting the same idempotency key with a differing payload returns an immediate terminal error: `IDEMPOTENCY_PAYLOAD_MISMATCH` (HTTP 422).

### 1.3 Streaming & Opaque Cursors
Execution logs and preview output are streamed using opaque pagination cursor tokens (`cursor: "<string>"`).
* Cursors encapsulate underlying database sequence offsets or storage chunk markers.
* If a client supplies an expired or out-of-range cursor, the server returns `CURSOR_EXPIRED`. The client must restart stream ingestion from cursor `""` (beginning) or `"tail"` (latest).

### 1.4 Durable Operation States & Checkpoints
All asynchronous workflows produce an `op_` handle:
```text
pending ──► running ──┬──► succeeded
                      ├──► failed
                      └──► cancelled
```
* **Polling & Waiting:** Clients poll via `operations.get(operation_id)` or listen to MCP Tasks / SSE events.
* **Cancellation:** Cooperative cancellation is requested via `operations.cancel(operation_id)`. The executing worker acknowledges the cancellation at its next fenced lease checkpoint.

### 1.5 Limits & Quotas
* Maximum changeset payload: **5 MB** uncompressed.
* Maximum single file read: **10 MB** (larger files require multipart chunking).
* Maximum check execution timeout: **300 seconds**.
* Maximum change generator timeout: **600 seconds**.

### 1.6 Error Codes & Transport Mapping Table
Errors are typed, structured, and include machine-readable guidance (`next_actions`):

| Domain Error Code | HTTP Status | MCP Error Response | Meaning / Recovery Guidance |
|---|:---:|---|---|
| `SOURCE_REVISION_CONFLICT` | 409 Conflict | Tool Error + `isError: true` | Target `base_revision_id` is stale. Re-read latest `head_revision_id` and rebase changeset. |
| `PREVIEW_GENERATION_CONFLICT` | 409 Conflict | Tool Error + `isError: true` | `expected_generation` does not match current preview generation. Re-inspect preview state. |
| `IDEMPOTENCY_PAYLOAD_MISMATCH` | 422 Unproc | Tool Error + `isError: true` | Idempotency key reused with differing parameters. Generate a fresh idempotency key. |
| `RESOURCE_NOT_FOUND` | 404 Not Found | Tool Error + `isError: true` | Referenced revision, file, app, or operation does not exist. |
| `EXECUTION_TIMEOUT` | 504 Gateway TO | Tool Error + `isError: true` | Sandbox task exceeded bounded execution limit. Optimize task or split workload. |
| `EXECUTION_RUNNER_ERROR` | 502 Bad Gateway| Tool Error + `isError: true` | Sandbox container crashed or failed to initialize. Safe to retry with new operation. |
| `CURSOR_EXPIRED` | 410 Gone | Tool Error + `isError: true` | Log cursor is beyond retention window. Re-anchor stream with empty or tail cursor. |

---

## 2. Source Operations & Storage Architecture

Source code is a durable control-plane resource. Agents inspect, search, and atomically mutate code without requiring a local filesystem or active execution sandbox.

### 2.1 Storage Architecture & Canonical Manifest Model

#### Component Responsibilities
* **PostgreSQL:** Manages workspace ownership, active `head_revision_id`, revision metadata records, idempotency state, durable operations, and transactional outbox events.
* **Object Storage (R2/S3):** Stores immutable, content-addressed file blobs and canonical revision manifests.
* **Sandbox / Preview Filesystem:** Serves as a disposable runtime materialization of an immutable revision tree.

```text
┌─────────────────────────────────────────────────────────┐
│                      PostgreSQL                         │
│  - source_workspaces (id, app_id, head_revision_id)     │
│  - source_revisions  (id, manifest_key, tree_digest)    │
│  - source_mutations  (idempotency_key, revision_id)     │
└────────────────────────────┬────────────────────────────┘
                             │ points to
┌────────────────────────────▼────────────────────────────┐
│                    Object Storage                       │
│  - Manifests: manifests/{workspace_id}/{tree_digest}    │
│  - File Blobs: blobs/{workspace_id}/{sha256}            │
└────────────────────────────┬────────────────────────────┘
                             │ materializes into
┌────────────────────────────▼────────────────────────────┐
│              Ephemeral Execution Sandbox                │
│  - Materialized source tree + installed dependencies    │
└─────────────────────────────────────────────────────────┘
```

#### Canonical Manifest Specification
Every revision is represented by an immutable manifest describing the complete source tree. Manifests must be canonically formatted and sorted before calculating tree digests:

```json
{
  "format_version": 1,
  "files": {
    "package.json": {
      "blob": "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      "size": 842,
      "mode": "0644"
    },
    "src/server/app.ts": {
      "blob": "sha256:2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae",
      "size": 1205,
      "mode": "0644"
    }
  }
}
```

* **Deterministic Serialization:**
  1. Paths are normalized POSIX paths using `/` relative to the workspace root.
  2. Paths are sorted lexicographically by byte order.
  3. Path constraints: no absolute paths, no `..` path traversal, no empty components, and no conflicting file/directory path collisions.
  4. Permitted file modes are strictly `0644` (regular file) and `0755` (executable). Symlinks, FIFOs, devices, and special files are rejected.
  5. `tree_digest` is computed as the SHA-256 hash of the canonically serialized manifest bytes.

#### Tenant Scoping & Isolation
* Blobs and manifests are strictly scoped to the owning workspace namespace (`blobs/{workspace_id}/{digest}`).
* Knowing a digest does not grant authorization to read or reference content across tenants. Cross-tenant blob deduplication is forbidden.
* Every uploaded blob must have its exact byte count and SHA-256 digest verified by the server before acceptance.

#### Upload-First, Commit-Second Transaction Protocol
To eliminate long-lived database locks and ensure durable consistency:

1. **Authorization & Idempotency Check:** Verify tenant authorization. Check if `idempotency_key` already exists for this workspace:
   * If an identical request was already committed, return the recorded `revision_id` immediately—**even if `head_revision_id` has since advanced**.
   * If the key was reused with a differing payload, return `IDEMPOTENCY_PAYLOAD_MISMATCH` (HTTP 422).
2. **Base Manifest Retrieval:** Fetch the immutable manifest for `base_revision_id`.
3. **In-Memory Validation:** Validate all proposed operations against the base tree (reject conflicting paths, invalid encodings, or non-existent files).
4. **Blob Upload (Storage):** Upload all newly introduced or modified file blobs to Object Storage under the workspace namespace.
5. **Manifest Upload (Storage):** Serialize the canonical manifest, compute `tree_digest`, and upload the manifest to Object Storage.
6. **PostgreSQL Commit Transaction:**
   * Lock the workspace row with optimistic condition: `WHERE id = workspace_id AND head_revision_id = base_revision_id`.
   * If the condition is false, roll back and return `SOURCE_REVISION_CONFLICT`.
   * Recheck idempotency state within transaction.
   * Insert new `source_revisions` record (`rev_...`).
   * Update `source_workspaces.head_revision_id = rev_...`.
   * Insert `source_mutations` idempotency record.
   * Insert outbox event `source.revision_created`.
7. **Commit & Return:** Commit the database transaction and return the new revision metadata.

*Contention Note:* This design minimizes database lock duration by performing all storage uploads prior to entering the transaction, but concurrent mutations targeting the same head still compete. Winning transactions advance the head; losing transactions roll back cleanly.

#### Coordinated Backup, PITR & Deferred Deletion
* **Coordinated Recovery:** PostgreSQL Point-in-Time Recovery (PITR) and Object Storage object retention policies must be coordinated so that restoring a database snapshot does not resurrect references to purged blobs.
* **Deferred Garbage Collection:** Simplistic orphan blob sweepers risk deleting blobs uploaded in-flight before a transaction commits. Hard deletion of unreferenced blobs is deferred until formal retention windows, grace periods, and backup safety policies are configured.

#### Materialization & Dependency Reconciliation
* Execution sandboxes and previews materialize a local directory tree from a manifest.
* Incremental updates compare the previous manifest with the target manifest, downloading only changed blobs and unlinking deleted files.
* **Integrity Guard:** The previous manifest is trusted **only** when the runtime disk state is verified intact. Following process crashes, untracked filesystem modifications, or interrupted syncs, the runtime must verify or perform a clean materialization.
* **Dependency State:** Installed dependencies (`node_modules/`, package manager stores) live outside authoritative source. When a revision is explicitly selected for execution, changes to `package.json`, lockfiles, or toolchain configuration require dependency reconciliation before readiness. Saving those changes alone never starts or updates an execution environment.

#### Provisional Workspace Limits
* **Maximum files per workspace:** 5,000 files.
* **Maximum single file size:** 10 MiB.
* **Maximum total logical source size:** 50 MiB (sum of file bytes described by the manifest, regardless of blob deduplication).
* **Maximum uncompressed changeset payload:** 5 MiB.
* **Maximum retained revisions per workspace:** 1,000 (retained history limit).

---

### 2.2 `source.read`
Reads the exact text or binary content of a file at an immutable revision.

* **REST:** `GET /v1/sources/{app_id}/revisions/{revision_id}/files?path={path}`
* **MCP Tool:** `source.read(app_id, revision_id, path)`
* **Preconditions:** `revision_id` must exist. `path` must be normalized, relative to project root, and contain no path traversal (`../`).
* **Response:**
  ```json
  {
    "revision_id": "rev_01k7...",
    "path": "src/index.ts",
    "content": "export default { ... }",
    "encoding": "utf-8",
    "hash": "sha256:abc...",
    "size_bytes": 1420
  }
  ```
* **Failure Cases:** `RESOURCE_NOT_FOUND` if path does not exist in `revision_id`.

### 2.3 `source.search`
Performs regex or literal text search across an immutable revision.

* **REST:** `POST /v1/sources/{app_id}/revisions/{revision_id}/search`
* **MCP Tool:** `source.search(app_id, revision_id, query, regex, path_prefix, limit)`
* **Preconditions:** Valid query string; `revision_id` exists.
* **Response:** Array of matched locations (file, line number, column, matched line text).

### 2.4 `source.apply_changes`
Atomically applies a structural multi-file changeset to a workspace, creating a new immutable revision. Informed by LSP `WorkspaceEdit` concepts (text edits, creates, deletes, renames).

* **REST:** `POST /v1/sources/{app_id}/changesets`  
  * Header: `Idempotency-Key: <key>`
* **MCP Tool:** `source.apply_changes(app_id, base_revision_id, idempotency_key, message, operations)`
* **Request Payload:**
  ```json
  {
    "app_id": "app_01k7...",
    "base_revision_id": "rev_01k7...10",
    "idempotency_key": "idemp_source_edit_01",
    "message": "Add user authentication middleware",
    "operations": [
      {
        "type": "create",
        "path": "src/auth.ts",
        "content": "import { Hono } from 'hono';\n..."
      },
      {
        "type": "modify",
        "path": "src/index.ts",
        "content": "import { auth } from './auth';\n..."
      },
      {
        "type": "delete",
        "path": "src/legacy_auth.ts"
      },
      {
        "type": "rename",
        "old_path": "src/util.ts",
        "new_path": "src/utils.ts"
      }
    ]
  }
  ```
* **Preconditions:**
  1. `base_revision_id` must match the current `source.head_revision_id` for `app_id`.
  2. All paths must be valid and non-overlapping.
  3. `create` fails if file exists; `modify`/`delete`/`rename` fails if file does not exist.
* **Atomic Effects:**
  1. Follows the 7-step Upload-First Commit-Second protocol (Section 2.1).
  2. Computes new canonical manifest and uploads new blobs.
  3. Inserts `source_revisions` record (`rev_01k7...11`).
  4. Conditionally updates `sources.head_revision_id = rev_01k7...11`.
  5. Records idempotency response.
  6. Emits `source.revision_created` outbox event.
* **Response:**
  ```json
  {
    "revision_id": "rev_01k7...11",
    "parent_revision_id": "rev_01k7...10",
    "tree_digest": "sha256:d41d8cd98f00b204e9800998ecf8427e...",
    "created_at": "2026-09-18T14:00:00Z",
    "files_changed": 4
  }
  ```
* **Failure Cases:**
  * If `base_revision_id != current_head`: Returns `SOURCE_REVISION_CONFLICT` with current `head_revision_id`.

---

## 3. Isolated Execution Operations

Build scripts, Vite plugins, package installations, and tests execute customer-controlled code. They run in ephemeral, isolated sandboxes under strict CPU, memory, and timeout bounds.

### 3.1 `revision.check`
Executes non-mutating verification (typecheck, linting, tests, build readiness) against an immutable revision.

* **REST:** `POST /v1/sources/{app_id}/revisions/{revision_id}/checks`
* **MCP Tool:** `revision.check(app_id, revision_id, check_type, idempotency_key, timeout_seconds)`
* **Check Types:** `typecheck`, `lint`, `test`, `build_dry_run`.
* **Execution Policy:**
  * Runs in an isolated sandbox with read-only view of `revision_id` plus a temporary scratch volume.
  * Strict execution timeout (default: 60s, max: 300s).
  * No external network egress permitted (unless explicitly enabled for scoped test suites).
  * Output scratch files are discarded upon completion.
* **Response:**
  ```json
  {
    "revision_id": "rev_01k7...11",
    "check_type": "typecheck",
    "status": "failed",
    "exit_code": 1,
    "diagnostics": [
      {
        "file": "src/auth.ts",
        "line": 14,
        "column": 5,
        "severity": "error",
        "code": "TS2322",
        "message": "Type 'string' is not assignable to type 'number'."
      }
    ],
    "output_cursor": "cur_01k7...99"
  }
  ```

### 3.2 `revision.execute_change_generator`
Executes tools that generate code or alter project configuration (`npm install`, `drizzle-kit generate`, code formatters) against an isolated copy of a revision.

* **REST:** `POST /v1/sources/{app_id}/revisions/{revision_id}/generators`
* **MCP Tool:** `revision.execute_change_generator(app_id, revision_id, command, args, idempotency_key, timeout_seconds)`
* **Preconditions:** `command` must belong to the constrained allowed list:
  * `deps.add` / `deps.remove`
  * `db.generate_migrations`
  * `code.format`
* **Atomic Effects & Output Binding:**
  1. Clones `revision_id` into an isolated ephemeral sandbox.
  2. Executes generator command under resource and network bounds.
  3. Diff engine captures all created, modified, or deleted files relative to `revision_id`.
  4. Returns a proposed changeset **strictly bound to `base_revision_id = revision_id`**.
  5. The sandbox is immediately destroyed.
* **Response:**
  ```json
  {
    "input_revision_id": "rev_01k7...11",
    "status": "succeeded",
    "proposed_changeset": {
      "base_revision_id": "rev_01k7...11",
      "operations": [
        { "type": "modify", "path": "package.json", "content": "..." },
        { "type": "modify", "path": "package-lock.json", "content": "..." }
      ]
    },
    "summary": "Installed package @hono/zod-validator@0.2.0"
  }
  ```
* **Invariant:** The generator **never** applies changes directly to the source workspace. The client must explicitly inspect the proposed changeset and call `source.apply_changes(base_revision_id = input_revision_id, ...)`.

---

## 4. Preview Lifecycle Operations

Previews are ephemeral, mutable development runtimes that host simulated customer resources (local D1, R2, KV). They execute only an explicitly selected revision. `source.apply_changes` and `source.revision_created` never start, wake, synchronize, or retarget a preview. Dependency reconciliation runs when that revision is explicitly selected for execution, not when source is saved.

The agent requests preview execution once its changes are coherent enough to inspect. Initial `preview.start(app_id, revision_id, idempotency_key)` selects the exact revision and returns a durable operation. Existing previews are updated or resumed through `preview.set_revision`. Restart and reset preserve the selected target; they never infer workspace head. Source may advance while the preview stays pinned. An explicitly stopped preview stays stopped until explicitly requested again.

### 4.1 `preview.set_revision`
Explicitly targets a specific, immutable source revision for observation in the preview environment.

Returns an `op_` handle immediately; synchronization and readiness happen asynchronously. Selecting a target on a stopped preview explicitly requests resuming it. A matching idempotency replay returns the original result before evaluating the now-advanced preview generation.

* **REST:** `PUT /v1/previews/{preview_id}/target`
* **MCP Tool:** `preview.set_revision(preview_id, revision_id, expected_generation, idempotency_key)`
* **Preconditions:**
  1. `revision_id` must belong to the preview's source workspace.
  2. `expected_generation` must match the current `preview.generation`.
* **Atomic Effects:**
  1. Increments `preview.generation = expected_generation + 1`.
  2. Updates `preview.desired_revision_id = revision_id`.
  3. Sets `preview.status = "syncing"`.
  4. Emits `preview.sync_requested` outbox event with fencing tokens.
* **Runtime Fencing & Readiness Semantics:**
  * Worker lease fences prevent concurrent reconciler loops from competing.
  * Sandbox runtime bridge checks the generation token; writes from superseded generations are rejected.
  * `preview.current_revision_id` advances **only after** synchronization succeeds and local readiness probes (HTTP 200 on health endpoint) respond.
  * Updates may cause brief runtime reload/restart pauses.
  * Recovery converges only to the latest explicitly accepted target. New source revisions cannot supersede it.
  * Setting an older revision does **not** roll back database schema or data.
* **Failure Cases:**
  * `PREVIEW_GENERATION_CONFLICT` if `expected_generation != preview.generation`.

### 4.2 `preview.inspect`
Queries the live status and diagnostics of a preview session.

* **REST:** `GET /v1/previews/{preview_id}`
* **MCP Tool:** `preview.inspect(preview_id)`
* **Response:**
  ```json
  {
    "id": "prv_01k7...",
    "status": "ready",
    "generation": 4,
    "desired_revision_id": "rev_01k7...12",
    "current_revision_id": "rev_01k7...12",
    "url": "https://prv-01k7...preview.vibeeasy.dev",
    "last_error_code": null,
    "updated_at": "2026-09-18T14:05:00Z"
  }
  ```

### 4.3 `preview.reset_database`
Explicitly resets the preview's local simulated storage (D1, R2, KV) to a clean baseline.

* **REST:** `POST /v1/previews/{preview_id}/reset-database`
* **MCP Tool:** `preview.reset_database(preview_id, idempotency_key)`
* **Semantics:** Wipes `.data/` SQLite/D1 state and re-executes schema migrations from the selected `desired_revision_id`, converging the runtime to that target before reporting readiness. Does not select workspace head or affect source code or production databases.

---

## 5. Release Orchestration Operations

Production release is an immutable, auditable progression from code revision to cloud deployment.

### 5.1 `deployments.create`
Asynchronously orchestrates the deployment of a specific source revision to Cloudflare Workers for Platforms.

* **REST:** `POST /v1/deployments`  
  * Header: `Idempotency-Key: <key>`
* **MCP Tool:** `deployments.create(app_id, environment_id, revision_id, idempotency_key)`
* **Preconditions:**
  1. `revision_id` exists and belongs to `app_id`.
  2. Target environment is not currently locked by an in-flight deployment.
* **Atomic Effects & Progression:**
  1. Locks environment with `operation_id = op_...`.
  2. Emits outbox event to start the 7-phase deployment workflow:
     $$\text{rev\_...} \xrightarrow{\text{Phase 1-3: Build}} \text{bld\_...} \xrightarrow{\text{Phase 4: Artifact}} \text{art\_...} \xrightarrow{\text{Phase 5-7: Deploy}} \text{dep\_...}$$
  3. Returns `op_...` durable operation handle immediately.
* **Response:**
  ```json
  {
    "operation_id": "op_01k7...",
    "app_id": "app_01k7...",
    "environment_id": "env_01k7...",
    "revision_id": "rev_01k7...12",
    "status": "pending"
  }
  ```
* **Postcondition:** The completed `dep_...` record permanently records:
  * `revision_id`
  * `build_id`
  * `artifact_id`
  * `migration_ledger_hash`

---

## 6. Conformance & Edge-Case Recovery

| Scenario | Trigger / Cause | Server Handling & Guarantees | Client Recovery Action |
|---|---|---|---|
| **Stale Revision Edit** | Two agents edit `rev_10` simultaneously; Agent 1 commits first (`rev_11`). | Agent 2's `source.apply_changes(base: rev_10)` is rejected with `SOURCE_REVISION_CONFLICT`. Workspace head remains `rev_11`. | Agent 2 inspects `rev_11`, merges changes, and submits with `base: rev_11`. |
| **Concurrent Preview Update** | Agent and human simultaneously set target preview revision. | The request with mismatched `expected_generation` is rejected with `PREVIEW_GENERATION_CONFLICT`. | Client calls `preview.inspect`, obtains current `generation`, and decides whether to override. |
| **Duplicate Mutation Request** | Network timeout causes client to retry `source.apply_changes` with same `idempotency_key`. | Server returns original recorded response (`rev_11`) without creating duplicate revisions. | Client safely consumes `revision_id`. |
| **Idempotency Payload Mismatch** | Client reuses an `idempotency_key` with modified changeset payload. | Server immediately rejects with `IDEMPOTENCY_PAYLOAD_MISMATCH` (HTTP 422). No state is modified. | Client generates a new, unique `idempotency_key`. |
| **Runner Sandbox Loss** | Container host runs out of memory or crashes during `revision.check`. | Worker detects worker process exit; flags operation with `EXECUTION_RUNNER_ERROR`. | Operation is terminal. Client safely retries check with new `op_`. |
| **Expired Output Cursor** | Client pauses polling for logs/output beyond the 1-hour retention window. | Server returns `CURSOR_EXPIRED` (HTTP 410). | Client resets cursor to `""` (start) or `"tail"`. |
| **Crash Mid-Sync** | Worker syncing preview runtime files crashes mid-write. | Leased lock expires. Successor worker claims preview, compares generation tokens, cleans directory, and re-syncs to `desired_revision_id`. | Client simply waits for `preview.status` to reach `ready` or `error`. |
