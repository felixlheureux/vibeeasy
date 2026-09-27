# Local development

This document owns the developer setup/runtime workflow. For Project/application terminology, [`project-vocabulary.md`](project-vocabulary.md) is authoritative.

Canonical Project development source root:

```text
/workspace/project
```

Canonical runtime/coordination names:

```text
PROJECT_DIR
ProjectCoordinator
PROJECT_COORDINATOR
```

Do not reintroduce `/workspace/project`, `PROJECT_DIR`, `ProjectCoordinator`, or `APP_COORDINATOR` for Project-owned development state.

## Prerequisites

Install:

```text
Node.js 24 LTS
Corepack
Docker or another Testcontainers-supported container runtime
OpenTofu for infrastructure validation
```

The repository pins pnpm through `packageManager`; run commands from the repository root.

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm check
```

`pnpm check` runs the deterministic local validation stack. It must not require real GitHub/Cloudflare/SaaS credentials.

Focused commands include the current package scripts such as:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:root
corepack pnpm test:conventions
corepack pnpm test:starter
corepack pnpm --filter vibeeasy-starter build
```

Use the actual current `package.json` scripts if names change; do not copy stale commands from historical notes.

## Local PostgreSQL

For local Worker development:

```bash
docker compose -f docker/docker-compose.yml up -d postgres
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/vibeeasy_dev corepack pnpm db:migrate
```

Integration tests create their own PostgreSQL Testcontainer and apply committed Drizzle migrations. They do not require a manually managed test database URL.

The canonical control-plane persistence model uses `projects` / `project_id`, not the old `apps` / `app_id` Project-domain schema.

## Auth Worker

Local Auth Worker secrets live in ignored:

```text
apps/auth/.dev.vars
```

The Auth Worker owns `BETTER_AUTH_SECRET` and human/OAuth identity behavior.

Use the repository's current Auth Worker dev script (currently exposed through root/package scripts) rather than inventing a second startup path.

Worker binding/runtime types are generated from the current Wrangler configuration and committed as the corresponding `worker-configuration.d.ts`.

## Platform Worker

Local Platform Worker secrets live in ignored:

```text
apps/platform/.dev.vars
```

The Platform Worker owns its Sandbox/GitHub credentials. It does **not** own `BETTER_AUTH_SECRET`.

Non-sensitive configuration belongs in the canonical environment/Wrangler configuration, not duplicated across ad-hoc env files.

Typical local setup uses:

```text
CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=<local PostgreSQL URL>
```

then the current Platform Worker local-dev script.

Generated local Wrangler config is ignored. Deployment configuration must use real environment outputs/coordinates and must not accept placeholder production bindings.

The platform Wrangler configuration contains:

```text
Sandbox Durable Object
PROJECT_COORDINATOR Durable Object → ProjectCoordinator
AUTH Service Binding
Hyperdrive binding through generated environment config
BACKUP_BUCKET R2 binding (local mode uses the binding directly)
```

Deployed Sandbox backups also require `BACKUP_BUCKET_NAME`, `CLOUDFLARE_ACCOUNT_ID`, and bucket-scoped `R2_ACCESS_KEY_ID`/`R2_SECRET_ACCESS_KEY` Platform Worker secrets. Provision the backup bucket and lifecycle rule with OpenTofu before deploying the Worker; the deployment secret projection maps Doppler `R2_WORKSPACE_BACKUPS_ACCESS_KEY_ID` and `R2_WORKSPACE_BACKUPS_SECRET_ACCESS_KEY` from `dev` or `prd` to those SDK-required Worker names.

The production Sandbox image must include `squashfs-tools`, `squashfuse`, `fuse-overlayfs`, and `fuse3`. Backup creation alone does not prove restore: the pinned SDK mounts the squashfs archive through FUSE in deployed Containers, while local Wrangler restore uses `unsquashfs`. Task 127's first provider run exposed a missing `/usr/bin/squashfuse` in the earlier image.

