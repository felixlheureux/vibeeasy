# VibeEasy architecture

## Runtime boundaries

```text
agent / future console
        │
        ▼
apps/platform (Hono REST + MCP + Better Auth)
        ├── packages/db → Hyperdrive → PostgreSQL
        ├── GitHub App → private managed source repositories
        ├── getSandbox() → Sandbox Durable Object → isolated container
        └── future deployment workflow → Workers for Platforms

production request → apps/dispatch → dispatch namespace → app user Worker
```

The platform Worker owns the control plane. REST and MCP adapters call the same application services. Authorization is checked before provider or Sandbox access. Durable state lives in PostgreSQL. A request ID follows each public HTTP request. Public resource IDs use UUIDv7 with type prefixes from `packages/protocol`.

## Source and execution

A managed private GitHub repository is the only durable source of an app. Its name is `vibeeasy/app-<full app UUID>`. `vibeeasy/dev` backs the mutable Sandbox checkout at `/workspace/app`; `main` backs immutable production builds. `workspace.checkpoint` will commit and push development changes. `production.deploy` will merge to `main` and deploy an exact commit SHA. The physical Sandbox may be recreated from GitHub; uncheckpointed edits are ephemeral.

The platform Worker uses Cloudflare's Sandbox SDK directly. Workspace hydration, pnpm dependency installation, process control, file operations, preview proxying, and GitHub outbound policy live under `apps/platform/src/sandbox`. Customer code executes only inside the Sandbox container. The outbound handler restricts Git requests to the assigned repository and injects a repository-scoped GitHub App token. Signed, expiring tokens protect live previews.

## Production routing

`apps/dispatch` has only a dispatch namespace binding and apps-domain setting. `packages/protocol` maps `app_<canonical Crockford ID>.<apps domain>` to the exact script name `app-<canonical Crockford ID>`. The future deployment workflow must use that same helper. The dispatch Worker forwards the original request to the selected user Worker and has no database, GitHub, auth, or Sandbox binding.

## Infrastructure ownership

OpenTofu owns long-lived Neon, Hyperdrive, and dispatch namespace resources. Worker code deploys with Wrangler/CI. Application services and workflows use provider APIs for app-specific repositories, Sandboxes, production Workers, and future D1/R2 resources. See [platform infrastructure](platform-infrastructure.md).

## Current implementation limits

App create/get/list, Sandbox state/ensure, signed preview routing, initial MCP tools, and production dispatch routing exist. Better Auth OAuth discovery and unauthenticated MCP challenges pass local PostgreSQL tests. CIMD remains fail-closed pending a safe Workers metadata transport. Sandbox mutations beyond app creation still need durable idempotency and complete MCP exposure. The real cloud development loop, deployment workflow, production fixture, and human dashboard remain outstanding. See [progress](rebuild-progress.md) for checks and next actions.
