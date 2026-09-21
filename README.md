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
| `docs` | Active architecture and operational documentation |
| `tasks` | Small scoped execution queue for unfinished work |
| `dicussions` | Preserved project discussions and notes; non-authoritative |

The platform Worker owns Sandbox operations directly. GitHub stores app source; the Sandbox checkout uses `vibeeasy/dev`, and production builds use exact commits on `main`. The separate dispatch Worker serves production user Workers. See [architecture](docs/architecture.md) and [infrastructure ownership](docs/platform-infrastructure.md).

## Agent onboarding

A fresh coding agent should read, in order:

1. [`AGENTS.md`](AGENTS.md)
2. [`docs/README.md`](docs/README.md)
3. one scoped file from [`tasks/`](tasks/README.md), if working from the execution queue
4. the relevant active domain document
5. the current code and tests

Historical migration/design material is not an implementation contract. The [documentation contract](docs/README.md) defines what is authoritative and how documentation drift is handled.

## Local development

Use Node.js 24 LTS (24.21.0), Corepack, and pnpm 12.5.1. Docker is required for PostgreSQL integration tests and builds the Sandbox image.

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm check
corepack pnpm --filter vibeeasy-starter build
```

For local Worker development, start PostgreSQL and apply migrations with `docker compose -f docker/docker-compose.yml up -d postgres` and `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/vibeeasy_dev corepack pnpm db:migrate`. Tests create their own database container.

The platform Worker needs `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `SANDBOX_ACCESS_SECRET`, and the GitHub App settings in ignored `apps/platform/.dev.vars`. Set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` to the local PostgreSQL URL, then run `corepack pnpm dev:api`. The local command generates an ignored Wrangler config. Deployment config requires `VIBEEASY_HYPERDRIVE_ID` from OpenTofu.

Dispatch config requires `VIBEEASY_DISPATCH_NAMESPACE` from OpenTofu and `VIBEEASY_APPS_DOMAIN`. Run `corepack pnpm --filter @vibeeasy/dispatch config:deploy` before its Wrangler deployment. A host of `app_<canonical ID>.<apps domain>` maps to the `app-<canonical ID>` user Worker script.

[Local development](docs/local-development.md) has the setup details. The current unfinished work is tracked only in the [`tasks/` queue](tasks/README.md); architecture docs intentionally do not duplicate phase/progress status. Real Cloudflare and GitHub development-loop acceptance has not yet passed.