To publish a prepared template version, provision a unique `TEMPLATE_PUBLISH_TOKEN` of at least 32 characters in the matching Doppler environment, deploy the Platform Worker with that secret, and run `corepack pnpm template:publish <template-key> <version> <exact-40-character-source-sha>` with `TEMPLATE_PUBLISH_TOKEN` and `PLATFORM_URL` in the operator shell. The command uses the private Platform publication route; it does not expose the token to the Sandbox. A failed publication can be retried with the same key, version, and SHA. The backup is verified by restoring it before the version becomes active.

For a development publication rollout, `node --import tsx scripts/deploy-platform.ts development --platform-only` deploys only the Platform Worker and its projected secrets after the database migration; the normal development deployment command continues to deploy Auth, Platform, and Preview together.

`PROJECT_COORDINATOR` is the canonical binding. `APP_COORDINATOR` is legacy Project-as-App vocabulary and must not return.

### Closed-beta safety policy & quota overrides

VibeEasy enforces typed product-level safety guardrails to bound costs, prevent runaway agent loops, and avoid Cloudflare account concurrency contention during the closed beta (~20–30 testers). These limits are safety policy, not billing entitlements or provider plan ceilings.

The authoritative schema and conservative defaults are exported from `@vibeeasy/config` (`DEFAULT_QUOTA_POLICY`, `DEFAULT_RUNTIME_CONFIG`, and their schemas). Operators can tune environment thresholds using deploy-time variables:

```text
VIBEEASY_QUOTA_MAX_PROJECTS_PER_WORKSPACE               # default: 5 retained projects per ownership workspace
VIBEEASY_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_PROJECT  # default: 1 session
VIBEEASY_QUOTA_MAX_ACTIVE_BROWSER_SESSIONS_PER_USER     # default: 2 sessions
VIBEEASY_QUOTA_WORKSPACE_COMMAND_TIMEOUT_MS             # default: 60000 (60s)
VIBEEASY_QUOTA_WORKSPACE_MAX_OUTPUT_BYTES               # default: 1048576 (1 MiB)
```

Project creation enforces `projects.maxProjectsPerWorkspace` atomically before provisioning. Archived Projects and incomplete provisioning intents count; retrying an existing intent uses its existing slot. The Project quota is scoped to an ownership workspace.

Values are validated when the Platform Worker resolves its typed policy configuration:
- Inputs must be safe positive decimal integers (rejects non-integers, `<= 0`, `NaN`, `Infinity`).
- Cross-field invariants are strictly enforced (e.g. sessions per project $\le$ sessions per user, idle timeout $\le$ max duration, headroom < timeout).
- Invalid configurations fail closed before user request handling.

## Project workspace runtime

The generated application's mutable source checkout is owned by the Project and lives at:

```text
/workspace/project
```

The standard generated-application dev process is conceptually:

```text
cwd  = /workspace/project
argv = pnpm dev --host 0.0.0.0 --port 5173
```

The executable is still correctly called the generated/preview application. The directory/root is Project terminology because it identifies the owning VibeEasy resource.

Managed GitHub repositories use Project naming (`project-<Project token>`), and `vibeeasy/dev` remains the durable development branch.

## Preview Worker

`apps/preview` is a deployable **application** because it is executable ingress software. That monorepo/app terminology is legitimate and must not be renamed to “project.”

Preview authorization/routing state itself is Project-scoped.

## Browser Run session lifecycle

`browser.screenshot` requires an already open Browser Run session. It captures a bounded viewport and returns a JPEG without storing an artifact. Real browser-loop acceptance is in `tests/cloud/browser-loop.cloud.test.ts` and runs only through the explicit cloud test command with its normal non-production preflight; ordinary `pnpm check` does not call Browser Run.

Development uses `vibeeasy.workers.dev`. The current preview host mapping adds a Project label beneath `sandbox-dev.vibeeasy.workers.dev`, but that hostname cannot negotiate TLS in the development account. Cloudflare's Workers Preview/Version URLs use a Project-like prefix within the single Worker hostname label; they do not automatically route arbitrary Project labels to the deployed ingress Worker. Project-scoped workers.dev routing needs its own design and provisioning before the real Browser Run loop can pass. The focused cloud test fails configuration preflight before creating fixtures while the current mapping is configured.

