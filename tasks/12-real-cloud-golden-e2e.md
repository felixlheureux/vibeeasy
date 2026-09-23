# Task 12 — Real Cloud Golden E2E

## Goal

Create the external real-cloud acceptance suite that proves the core VibeEasy development loop works against deployed infrastructure through the same public interfaces an agent will actually use.

This task is the definition of:

> the core agent-first development product works in the real cloud.

The primary machine path is MCP. REST remains the authoritative public HTTP API and should receive a narrow parity smoke, but the golden development loop must not duplicate the same mutation flow once through REST and again through MCP.

This task is a **black-box product acceptance with narrow trusted fixture/provider helpers**. It is not another integration-test architecture and it must not turn test setup conveniences into public product APIs.

## Scope

- real-cloud E2E harness
- OAuth/MCP client flow using the supported platform authorization path from Task 11
- official MCP TypeScript client SDK for protocol transport/tool calls
- Playwright browser acceptance
- root `test:cloud` script
- one typed cloud-test configuration boundary
- narrow provider-side verification/fixture helpers where required
- minimal REST parity smoke

Do not refactor unrelated production code unless the real E2E discovers an actual production-path bug.

Do not add public/debug APIs solely to make the test inspect provider internals.

---

# Research snapshot — 2026-09-23

Follow `docs/external-dependency-research.md` before changing provider/protocol-dependent implementation. Re-check exact pinned versions before coding.

## Cloudflare environments/configuration

Current Cloudflare guidance treats named Worker environments as **real deployment environments**. Environment-specific vars/bindings/secrets are separate and non-inherited; a test suite should not create a fake `test` Worker environment merely because it is a test.

Official references:

- <https://developers.cloudflare.com/workers/wrangler/environments/>
- <https://developers.cloudflare.com/workers/best-practices/workers-best-practices/>
- <https://developers.cloudflare.com/workers/configuration/secrets/>

Task 12 therefore targets an already deployed isolated VibeEasy environment (normally development; later staging may be used for release acceptance). The cloud harness is separate from the Worker's runtime configuration.

Conceptually:

```text
DEPLOYED VIBEEASY ENVIRONMENT
Cloudflare Worker secrets/bindings/vars
Neon/Hyperdrive
GitHub App
Sandbox
        │
        │ public HTTPS product path
        ▼
CLOUD ACCEPTANCE HARNESS
local/CI process configuration
Playwright
official MCP client
narrow fixture/provider operator credentials
```

Do **not** create `wrangler env.test`, a test-only production code path, or duplicate Worker bindings merely to satisfy this suite.

## Secrets/configuration boundary

Cloudflare Worker secrets remain Cloudflare Worker secrets. The test runner must not require copies of runtime secrets such as:

```text
BETTER_AUTH_SECRET
SANDBOX_ACCESS_SECRET
Worker Git credential secrets
preview signing secrets
```

The harness may possess only credentials it itself needs to:

```text
reach the deployed product
bootstrap current pre-Task-24 fixture ownership when unavoidable
inspect provider truth
force trusted physical-compute destruction/recovery
clean up fixture resources
```

Provider credentials must target the isolated development/staging environment and use least privilege. Never use/broaden production credentials merely for test convenience.

## MCP client

Current official MCP TypeScript SDK v2 provides `Client` + `StreamableHTTPClientTransport`, protocol-version negotiation, `listTools()`, and `callTool()`.

Official references:

- <https://ts.sdk.modelcontextprotocol.io/v2/clients/connect>
- <https://ts.sdk.modelcontextprotocol.io/v2/protocol-versions>

Do **not** hand-roll:

```text
JSON-RPC IDs
MCP-Protocol-Version headers
2026 _meta envelopes
SSE parsing
tools/list transport behavior
tools/call transport behavior
protocol-era negotiation
```

The acceptance harness should test VibeEasy through the same official client abstraction a normal compatible implementation can use.

A focused VibeEasy OAuth helper may still drive Better Auth's browser authorization/consent flow and obtain an access token. After authorization, give that token to the official MCP HTTP transport rather than implementing MCP wire semantics manually.

Do not hard-code `2026-07-28` into the golden client unless a specific protocol-version test intentionally requires it. Default acceptance should use the current supported negotiation profile.

## Sandbox destruction/recovery

Cloudflare documents Sandbox container state as ephemeral: stopping/replacing/destroying a container removes local files/processes while the logical Sandbox ID can later recreate fresh compute. `sandbox.destroy()` is the explicit application-level destruction primitive.

Official references:

- <https://developers.cloudflare.com/sandbox/concepts/sandboxes/>
- <https://developers.cloudflare.com/sandbox/api/lifecycle/>

