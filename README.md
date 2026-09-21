# VibeEasy Platform

VibeEasy is an agent-first application platform. Agents build and operate customer apps through MCP and REST; humans own workspaces, approvals, billing, and oversight.

## Repository

| Path | Purpose |
| --- | --- |
| `apps/platform` | Hono REST/MCP, Better Auth, GitHub App, direct Sandbox SDK, preview routes |
| `apps/dispatch` | Production hostname routing to Workers for Platforms |
| `packages/db` | PostgreSQL/Drizzle schema and migrations |
| `packages/protocol` | Prefixed IDs and production Worker naming shared by both Workers |
| `templates/starter` | Canonical React, Hono, D1, Vite customer app |
| `infra` | OpenTofu for long-lived Neon and Cloudflare resources |
| `dicussions` | Preserved project discussions and notes |

The platform Worker owns Sandbox operations directly. GitHub stores app source; the Sandbox checkout uses `vibeeasy/dev`, and production builds use exact commits on `main`. The separate dispatch Worker serves production user Workers. See [architecture](docs/architecture.md) and [infrastructure ownership](docs/platform-infrastructure.md).

## Local development

Use Node.js 22+, Corepack, and pnpm 10.17.1. Docker provides local PostgreSQL and builds the Sandbox image.

```bash
corepack pnpm install --frozen-lockfile
docker compose -f docker/docker-compose.yml up -d postgres
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/vibeeasy_dev corepack pnpm db:migrate
VIBEEASY_TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/vibeeasy_dev corepack pnpm check
corepack pnpm --filter vibeeasy-starter build
```

The platform Worker needs `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `SANDBOX_ACCESS_SECRET`, and the GitHub App settings in ignored `apps/platform/.dev.vars`. Set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` to the local PostgreSQL URL, then run `corepack pnpm dev:api`. The local command generates an ignored Wrangler config. Deployment config requires `VIBEEASY_HYPERDRIVE_ID` from OpenTofu.

Dispatch config requires `VIBEEASY_DISPATCH_NAMESPACE` from OpenTofu and `VIBEEASY_APPS_DOMAIN`. Run `corepack pnpm --filter @vibeeasy/dispatch config:deploy` before its Wrangler deployment. A host of `app_<canonical ID>.<apps domain>` maps to the `app-<canonical ID>` user Worker script.

[Local development](docs/local-development.md) has the setup details. [Rebuild progress](docs/rebuild-progress.md) records completed work, checks, and remaining cloud acceptance gaps. Local tests and Wrangler dry-runs have passed; real Cloudflare and GitHub development-loop acceptance has not yet passed.
