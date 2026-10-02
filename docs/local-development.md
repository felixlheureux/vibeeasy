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

For the first local Worker setup, start PostgreSQL and apply migrations explicitly:

```bash
corepack pnpm db:up
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/vibeeasy-postgres corepack pnpm db:migrate
```

Docker Desktop or Colima must run on a local Unix-socket context. The first `db:up` may download the PostgreSQL image. The helper requires Compose `up --wait`/`--wait-timeout`, rejects remote Docker/Compose overrides, and preserves the existing `docker` Compose project and `postgres_data` volume. It starts only `postgres`, waits for health, and never migrates. Use `corepack pnpm db:status`, `db:logs [--tail N] [--no-follow]`, and `db:stop` to inspect or stop only this local service. Stopping preserves data; avoid `down -v` for routine cleanup.

Integration tests create their own PostgreSQL Testcontainer and apply committed Drizzle migrations. They do not require a manually managed test database URL.

The canonical control-plane persistence model uses `projects` / `project_id`, not the old `apps` / `app_id` Project-domain schema.

## Auth Worker

Local Auth Worker secrets live in ignored:

```text
apps/auth/.dev.vars
```

The Auth Worker owns `BETTER_AUTH_SECRET` and human/OAuth identity behavior.

For native OAuth form regressions, run `corepack pnpm test:auth:browser` with Docker and Playwright Chromium installed. It uses an isolated migrated PostgreSQL container and ephemeral localhost Auth listener; no development provider credentials are used. See [testing.md](testing.md#12-browser-tests) for the fixture boundary and cleanup.

Run `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/vibeeasy-postgres corepack pnpm test:dashboard:local` against `pnpm dev:local` for the built React dashboard → BFF → Platform → Auth → PostgreSQL journey. Dashboard credentials stay on the dashboard origin and sign-out renders login in place. The browser receives only host-only HttpOnly cookies and safe identity; lost mutation responses recover by inspecting identity. Auth browser OAuth regressions remain separate in `test:auth:browser`.

When diagnosing browser OAuth, distinguish native `/sign-in`, `/sign-up` or `/consent` rejection from SDK admission/credential errors, callback navigation and subsequent Platform authorization. Record only method, query-free route, HTTP status, Origin category, effective referrer policy, CSP violation category and release. `Origin: null` with a native 403 can indicate a stale `no-referrer` interactive page. `form-action` violations after successful consent indicate callback navigation is still part of a form redirect. Do not record signed URLs, credential bodies, cookies or token responses. Fresh hosted acceptance must start a new connection rather than replay an old authorization URL.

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

`dev:local` uses the fixed local `vibeeasy-postgres` URL by default and requires ignored `apps/auth/.dev.vars` / `apps/platform/.dev.vars` with the locally required Worker secrets. An explicit `DATABASE_URL` must still target that same local database. Prepare migrations explicitly with the commands above. Create an admitted local user with the existing `pnpm admission` tooling; startup never creates a user or migrates a database. Repeat launches check the local database target, listeners and migration journal, ensure the Compose service is healthy, then wait for Auth/Platform/dashboard identity endpoints. The launcher stops only its owned application and DB log-reader processes on Ctrl+C or startup failure; PostgreSQL stays running until `db:stop`. An unauthenticated response establishes reachability, not an authorized user session. Provider-backed Project operations still require their own GitHub, Sandbox and Browser Run configuration.

Launcher output is labelled `[DASH]`, `[API]`, `[AUTH]`, or `[DB]`. `--show api,auth` and `--mute dashboard` filter display only; all launched processes keep running and recording. On a terminal, numbered keys toggle sources, `a` shows all, `m` mutes all, `c` clears the display, `h` shows help, and `q` quits. Redirected output stays plain and needs no keyboard input. Each run stores restricted local files under ignored `.dev-logs/local/` or `.dev-logs/cloud/`; the viewer prints its selected run directory. Files stop recording at 8 MiB per source, lines are capped at 16 KiB, and old completed runs beyond five are rotated. These private developer artifacts may contain third-party process output; review before sharing. `logs db` and `db:logs` use Compose logs, not database files. Cloud mode can view the local dashboard only; use explicit `pnpm diagnose`/Wrangler operator tooling for remote services. Missing DB or application output is reported without starting services.

`dev:dashboard:cloud` requires `CLOUDFLARE_ACCOUNT_ID` for the development account and a `CLOUDFLARE_API_TOKEN` authorized to use the deployed Worker through a remote service binding. This is a Cloudflare developer credential, separate from the product user's sign-in. The dashboard Worker runs locally and only its Platform binding is remote; browser requests remain same-origin. Backend edits require a separate deployment to affect `api-dev`. Cloud writes modify shared development data and may incur provider costs. No local Auth secret, database URL, or Platform provider token is needed by this command.

Local Auth uses `127.0.0.1`, matching the local dashboard host at a different port. The cloud-backed profile uses `localhost`; this keeps both local Auth and dashboard host-only cookies off that profile. Cookies are host scoped, not port scoped. Use the URL printed for the selected mode; do not replace `localhost` with `127.0.0.1` in cloud mode. The cloud profile uses `localhost` because its deployed Auth session cookie has `Secure`; the HTTP loopback exception is browser dependent, so Safari may require local HTTPS. Sign out before switching modes and use separate browser contexts if testing both at once. Never copy cookies from `dash.vibeeasy.dev` to either local origin.

Both modes use the dashboard Worker's `/api/identity`, `/api/sign-in`, `/api/sign-up`, and `/api/sign-out` adapter with origin checks and HttpOnly host-only cookies. Credential entry and session transitions stay in the SPA; hosted Auth pages serve MCP/OAuth. Vite uses a fixed port and fails if occupied. Local, cloud-backed, type-generation and deployment Wrangler configs have separate ignored outputs; ordinary `pnpm check` does not select a remote binding. A cloud binding failure appears as an unavailable identity service, not as a local or mocked fallback.

`corepack pnpm --filter @vibeeasy/control-panel build` creates the Worker and static asset output.
The control-panel package also runs `typecheck` across separate browser, Worker, and tooling configs and `test` across Node Worker and jsdom UI projects. The root `corepack pnpm check` includes its production build. TanStack Router regenerates the committed `src/routeTree.gen.ts` during Vite builds; change route files, not the generated tree.

The deployed beta origin is always `https://dash.vibeeasy.dev`, currently bound to development Auth/Platform infrastructure. Its session cookie is host scoped and HttpOnly; preview hosts do not receive it.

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
```

Cold Project workspaces reconstruct from the managed GitHub development branch and install dependencies with pnpm. The Sandbox filesystem is ephemeral. Template activation uses PostgreSQL template/version metadata; there is no workspace snapshot publication command or backup secret requirement for beta.

The Platform Worker has a local R2 binding named `DEVELOPMENT_DB_SNAPSHOTS` with local bucket `snapshots-local`. Deployed environments require the private OpenTofu-owned `snapshots-dev`/`snapshots-prd` bucket before Worker deployment. No R2 credential or bucket mount is supplied to Project Sandboxes. Pinned Wrangler lacks `--persist-to` for `d1 export`; the snapshot adapter places a runtime-only Wrangler config beside a `.wrangler/state` link to the explicit Project local-D1 root, then exports with `--local`. The pinned-Wrangler integration test checks that execute, export, import, and Project isolation all use that same state.

`PROJECT_COORDINATOR` is the canonical binding. `APP_COORDINATOR` is legacy Project-as-App vocabulary and must not return.

### Closed-beta safety policy & quota overrides

VibeEasy enforces typed product-level safety guardrails to bound costs, prevent runaway agent loops, and avoid Cloudflare account concurrency contention during the closed beta (~20–30 testers). These limits are safety policy, not billing entitlements or provider plan ceilings.

The authoritative schema and conservative defaults are exported from `@vibeeasy/config` (`DEFAULT_QUOTA_POLICY`, `DEFAULT_RUNTIME_CONFIG`, and their schemas). Operators can tune environment thresholds using deploy-time variables:

```text
VIBEEASY_QUOTA_MAX_PROJECTS_PER_WORKSPACE               # default: 5 retained projects per ownership workspace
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

The Sandbox image also bakes `typescript-language-server` 6.0.1 under `/opt/vibeeasy-code-intelligence`. `code.outline` starts its local bridge on port 5174 on first use and requires the Project checkout's installed `typescript` package. The bridge uses that checkout's `tsserver.js`, checks the reported version/source, and waits for TypeScript project-load progress. Missing or mismatched TypeScript makes semantic queries unavailable until the Project dependencies or image are repaired. No per-request package download or global TypeScript fallback occurs.

The custom Sandbox image runs the pinned Cloudflare container server beneath Tini with subreaper support. This preserves the process reaping chain used by the upstream Sandbox image; a bare `/sandbox` entrypoint can leave supervised development processes unable to report completion after their parent exits. `pnpm sandbox:check` validates the image bootstrap contract.

Managed GitHub repositories use Project naming (`project-<Project token>`), and `vibeeasy/dev` remains the durable development branch.

## Preview Worker

`apps/preview` is a deployable **application** because it is executable ingress software. That monorepo/app terminology is legitimate and must not be renamed to “project.”

Preview authorization/routing state itself is Project-scoped.

## Browser Run session lifecycle

`browser.screenshot` requires an already open Browser Run session. It captures a bounded viewport and returns a JPEG without storing an artifact. Real browser-loop acceptance is in `tests/cloud/browser-loop.cloud.test.ts` and runs only through the explicit cloud test command with its normal non-production preflight; ordinary `pnpm check` does not call Browser Run.

The canonical development origins are `auth-dev.vibeeasy.dev`, `api-dev.vibeeasy.dev`, and `p-<Project payload>.vibeeasy.dev`. The `vibeeasy.dev` apex is the Sandbox preview base. The development OpenTofu root owns exact Worker Custom Domains, first-level wildcard DNS and Worker routing, and explicit reserved-host exclusions. Universal SSL covers the preview hosts; development needs no deeper wildcard certificate pack. Provider IDs are loaded from Doppler `platform/dev_ops` during infrastructure and Worker deployment.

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
verify checkpointed local D1 rows through the fresh application's env.DB binding
verify uncheckpointed D1 rows did not survive destruction
assert no remote Project D1 was provisioned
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
Development Platform deployments explicitly enable Workers Logs, invocation logs, and full log sampling. Remote `pnpm diagnose` requires an operator `CLOUDFLARE_API_TOKEN` scoped to the same Cloudflare account as `CLOUDFLARE_ACCOUNT_ID` with **Account → Workers Observability → Write** permission. This token belongs only in operator tooling; it is not a Worker binding.

Diagnostics must remain bounded/redacted and must not expose customer source, prompts, raw command output, request bodies, secrets, auth cookies, or provider credential material.

## Admission tooling

Maintainer admission tooling must require explicit target environment and production confirmation for production mutations. Token/database/auth secrets are never printed except for the intentionally one-time generated admission token case defined by the tool.

## Agent Experience evaluation

VibeEasy's normal AX harness is deterministic and does **not** require local/provider LLM credentials.

Use the current `eval:ax` scripts to exercise the public MCP path with scripted/reference clients and stable fixtures.

Real hosted ChatGPT/Claude/Gemini interoperability is a later deployed acceptance concern, not a dependency of normal local development or `pnpm check`.

Auth’s shared React/shadcn presentation uses the original Vega components/theme in `packages/ui`. After editing these components, theme, fonts or brand assets, run `corepack pnpm --filter @vibeeasy/auth ui:build`; `ui:check` is part of Auth typecheck and rejects stale generated assets. No browser React hydration or credential JavaScript is emitted by Auth.

## Local LLM MCP acceptance

This optional tier is separate from ordinary development and `pnpm check`.
Install [LM Studio/llmster 0.4+](https://lmstudio.ai/docs/developer/core/headless)
manually, expose `lms` on PATH, and run Docker or another Testcontainers-supported
runtime.

The official headless installer places `lms` in `~/.lmstudio/bin`. If you install
with `--no-modify-path`, prepend that directory to PATH for the commands below.
The Qwen3 4B `Q4_K_M` GGUF download is approximately 2.5 GB; the runtime is an
additional download. Neither is a repository package dependency.

Download a model explicitly; the harness never downloads models:

```bash
lms get qwen/qwen3-4b-2507
corepack pnpm test:llm:mcp:local
```

The preferred baseline is a quantized Qwen3 4B on a 16 GB Apple Silicon Mac.
For a stronger local comparison, download the 8B model manually and run:

```bash
lms get qwen/qwen3-8b
corepack pnpm test:llm:mcp:local -- --model qwen/qwen3-8b
```

Use the exact installed model key reported by `lms ls`/the native models API if
the local download has a different key. The CLI/model APIs are version-sensitive;
unexpected shapes fail closed instead of guessing. Model acceptance and
machine-specific durations must be recorded separately from deterministic tests.
The Task-183 completion evidence records the actual 4B runs; timings depend on the machine and model.
Each of four serial scenarios has a three-minute total loop deadline; model loading
has a two-minute CLI budget. Typical total time depends on CPU/GPU, quantization,
context and existing model state, and may take several minutes.

The harness uses LM Studio's supported `/v1/chat/completions` function-calling API
and the official MCP client for localhost discovery/execution. It needs no
per-request MCP setting: native dynamic MCP currently rejects private addresses.
If the inference server requires authentication, supply `LM_API_TOKEN` through
local secret environment. VibeEasy OAuth tokens stay only in the MCP client's
memory and are never passed to LM Studio.

The default profile includes actual MCP server instructions. For Task-178
comparison without those instructions, run:

```bash
corepack pnpm test:llm:mcp:local -- --profile no-instructions
corepack pnpm test:llm:mcp:local -- --profile discovery
```

The discovery diagnostic exposes the broader discovered Project catalog, while
execution remains restricted to the scenario's safe provider-free operations.
Unexpected model choices fail visibly before provider access. Function aliases
replace dots with underscores reversibly; this profile does not prove native
MCP-host name handling. No handcrafted sequence prompt or corrective retry is used.

The runner reuses an existing daemon/server and its reported port, contacting only
`127.0.0.1`. When absent it starts an owned daemon and an explicitly localhost-bound
server on port 1234 without CORS. It reuses a sufficient loaded model or loads an
installed model under a unique harness identifier with an 8192-token context and
GPU offload. Memory/load failure never silently selects another model. A preloaded
model with insufficient context fails with manual reconfiguration guidance.

Cleanup unloads only the unique owned model instance, stops only an owned server
still on its recorded port, and stops only the same owned daemon PID. Owned
listeners, OAuth client/user/workspace/Project data and the disposable database
are released on failure and normal completion. SIGINT/SIGTERM cooperatively cancel
the Vitest run; a bounded in-flight request may finish or time out before fixture
hooks and database teardown run. SIGKILL cannot run cleanup.

Run one harness at a time and do not change LM Studio lifecycle from another
client during a run: LM Studio exposes no atomic ownership lease. An exclusive
temporary `vibeeasy-local-llm-mcp.lock` directory prevents overlapping harnesses.
After an abrupt process crash, inspect `lms daemon status`, `lms server status`,
and `lms ps` before manually removing the stale lock or cleaning leftover owned
instances. CLI start failures can have uncertain outcomes; inspect before retrying.
The harness never stops resources whose acquisition did not return success.

This proves model tool choices through a client-managed bridge against local VibeEasy OAuth/MCP, with seeded
Projects and real PostgreSQL state verification. It does not prove LM Studio's
own browser OAuth host integration (Task 184) or real-provider product acceptance.

## LM Studio OAuth host acceptance

Task 184 tests LM Studio's native configured MCP/OAuth host against deployed
**development**, separately from Task 183's local custom-function bridge.
LM Studio is optional for ordinary development. No deployment is performed.

Use LM Studio 0.4+ and the already-downloaded Task-183 model. In Developer > Server
Settings enable **Allow calling servers from mcp.json**, create an LM Studio API
token with configured-plugin permission, and provide it as `LM_API_TOKEN` through
your private terminal environment. Also supply the existing
`VIBEEASY_CLOUD_TEST_DATABASE_URL` development credential for independent,
read-only account verification. Never paste either credential into chat or
commit it. The runner intentionally needs no Cloudflare or GitHub credentials.

Run in an interactive terminal:

```bash
corepack pnpm test:lmstudio:oauth
# Optional model already installed locally:
corepack pnpm test:lmstudio:oauth -- --model qwen/qwen3-8b
```

The runner checks the unauthenticated development MCP challenge and OAuth
metadata, prints the exact URL-only integration and supported installation
link, and asks for the app version, dedicated account email and fresh connection
evidence. The account must be admitted and have an active Project. Start from
an unconnected `vibeeasy-development` integration; if it exists, remove/revoke
only that test integration/grant through supported LM Studio/VibeEasy UI before
reconnecting. Do not delete global configuration or private token files.

Install the printed integration through LM Studio's supported UI/deeplink,
complete VibeEasy sign-in/consent in the browser and confirm callback completion
when tools appear. No `Authorization` header or custom OAuth credentials belong
in this integration. Report `dcr`/`cimd` only when actually observed safely;
otherwise choose `unknown`. Do not copy signed URLs, codes, cookies or stored
tokens as evidence. A custom-client requirement is a compatibility investigation,
not permission to inject credentials.

The runner then calls the persistent plugin with the local model, verifies its
structured Project result against account membership in PostgreSQL, and repeats
after restarting only an API server it started. A pre-existing server is reused
without restart. It unloads only its own unique model instance and stops only
owned server/daemon resources. Do not change global LM Studio lifecycle from
another client during either harness run. Failures do not trigger automatic
request retries or token-store repairs; inspect availability, settings, account
and ordinary authorization before a fresh run. Output omits account details,
model prose, reasoning, Project content and credentials. Disable raw LM Studio
request/body logging while running acceptance; the runner cannot configure
external application logging. No app/daemon restart or refresh-lifetime guarantee
is inferred from an API-server restart.

Official mechanisms: [remote OAuth](https://lmstudio.ai/docs/integrations/mcp-remote),
[configured plugins](https://lmstudio.ai/docs/developer/core/mcp),
[API authentication](https://lmstudio.ai/docs/developer/core/authentication),
[install deeplink](https://lmstudio.ai/docs/app/mcp/deeplink), and
[native chat response](https://lmstudio.ai/docs/developer/rest/chat).