The acceptance must prove a **real physical-state loss**, not merely wait for a process to restart if that does not guarantee filesystem loss.

Use a trusted provider/test control path that actually destroys/stops the physical sandbox generation. Do not expose `sandbox.destroy()` as a public product endpoint just for testing.

---

# Fixed repository/test conventions

Do not invent new naming/layout conventions while implementing this task.

## Root suite location

Keep the deployed cross-system suite at:

```text
test/cloud/
```

This is intentionally root-level because it tests multiple packages/deployed systems externally rather than belonging to one platform module's unit/integration tests.

Use this structure as the target shape:

```text
test/cloud/
├── config.ts                 # ONLY cloud harness env/config loader + validator
├── preflight.ts              # executable preflight; imports config.ts
├── oauth.ts                  # Better Auth/OAuth browser authorization helper
├── mcp.ts                    # thin wrapper around official MCP client SDK
├── browser.ts                # Playwright helpers only when useful
├── fixtures.ts               # run identity + fixture bootstrap/cleanup orchestration
├── providers/
│   ├── cloudflare.ts         # trusted Cloudflare assertions/destruction only
│   ├── github.ts             # trusted GitHub assertions/cleanup only
│   └── postgres.ts           # TEMPORARY fixture bootstrap/cleanup only if required
└── golden.cloud.test.ts      # readable product journey; no config/provider plumbing
```

Small helpers may stay combined if splitting them would make the suite harder to read, but preserve these ownership boundaries.

Do not create generic test folders such as:

```text
test/utils/
test/helpers/
test/common/
```

Provider-specific privileged code belongs under `test/cloud/providers/`. Product-flow code does not.

## File naming

Cloud tests use:

```text
*.cloud.test.ts
```

so `vitest.cloud.config.ts` can select them explicitly.

Do not name real-cloud tests ordinary `*.test.ts` and then rely on runtime skip flags to keep them out of `pnpm check`.

## One suite/run identity

Create one run ID/fixture namespace per cloud-suite execution, e.g. conceptually:

```text
cloud-<short-random-id>
```

Reuse that run identity in fixture display names/log correlation rather than generating unrelated random prefixes for every helper.

Public resource naming still follows production code. Do not alter repository/provider naming rules for E2E.

---

# Cloud test configuration contract

## Dedicated file

Use one explicit ignored root file for developer-run cloud acceptance:

```text
.env.cloud
.env.cloud.example
```

Only `test:cloud`/`test/cloud/config.ts` loads `.env.cloud` explicitly.

Do not use root `.env`.

Do not use generic `.env.test` for the cloud suite. It conflates ordinary test-mode configuration with privileged remote-provider acceptance and makes future tool/framework auto-loading behavior harder to reason about.

Do not let Wrangler load this file as Worker bindings.

## One loader

`test/cloud/config.ts` is the only module allowed to read raw `process.env` for cloud-test configuration.

It must:

```text
load .env.cloud if present
validate required values once
normalize URLs/IDs/paths once
return one immutable typed config object
redact secrets from errors/logging
```

Everything else receives `CloudTestConfig` or a narrower capability/config object.

Bad:

```ts
process.env.VIBEEASY_CLOUD_TEST_GITHUB_APP_ID
```

scattered through `providers.ts`, the golden test, OAuth helpers, etc.

Good:

```ts
const config = cloudTestConfig();
await githubFixture(config.github, ...);
```

Do not build a general configuration framework.

## Exact configuration categories

Keep names explicitly test-runner scoped. Do not manufacture test aliases for production Worker secrets.

### Target coordinates / non-secret configuration

Use only values the external harness genuinely needs, conceptually:

```text
VIBEEASY_CLOUD_TEST_PLATFORM_URL
VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID
VIBEEASY_CLOUD_TEST_GITHUB_ORGANIZATION
```

`PLATFORM_URL` must be a credential-free HTTPS origin.

`CONTAINER_APPLICATION_ID` is a trusted provider-verification coordinate; it must never become public product input/output.

### Harness/provider credentials

Conceptually:

```text
VIBEEASY_CLOUD_TEST_DATABASE_URL
VIBEEASY_CLOUD_TEST_CLOUDFLARE_ACCOUNT_ID
VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN
VIBEEASY_CLOUD_TEST_GITHUB_APP_ID
VIBEEASY_CLOUD_TEST_GITHUB_INSTALLATION_ID
VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_FILE
```

Prefer a **PEM file path** for the GitHub private key instead of one overloaded variable that may mean raw PEM, escaped PEM, base64, or path. Local `.pem` files are already ignored. CI can materialize its secret into a temporary file before running the suite.

