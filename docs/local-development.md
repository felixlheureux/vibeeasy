# Local development

Server Sentry is optional locally. Explicit deployments require separate
Auth/Platform DSNs and tooling-only `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`,
`SENTRY_AUTH_PROJECT` and `SENTRY_PLATFORM_PROJECT` in the selected Doppler ops
config. Project coordinates are slugs from Sentry project settings, not titles
or numeric IDs. Upload tokens never enter Worker secrets/vars.

From the repository root, `node --import tsx scripts/deploy-platform.ts development --servers-only`
deploys only Auth/Platform with exact injected/uploaded maps. It resolves normal
OpenTofu coordinates and never applies infrastructure or migrates databases.
Full deployment retains the usual ingress/dashboard steps. Missing Sentry
configuration or failed map upload stops publication; inspect uncertain Worker
publication before replay. Hosted event inspection needs Sentry read access
in addition to upload permission.

The explicit production-migration source proof has its own offline native lane:

```bash
docker build --platform linux/amd64 -f apps/platform/Migrations.Dockerfile -t vibeeasy-production-migrations-native:local .
corepack pnpm --filter @vibeeasy/platform test:runtime:migrations
```

The migration image runs `/opt/vibeeasy-migrations/runner.mts` directly with pinned Node 24.21.0. The Builds image copies the same checked source at `/opt/migration-tooling/runner.mts` for its bundle reader. Rebuild both local images after editing it or the shared private input schema. Both images install pinned Zod 4.5.4 under `/opt/image-tooling/build-migration-inputs/`; their checked runners import that image-owned module. Platform `typecheck` includes the strict runtime-tooling program.

