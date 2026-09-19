# packages/sandbox-bridge — Agent Operating Contract

This document is the authoritative engineering contract for coding agents working on `packages/sandbox-bridge`.

It defines the architecture, distributed systems invariants, and API boundaries of the VibeEasy **Workspace Bridge**.

If any code, comment, or test in this package conflicts with this document, this document is authoritative.

---

# 1. Product Context & Purpose

The Sandbox Bridge is the **Workspace Runtime** for VibeEasy.

Its purpose is to make a remote Cloudflare Sandbox behave as a **reliable, isolated development computer** for AI coding agents.

The core flow is:

```text
VibeEasy Go Control Plane
          │
  authenticated HTTP
          │
          ▼
┌─────────────────────────┐
│ Workspace Bridge Worker │  (Hono HTTP router + auth)
└───────────┬─────────────┘
            │
       Workers RPC
            │
            ▼
┌─────────────────────────┐
│ WorkspaceCoordinator DO │  (VibeEasy durable state: epochs, command ledger, recovery)
└───────────┬─────────────┘
            │
      Sandbox SDK 1.0
            │
            ▼
┌─────────────────────────┐
│  Cloudflare Sandbox DO  │  (Cloudflare container lifecycle)
└───────────┬─────────────┘
            │
            ▼
     Linux Container
            │
     /workspace/app
            │
     Git Working Tree
            │
           Git
            │
            ▼
   GitHub (vibeeasy/dev)
```

### Core Invariants
1. **GitHub is the sole durable source of truth** for application code.
2. **The Cloudflare Sandbox is disposable compute.** It may sleep, restart, or be replaced at any time.
3. **The VibeEasy Workspace is logically persistent.** When the physical container sleeps or dies, the bridge recovers it automatically.
4. **VibeEasy NEVER interferes with hot reloading.** Once the dev server is launched, the application framework (Vite, Next, Hono) handles native file watching and HMR. VibeEasy does not sit in the middle of file changes or HMR websocket connections.
5. **The Bridge is NOT a preview synchronization service.** There are no revision tarballs, no snapshot digests, no source manifests, and no desired-vs-observed revision reconcilers.

---

# 2. Dual Durable Object Architecture

We strictly separate our coordinator state from Cloudflare's container state across two distinct Durable Objects:

### `WorkspaceCoordinator` DO (VibeEasy-Owned)
- Holds VibeEasy's durable understanding of the workspace.
- Stores:
  - `workspace_epoch`: Incarnation fencing token.
  - `status`: `cold`, `hydrating`, `ready`, `degraded`, `stopped`.
  - `repository_url`, `branch`: Remote Git coordinates.
  - `last_checkpoint_sha`: Last known Git commit SHA.
  - `dev_process_id`, `dev_process_port`: Managed dev server metadata.
  - `backup_id`, `backup_base_sha`: R2 recovery cache metadata.
  - `operations`: Command ledger tracking idempotency, fingerprints, and execution states.
- Implements epoch fencing and Compare-And-Swap (CAS) state transitions.

### `Sandbox` DO (Cloudflare-Owned)
- Encapsulates container lifecycle, command execution, and filesystem operations.
- Bound via official `@cloudflare/sandbox@next` (Sandbox 1.0 model).
- May be destroyed, stopped, or recreated without corrupting or deleting VibeEasy's workspace identity.

---

# 3. Workspace Epochs & Operation Identity

Distributed systems safety is enforced via **Workspace Epochs** combined with **Operation Identity**.

### Workspace Epoch (Incarnation Fence)
- A monotonically increasing integer (`workspace_epoch`) representing the configuration incarnation of the workspace.
- Incremented on destructive resets, branch switches, or container recreations.
- Every mutating request carries `expected_epoch`.
- If `expected_epoch < current_epoch`, the request is immediately rejected with `STALE_WORKSPACE_EPOCH`.
- Ordinary code edits (e.g. `exec`, `writeFile`) do NOT increment the epoch; they execute within the current epoch.

### Operation Identity & Fingerprinting
Every command carries:
- `operation_id`: Prefixed UUIDv7 (`op_...`).
- `fingerprint`: Hex-encoded SHA-256 digest of normalized command payload.

Rules:
1. **New Operation**: Recorded in `operations` ledger as `accepted`, executed against the container, updated to `completed` or `failed`.
2. **Same Operation ID + Same Fingerprint**: Idempotent replay. Returns existing result or in-flight status.
3. **Same Operation ID + Different Fingerprint**: Rejected with `OPERATION_CONFLICT`.
4. **Operation Epoch < Workspace Epoch**: Rejected with `STALE_WORKSPACE_EPOCH`.

### CAS After External Container I/O
Container operations (executing commands, cloning Git, restoring backups) are asynchronous external I/O.
- State MUST NOT be updated unconditionally when external I/O returns.
- Every state mutation after container I/O MUST use a conditional update checking that the `workspace_epoch` and active `operation_id` have not changed while the I/O was in flight.
- If the check fails, the result is discarded (`CAS_FAILED`).

---

# 4. The Sacred Working Tree: `/workspace/app`

The container filesystem layout is standardized:
- `/workspace/app` is a **normal, standard Git working tree**.
- It contains `.git/`, `package.json`, source files, and dependencies.
- `git branch --show-current` returns `vibeeasy/dev`.
- There are NO `/workspace/revisions/rev_...` directories and NO snapshot archives.

---

# 5. Hydration & Recovery Protocol

When `POST /v1/workspaces/:id/ensure` is called:

