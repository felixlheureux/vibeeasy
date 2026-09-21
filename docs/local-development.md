# Local development

## Prerequisites

Install Node.js 22+, Corepack, Docker, and OpenTofu for infrastructure validation. This workspace uses pnpm 10.17.1. Run commands from the repository root.

```bash
corepack pnpm install --frozen-lockfile
docker compose -f docker/docker-compose.yml up -d postgres
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/vibeeasy_dev corepack pnpm db:migrate
VIBEEASY_TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/vibeeasy_dev corepack pnpm check
```

`pnpm check` runs TypeScript typechecks, Vitest tests, and Biome. PostgreSQL integration tests run only when `VIBEEASY_TEST_DATABASE_URL` is set. Use an isolated database for tests that may create and clean rows. Build the starter separately with `corepack pnpm --filter vibeeasy-starter build`.

## Platform Worker

Create ignored `apps/platform/.dev.vars` with `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `SANDBOX_ACCESS_SECRET`, `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY_PKCS8`, `GITHUB_ORGANIZATION`, and `GITHUB_STARTER_TEMPLATE`. Set `BETTER_AUTH_URL` to the local Worker origin such as `http://localhost:8787`. Use a private PKCS8 PEM for the GitHub App key.

Set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` in the shell to the local PostgreSQL URL. Then run `corepack pnpm dev:api`. The command generates ignored `apps/platform/wrangler.generated.jsonc` with a local placeholder Hyperdrive ID. Deployment config generation refuses a placeholder and requires `VIBEEASY_HYPERDRIVE_ID` from OpenTofu output.

## Dispatch Worker

`corepack pnpm --filter @vibeeasy/dispatch config:local` generates an ignored local Wrangler config. Production config requires `VIBEEASY_DISPATCH_NAMESPACE` and `VIBEEASY_APPS_DOMAIN`, then `corepack pnpm --filter @vibeeasy/dispatch config:deploy`. The namespace must already exist and come from OpenTofu state.

## Cloud acceptance

Local tests and Wrangler dry-runs verify code and bindings but do not exercise provider behavior. Cloud acceptance requires a configured Neon/Hyperdrive environment, GitHub App, private starter template, Cloudflare account, Sandbox container deployment, and a fixture app/repository. Record commands and results in [rebuild progress](rebuild-progress.md). Do not delete or repurpose an existing provider resource merely to run a test.