If provider research shows a narrower dedicated fixture/operator credential is preferable, use it rather than broadening the production GitHub App/Cloudflare token. Provider-side test credentials are not public/runtime contracts.

### No redundant enable flag

Do not require a dummy variable such as:

```text
VIBEEASY_CLOUD_TESTS=true
```

The operator explicitly invoking:

```bash
corepack pnpm test:cloud
```

is already the opt-in gate. The suite is excluded from normal `pnpm check` structurally by its filename/config.

### No configuration variable for every tuning constant

Timeouts/poll intervals should start as named code constants in the cloud harness.

Do not add environment variables such as `*_STOP_TIMEOUT_MS` unless operators demonstrably need to tune them across environments.

Configuration is for environment differences/credentials, not every test constant.

## Preflight

`test/cloud/preflight.ts` imports the same config loader as the tests and verifies only things that can be checked cheaply before destructive execution, including:

```text
configuration parses
HTTPS platform origin is valid
secret files exist/read correctly
Playwright Chromium exists
```

It must fail with names of missing configuration keys but never print secret values.

Root command target:

```text
corepack pnpm test:cloud
→ tsx test/cloud/preflight.ts
→ vitest run --config vitest.cloud.config.ts
```

The cloud suite must not run under `corepack pnpm check`.

---

# Test architecture

The product path must be external to the deployed platform Worker:

```text
Official MCP client / Playwright
→ public deployed platform Worker
→ Better Auth / OAuth
→ MCP domain adapters
→ AppsService / HeadlessIdeService
→ real Neon/Hyperdrive
→ real GitHub
→ real Cloudflare Sandbox
```

Do not import:

```text
apps/platform/src/index.ts
HeadlessIdeService
Sandbox runtime implementation
AppsService
MCP server implementation
```

and call them directly from the golden product path.

## Two explicit trust levels

### 1. Black-box product client

May use only:

```text
public HTTPS/auth routes
public MCP endpoint
public preview URL
public REST parity route
```

This is the actual acceptance path.

### 2. Trusted fixture/provider operator

May use provider/DB access only to:

```text
bootstrap fixture state that the current product cannot create yet
assert an invariant invisible through the product surface
destroy physical compute
clean up fixture resources
```

Never use privileged helpers to make the product path pass.

A provider-side assertion must be clearly distinguishable from a product assertion in code/error output.

---

# Temporary database fixture access

Task 12 runs before Task 24 introduces automatic personal-workspace bootstrap, so a direct PostgreSQL fixture helper may be temporarily necessary to associate the test user with a workspace.

That exception is narrow.

Rules:

```text
only test/cloud/providers/postgres.ts (or fixtures.ts calling it) imports @vibeeasy/db
only fixture setup/cleanup uses the direct DB connection
golden.cloud.test.ts does not query DB directly
MCP/REST product behavior is never asserted from DB rows when public behavior can prove it
```

The direct database URL must point to the isolated deployed test target's database, never production.

When Task 24 makes personal-workspace bootstrap real, remove this Task-12 fixture bypass rather than carrying it into Task 35.

Do not add a public “create workspace for test” endpoint.

---

# MCP/OAuth harness contract

## OAuth

Keep the VibeEasy-specific authorization flow isolated in `oauth.ts`.

It may:

```text
create the ephemeral Better Auth test identity
exercise sign-in
exercise consent
perform PKCE
obtain the delegated access token/session cookie needed by the test
```

Do not persist a permanent beta-user password/token in the repository or env file when the suite can create an ephemeral identity.

## MCP

After OAuth succeeds, connect using the official pinned `@modelcontextprotocol/client` package.

Use conceptually:

```ts
const client = new Client(
  { name: "vibeeasy-cloud-acceptance", version: "..." },
  { versionNegotiation: { mode: "auto" } },
);

const transport = new StreamableHTTPClientTransport(
  new URL("/mcp", config.platformUrl),
  { requestInit: { headers: { Authorization: `Bearer ${accessToken}` } } },
);

await client.connect(transport);
```

Use SDK `listTools()` / `callTool()` and close the client/transport during teardown.

Do not implement a second MCP protocol stack in test code.

The SDK's negotiated server capabilities/instructions may be asserted when useful, but do not make the golden test brittle to non-semantic formatting.

---

# Provider helper rules

## GitHub

Provider-side GitHub code proves only things the public product cannot prove directly, e.g.:

```text
managed repository actually exists/is private
vibeeasy/dev SHA changed after checkpoint
checkpoint SHA is durable remotely
fixture cleanup when authorized
```

