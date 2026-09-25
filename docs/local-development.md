# Local development

The generated local Worker configuration labels structured platform telemetry with environment and release `local`. Deployment configuration stamps the current Git commit SHA by default; `VIBEEASY_RELEASE` may supply a full 40-character Git SHA and `VIBEEASY_ENVIRONMENT` may set the deployment environment.

## Prerequisites

Install Node.js 24 LTS (24.21.0), Corepack, Docker, and OpenTofu for infrastructure validation. This workspace pins pnpm 12.5.1. Run commands from the repository root.

The workspace sets pnpm's minimum package release age to 60 minutes because its committed Cloudflare dependencies can be newer than pnpm 12's 24-hour default. Dependency build scripts are approved only for `esbuild`, `sharp`, and `workerd`.

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm check
```

`pnpm check` runs TypeScript typechecks, focused Node tests, local Cloudflare Worker runtime tests, PostgreSQL integration tests, testing architecture convention checks, the canonical starter Worker and D1 smoke test, Biome, and documentation checks. Runtime tests use Cloudflare's `@cloudflare/vitest-plugin` and workerd with the committed Wrangler bindings; they require a free local loopback port but no Cloudflare account. Integration tests start one ephemeral official `postgres:18-alpine` Testcontainer, apply the committed Drizzle migrations, and stop it after the run. Docker or another Testcontainers-supported container runtime must be running. No manually created test database or test database URL is needed.

For a focused run, use `corepack pnpm --filter @vibeeasy/platform test:unit`, `corepack pnpm --filter @vibeeasy/platform test:runtime`, `corepack pnpm --filter @vibeeasy/platform test:integration`, `corepack pnpm test:root`, `corepack pnpm test:conventions`, or `corepack pnpm test:starter`. Build the starter separately with `corepack pnpm --filter vibeeasy-starter build`. These local tests do not call real GitHub, Sandbox cloud infrastructure, or the production dispatch namespace.

The OAuth integration test creates its own Better Auth user and local native OAuth client in PostgreSQL, then serves the platform's JWKS endpoint on loopback port 8787 for real MCP token verification. Keep that port free when running the integration suite. External CIMD client metadata remains fail-closed; cloud acceptance for a pinned CIMD transport is still outstanding.

To mirror the separate CI infrastructure job, run `tofu fmt -check -recursive infra`, then `tofu init -backend=false -input=false -lockfile=readonly` and `tofu validate` in each `infra/environments/{development,staging,production}` root. Initialization downloads pinned providers without connecting to a state backend or requiring Cloudflare or Neon credentials.

For local Worker development, start a PostgreSQL database and migrate it:

```bash
docker compose -f docker/docker-compose.yml up -d postgres
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/vibeeasy_dev corepack pnpm db:migrate
```

## Auth Worker

Local Auth Worker secrets use ignored `apps/auth/.dev.vars`. The Auth Worker needs `BETTER_AUTH_SECRET`. Run `corepack pnpm dev:auth`.
The Auth Worker serves `/sign-in`, `/consent`, `/api/auth/*`, and the JWKS endpoint for token verification.

Worker runtime and binding types are generated using `pnpm --filter @vibeeasy/auth types` and committed as `apps/auth/worker-configuration.d.ts`.

## Platform Worker

Local Platform Worker secrets use ignored `apps/platform/.dev.vars`; do not use root `.env` as a second Worker secret convention. The Platform Worker needs `SANDBOX_ACCESS_SECRET` and `GITHUB_APP_PRIVATE_KEY_PKCS8`. It does not require or hold `BETTER_AUTH_SECRET`. Non-sensitive Worker configuration such as URLs, hostnames, organization/template names, `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, and sleep policy belongs in `config/environments.ts` and Wrangler configuration rather than being promoted to secrets. `SANDBOX_HOSTNAME=sandbox.vibeeasy.dev` is a committed variable.

The base `apps/platform/wrangler.jsonc` declares required secrets in `secrets.required`; the generated config preserves this contract unchanged. Non-sensitive Worker configuration such as `AUTH_ISSUER_URL`, `AUTH_JWKS_URL`, `MCP_RESOURCE_URL`, `GITHUB_ORGANIZATION`, `GITHUB_STARTER_TEMPLATE`, `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `SANDBOX_HOSTNAME`, and `SANDBOX_SLEEP_AFTER` lives in Wrangler `vars`, not in secrets. Verify configuration integrity at any time with `corepack pnpm config:doctor --offline` and `corepack pnpm config:scan`.

Set `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` in the shell to the local PostgreSQL URL. Then run `corepack pnpm dev:api`. The command generates ignored `apps/platform/wrangler.generated.jsonc` with a local placeholder Hyperdrive ID. Deployment config generation refuses a placeholder and requires `VIBEEASY_HYPERDRIVE_ID` from OpenTofu output.

The Platform Worker acts as an OAuth protected resource server with `/mcp` validating tokens against the Auth Worker's JWKS endpoint. Authenticated REST routes (`/v1/*`) delegate session verification to the Auth Worker via the `AUTH` Service Binding (or internal HTTP fetch).

The platform Wrangler config includes the existing Sandbox Durable Object and the `APP_COORDINATOR` Durable Object, with a separate v2 migration for the coordinator. Local Wrangler uses local Durable Object storage; the coordinator requires no additional secret or OpenTofu resource.

`DATABASE_URL` used by Drizzle migration tooling is process/tooling configuration, not a Worker secret binding. Integration tests obtain their connection URI from Testcontainers.

Worker runtime and binding types are generated from the actual Wrangler configuration using `pnpm --filter @vibeeasy/platform types` and committed as `apps/platform/worker-configuration.d.ts`. This replaces `@cloudflare/workers-types` with types that match the Worker's exact compatibility date, flags, and bindings. After changing `wrangler.jsonc` or `scripts/wrangler-config.mjs`, regenerate and commit the declaration. The `typecheck` script includes `wrangler types --check` to catch drift; `corepack pnpm check` detects stale generated types automatically.

## Dispatch Worker

`corepack pnpm --filter @vibeeasy/dispatch config:local` generates an ignored local Wrangler config. Production config requires `VIBEEASY_DISPATCH_NAMESPACE` and `VIBEEASY_APPS_DOMAIN`, then `corepack pnpm --filter @vibeeasy/dispatch config:deploy`. The namespace must already exist and come from OpenTofu state.

## Cloud acceptance

Local tests and Wrangler dry-runs verify code and bindings but do not exercise provider behavior. Task 12 cloud acceptance is an explicit black-box product test against an already deployed isolated VibeEasy environment, normally the development environment. Do not create a separate Cloudflare `test` Worker environment merely because this is a test; Cloudflare environments are real deployment environments with their own non-inherited vars/bindings/secrets.

The cloud suite lives at root under `tests/cloud/` because it spans the deployed platform, auth/MCP, GitHub, Cloudflare Sandbox/Containers, preview, and browser behavior. Files that execute real cloud acceptance use `*.cloud.test.ts`, and `vitest.cloud.config.ts` selects only that pattern. `corepack pnpm check` typechecks and lints the harness but must not run it, load `.env.cloud`, or contact providers.

### Cloud harness configuration

Use exactly one local cloud-test configuration convention:

```text
.env.cloud.example   committed names/comments only
.env.cloud           ignored local values
```

Copy the example once:

```bash
cp .env.cloud.example .env.cloud
```

Only the cloud acceptance config loader may read `.env.cloud`. It is **test-runner configuration**, not a Worker binding source and not a replacement for Cloudflare secret management.

Keep the three secret/config domains separate:

```text
Local Worker development
  apps/platform/.dev.vars

Deployed Worker runtime
  Cloudflare Worker secrets/bindings/vars

External cloud acceptance harness
  .env.cloud locally
  CI secret store/environment in automation
```

Do not copy deployed Worker runtime secrets such as `BETTER_AUTH_SECRET`, `SANDBOX_ACCESS_SECRET`, preview signing material, or Sandbox Git credentials into `.env.cloud`. The harness only receives coordinates/credentials it itself needs for black-box calls, narrow provider assertions, physical-compute destruction, temporary fixture bootstrap, and cleanup.

Current Task-12 harness configuration includes the deployed HTTPS platform origin, Cloudflare provider-verification coordinates/least-privilege credentials, GitHub provider assertion coordinates, and a temporary direct fixture database URL because Task 12 precedes automatic personal-workspace bootstrap in Task 24.

The cloud-test Cloudflare token must be scoped to the isolated target account and permit Container inspection plus Worker script deployment/deletion. The suite deploys one deterministically named, bearer-protected helper Worker to call the Sandbox binding's `destroy()` method, then deletes that Worker during teardown. This is a temporary provider-side bridge until the maintenance cleanup Worker owns the operation; it is not a product endpoint.

Prefer `VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_FILE` pointing to an ignored PKCS#8 PEM file rather than embedding escaped/base64 multiline key material in dotenv. CI may materialize its stored secret into a temporary PEM file before invoking the suite.

Do not add a redundant `VIBEEASY_CLOUD_TESTS=true` switch. Running `corepack pnpm test:cloud` is the explicit opt-in; structural test selection keeps the suite out of ordinary checks.

Do not add environment variables for every poll interval/timeout. Keep stable test tuning as named code constants until there is a real need for environment-specific tuning.

### Cloud test structure

Task 12 owns the exact conventions in `tasks/12-real-cloud-golden-e2e.md`. The target organization is:

```text
tests/cloud/
├── config.ts
├── preflight.ts
├── oauth.ts
├── mcp.ts
├── browser.ts
├── fixtures.ts
├── providers/
│   ├── cloudflare.ts
│   ├── github.ts
│   └── postgres.ts
└── golden.cloud.test.ts
```

Keep `golden.cloud.test.ts` readable as the product journey. Raw `process.env`, provider credentials, direct PostgreSQL fixture setup, OAuth form mechanics, and provider destruction/cleanup do not belong inline in that test.

The golden product path uses public HTTPS routes, the public MCP endpoint, preview URLs, and one narrow REST parity request. Privileged provider/database helpers are separate trusted fixture/operator code and may only bootstrap missing pre-beta fixture state, assert otherwise invisible provider truth, destroy physical compute, or clean up fixtures. They must never make the normal product call succeed.

Task 12 temporarily permits direct PostgreSQL fixture access because the current product does not yet auto-bootstrap the personal workspace. Keep that code isolated under the fixture/provider boundary and remove it when Task 24 makes the product path self-sufficient.

### MCP and browser tooling

Use the pinned official MCP TypeScript client SDK for the cloud test after OAuth obtains an access token. Do not maintain a hand-written JSON-RPC/SSE/MCP protocol client in the golden suite or hard-code one protocol version for ordinary acceptance; the official client should negotiate the supported profile.

Install the pinned Playwright browser once:

```bash
corepack pnpm exec playwright install chromium
```

The explicit cloud command should preflight configuration/browser availability and then run only the cloud suite:

```bash
corepack pnpm test:cloud
```

The command must fail, not skip/pass, when required cloud configuration is missing.

### Cleanup

Real-cloud fixtures must register cleanup as resources are created. Cleanup is privileged test/operator behavior, not a public VibeEasy endpoint. The golden suite destroys every created Sandbox generation, deletes the managed GitHub repository, and removes its temporary destroy Worker even when a product assertion fails. Database row cleanup remains best-effort and is not required for external-resource cleanup. Cleanup failures must be surfaced explicitly; do not silently leak real provider resources and still report full cloud acceptance as passing.

Use least-privilege development/staging provider credentials. Do not broaden production GitHub/Cloudflare credentials merely so a test can delete a fixture.

## Diagnostic CLI

To correlate an `error_id` or `operation_id` to a structured telemetry timeline, use `corepack pnpm diagnose`:

```bash
# Query by error_id or operation_id
corepack pnpm diagnose err_0192458a123
corepack pnpm diagnose 60dd186c-54a0-4ff6-8c44-3d9a6914619b
corepack pnpm diagnose op_0192458a456 --env production --since 2h

# Query local log captures (JSON or JSON Lines)
corepack pnpm diagnose err_123 --file ./logs/dev.jsonl

# Output machine-readable JSON for agents
corepack pnpm diagnose err_123 --json
```

### Supported Identifiers
- `error_id`: Prefixed (`err_...`) or standard UUID format returned in public error responses (`ProblemDetails.error_id`). Resolves error details and correlates the full operation timeline sharing that failure's `operation_id`.
- `operation_id`: Prefixed (`op_...`) or UUID format. Correlates all events belonging to that logical operation, including retries and attempts.

### Remote Configuration
Remote queries use the Cloudflare Workers Observability REST API (`POST /accounts/{account_id}/workers/observability/telemetry/query`).
- Requires `CLOUDFLARE_API_TOKEN` with Workers Observability read permissions in the environment.
- Account ID coordinate is resolved from `config/environments.js` (or overridden via `CLOUDFLARE_ACCOUNT_ID`).
- `--env` selects target environment (`development`, `production`, `local`; default: `development`).

### Data Boundaries and Redaction
The diagnostic command retrieves bounded, sanitized telemetry only:
- Safely redacts credentials, Bearer tokens, JWTs, GitHub PATs, authorization headers, cookies, and database connection secrets from messages and stacktraces.
- Enforces an event limit (default 100, maximum 200) with explicit truncation warnings.
- Intentionally never exposes customer source code, user prompts, raw command stdout/stderr, request/response bodies, or arbitrary provider dumps.

## Closed-beta admission CLI

Maintainers can safely manage and audit closed-beta admission using repository tooling:

```bash
# Issue token-based admission in development
corepack pnpm admission issue --env development --generate-token --note "Cohort 1 invite"

# Issue email-bound admission in development or local environment
corepack pnpm admission issue --env development --email user@example.com --expires-in 30d

# Inspect admission status by email, UUID, or token
corepack pnpm admission inspect user@example.com --env development
corepack pnpm admission inspect 0192458a-... --env development --json

# Revoke an admission
corepack pnpm admission revoke 0192458a-... --env development

# Production mutations strictly require explicit opt-in
corepack pnpm admission issue --env production --email vip@example.com --confirm-production
```

### Safety and Operational Invariants
- **Target environment is mandatory**: `--env` must be explicitly specified (`local`, `development`, `test`, `production`). It is never defaulted, inferred from the shell directory, or chosen from an ambient connection string alone.
- **Production mutation guard**: Any mutating command (`issue` or `revoke`) targeting `production` requires `--confirm-production`. Omission fails closed before attempting database connection or mutation.
- **Secret redaction**: Stored token verifier hashes (SHA-256), database passwords, Better Auth secrets, and connection URIs are never printed to stdout/stderr.
- **Single token exposure**: If a token is generated, the raw token is printed exactly once at issuance with a warning.
- **Convergence**: Revoking an already-revoked admission succeeds idempotently with status `revoked`. Attempting to issue a duplicate admission for an active or claimed user fails closed with a domain rejection unless `--force` is explicitly provided.

## Agent Experience (AX) evaluations

VibeEasy includes a deterministic Agent Experience (AX) evaluation harness to verify that coding agents can discover, call, recover from, and complete workflows through the public MCP interface without external LLM dependencies or paid API keys.

```bash
# Run all baseline AX scenarios
corepack pnpm eval:ax

# Run a specific scenario or subset by name filter
corepack pnpm eval:ax stale-edit

# Output structured metrics in JSON format
corepack pnpm eval:ax --json
```

The harness runs entirely in-memory using the official `@modelcontextprotocol/client` and VibeEasy's registered MCP tools. It executes 12 baseline scenarios covering:
- `read-edit`: Focused source inspection and precise optimistic editing (`workspace.edit`).
- `stale-edit-recovery`: Detecting `edit.context_not_found` conflicts, following `inspect_first` guidance via `workspace.read`, and retrying successfully.
- `ambiguous-edit-recovery`: Detecting `edit.context_ambiguous` conflicts, reading surrounding context, disambiguating target text, and retrying.
- `edit-exec-test`: Modifying source code and verifying test execution via `workspace.exec`.
- `edit-checkpoint`: Modifying source code and persisting checkpoints to the development branch (`workspace.checkpoint`).
- `whole-file-fallback`: Replacing or creating complete files via `workspace.write`.
- `avoid-unnecessary-write`: Confirming `old_text === new_text` validations return `changed: false, replacements: 0` without writing.
- `two-related-edits`: Coordinated edits across related files (e.g. definition + callsite) in a single workflow.
- `project-discovery`: Enumerating projects (`apps.list`), inspecting metadata (`apps.inspect`), listing files (`workspace.list`), and checking status (`workspace.status`).
- `invalid-arg-recovery`: Catching schema validation rejections and repairing arguments.
- `bounded-read-pagination`: Reading bounded line slices with `limit` and paginating through files.
- `multiline-literal-edit`: Applying multiline edits containing literal `$`, backticks, template expressions, and regex syntax without substitution corruption.

Structured metrics captured:
- `tool_calls`: Total count and exact sequence of tools invoked.
- `payload_bytes`: Request argument bytes and response content bytes exchanged.
- `conflicts` and `recovery`: Conflicts encountered and whether the agent successfully recovered.
- `argument_validity`: Validation pass rate and count of invalid calls.
- `retry_safety`: Enforces that non-idempotent tools with `retry: "inspect_first"` (e.g. `workspace.edit`, `workspace.exec`) are never repeated without inspecting workspace state first.

## Documentation checks

Run:

```bash
corepack pnpm docs:check
```

This verifies the authoritative doc set and local Markdown links. See the [documentation contract](README.md) for the required documentation-impact process when code changes.