Image construction needs registry access. The proof uses real local native compute,
DirectoryBackup and R2 with internet disabled; it requires no provider credential.
Build the shared local egress sidecar using the [native fixture setup](testing.md#native-sandbox-foundation-fixture) before running any native lane.
Official remote migration semantics use the separate `corepack pnpm test:provider:d1`
command and the existing test-config credential preflight.

This document owns the developer setup/runtime workflow. For Project/application terminology, [`project-vocabulary.md`](project-vocabulary.md) is authoritative.

Canonical Project development source root:

```text
/workspace/project
```

Canonical runtime/coordination names:

```text
PROJECT_DIR
ProjectSandbox
PROJECT_SANDBOX
```

Use these Project-owned names only for Project workspace state; do not use App identity for Project admission.

## Debugging without repeated full gates

Follow [debugging.md](debugging.md). Inspect local/cloud evidence and actual executing revision first; run a selected case at the lowest-cost sufficient boundary while diagnosing. Retain complete deterministic and explicit hosted acceptance for the final candidate. Inspect nested package/Turbo graphs before calling a command focused. Do not repeatedly deploy or run full cloud acceptance merely to inspect one login request. Existing deploy guards and resource/timeout policies remain.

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

`pnpm check` runs the deterministic local validation stack. It must not require real GitHub/Cloudflare/SaaS credentials. pnpm owns installation, the lockfile and individual package scripts; Turbo owns repository-wide scheduling for `check`, `test`, `typecheck` and `build`. `turbo.json` caps outer concurrency at one task, independent of host CPU count. The complete gate runs the isolated instruction contract, static checks and compiler tasks before package suites and builds, collecting independent early failures while withholding dependent work. Package-local Auth/Platform `test` commands launch the same Turbo `test:lanes` aggregate; unit, PostgreSQL, direct Worker and CLI runtime tasks remain visible to the scheduler. Selected leaves do not run dependency-package test suites first; the complete gate reaches them through `test:root`. Ordinary Node/jsdom package configs compose `vitest.shared.ts` with a two-worker ceiling per invocation, including both dashboard projects; resource-specific runtime/fixture policies stay in their owning configs. See [test selection](testing.md#prerequisites) for the focused/completion matrix. `scripts/repository-tasks.ts` launches Turbo with a local `pnpm` shim that resolves through Corepack, so an unrelated global pnpm cannot override the repository pin. Use `pnpm tasks` for direct filtered Turbo operations; root commands use this same launcher.

The one-task default bounds heavyweight work on this development host. For the measured five-package pure TypeScript selection, [testing](testing.md#prerequisites) gives an optional local `--concurrency=2` command and its scope; the complete gate retains the one-task default. Do not use `--parallel`, which bypasses the cap. Five audited no-emit typechecks and Config/Contracts pure Node tests use the local Turbo cache; all other tasks remain uncached. Follow [validation cadence and closeout](testing.md#validation-cadence-and-closeout): format before acceptance and retain valid code evidence after metadata-only completion edits. For ordinary complete validation run `corepack pnpm check --summarize`; for a fresh audit run `corepack pnpm check --force --summarize`; the launcher forwards force through nested Turbo commands and disables remote cache access. [Testing](testing.md#prerequisites) owns the input and privacy policy. Strict environment mode retains the listed local Docker/Testcontainers and CI/metrics controls, plus Turbo’s built-in system variables; provider credentials are not part of the ordinary graph.

Inspect scheduling and filter packages with:

```bash
corepack pnpm check --dry=json
corepack pnpm check --summarize
corepack pnpm check --force --summarize
corepack pnpm tasks typecheck --filter='@vibeeasy/platform...'
corepack pnpm tasks test --filter=@vibeeasy/contracts
corepack pnpm tasks test:integration --filter=@vibeeasy/platform
corepack pnpm tasks test:lanes --filter=@vibeeasy/platform
```

The dependency-inclusive filter selects the Platform package and its dependencies. A plain `--filter=@vibeeasy/platform` selects only that package as an entry point; a selected leaf runs its own fixture preflight, without dependency-package test suites. Run summaries and task logs live in ignored `.turbo/` directories. A failed prerequisite prevents dependent checks from running and returns non-zero.

Focused commands include the current package scripts such as:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:worker
corepack pnpm --filter @vibeeasy/platform test:worker:cli
corepack pnpm test:worker
corepack pnpm test:packages --summarize
corepack pnpm test:native --summarize
corepack pnpm test:egress --summarize
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:root
corepack pnpm test:conventions
corepack pnpm test:starter
corepack pnpm --filter vibeeasy-app build
```

Use the actual current `package.json` scripts if names change; do not copy stale commands from historical notes.

Develop the canonical App authoring source in `templates/app`. New Projects default
to retained immutable App v1. App, Basic, Website and Game are the supported templates. Validate the App with
`corepack pnpm --filter vibeeasy-app check` (typecheck → tests → build).
Inside an independent generated App checkout, use `corepack pnpm install
--frozen-lockfile` then `corepack pnpm check`; individual `typecheck`, `test`,
`build` and `db:generate` commands are also available. Start it with
`corepack pnpm --filter vibeeasy-app dev` when port 5173 is free, with an exact
`VIBEEASY_APP_ORIGIN` and a high-entropy `BETTER_AUTH_SECRET` in the standalone
serve process environment (at least 32 characters); its strict port
is shared with local dashboard development, so run these separately. The App
retains `VIBEEASY_D1_PERSIST_PATH`, local `DB`, and the existing migration workflow.
The authoring source includes Better Auth application login, ordinary public signup
and user-owned Notes. The retained App artifact remains unchanged until the
separate immutable catalog publication. Build/check need no auth input.
Platform-managed Working dev roles receive narrow derived bindings; standalone
serve requires developer-supplied inputs and applied fresh migrations, then users
register through `/signup`. No setup or privileged provisioning is present in the
new authoring source. See the [App authentication source/version contract](app-standard.md#application-authentication-source-and-retained-versions).
Its standalone lockfile supports frozen installs outside the monorepo; update it
with `corepack pnpm install --ignore-workspace --lockfile-only` from `templates/app`
when dependencies change, then update the root workspace lockfile separately.
Project bootstrap consumes the selected immutable bundled registry version;
future versions require a new retained artifact and catalog descriptor. There is
no GitHub starter mirror or starter sync/publish command, and no publication
credentials are required.

## Native application verification in Project compute

The development Dockerfile installs upstream Playwright 1.63.0 and its matched
Chromium revision 1243 (153.0.8010.12) under `/opt/vibeeasy-playwright`. Its
committed npm lock is installed with `npm ci`; Chromium and system libraries are
installed at image build time. No Project package install or runtime browser
download is needed. Build/migration images do not include this tooling.

From `/workspace/project`, a finite `node verify.mjs` command can use the absolute
ESM entry below. Start the application through the existing managed development
process before navigation. Use one browser, a fresh run directory, pre-navigation
listeners, explicit assertions and `finally` cleanup:

```js
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { chromium } from '/opt/vibeeasy-playwright/node_modules/playwright/index.mjs';

const root = '/workspace/.vibeeasy/verification';
await mkdir(root, { recursive: true });
const run = await mkdtemp(`${root}/run-`);
let context;
const stop = () => { void context?.close(); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
try {
  context = await chromium.launchPersistentContext(`${run}/profile`, {
    channel: 'chromium', headless: true,
  });
  const page = context.pages()[0];
  const errors = [];
  page.on('pageerror', () => errors.push('pageerror'));
  page.on('requestfailed', () => errors.push('requestfailed'));
  await page.goto('http://127.0.0.1:5173', { waitUntil: 'load' });
  assert.ok(await page.title()); // Replace with your application's assertion/action.
  assert.deepEqual(errors, []);
  await page.screenshot({ path: `${run}/result.png` });
  console.log(`${run}/result.png`);
} finally {
  try { await context?.close(); }
  finally {
    await rm(`${run}/profile`, { recursive: true, force: true });
    process.off('SIGTERM', stop);
    process.off('SIGINT', stop);
  }
}
```

Keep the raster only until inspected, then remove that exact run directory. These
files are ephemeral, outside source/checkpoints and local D1. This image runs as
root; Chromium's own sandbox is disabled. The existing Project container boundary
and egress/admission policy remain authoritative. Playwright's default flags use
`--disable-dev-shm-usage`; no host IPC, extra capabilities, public CDP or browser
daemon is configured. Hard termination/lost output is not proof of cleanup or
test success: preserve `inspect_first` and source-recovery fences. A missing
library/binary is a command failure requiring image repair, never an automatic
download fallback. Hosted rollout and agent-browser replacement remain pending
under [Task 434](../tasks/434-container-browser-hosted-acceptance.md).

## Local PostgreSQL

For the first local Worker setup, start PostgreSQL and apply migrations explicitly:

```bash
corepack pnpm db:up
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/vibeeasy-postgres corepack pnpm db:migrate
```

Docker Desktop or Colima must run on a local Unix-socket context. The first `db:up` may download the PostgreSQL image. The helper requires Compose `up --wait`/`--wait-timeout`, rejects remote Docker/Compose overrides, and preserves the existing `docker` Compose project and `postgres_data` volume. It starts only `postgres`, waits for health, and never migrates. Use `corepack pnpm db:status`, `db:logs [--tail N] [--no-follow]`, and `db:stop` to inspect or stop only this local service. Stopping preserves data; avoid `down -v` for routine cleanup.

Integration tests create their own empty PostgreSQL Testcontainer and apply the committed Drizzle baseline plus subsequent migrations. They do not require a manually managed test database URL. The production-D1 claim table is an additive migration; it neither resets existing data nor creates Cloudflare resources.

Run `corepack pnpm test:provider:wfp` for the explicit inactive candidate fixture.
It reuses the existing Doppler test credential and PostgreSQL setup, requires D1
Write plus Workers Scripts Write, and creates only a disposable D1 and dispatch
namespace. It needs no deployed Platform or production namespace; its disposable operator dispatcher uses account workers.dev ingress. It proves asset/module upload, exact migrated DB settings, module byte
inspection, lost PUT response recovery without another PUT, inactive routing truth
and receipt-owned cleanup. It additionally proves exact candidate health and recoverable R2 serving cutover in a private disposable bucket/dispatcher. Failed fixtures retain private ownership receipts;
unknown creation cannot become a skipped pass.

Run `corepack pnpm test:provider:d1` for explicit disposable D1 proof. Docker must be running. The command loads the existing Doppler `test` configuration and requires `VIBEEASY_CLOUD_TEST_CLOUDFLARE_ACCOUNT_ID` (or `CLOUDFLARE_ACCOUNT_ID`) and `VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN` with account-scoped D1 Write. The WfP binding fixture also requires Account → Workers Scripts → Edit access plus an existing account workers.dev subdomain. Use `corepack pnpm test:provider:d1 production-d1-binding` to select it; it creates disposable D1 databases, a dispatch namespace and a workers.dev dispatcher, then verifies receipt-owned cleanup. No existing production namespace or application is used. It needs no deployed Platform/production Workflow and cleans up its exact receipt-owned database. Deployment-only production database composition uses a dedicated optional `PRODUCTION_D1_API_TOKEN` secret; configure it in the selected deployment config before enabling production releases. Ordinary development does not require or use it.

Task 226 replaces all pre-release migration history. Any persistent local PostgreSQL database carrying the old Drizzle journal must be reset/recreated once before applying this baseline and resuming local development. All prior local data is disposable; there is no upgrade path from the deleted history. `db:up`, `db:migrate` and ordinary development startup do not perform this destructive reset. Task 220 owns the explicit persistent local and Neon development reset; production is excluded.

Task 240 regenerates the pre-release baseline without obsolete Better Auth OAuth/JWKS tables. Persistent databases carrying the Task-220 journal require an explicit reset/recreation before this baseline can be used. Task 241 reset persistent local and Neon development to the identity-only baseline and recreated the recorded operator account through canonical admission and signup. Ordinary startup and migration commands must not reset data. The earlier persistent local database and Neon development database were reset to the prior single baseline in Task 220. Old development identities, sessions, workspaces and Projects were discarded. See [cutover evidence](../tasks/220-development-r2-source-cutover.md) for the exact target and acceptance results.

For another local checkout still carrying the old journal, stop its local development processes, verify the committed Compose file contains only the local PostgreSQL service, then explicitly recreate its disposable data volume:

```bash
docker compose -f docker/docker-compose.yml -p docker down --volumes
corepack pnpm db:up
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/vibeeasy-postgres corepack pnpm db:migrate
```

This one-time procedure deletes local database data. It is never part of ordinary startup and must never be used for a remote database.

`corepack pnpm db:generate` uses pinned Drizzle Kit for schema DDL and metadata, then completes the initial migration with `packages/db/baseline.sql`. This small supplement preserves the starter catalog seed, immutable template versions/Project selection and same-template activation triggers that Drizzle snapshots cannot express. Repeating generation with unchanged schema leaves the baseline and metadata unchanged. Once applied, baseline supplements must evolve through new migrations, not edits to committed history.

The canonical control-plane persistence model uses `projects` / `project_id`, not the old `apps` / `app_id` Project-domain schema.

## Auth Worker

Local Auth Worker secrets live in ignored:

```text
apps/auth/.dev.vars
```

The Auth Worker owns `BETTER_AUTH_SECRET` and human identity/session behavior. Local/type Wrangler generation also includes locally simulated `OAUTH_KV` for the Cloudflare MCP OAuth provider. Deployment resolves its namespace ID from OpenTofu output `oauth_kv_id`; do not paste deployed IDs into committed configuration. Public discovery, `/authorize`, `/oauth/token` and `/oauth/register` use Cloudflare OAuth. Platform uses `OAuthResourceServer` and the existing Auth Service Binding `validateToken` RPC, with the Auth origin as issuer and no Platform JWKS coordinate. Better Auth MCP/CIMD/JWT plugins, legacy OAuth/JWKS endpoints and PostgreSQL OAuth tables are removed. This split is deployed in development; Task 241 records fresh operator-observed hosted ChatGPT acceptance separately from synthetic/local proof.

Run `corepack pnpm --filter @vibeeasy/auth test:worker` for isolated workerd OAuth discovery, CIMD negotiation, DCR, PKCE and KV/token proof. This uses local KV and substituted external metadata bytes, needs no PostgreSQL or public network, and does not prove a hosted ChatGPT connection.

For native OAuth form regressions, run `corepack pnpm test:auth:browser` with Docker and Playwright Chromium installed. It uses an isolated migrated PostgreSQL container and ephemeral localhost Auth listener; no development provider credentials are used. See [testing.md](testing.md#auth-worker) for the fixture boundary and cleanup.

Run `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/vibeeasy-postgres corepack pnpm test:dashboard:local` against `pnpm dev:local` for the built React dashboard → BFF → Platform → Auth → PostgreSQL journey. Dashboard credentials stay on the dashboard origin and sign-out renders login in place. The browser receives only host-only HttpOnly cookies and safe identity; lost mutation responses recover by inspecting identity. Auth browser OAuth regressions remain separate in `test:auth:browser`.

When diagnosing browser OAuth, distinguish native `/sign-in`, `/sign-up` or `/consent` rejection from SDK admission/credential errors, callback navigation and subsequent Platform authorization. Record only method, query-free route, HTTP status, Origin category, effective referrer policy, CSP violation category and release. `Origin: null` with a native 403 can indicate a stale `no-referrer` interactive page. `form-action` violations after successful consent indicate callback navigation is still part of a form redirect. Do not record authorization URLs, credential bodies, cookies or token responses. Fresh hosted acceptance must start a new connection rather than replay an old authorization URL.

Use the repository's current Auth Worker dev script (currently exposed through root/package scripts) rather than inventing a second startup path.

## Control panel

| Command | Dashboard | Backend and data |
| --- | --- | --- |
| `corepack pnpm dev` | `http://127.0.0.1:5173` | Alias for `dev:local` |
| `corepack pnpm dev:local` | `http://127.0.0.1:5173` | Local Platform `localhost:8787`, Auth `127.0.0.1:8788`, and local `vibeeasy-postgres` PostgreSQL |
| `corepack pnpm dev:dashboard:cloud` | `http://localhost:5173` | Remote service binding to deployed development `api-dev`; shared development Auth, database and providers |
| `corepack pnpm logs [all\|dashboard\|api\|auth\|db] [--mode local\|cloud]` | Another terminal | Last 40 lines per source, then follow; supports `--tail 1..500`, `--no-follow`, `--plain` |
| `corepack pnpm dev:dashboard`, `dev:api`, `dev:auth` | Individual local processes | Use when debugging one local application; the aliases never select cloud |

The launcher prints the dashboard URL at startup and again when ready. Service labels have distinct colors on a real terminal unless `NO_COLOR` is set; stored logs and redirected output remain plain. The independent log viewer also prints the selected mode and dashboard URL.

`dev:local` uses the fixed local `vibeeasy-postgres` URL by default and requires ignored `apps/auth/.dev.vars` / `apps/platform/.dev.vars` with the locally required Worker secrets. An explicit `DATABASE_URL` must still target that same local database. Prepare migrations explicitly with the commands above. Create an admitted local user with the existing `pnpm admission` tooling; startup never creates a user or migrates a database. Repeat launches check the local database target, listeners and migration journal, ensure the Compose service is healthy, then wait for Auth/Platform/dashboard identity endpoints. The launcher stops only its owned application and DB log-reader processes on Ctrl+C or startup failure; PostgreSQL stays running until `db:stop`. An unauthenticated response establishes reachability, not an authorized user session. Provider-backed Project operations still require their own Sandbox configuration.

Launcher output is labelled `[DASH]`, `[API]`, `[AUTH]`, or `[DB]`. `--show api,auth` and `--mute dashboard` filter display only; all launched processes keep running and recording. On a terminal, numbered keys toggle sources, `a` shows all, `m` mutes all, `c` clears the display, `h` shows help, and `q` quits. Redirected output stays plain and needs no keyboard input. Each run stores restricted local files under ignored `.dev-logs/local/` or `.dev-logs/cloud/`; the viewer prints its selected run directory. Files stop recording at 8 MiB per source, lines are capped at 16 KiB, and old completed runs beyond five are rotated. These private developer artifacts may contain third-party process output; review before sharing. `logs db` and `db:logs` use Compose logs, not database files. Cloud mode can view the local dashboard only; use explicit `pnpm diagnose`/Wrangler operator tooling for remote services. Missing DB or application output is reported without starting services.

`dev:dashboard:cloud` requires `CLOUDFLARE_ACCOUNT_ID` for the development account and a `CLOUDFLARE_API_TOKEN` authorized to use the deployed Worker through a remote service binding. This is a Cloudflare developer credential, separate from the product user's sign-in. The dashboard Worker runs locally and only its Platform binding is remote; browser requests remain same-origin. Backend edits require a separate deployment to affect `api-dev`. Cloud writes modify shared development data and may incur provider costs. No local Auth secret, database URL, or Platform provider token is needed by this command.

Local Auth uses `127.0.0.1`, matching the local dashboard host at a different port. The cloud-backed profile uses `localhost`; this keeps both local Auth and dashboard host-only cookies off that profile. Cookies are host scoped, not port scoped. Use the URL printed for the selected mode; do not replace `localhost` with `127.0.0.1` in cloud mode. The cloud profile uses `localhost` because its deployed Auth session cookie has `Secure`; the HTTP loopback exception is browser dependent, so Safari may require local HTTPS. Sign out before switching modes and use separate browser contexts if testing both at once. Never copy cookies from `dash.vibeeasy.dev` to either local origin.

Both modes use the dashboard Worker's `/api/identity`, `/api/sign-in`, `/api/sign-up`, and `/api/sign-out` adapter with origin checks and HttpOnly host-only cookies. Credential entry and session transitions stay in the SPA; hosted Auth pages serve MCP/OAuth. Vite uses a fixed port and fails if occupied. Local, cloud-backed, type-generation and deployment Wrangler configs have separate ignored outputs; ordinary `pnpm check` does not select a remote binding. A cloud binding failure appears as an unavailable identity service, not as a local or mocked fallback.

`corepack pnpm --filter @vibeeasy/control-panel build` creates the Worker and static asset output.
The control-panel package also runs `typecheck` across separate browser, Worker, and tooling configs and `test` across Node Worker and jsdom UI projects. The root `corepack pnpm check` includes its production build. TanStack Router regenerates the committed `src/routeTree.gen.ts` during Vite builds; change route files, not the generated tree.

For a focused Settings retirement review, run
`node --import tsx tests/local/project-accounts-ui.ts` against the local dashboard.
It uses synthetic read fixtures and real Worker rejection of retired App-account
URLs; the connected `test:dashboard:local` smoke retains human Account/Security,
Database mutations and passive workspace observation. Dashboard Project-user administration
is removed. Newly published App-owned registration and legacy-source limitations
are described in [frontend architecture](control-panel-frontend.md#application-accounts).

The deployed beta origin is always `https://dash.vibeeasy.dev`, currently bound to development Auth/Platform infrastructure. Its session cookie is host scoped and HttpOnly; generated applications do not receive it.

Worker binding/runtime types are generated from the current Wrangler configuration and committed as the corresponding `worker-configuration.d.ts`.

## Platform Worker

Local Platform Worker secrets live in ignored:

```text
apps/platform/.dev.vars
```

Platform projects retained optional App-auth, production-provider and diagnostics secrets. It does **not** own `BETTER_AUTH_SECRET`. Hosted preview signing is removed.

Generated App auth has a separate Platform-only `VIBEEASY_APP_AUTH_ROOT_SECRET`
in the selected Doppler deployment config or ignored Platform `.dev.vars` for
local use. Omit it in environments without App auth support; when configured,
use at least 32 UTF-8 bytes of securely generated high-entropy material. Never
copy it to Auth, dashboard, browser configuration or the cloud acceptance harness.
Keep its exact value stable: changing it changes Working and Live App secrets.
The current foundation derives secrets only; runtime injection is separate work.

Non-sensitive configuration belongs in the canonical environment/Wrangler configuration, not duplicated across ad-hoc env files.

Typical local setup uses:

```text
CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=<local PostgreSQL URL>
```

then the current Platform Worker local-dev script.

Generated local Wrangler config is ignored. Deployment configuration must use real environment outputs/coordinates and must not accept placeholder production bindings.

The platform Wrangler configuration contains:

```text
PROJECT_SANDBOX Durable Object → ProjectSandbox
AUTH Service Binding
Hyperdrive binding through generated environment config
```

New Projects are admitted with PostgreSQL only and bootstrap their selected immutable bundled template without GitHub or network access. The registry retains each source artifact independently of later authoring-source changes; new versions require a new artifact and catalog descriptor. Cold hydration restores the exact current DirectoryBackup/R2 checkpoint and paired D1 snapshot; Projects without checkpoint history materialize their selected template. Dependency preparation uses pnpm. The Sandbox filesystem is ephemeral; recorded checkpoints never fall back to template bootstrap. Development uses this internal-only source architecture and the clean database baseline; no legacy Project import or GitHub source fallback exists.

The Platform Worker projects local R2 bindings `DEVELOPMENT_DB_SNAPSHOTS` and `DEVELOPMENT_SOURCE_BACKUPS` to `snapshots-local`. Deployed environments require the private OpenTofu-owned `snapshots-dev`/`snapshots-prd` bucket before Worker deployment. The source binding supports internal DirectoryBackup capture/reconciliation only; normal checkpoint and hydration callers have not migrated. No R2 credential or bucket mount is supplied to Project Sandboxes. Pinned Wrangler lacks `--persist-to` for `d1 export`; the snapshot adapter places a runtime-only Wrangler config beside a `.wrangler/state` link to the explicit Project local-D1 root, then exports with `--local`. The pinned-Wrangler integration test checks that execute, export, import, and Project isolation all use that same state.

`PROJECT_SANDBOX` is the foreground workspace admission and native compute binding.

### Closed-beta safety policy & quota overrides

VibeEasy enforces typed product-level safety guardrails to bound costs, prevent runaway agent loops, and avoid Cloudflare account concurrency contention during the closed beta (~20–30 testers). These limits are safety policy, not billing entitlements or provider plan ceilings.

The authoritative schema and conservative defaults are exported from `@vibeeasy/config` (`DEFAULT_QUOTA_POLICY`, `DEFAULT_RUNTIME_CONFIG`, and their schemas). Operators can tune environment thresholds using deploy-time variables:

```text
VIBEEASY_QUOTA_MAX_PROJECTS_PER_WORKSPACE               # default: 5 retained projects per ownership workspace
VIBEEASY_QUOTA_MAX_CONCURRENT_DEPLOYMENTS               # default: 1; range 1–100 native Workflow executions
VIBEEASY_QUOTA_WORKSPACE_COMMAND_TIMEOUT_MS             # default: 60000 (60s)
VIBEEASY_QUOTA_WORKSPACE_MAX_OUTPUT_BYTES               # default: 1048576 (1 MiB)
```

Project creation enforces `projects.maxProjectsPerWorkspace` atomically before provisioning. All retained Projects and incomplete provisioning intents count; retrying an existing intent uses its existing slot. The Project quota is scoped to an ownership workspace.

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

The Sandbox image copies the checked semantic `.mts` bridge and runs it directly with Node 24.21.0. The Sandbox image also bakes `typescript-language-server` 6.0.1 under `/opt/vibeeasy-code-intelligence`. `code.outline` starts its local bridge on port 5174 on first use and requires the Project checkout's installed `typescript` package. The bridge uses that checkout's `tsserver.js`, checks the reported version/source, and waits for TypeScript project-load progress. Missing or mismatched TypeScript makes semantic queries unavailable until the Project dependencies or image are repaired. No per-request package download or global TypeScript fallback occurs.

The custom Project Sandbox image copies the version- and digest-pinned 1.0.0 `/usr/local/bin/sandbox-shim` helper. Its main process is `sleep infinity` beneath Tini with subreaper support (`tini -s --`). Native exec supplies explicit cwd/environment; the image retains Node, pnpm, Git, curl, CA certificates, procps, retained supported-template caches, and semantic tooling, and installs coreutils/util-linux for `timeout` and `setsid`. `pnpm sandbox:check` validates package/shim identity and bootstrap inputs; The image includes the bounded command/role supervisor and source descriptor helper under `/opt/vibeeasy-runtime`; the native fixture proves process-group cleanup.

The Project and clean deployment images prefetch dependencies into `/pnpm/store` using the lockfile and pnpm policy from retained `app-v1.json` and `basic-v1.json`, plus Website and Game artifacts. Image preparation retains registry policy metadata (including the build user’s cache) so frozen App and Basic installs can complete with Internet disabled. Cache tooling is build-only and does not change the selected template or Project source.

Local Git uses `vibeeasy/dev` without a required remote; DirectoryBackup/R2 and PostgreSQL own durability. No GitHub credentials are required for Platform config generation or cloud acceptance.

## Deployable applications

The monorepo `apps/` directories contain deployable applications; Project remains the resource owning generated source and runtime. Hosted preview has no deployable unit; Task 513 records exact development resource retirement.

## Browser Run retirement and development drain

Agent verification uses native Playwright through exec and bounded image reading.
The five MCP tools, REST browser endpoints, provider implementation, observer and
quota binding are removed. Hosted development preview is removed; humans review confirmed Live releases.
Applied v1–v9 migrations remain unchanged; v10 deletes only BrowserQuotaLedger.
That deletion permanently removes its SQLite accounting and must follow the
[development drain procedure](../tasks/433-browser-run-retirement.md#development-drain-and-rollout-prerequisite).
Task434 executes the drain and matching rollout; local checks do not settle hosted
resources or establish provider closure. Unknown acquisition/close state blocks
namespace deletion. ProjectSandbox leaves historical browser-session evidence
untouched; no source, lease, generation or recovery state is reset.

The cloud native loop/readiness selectors retain local interaction/HMR, failure,
recovery and PNG assertions. Dashboard/OAuth and confirmed Live use runner-owned
Playwright; local applications use image-owned Chromium through finite workspace.exec.
These browsers never share processes, profiles or credentials. Source/D1/release
journeys retain their physical recovery repetitions and exact receipt cleanup.
The assertion ownership ledger lives in Task 512; Task 513 records matched development acceptance.

The canonical development service origins are `auth-dev.vibeeasy.dev`, `api-dev.vibeeasy.dev` and `dash.vibeeasy.dev`. Live uses `prj-<Project payload>.apps.vibeeasy.dev`; local application verification uses container-local execution. Hosted preview coordinates, secret requirements and deployment targets are removed. OpenTofu preserves exact service Custom Domains and Live DNS/Dispatch/TLS ownership. Task 513 records the deployed retirement and retained-service evidence, following the [staged certificate procedure](../tasks/511-preview-configuration-and-infrastructure-removal.md#development-retirement-plan-for-513). Provider IDs come from Doppler `platform/dev_ops`.

## Dispatch Worker

`apps/dispatch` is the production application router.

Configuration uses the existing dispatch namespace and canonical `appsDomain`. Development/test Live URLs use `prj-<payload>.apps.vibeeasy.dev` and route directly to Dispatch, independently of Platform. Public Project IDs remain `prj_<payload>`; the serving route selects the exact immutable deployment-specific candidate. Local uses `apps.localhost`; production configuration uses `apps.vibeeasy.com`, whose provider rollout is separate. Legacy first-level application URLs are rejected.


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
human dashboard creation → agent discovery/selection
immutable selected template/source backup
real Project Sandbox workspace
hydrate /workspace/project
start generated application
verify local rendering/interaction
edit source
verify behavior/HMR
checkpoint
verify durable source
destroy physical Sandbox
recover Project workspace
verify checkpointed source
verify uncheckpointed source did not survive destruction
verify checkpointed local D1 rows through the fresh application's env.DB binding
verify uncheckpointed D1 rows did not survive destruction
assert no remote Project D1 was provisioned
```

Privileged test helpers may bootstrap/assert/cleanup provider truth, but must never make the normal product request succeed in place of the product.

After the deterministic and full native gates pass, the narrow development
process-lifecycle acceptance runs with:

```bash
corepack pnpm test:cloud tests/cloud/development-process-lifecycle.cloud.test.ts --silent=false --reporter=verbose
```

It requires the existing test credentials to select the deployed native development
application. It runs two fresh owned Projects sequentially, stops after any failed
journey or cleanup, and inspects unknown checkpoint outcomes without replay. The
private loopback operator inspects bounded receipt-owned snapshot bytes and returns
only hash, size and synthetic-marker presence. Run the separate three-cycle
recovery acceptance only after this narrow gate passes.

Cloud fixtures must use canonical Project/provider naming from [`resource-naming.md`](resource-naming.md). Do not create legacy `app-...` Project resource names.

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

For first-party Sentry notifications, follow the [beta defect runbook](beta-defect-runbook.md) from the issue's actual environment/release to source and server diagnostics. Task 113 records whether the desired alert rules and mailbox delivery are verified.

Use the repository's `diagnose` command to correlate safe `error_id` / `operation_id` telemetry when needed.
Development Platform deployments explicitly enable Workers Logs, invocation logs, and full log sampling. Remote `pnpm diagnose` requires an operator `CLOUDFLARE_API_TOKEN` scoped to the same Cloudflare account as `CLOUDFLARE_ACCOUNT_ID` with **Account → Workers Observability → Write** permission. This token belongs only in operator tooling; it is not a Worker binding.

Diagnostics must remain bounded/redacted and must not expose customer source, prompts, raw command output, request bodies, secrets, auth cookies, or provider credential material.

## Admission tooling

Maintainer admission tooling must require explicit target environment and production confirmation for production mutations. Token/database/auth secrets are never printed except for the intentionally one-time generated admission token case defined by the tool.

`corepack pnpm admission issue --env development --generate-token --expires-in 7d` prints a copyable **Invite URL** for the existing Dashboard signup form (redacted example: `https://dash.vibeeasy.dev/signup?invite=<REDACTED>`). The launcher preserves its TypeScript loader when entering Doppler `dev_ops` and resolves a missing direct development database URL from read-only OpenTofu `database_url` output; it does not require a new Doppler secret or apply infrastructure. An explicit ambient `DATABASE_URL` remains supported. Treat the URL as a bearer secret; issue output is its only recovery point. Development issue JSON includes `invite_url`; inspect/revoke never return the token or URL. Other environments do not advertise an invitation URL, and the production mutation guard remains required. Optional `--email` restricts the invitation to that signup email. No email delivery is performed.

## Agent Experience evaluation

VibeEasy's normal AX harness is deterministic and does **not** require local/provider LLM credentials.

Use the current `eval:ax` scripts to exercise the public MCP path with scripted/reference clients and stable fixtures.

Real hosted ChatGPT/Claude interoperability is a later deployed acceptance concern, not a dependency of normal local development or `pnpm check`.

Auth’s shared React/shadcn presentation uses the original Vega components/theme in `packages/ui`. After editing these components, theme, fonts or brand assets, run `corepack pnpm --filter @vibeeasy/auth ui:build`; `ui:check` is part of Auth typecheck and rejects stale generated assets. No browser React hydration or credential JavaScript is emitted by Auth.

## Local LLM MCP acceptance

This optional tier is separate from ordinary development and `pnpm check`.
Install [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/docs/install.md)
manually and run Docker or another Testcontainers-supported runtime. On macOS:

```bash
brew install llama.cpp
llama-server --version
```

Supply an explicit local **Qwen3 4B Instruct 2507 Q4_K_M GGUF**. Download the
approximately 2.5 GB weights manually from the
[model repository](https://huggingface.co/lmstudio-community/Qwen3-4B-Instruct-2507-GGUF/tree/main)
and keep them outside the source repository (a repository-local path and its
resolved target must both be explicitly gitignored). The harness never installs
software or downloads weights and never changes the supplied model file.

```bash
VIBEEASY_LLM_MODEL_PATH=/absolute/path/Qwen3-4B-Instruct-2507-Q4_K_M.gguf \
  corepack pnpm test:llm:mcp:local

corepack pnpm test:llm:mcp:local -- --model-path /absolute/path/model.gguf --profile discovery
```

`--model-path` overrides `VIBEEASY_LLM_MODEL_PATH`. Profiles remain `focused`
(actual MCP server instructions), `no-instructions`, and `discovery` (the broader
Project catalog without instructions). Discovery execution still rejects tools
outside the scenario's safe provider-free operations before provider access.
Final model prose is never correctness evidence.

Each run starts one owned `llama-server` child with `--host 127.0.0.1`, a selected
free port, `--ctx-size 8192`, `--parallel 1`, `--jinja`, `--n-gpu-layers 99`,
`--offline`, empty `--cors-origins`, `--no-webui`, and the stable test-only model
alias. It uses the GGUF's embedded template without overrides. Readiness also
requires the owned child’s successful-listen log, so another process winning the
port race cannot supply false readiness. Port collision fails startup; it does
not attach to an existing server. Readiness polls `/health` until `200 {"status":"ok"}`;
503 loading is retryable within the two-minute startup budget. A synthetic
structured tool-call and tool-result probe must pass before real MCP scenarios.
No raw prose parsing, model fallback or inference retry is permitted.

The bounded agent loop sends structured functions to `/v1/chat/completions`.
The official MCP client owns real local Auth/OAuth discovery and tool execution
against isolated PostgreSQL; OAuth credentials never enter inference requests or
the server environment. Four serial scenarios retain three-minute absolute
budgets. Missing calls, malformed arguments and uncertain MCP outcomes fail
without corrective retries. Report machine/runtime/model hash and observed wire
shape with acceptance results; timings are observations, not an SLA.

SIGINT/SIGTERM cancels startup/probe and requests Vitest cancellation. In-flight
scenarios settle within their bounded deadline, then the fixture closes and the
runner sends SIGTERM to its exact inference child. It waits five seconds before
SIGKILL escalation and verifies exit. It never scans for or stops other servers.
SIGKILL cannot run cleanup; inspect orphaned owned resources after a hard crash.
The runner retains a 16 KiB diagnostic tail and emits only safe failure categories;
prompts, model output, hidden reasoning and credentials are suppressed.

This tier proves model tool use, canonical OAuth-issued scope enforcement and
independent MCP/PostgreSQL state. It does not prove hosted OAuth-client
interoperability, provider provisioning, preview or production deployment.

## Reference MCP OAuth host acceptance

Run `corepack pnpm test:mcp:oauth-host` on a machine with a browser and a dedicated
admitted development account. This explicit command currently uses official MCP Inspector
**2.9.0**, downloaded through pinned `pnpm dlx`. Upstream issue #2517 is fixed by
merged PR #2572, but 2.9.0 predates that fix; do not change the durable pin until a
tagged supported release containing #2572 is verified; it needs Corepack/pnpm and registry
access. Inspector is optional for ordinary development. No deployment, local model,
provider mutation credentials or database credential is required.

The runner resolves the deployed development MCP URL from `@vibeeasy/config`,
proves an empty temporary OAuth store through `--list-stored-auth`, and requires
`--stored-auth-only tools/list` to fail with auth-required exit 3 before login.
Inspector opens the browser and owns discovery, registration, PKCE, the loopback
callback (`http://127.0.0.1:6276/oauth/callback`), exchange and persistence. Complete
VibeEasy sign-in and consent in that browser. Keep callback port 6276 free. Run on
the same machine as the browser; the runner suppresses authorization URLs and does not
support scraping codes or copying tokens.

After consent it checks stored authorization, negotiated protocol, expected
Project tool discovery and canonical structured `projects.list` data. It repeats
the call through `--use-stored-auth --stored-auth-only`; that path can
refresh but success alone does not prove a refresh grant. **Inspector 2.9.0 still fails the full gate:** native stored-auth-only calls pass,
but list-stored-auth and use-stored-auth ignore issuer-scoped tokens. PR #2572 fixes
that defect on `v2/main`; Task 184 now remains pending only until the first tagged
supported Inspector release containing #2572 is available. Then update the exact
pin and rerun the existing gate unchanged. Do not interpret successful discovery/calls
on 2.9.0 as a full acceptance pass. No explicit static
client or CIMD is supplied; registration is reported as unobserved unless separately
established. Project names/content and raw Inspector output are suppressed.

Every run isolates OAuth state, installed-client settings and an encrypted file
secret store under one private temporary directory, overriding ambient Inspector
configuration. Ordinary `~/.mcp-inspector` files and OS keychain are untouched.
The runner deletes only its directory, ends its owned process group, and handles
SIGINT/SIGTERM. It does not revoke the server-side grant. SIGKILL cannot run cleanup.
Local tooling budgets are 120 seconds per ordinary child (including package
resolution), ten minutes for browser authorization, a two-second graceful stop,
and 1 MiB combined output per child, enforced during collection.

Missing package/network access, discovery/registration errors, denied admission,
callback conflicts and failed stored reuse fail acceptance with safe exit/category
evidence. Do not bypass them with a bearer header or injected-token fixture. A
product compatibility defect belongs in a separate task. See the
[official CLI guide](https://github.com/modelcontextprotocol/inspector/blob/main/clients/cli/README.md)
and [storage configuration](https://github.com/modelcontextprotocol/inspector/blob/main/docs/environment-variables.md).

## Native Sandbox foundation fixture

Development uses the native Sandbox runtime; Task 193 retains final recovery acceptance. Build the local native fixture explicitly from the repository root:

```bash
# The semantic bridge dependencies are locked in apps/platform/image-tooling/code-intelligence/package-lock.json.
docker build --platform linux/amd64 -f apps/platform/Dockerfile -t vibeeasy-project-sandbox-native:local .
corepack pnpm test:native:foundation --summarize
corepack pnpm test:native:db --summarize
corepack pnpm test:native --summarize
# Separate public HTTPS acceptance (requires internet):
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:egress
```

The image creates `/workspace`, but never `/workspace/project`. Project source is created or restored at runtime; DirectoryBackup cannot atomically replace an image-layer directory under local Docker (EXDEV). Rebuild the image after Dockerfile changes before running native acceptance.

The image copies checked `.mts` process helpers under `/opt/vibeeasy-runtime/` and runs them directly with its pinned Node 24.21.0. Platform `typecheck` includes the strict `tsconfig.runtime-tooling.json` program; rebuilding the image after a helper change is required for native acceptance. No repository compiler or generated JavaScript is installed in that runtime path. The native input helpers resolve image-owned Zod 4.5.4 from `/opt/vibeeasy-runtime/node_modules`, installed by the locked `image-tooling/native-inputs` manifest during the development image build; Project dependencies cannot replace it.

The deterministic suite starts native containers with `enableInternet:false`, verifies rejected public HTTPS, and installs exact retained App and Basic dependencies using frozen lockfiles from the image cache. Build/prefetch the image and cache Miniflare’s pinned egress-proxy and PostgreSQL fixture images before disconnecting; missing local prerequisites fail rather than become a skipped pass. The egress command composes only the native container fixture and registry probe, with no PostgreSQL or starter setup. Foundation, DB/fencing and egress are uncached Turbo tasks and remain outside `check`. Foundation owns native Docker only; DB/fencing additionally starts real PostgreSQL for the two service/fencing files. The full native aggregate admits one lane at a time. Package `test:runtime:sandbox` runs both lanes sequentially with the same selectors. Fixed phase receipts attribute lifecycle and source-I/O stalls without recording customer output; product deadlines and retry zero remain unchanged.

The suite fails preflight if Docker or the prebuilt image is absent. It creates a unique image tag per run, tests the permanent `ProjectSandbox` class locally, and removes owned main/proxy containers by stable creation identity before removing that tag. It does not deploy a Worker or prove cloud-account scheduling support.

The native fixture includes complete supported-application/D1 restore, semantic generation, native file/command bounds, local authentication/HMR and lease recycle proof. Prepared marker incompatibility preserves an existing working tree and fails closed; development cutover must explicitly classify disposable runtimes rather than erase arbitrary source. Task 193's runbook owns deployed resource inventory, retirement and recovery acceptance. Local validation does not retire any shared resources.

Development deployment uses the canonical `deploy:development` launcher in Auth → Platform order. A failed or disconnected publication stops without automatic retry: inspect the live Worker version and configuration before resuming, since the provider may already have published it. Database reset remains an explicitly authorized cutover operation and is never performed by that launcher.

Project maintenance checkpoints automatically only before eligible idle retirement, after 90 seconds of explicit inactivity. Native work and finite holds veto checkpoint quiescence itself; a bounded retry preserves dirty state. Dirty idle compute requires a verified source+D1 pair and final activity/physical fences before destruction; clean compute needs no redundant checkpoint. During active development, explicit workspace.checkpoint saves and queues a production release; agents may decide when to call it without separate release confirmation. Unexpected physical loss can discard work since the latest completed manual/retirement checkpoint; beta does not promise zero loss. The ten-minute SANDBOX_SLEEP_AFTER policy is provider fallback only and is reapplied after DO restart. The latest completed checkpoint restores source and D1 after physical loss; newer uncheckpointed work can be lost. Run the native foundation and Platform PostgreSQL integration lanes for their respective local boundaries; local checks do not deploy this policy.

Deployment orchestration adds a migration that requires checkpoint-backed deployments
and removes the unused deployment SHA column. A retained source-only legacy row causes
migration failure; it is not deleted or guessed into a checkpoint. Apply the ordinary
committed migrations before running the changed local Worker. The current Workflow
has durable phase state but no production provider composition, so release handoff
still does not publish an application.

Deployment execution migration `0005_fresh_ser_duncan` enforces one retained active
claim per Project. Existing conflicting active rows cause migration failure and
require inspection/settlement; the migration does not reset business state.
Wrangler generation validates and projects the global deployment budget into both
Workflow configuration and the Worker policy variable. Retired per-Project/per-user
deployment quota overrides are rejected. Waiting contention retries do not authorize
provider execution or release uncertain claims. No control-plane deployment is
required to run the owned PostgreSQL/workerd proof.

The deployment build phase additionally requires committed migration
`0006_careful_scream` for immutable artifact metadata. It does not provision production
resources. Its Wrangler projection adds a separate `DeploymentBuildRunner` native
class/image and `DEPLOYMENT_ARTIFACTS` binding to the existing snapshots bucket.
For owned native build acceptance, prepare the image and run:

```bash
docker build --platform linux/amd64 -f apps/platform/Builds.Dockerfile -t vibeeasy-deployment-builds-native:local .
corepack pnpm --filter @vibeeasy/platform test:runtime:builds
```

The Builds image copies checked `build-tooling/runner.mts` and `astro-profile.mts` and
executes the runner with pinned Node 24.21.0. Both Builds and Project images run
checked `image-tooling/prefetch-app.mts` during image preparation. The Builds image
prefetches the pinned pnpm binary, package store and registry policy metadata
for its unprivileged build user. The test uses no external registry access or hosted
credentials. Build support alone does not publish an application; later production
phases remain unavailable.

## Production route activation proof

Activation tests use real PostgreSQL for durable intent, desired/cancel fences, one-unconfirmed admission, applied receipts and atomic confirmation. Narrow owned ports inject write-response loss, stale/null/malformed/unavailable reads and DB settlement failures. Successful puts do not read back; uncertain puts reconcile by reads only, without duplicate writes. The workerd KV proof validates canonical storage and successor generations, without claiming cloud propagation behavior.

`corepack pnpm test:provider:wfp` requires Workers Scripts Write, D1 Write, Workers KV Write and an account workers.dev subdomain. It creates disposable receipt-owned D1/dispatch/KV/bridge resources, healths B while A serves, loses one accepted B response and observes convergence at the tested location without another put. Condition-based provider polling accommodates documented KV propagation; it proves no global convergence SLA. Cleanup verifies exact receipt identities and keys before deleting owned resources. Failed ownership receipts stay private. Ordinary checks remain independent of SaaS. Task 98 owns full hosted checkpoint-to-release acceptance.

Development routing requires the current PostgreSQL migrations, the OpenTofu routing KV output and matching Platform/Dispatch bindings. Dedicated `*.apps.vibeeasy.dev` DNS/routes target Dispatch directly; Active ACM coverage includes the apex and Live wildcard; Task 513 records the staged replacement and old-pack deletion. `deploy:development` publishes Auth → Platform → Dispatch and dashboard; `--platform-only` publishes Platform → Dispatch. Unknown publication stops for live version/configuration inspection. No live business-data reset or production rollout is part of ordinary checks.

Migration `0019_slimy_marrow` removes the unused `deployments.worker_name` column.
Publish the Platform version that no longer selects this column before applying
the migration to an existing hosted database. Live account selection uses the
confirmed active deployment and its owned immutable candidate.

## Hosted authenticated App acceptance

[Task 310](../tasks/310-app-authentication-acceptance.md) owns running
`tests/cloud/app-authentication.cloud.test.ts` against Task 350's published App v1
and matching development Platform/dashboard revisions. The old dashboard
credential loop is historical and must not be run. New App users register through
ordinary application signup. Keep fresh receipt-owned Projects, real human
OAuth/dashboard trust, independent Working/Live users, source+D1 checkpoint and
physical recovery, exact Live release and later-release session/data continuity.

Credentials stay transient in the private browser harness, outside MCP, source,
traces, screenshots and diagnostics. Provider uncertainty uses exact read-only
inspection rather than mutation replay. Hosted success is separate from local
Worker/D1 and native offline bootstrap evidence. Task 350's old development
Project/resource cleanup was explicitly authorized; it does not authorize broad
resets during later acceptance.

## Website authoring

`corepack pnpm --filter vibeeasy-website check` validates the standalone Astro
Website source (types, isolated build/local workerd proofs and production build).
`corepack pnpm --filter vibeeasy-website dev --host 0.0.0.0 --port 5173` starts
Astro with a strict port. The authoring source is not yet published in the catalog.
Its README documents standalone frozen installation and the optional build-only
public URL; no hosted credential or database is needed.

## Offline design reference

From the repository root, after the normal frozen workspace install:

```bash
corepack pnpm --filter @vibeeasy/control-panel dev:design-system
```

Open `http://127.0.0.1:5174`. Stop the owned server with Ctrl-C. This separate
Vite/React/Tailwind entry under `apps/control-panel/design-reference/` needs no
Auth, PostgreSQL, Docker, cloud credentials or dashboard configuration. It binds
loopback only and fails on an occupied port; stop your own conflicting listener
or choose another time to run it. Do not kill an unrelated process. It does not
choose another port or fall back to cloud bindings.

Edit `packages/ui/theme.css`, the canonical values file. Check paired primary /
primary-foreground / primary-hover in both `:root` and `.dark`; review keyboard
focus, text, hover and portal surfaces using Dark preview. Vite updates CSS
without React edits. Preview appearance and local interactions are memory-only;
reload resets them and Reset form clears the Form example. Do not enter private
information into synthetic samples. There is no token editor or storage write.

After a real theme edit, regenerate/check native Auth and build the dashboard:

```bash
corepack pnpm --filter @vibeeasy/auth ui:build
corepack pnpm --filter @vibeeasy/auth ui:check
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm --filter @vibeeasy/control-panel test:design-system
```

The last command uses the installed Playwright Chromium, starts/closes its own
reference listener on 5174 and a temporary loopback product-asset preview. Stop
your manual reference first. It verifies presentation and production exclusion;
it does not establish session/BFF, provider, preview or deployment correctness.
Neither reference source nor its HTML/fixtures belongs in production routes or
public assets. The product build rejects imports from the reference directory.

The offline reference includes the real rail/mobile shell with synthetic slots.
Its explicit `test:design-system` command additionally serves compiled dashboard
assets on a temporary owned loopback listener to verify shell navigation and
iframe/Form/account lifetime with HTTP fixtures. It does not need local Auth,
PostgreSQL or provider startup; normal dashboard/Auth outputs must already exist.


Dashboard development eagerly optimizes the pinned source-download Worker codecs.
Vite otherwise discovers these imports on the first download and reloads the page,
which correctly aborts the private attempt. This affects local dependency discovery
only; production uses the normal same-origin compiled Worker and unchanged CSP.

### Generated App local browser authentication

App's development capability admits exactly `http://127.0.0.1:5173` for finite
native browser scripts. Local accounts use ordinary sign-in and host-only cookies;
no dashboard/OAuth credential copying, TLS proxy or CSRF bypass is needed. Live has
no local capability. The [application standard](app-standard.md#exact-local-development-authentication)
owns admission and existing-source adaptation limits. Image tooling never upgrades
old Project source during ensure, recovery or rollout.

Run the explicit Docker-backed proof from the repository root:

```sh
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.sandbox-native.config.ts tests/runtime/native/local-app-auth.runtime.test.ts
```

It uses the prepared development image and one disposable fixture, with actual
Chromium, local workerd/D1 and exact owned cleanup; no hosted credentials or customer
Project. Confirmed Live and named-host image acceptance remain separate.

## Current MCP UI verification

Agent UI checks use ordinary Playwright in the development workspace through
`workspace.exec`; its discovery description supplies the canonical executable
example and image-reading sequence. The five former browser MCP tools are retired;
refresh cached discovery after rollout. See [agent verification semantics](agent-interface.md#17-project-local-verification-semantics).
Ordinary `workspace.ensure` prepares source/dependencies without launching the app.
Use `start_development_process: true` for intentional managed local app startup;
source reads need no ensure preflight. File read, list, write and edit prepare
verified source only; a broken package or local migration can be corrected
through these operations before retrying an explicit ensure or command. Working
is a workspace summary; humans review confirmed releases in Live. Local
verification is optional and does not block saving.
Remote REST/provider acquisition is retired; 434 owns matching native/host evidence
and 513 records preview removal publication and acceptance.


## Dedicated VM task runner

Use the [VibeEasy task runner guide](vibeeasy-task-runner.md) to install
`scripts/vibeeasy-run.py`, run one task or a bounded queue in tmux, watch live
progress, inspect logs and continue interrupted work. It uses fresh Codex sessions
and defaults to stopping before cloud operations; explicit operator instructions
can override that prompt default within the configured execution permissions.
It does not replace the authoritative task queue.

For a phone/Mac web interface over Tailscale, use the standalone root-level
[runner dashboard](../runner-dashboard/README.md). It reuses the same runner and
checkout lock, with task browsing, live activity, history, stop/continue controls
and saved operator notes. Its guide owns installation, service lifecycle, private
access and explicit Python/asset checks outside the product workspace graph.