Prefer existing official Octokit/GitHub App libraries over custom JWT/auth implementation when adding/changing that code, unless the direct implementation is materially smaller and covered by current provider research.

Do not copy the Worker's privileged GitHub credential into generated app/Sandbox state.

Do not broaden the production GitHub App's permissions only so `afterAll` can delete a fixture. If cleanup requires stronger privilege, use an intentionally scoped test/operator credential or documented conservative fixture cleanup.

## Cloudflare

Provider-side Cloudflare code may inspect current Container/Sandbox state and perform the trusted physical destruction required by this acceptance.

Use current supported Cloudflare SDK/API/Wrangler mechanisms verified at implementation time.

If using Wrangler as a provider helper:

```text
use the workspace-pinned Wrangler binary
pass account/token explicitly to that subprocess only
use machine-readable --json output
use an isolated Wrangler config home when useful
never rely on a developer's ambient logged-in profile
```

Do not expose Container/Sandbox IDs through public VibeEasy APIs.

## Cleanup

Every fixture-creating run must register cleanup as resources are created, not only after the entire setup succeeds.

Cleanup should run in `finally`/`afterAll` and be idempotent where provider semantics permit.

Cleanup failures must be visible as test failures/explicit cleanup errors; do not silently `console.warn` leaked cloud resources and report the suite as fully passing.

Do not let a cleanup error erase the primary product failure—report both when necessary.

---

# MCP contract used by the golden path

Use the implemented MCP surface rather than old Sandbox-named REST routes:

```text
apps.create
workspace.status
workspace.ensure
workspace.read
workspace.write
workspace.list
workspace.exec
workspace.logs
workspace.processes
workspace.checkpoint
```

This Task-12 surface predates Tasks 25/38/39. Do not prematurely rewrite the test for future `apps.create({name})` or `workspace.edit` semantics until those tasks land.

The test client should consume normal MCP structured tool results rather than parsing provider-specific/internal fields.

The public product vocabulary is `workspace` + `preview_url`, not `sandbox_url` or `/sandbox/...`.

---

# Golden development loop

Keep `golden.cloud.test.ts` readable as a product story. Configuration parsing, OAuth wire details, provider credentials, and fixture DB setup belong in the owned helpers above.

Prove the following against real deployed infrastructure:

1. preflight the isolated deployed target;
2. complete the supported OAuth authorization flow and obtain MCP authorization;
3. connect with the official MCP client and verify expected tool discovery;
4. bootstrap only the currently missing ownership fixture through the trusted fixture helper;
5. `apps.create` creates an app through the real AppsService path;
6. verify the real managed GitHub repository exists using trusted provider credentials;
7. `workspace.ensure` creates/wakes real development compute and returns signed `preview_url`;
8. `workspace.read` reads canonical starter source;
9. load the real preview in Playwright;
10. establish a browser/page marker that detects full page reconstruction;
11. `workspace.write` makes a visible source change;
12. verify Vite HMR updates rendered content without full page reconstruction;
13. run at least one real `workspace.exec` command and verify execution semantics;
14. `workspace.checkpoint` persists the development revision;
15. verify `vibeeasy/dev` advanced to the resulting checkpoint in real GitHub;
16. explicitly destroy/replace the physical development state through the trusted provider path;
17. call `workspace.ensure` again through MCP;
18. verify the fresh workspace recovers the checkpoint from GitHub;
19. verify the preview renders the recovered version.

## HMR/process continuity

The public workspace contract intentionally does not expose provider process IDs/PIDs.

Do **not** add internal process identifiers to REST/MCP merely so this E2E can compare them.

Prove the user-visible HMR invariant through the browser using persistent JS page state/marker plus live DOM update without navigation/reconstruction.

If a trusted provider-side helper can additionally prove underlying runtime continuity, record that separately; do not make provider identity part of the public protocol.

---

# Destructive recovery invariant

Once the golden loop is stable, also prove:

```text
checkpoint baseline
→ workspace.write an uncheckpointed visible edit
→ verify edit is visible through the same live preview
→ explicitly destroy/replace physical development state
→ workspace.ensure
→ verify uncheckpointed edit is gone
→ verify checkpoint baseline is restored
```

Waiting for an idle timeout is acceptable only if the verified Cloudflare behavior guarantees the old filesystem/container generation is gone and the test has a reasonable bounded runtime. Prefer deterministic trusted destruction when supported.

The mechanism used to terminate physical compute must not become an unauthenticated/public production endpoint.

---

# REST parity smoke

