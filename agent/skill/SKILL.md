---
name: vibeeasy-agent
description: Operates applications on the VibeEasy platform via MCP and HTTP API. Enables AI coding agents to create apps, build and package versioned artifacts, deploy to sandbox environments, track durable operations, search runtime logs, and perform automated self-healing.
---

# VibeEasy Agent Skill

This skill teaches coding agents how to autonomously build, deploy, operate, diagnose, and evolve customer full-stack applications on the VibeEasy platform.

## 1. Operating Model

VibeEasy uses a human-agent partnership model:
- **Human**: Defines intent, approves sensitive operations (e.g. production releases, spending changes), inspects outcomes.
- **Agent**: Modifies application code, provisions/binds capabilities, packages artifacts, deploys to environments, inspects operations, searches logs, diagnoses errors, and verifies runtime health.

```text
Human (Intent & Approval) ──> Agent (MCP / HTTP) ──> VibeEasy Control Plane ──> Deployed Application
```

---

## 2. MCP Tools Reference

VibeEasy exposes machine-operable primitives via MCP stdio tools.

| MCP Tool | Description | Key Parameters |
|---|---|---|
| `apps.create` | Creates a new application | `name` (string), `slug` (alphanumeric hyphenated) |
| `apps.inspect` | Retrieves application and its environments | `app_id` (prefixed `app_...`) |
| `apps.health` | Checks platform connectivity | None |
| `artifacts.create` | Uploads and registers an artifact bundle | `app_id`, `archive_base64` (tar.gz) |
| `artifacts.finalize` | Finalizes uploaded artifact to ready state | `artifact_id` (prefixed `art_...`) |
| `sandbox.deploy` | Deploys a ready artifact to sandbox | `environment_id` (`env_...`), `artifact_id` (`art_...`), `idempotency_key` (required) |
| `operations.get` | Polls progress and checkpoints of an operation | `operation_id` (`op_...`) |
| `logs.search` | Queries scoped runtime logs for diagnosis | `app_id` (required), `environment`, `level`, `query`, `limit` |

### Invariant: Idempotency Keys on Mutations
All mutating actions (e.g. `sandbox.deploy`) strictly require a unique `idempotency_key` (e.g. `idem-deploy-<uuid>`):
- Replaying the same key with identical parameters returns the existing operation without re-executing.
- If a deployment is already in progress, the matching idempotency key resolves to the original operation rather than returning an `ENVIRONMENT_BUSY` conflict.

---

## 3. End-to-End Application Lifecycle

### Step 1: Create or Inspect App
Before deploying, ensure the app and target sandbox environment exist:
```json
// Call apps.create
{
  "name": "My Application",
  "slug": "my-app"
}
// Returns { "id": "app_01...", "environments": [{ "id": "env_01...", "name": "sandbox" }] }
```

### Step 2: Build & Package Artifact
Applications deployed to VibeEasy are packaged as `.tar.gz` archives containing a root `manifest.json`.
1. Compile the server entrypoint (e.g. Hono Cloudflare Worker) to `worker/index.js`.
2. Build frontend assets (e.g. React/Vite) to `assets/`.
3. Copy database schema migrations (e.g. Drizzle SQL) to `migrations/`.
4. Generate `manifest.json` adhering to Version 1 format:
```json
{
  "manifest_version": 1,
  "runtime": "cloudflare-worker",
  "entrypoint": "worker/index.js",
  "assets": {
    "directory": "assets"
  },
  "bindings": [
    {
      "name": "DB",
      "type": "d1",
      "logical_resource": "primary_database"
    }
  ],
  "migrations": [
    {
      "id": "0001_initial_schema",
      "path": "migrations/0001_initial_schema.sql",
      "sha256": "de6e59c0a168970be051dc472ac0ac3fb73866005842b768400461725c3d7fa1"
    }
  ]
}
```
5. Archive into `.tar.gz`:
```bash
tar -czf artifact.tar.gz -C dist manifest.json worker assets migrations
```

### Step 3: Deploy to Sandbox
1. Call `artifacts.create` with the base64-encoded `.tar.gz` data.
2. Call `sandbox.deploy`:
```json
{
  "environment_id": "env_01...",
  "artifact_id": "art_01...",
  "idempotency_key": "idem-deploy-unique-key-123"
}
```
Returns an operation object: `{ "id": "op_01...", "status": "pending" }`.

### Step 4: Track Durable Operation
Deployments execute asynchronously via durable worker workflows. Poll `operations.get` until terminal:
```json
// Call operations.get
{
  "operation_id": "op_01..."
}
```
Workflow phases proceed through:
1. `validate_artifact`: Validates manifest structure, entrypoint existence, and migration checksums.
2. `ensure_database`: Provisions logical D1 database for the environment.
3. `migrate`: Executes pending SQL migrations using the migration ledger (`_vibeeasy_migrations`).
4. `upload_assets`: Deploys static client assets.
5. `deploy_worker`: Uploads and binds the Cloudflare Worker script.
6. `health_check`: Executes HTTP probe verifying runtime connectivity.
7. Terminal status: `succeeded` or `failed`.

---

## 4. Self-Healing & Log Diagnosis Loop

When an operation fails or customer requests report runtime errors:

```text
Operation Failed / Runtime Error
              │
              ▼
   Search Logs (`logs.search`)
              │
              ▼
    Locate Error Trace
              │
              ▼
     Fix Application Code
              │
              ▼
  Generate Safe Migrations (if schema changed)
              │
              ▼
    Build & Re-Package Artifact
              │
              ▼
    Deploy to Sandbox (`sandbox.deploy`)
              │
              ▼
    Verify Succeeded Operation & Health
```

### Querying Logs:
```json
// Call logs.search
{
  "app_id": "app_01...",
  "level": "error",
  "limit": 20
}
```
Logs are scoped strictly to the application tenant. Identify unhandled exceptions, SQL syntax errors, or null-pointer dereferences in the message.

---

## 5. Specialized Rule References
- For database migrations: see [`rules/migrations.md`](rules/migrations.md)
- For artifact packaging and manifest details: see [`rules/artifacts.md`](rules/artifacts.md)
- For failure triage and debugging: see [`rules/debugging.md`](rules/debugging.md)