`apps/platform/src/browser/` owns the browser service, transport adapters, and
Cloudflare Browser Run adapter. `apps/platform` has a `BROWSER` binding.
`browser.open` ensures the Project
workspace and navigates a Browser Run session through the signed public preview
bootstrap URL. Browser Run guardrails allow only the Project's exact preview
hostname for HTTP/HTTPS requests. `browser.close` explicitly releases that
session. Session coordinates live in ProjectCoordinator storage and can become
stale when Browser Run expires an idle session; the next open replaces them.
The Browser Run idle keep-alive is ten minutes, not a permanent session
guarantee. Local `wrangler dev` needs a usable Browser binding for an actual
browser operation; ordinary deterministic tests use the narrow runtime fake.

## Dispatch Worker

`apps/dispatch` is the production application router.

Configuration uses the current dispatch namespace/application domain settings. Public production host identity is Project-native (`prj_...`) and the shared `productionScriptName(projectId)` helper maps the Project to the corresponding `project-<token>` User Worker script.

Do not duplicate that naming logic in local tooling/tests.

## OpenTofu validation

To mirror infrastructure validation, run formatting plus backend-free init/validate for the affected environment roots according to current CI scripts.

Validation must not apply/provision resources.

Provider credentials are not needed for syntax/schema validation that is intentionally backend-free.

## Worker type generation

Worker environment/binding types are generated from actual Wrangler configuration. Do not reintroduce a parallel handwritten complete `Env` contract.

After changing Wrangler bindings/config generation, regenerate/check the committed Worker configuration types through the package's current type-generation/typecheck scripts.

## Real-cloud acceptance

Ordinary local tests do not prove real provider behavior.

The real-cloud harness is explicit and opt-in under `tests/cloud/` / the current cloud-test command. It targets an isolated non-production environment and exercises public product paths plus narrow privileged provider assertions/cleanup.

The golden journey is Project-native:

```text
create/select Project
managed Project repository
real Project Sandbox workspace
hydrate /workspace/project
start generated application
load preview
edit source
verify behavior/HMR
checkpoint
verify durable source
destroy physical Sandbox
recover Project workspace
verify checkpointed source
verify uncheckpointed source did not survive destruction
```

Privileged test helpers may bootstrap/assert/cleanup provider truth, but must never make the normal product request succeed in place of the product.

Cloud fixtures must use canonical Project/provider naming from [`resource-naming.md`](resource-naming.md). Do not create legacy `app-...` Project repository/resource names.

## Test and secret domains

Keep these separate:

```text
Local Worker development
  apps/auth/.dev.vars
  apps/platform/.dev.vars

Ordinary deterministic tests
  no provider secret dotenv dependency

Real-cloud acceptance
  .env.cloud locally / CI secret injection

Deployed Worker runtime
  Cloudflare secrets/bindings/vars
```

Do not copy runtime secrets into the cloud harness unless the harness itself genuinely owns/needs that credential.

## Diagnostic CLI

Use the repository's `diagnose` command to correlate safe `error_id` / `operation_id` telemetry when needed.

Diagnostics must remain bounded/redacted and must not expose customer source, prompts, raw command output, request bodies, secrets, auth cookies, or provider credential material.

## Admission tooling

Maintainer admission tooling must require explicit target environment and production confirmation for production mutations. Token/database/auth secrets are never printed except for the intentionally one-time generated admission token case defined by the tool.

## Agent Experience evaluation

VibeEasy's normal AX harness is deterministic and does **not** require local/provider LLM credentials.

Use the current `eval:ax` scripts to exercise the public MCP path with scripted/reference clients and stable fixtures.

Real hosted ChatGPT/Claude/Gemini interoperability is a later deployed acceptance concern, not a dependency of normal local development or `pnpm check`.
