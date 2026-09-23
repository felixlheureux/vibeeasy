# Local development

The generated local Worker configuration labels structured platform telemetry with environment and release `local`. Deployment configuration stamps the current Git commit SHA by default; `VIBEEASY_RELEASE` may supply a full 40-character Git SHA and `VIBEEASY_ENVIRONMENT` may set the deployment environment.

## Prerequisites

Install Node.js 24 LTS (24.21.0), Corepack, Docker, and OpenTofu for infrastructure validation. This workspace pins pnpm 12.5.1. Run commands from the repository root.

The workspace sets pnpm's minimum package release age to 60 minutes because its committed Cloudflare dependencies can be newer than pnpm 12's 24-hour default. Dependency build scripts are approved only for `esbuild`, `sharp`, and `workerd`.

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm check
```

`pnpm check` runs TypeScript typechecks, focused Node tests, local Cloudflare Worker runtime tests, PostgreSQL integration tests, the canonical starter Worker and D1 smoke test, Biome, and documentation checks. Runtime tests use Cloudflare's `@cloudflare/vitest-plugin` and workerd with the committed Wrangler bindings; they require a free local loopback port but no Cloudflare account. Integration tests start one ephemeral official `postgres:18-alpine` Testcontainer, apply the committed Drizzle migrations, and stop it after the run. Docker or another Testcontainers-supported container runtime must be running. No manually created test database or test database URL is needed.

For a focused run, use `corepack pnpm --filter @vibeeasy/platform test:unit`, `corepack pnpm --filter @vibeeasy/platform test:runtime`, `corepack pnpm --filter @vibeeasy/platform test:integration`, or `corepack pnpm test:starter`. Build the starter separately with `corepack pnpm --filter vibeeasy-starter build`. These local tests do not call real GitHub, Sandbox cloud infrastructure, or the production dispatch namespace.

The OAuth integration test creates its own Better Auth user and local native OAuth client in PostgreSQL, then serves the platform's JWKS endpoint on loopback port 8787 for real MCP token verification. Keep that port free when running the integration suite. External CIMD client metadata remains fail-closed; cloud acceptance for a pinned CIMD transport is still outstanding.

To mirror the separate CI infrastructure job, run `tofu fmt -check -recursive infra`, then `tofu init -backend=false -input=false -lockfile=readonly` and `tofu validate` in each `infra/environments/{development,staging,production}` root. Initialization downloads pinned providers without connecting to a state backend or requiring Cloudflare or Neon credentials.

For local Worker development, start a PostgreSQL database and migrate it:

```bash
docker compose -f docker/docker-compose.yml up -d postgres
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/vibeeasy_dev corepack pnpm db:migrate
```

## Platform Worker

Local Worker secrets use ignored `apps/platform/.dev.vars`; do not use root `.env` as a second Worker secret convention. The current Worker needs `BETTER_AUTH_SECRET`, `SANDBOX_ACCESS_SECRET`, `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, and `GITHUB_APP_PRIVATE_KEY_PKCS8`. Non-sensitive Worker configuration such as URLs, hostnames, organization/template names, and sleep policy belongs in Wrangler configuration rather than being promoted to secrets merely for convenience. `SANDBOX_HOSTNAME=sandbox.vibeeasy.dev` is a committed Wrangler variable. Both public hostnames must route to the platform Worker; preview requests are selected by hostname, so a local request to `localhost` follows the API route unless it uses the configured preview host.

The committed `apps/platform/.dev.vars.example` lists required secret names. The base `apps/platform/wrangler.jsonc` declares the same names in `secrets.required`; the generated config preserves this contract unchanged. Non-sensitive Worker configuration such as `BETTER_AUTH_URL`, `GITHUB_ORGANIZATION`, `GITHUB_STARTER_TEMPLATE`, `SANDBOX_HOSTNAME`, and `SANDBOX_SLEEP_AFTER` lives in Wrangler `vars`, not in `.dev.vars`.

Set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` in the shell to the local PostgreSQL URL. Then run `corepack pnpm dev:api`. The command generates ignored `apps/platform/wrangler.generated.jsonc` with a local placeholder Hyperdrive ID. Deployment config generation refuses a placeholder and requires `VIBEEASY_HYPERDRIVE_ID` from OpenTofu output.

The configured `BETTER_AUTH_URL` is the API/auth origin. Better Auth sends browser authorization through `/sign-in` and `/consent` there; both pages use the existing Better Auth email/password session and OAuth transaction.

The platform Wrangler config includes the existing Sandbox Durable Object and the `APP_COORDINATOR` Durable Object, with a separate v2 migration for the coordinator. Local Wrangler uses local Durable Object storage; the coordinator requires no additional secret or OpenTofu resource.

`DATABASE_URL` used by Drizzle migration tooling is process/tooling configuration, not a Worker secret binding. Integration tests obtain their connection URI from Testcontainers.

Worker runtime and binding types are generated from the actual Wrangler configuration using `pnpm --filter @vibeeasy/platform types` and committed as `apps/platform/worker-configuration.d.ts`. This replaces `@cloudflare/workers-types` with types that match the Worker's exact compatibility date, flags, and bindings. After changing `wrangler.jsonc` or `scripts/wrangler-config.mjs`, regenerate and commit the declaration. The `typecheck` script includes `wrangler types --check` to catch drift; `corepack pnpm check` detects stale generated types automatically.

## Dispatch Worker

`corepack pnpm --filter @vibeeasy/dispatch config:local` generates an ignored local Wrangler config. Production config requires `VIBEEASY_DISPATCH_NAMESPACE` and `VIBEEASY_APPS_DOMAIN`, then `corepack pnpm --filter @vibeeasy/dispatch config:deploy`. The namespace must already exist and come from OpenTofu state.

## Cloud acceptance

Local tests and Wrangler dry-runs verify code and bindings but do not exercise provider behavior. Cloud acceptance requires a configured Neon/Hyperdrive environment, GitHub App, private starter template, Cloudflare account, Sandbox container deployment, and a fixture app/repository. Do not claim cloud behavior from a local bundle or skipped test. Current cloud acceptance work is tracked in the [`tasks/` queue](../tasks/README.md).

Install the pinned Playwright browser once with `corepack pnpm exec playwright install chromium`. Copy `.env.test.example` to the ignored root `.env.test` and fill only the `VIBEEASY_CLOUD_TEST_*` process inputs, then run `corepack pnpm test:cloud`. The command fails during preflight when the explicit cloud flag, deployed HTTPS platform origin, Container application ID, direct fixture database URL, provider credentials, or browser are unavailable. The suite creates its own short-lived Better Auth user and workspace; no permanent test-user password is stored.

Root `.env.test` is loaded explicitly by this external test runner only and is not loaded by Wrangler or the platform Worker. Local Worker secrets continue to use `apps/platform/.dev.vars`; deployed Worker secrets continue to use Cloudflare/CI secret management. The cloud suite maps its prefixed Cloudflare credentials into the Wrangler subprocess only when it performs authenticated provider-side Container lifecycle observation.

## Documentation checks

Run:

```bash
corepack pnpm docs:check
```

This verifies the authoritative doc set and local Markdown links. See the [documentation contract](README.md) for the required documentation-impact process when code changes.