```text
Container warm & dev server running?
    │
   yes ──> Return ready (status: ready, url: ...)
    │
   no
    │
    ▼
Wake / initialize Cloudflare Sandbox
    │
    ▼
Valid R2 workspace backup exists?
(backup epoch == current epoch AND compatible Git base)
    ├── yes ──> Restore R2 backup (/workspace/app restored)
    └── no  ──> git clone <repo_url> /workspace/app
                 git checkout vibeeasy/dev
                 pnpm install
    │
    ▼
Start managed dev server:
pnpm dev --host 0.0.0.0 --port 5173
    │
    ▼
Wait for local HTTP readiness on port 5173
    │
    ▼
Record dev_process_id & status: ready in WorkspaceCoordinator
```

### R2 Workspace Backup: Recovery Cache, NOT Source of Truth
- Cloudflare Sandbox container files disappear when compute sleeps or is recycled.
- Uncheckpointed, dirty working tree edits can be preserved across container sleeps using Cloudflare Sandbox directory backups.
- **Invariant**: R2 backups are strictly an opportunistic recovery cache to prevent lost work. GitHub remains the authoritative source of truth.
- If a backup is corrupted, stale, or incompatible with the remote Git branch, it is discarded and the workspace re-hydrates cleanly from Git.

---

# 6. Structured Checkpoint Primitive

The bridge exposes a first-class `checkpoint` operation:

```http
POST /v1/workspaces/:id/checkpoint
Content-Type: application/json

{
  "operation_id": "op_01k7checkpoint123",
  "expected_epoch": 1,
  "message": "Add user profile component"
}
```

Internal Execution:
1. `git status --porcelain` to check for modifications.
2. If clean, return current `HEAD` commit SHA immediately.
3. `git add -A`
4. `git commit -m "<message>"`
5. `git push origin HEAD:vibeeasy/dev`
6. Parse new commit SHA and update `last_checkpoint_sha` in coordinator state.
7. Return:
   ```json
   {
     "commit_sha": "a83fc2...",
     "branch": "vibeeasy/dev"
   }
   ```

**Boundary Rule**: The bridge only ever pushes to `vibeeasy/dev`. It NEVER merges to `main`. Merging `vibeeasy/dev` into `main` is owned exclusively by the VibeEasy Go control plane and GitHub App integration.

---

# 7. Hot Reloading & Dev Server Supervision

### Hot Reloading
- The dev server is launched as a background process:
  ```bash
  pnpm dev --host 0.0.0.0 --port 5173
  ```
- Application frameworks (Vite, Next, Hono) detect file edits via Linux `inotify` and broadcast HMR updates to connected browser clients over WebSockets.
- The bridge proxies WebSocket and HTTP traffic transparently through the signed sandbox URL.
- **Do NOT build file watching, change notification, or HMR coordination into the bridge.**

### Dev Server Supervision
- The coordinator stores `dev_process_id` and `dev_process_port`.
- Because Cloudflare process handles are only valid for the lifetime of the physical container:
  - When inspecting: if `getProcess(dev_process_id)` returns null (container was recycled), the bridge relaunches the dev server from stored launch metadata.
  - If the dev process exits with an error: status moves to `degraded`, capturing the exit code and stderr.

---

# 8. Outbound Credential Security

Potentially untrusted agent-generated code runs inside the Sandbox.
- **Never inject long-lived Git credentials or GitHub App private keys into the container.**
- **Never store credentials in `/workspace/app/.git/config` or container environment variables.**
- Outbound Git network requests (`git fetch`, `git push`) flow through a Cloudflare outbound request handler that injects short-lived, repo-scoped installation tokens at the network boundary.

---

# 9. Signed Sandbox Access Proxy

Public access to the running application is authenticated via signed tokens:

```text
Browser Client
      │
      ▼
https://sandbox.vibeeasy.dev/s/<signed-token>/*
      │
      ▼
Bridge Worker (verifies HMAC signature & token expiration)
      │
      ▼
Proxy to Container localhost:5173 (HTTP & WebSockets)
```

- Tokens are signed with a shared HMAC secret.
- Token payload contains `workspace_id`, `port`, `expires_at`.
- No global database lookup is required to route traffic to the container.

---

# 10. Bridge HTTP API Reference

All requests between Go Control Plane and Bridge Worker require `Authorization: Bearer <BRIDGE_SECRET>`.

### Workspace Lifecycle
- `POST /v1/workspaces/:id/ensure`: Ensures workspace compute is active, hydrated, and dev server is running.
- `GET  /v1/workspaces/:id`: Returns workspace status, epoch, branch, commit, dev server state.
- `POST /v1/workspaces/:id/recreate`: Destructively recreates the workspace from Git (increments epoch).
- `POST /v1/workspaces/:id/stop`: Releases container compute resources.

### Command Execution
- `POST /v1/workspaces/:id/exec`:
  ```json
  {
    "operation_id": "op_01k...",
    "expected_epoch": 1,
    "command": ["pnpm", "test"],
    "cwd": "/workspace/app",
    "env": {}
  }
  ```
- `GET  /v1/workspaces/:id/processes/:id`: Process status and exit code.
- `GET  /v1/workspaces/:id/processes/:id/logs`: Stdout and stderr logs.
- `POST /v1/workspaces/:id/processes/:id/kill`: Terminate a running process.

### Git Checkpoint
- `POST /v1/workspaces/:id/checkpoint`:
  ```json
  {
    "operation_id": "op_01k...",
    "expected_epoch": 1,
    "message": "Add feature"
  }
  ```

### Live App Access
- `ALL /s/:token/*`: Authenticated HTTP & WebSocket reverse proxy to the application dev server.