The golden mutation loop is MCP-first, but the deployed REST adapter must still receive a small real-cloud parity check because REST and MCP are both supported transports over the same services.

At minimum, after creating/ensuring the fixture through MCP, call one authenticated REST workspace read/status route such as:

```text
GET /v1/apps/:appId/workspace
```

and verify it observes the same logical workspace state without exposing Sandbox/provider identities.

Do not duplicate the entire editing/checkpoint sequence through REST.

---

# Assertions and diagnostics

Classify failures clearly:

```text
CONFIGURATION
PRODUCT
PROVIDER_ASSERTION
FIXTURE
CLEANUP
```

Do not dump:

```text
access tokens
cookies
private keys
database URLs
provider response bodies containing secrets
customer source beyond bounded expected fixture snippets
```

Use the suite run ID and safe public app ID in diagnostic messages where useful.

Provider-side assertions must never become prerequisites for ordinary product requests.

---

# `test:cloud` command

Target root implementation:

```text
"test:cloud": "tsx test/cloud/preflight.ts && vitest run --config vitest.cloud.config.ts"
```

`vitest.cloud.config.ts` should include only:

```text
test/cloud/**/*.cloud.test.ts
```

and run conservatively (`maxWorkers: 1`, no file parallelism) while the suite owns shared real provider fixtures.

Ordinary `corepack pnpm check` must not load `.env.cloud`, contact providers, or run `*.cloud.test.ts`.

---

# Acceptance criteria

- explicit cloud command fails when required target/configuration is absent;
- one typed config boundary owns all cloud-test process environment access;
- `.env.cloud` is the only local cloud-harness dotenv convention;
- Worker runtime secrets are not duplicated into the cloud-test env file;
- no redundant `VIBEEASY_CLOUD_TESTS=true` flag exists;
- ordinary PR/local `pnpm check` never runs real cloud acceptance;
- official MCP TypeScript client SDK is used for remote protocol/tool calls;
- the golden product test does not hand-roll MCP headers/SSE/JSON-RPC/protocol versioning;
- OAuth + MCP tool discovery work against the deployed Worker;
- the golden agent development loop runs primarily through MCP;
- direct PostgreSQL use is isolated to temporary fixture bootstrap/cleanup and never substitutes for product assertions;
- provider-specific privileged logic is isolated under `test/cloud/providers/`;
- a narrow authenticated REST parity smoke succeeds;
- real GitHub durability is verified;
- real Cloudflare Sandbox development compute is exercised;
- HMR is proven without requiring public process IDs;
- checkpoint survives deterministic physical compute destruction/recreation;
- uncheckpointed changes do not survive destruction/recreation;
- cleanup is explicit and leaked resources cannot be silently reported as a full pass;
- no public test-only provider-control endpoint is introduced;
- provider/internal identifiers remain absent from normal agent-facing contracts.

# Documentation impact

Update `docs/local-development.md` with the final `.env.cloud` setup, exact cloud command, credential categories, and explicit statement that cloud-test configuration is not Worker configuration.

Update `docs/architecture.md` only if running the real path reveals/changes an implemented product architecture contract.

Do **not** create `docs/status.md` or another manually maintained implementation-status file.

After the first real passing acceptance, record the exact tested deployment/environment, date, and pass/fail evidence in the task completion report and/or CI run/artifact. Durable invariants belong in active docs; temporal acceptance evidence belongs in CI/task history.

# Verification

Local/CI-safe:

```bash
corepack pnpm check
```

Configured isolated real environment:

```bash
cp .env.cloud.example .env.cloud
# fill local harness credentials/coordinates
corepack pnpm exec playwright install chromium
corepack pnpm test:cloud
```

Report exactly:

```text
Research: current MCP client SDK + Cloudflare environment/secret/Sandbox lifecycle guidance checked
Target: development/staging environment and public platform URL
Product path: OAuth/MCP/preview/REST
Provider assertions: GitHub + Cloudflare (+ temporary fixture DB bootstrap if still required)
Cleanup: pass/fail
Tests: exact pass/fail/skipped state
Docs impact: ...
```

# Non-goals

- No production deployment Workflow in this task.
- No fake provider implementations presented as cloud acceptance.
- No claim of success when the suite was skipped.
- No separate `test` Worker environment created solely for this suite.
- No root generic `.env` or `.env.test` cloud-secret convention.
- No production Worker secrets copied into test-runner configuration merely for convenience.
- No resurrection of `/v1/apps/:id/sandbox/*` routes.
- No public Sandbox IDs/process IDs added for test convenience.
- No second MCP protocol implementation inside the test harness.
- No public fixture/debug endpoints.
- No generic E2E/provider framework.
