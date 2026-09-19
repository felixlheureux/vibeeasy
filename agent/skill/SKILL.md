---
name: vibeeasy-agent
description: Operates applications on the VibeEasy platform via MCP and HTTP API. Enables AI coding agents to create apps, interact with a full remote development sandbox (filesystem, shell, package manager, dev server, preview), checkpoint changes to managed Git (vibeeasy/dev), deploy to Production (main), track operations, and search logs.
---

# VibeEasy Agent Skill

This skill teaches coding agents how to autonomously develop, test, operate, and deploy full-stack applications on the VibeEasy platform.

## 1. Operating Model

VibeEasy is a **remote application development runtime for AI agents**:
- **GitHub is the sole durable source of truth** for code history and production deployments.
- **The Sandbox is a mutable development computer** (`vibeeasy/dev`) running in Cloudflare Sandbox with filesystem, shell, processes, package manager, and live Vite HMR preview.
- **Production is an immutable deployment** materialized from an exact commit SHA on `main`.

```text
Human (Intent & Approval) ──> Agent (MCP / HTTP) ──> VibeEasy Control Plane ──> Sandbox / Production
```

---

## 2. MCP Tools Reference

VibeEasy exposes machine-operable primitives via MCP stdio tools.

| MCP Tool | Description | Key Parameters |
|---|---|---|
| `apps.create` | Creates a new application and its default sandbox environment | `name` (required), `idempotency_key` (required), `slug` (optional) |
| `apps.inspect` | Inspects an application configuration and its default environments | `app_id` (required, prefixed `app_...`) |
| `apps.health` | Inspects application and environment runtime health | `app_id` (required), `environment_id` (required) |
| `workspace.list` | List files and directories in the application development workspace | `app_id` (required), `path` (optional) |
| `workspace.read` | Read the full content of a file from the workspace | `app_id` (required), `path` (required) |
| `workspace.write` | Write content to a file in the workspace | `app_id` (required), `path` (required), `content` (required) |
| `workspace.search` | Search for text patterns across the workspace | `app_id` (required), `query` (required) |
| `workspace.exec` | Execute shell commands in the sandbox (e.g. pnpm test, pnpm add, pnpm lint) | `app_id` (required), `command` (required), `cwd` (optional) |
| `workspace.processes` | Inspect running processes inside the sandbox | `app_id` (required) |
| `workspace.logs` | Read development server and container logs | `app_id` (required) |
| `workspace.preview` | Get live preview URL for the running development sandbox | `app_id` (required) |
| `workspace.checkpoint` | Commit and push current workspace changes to the development branch (`vibeeasy/dev`) | `app_id` (required), `message` (required) |
| `production.deploy` | Deploy latest checkpointed changes to Production by merging `vibeeasy/dev` into `main` | `app_id` (required), `idempotency_key` (required) |
| `production.status` | Inspect current production deployment status, URL, and health | `app_id` (required) |
| `operations.get` | Inspect active phase, execution status, and step checkpoints of an operation | `operation_id` (required, prefixed `op_...`) |
| `logs.search` | Queries scoped runtime execution logs emitted by deployed applications | `app_id` (required), `environment_id` (optional), `level` (optional), `query` (optional), `limit` (optional) |

### Invariant: Idempotency Keys on Mutations
All mutating actions (e.g. `apps.create`, `production.deploy`) strictly require a unique `idempotency_key`.
- Replaying the same key with identical parameters returns the existing operation without duplicate execution.

---

## 3. End-to-End Application Lifecycle

### Step 1: Create or Inspect App
```json
// Call apps.create
{
  "name": "Customer CRM",
  "slug": "customer-crm",
  "idempotency_key": "idem-create-app-123"
}
```

### Step 2: Develop in Sandbox
Use the full remote developer environment:
```json
// Install package
// Call workspace.exec
{
  "app_id": "app_01...",
  "command": ["pnpm", "add", "recharts"]
}

// Write code
// Call workspace.write
{
  "app_id": "app_01...",
  "path": "src/Dashboard.tsx",
  "content": "export default function Dashboard() { ... }"
}

// Run checks
// Call workspace.exec
{
  "app_id": "app_01...",
  "command": ["pnpm", "test"]
}
```

### Step 3: Checkpoint
Make your working tree changes durable by pushing to `vibeeasy/dev`:
```json
// Call workspace.checkpoint
{
  "app_id": "app_01...",
  "message": "Add customer dashboard with recharts"
}
```

### Step 4: Deploy to Production
When the human approves release:
```json
// Call production.deploy
{
  "app_id": "app_01...",
  "idempotency_key": "idem-deploy-prod-001"
}
```
VibeEasy merges `vibeeasy/dev` into `main`, records the exact commit SHA, builds the application, and deploys it to Production.
