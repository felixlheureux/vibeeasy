# Task 12 — Real Cloud Golden E2E

## Goal

Create the external real-cloud acceptance suite that proves the core VibeEasy development loop works against deployed infrastructure through the same public interfaces an agent will actually use.

This task is the definition of:

> the core agent-first development product works in the real cloud.

The primary machine path is MCP. REST remains the authoritative public HTTP API and should receive a narrow parity smoke, but the golden development loop should not duplicate the same mutation flow once through REST and again through MCP.

## Scope

- real-cloud E2E harness
- OAuth/MCP client flow using the supported platform authorization path from Task 11
- Playwright configuration/dependency if needed
- root `test:cloud` script
- narrow provider-side verification helpers/fixtures where required
- minimal REST parity smoke

Do not refactor unrelated production code unless the real E2E discovers an actual production-path bug.

Do not add public/debug APIs solely to make the test inspect provider internals.

## Gating

Ordinary `corepack pnpm check` must not contact real providers.

The cloud suite may use environment gating internally, but the explicit command:

```bash
corepack pnpm test:cloud
```

must fail immediately with a clear message if required configuration is missing.

At minimum validate the presence of the configured cloud-test flag, deployed platform URL, authentication/test-user material, and any provider/fixture credentials actually required by the suite.

Never report a skipped cloud suite as a passing cloud acceptance.

## Test architecture

The product path must be external to the deployed platform Worker:

```text
MCP client / Playwright
→ deployed platform Worker
→ Better Auth / OAuth
→ MCP domain adapters
→ AppsService / HeadlessIdeService
→ real Neon/Hyperdrive
→ real GitHub
→ real Cloudflare Sandbox
```

Do not import `apps/platform/src/index.ts`, `HeadlessIdeService`, Sandbox implementation modules, or application services and call them directly from the golden-path client.

Provider-side assertions may use provider APIs/SDKs from the test harness when they are necessary to prove an external invariant such as managed GitHub durability or physical Sandbox recovery. Keep those helpers outside the product interface and do not weaken production authorization or expose provider IDs merely for the test.

## MCP contract used by the golden path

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

The test client should consume normal MCP structured tool results where available rather than parsing provider-specific/internal fields.

The public product vocabulary is `workspace` + `preview_url`, not `sandbox_url` or `/sandbox/...`.

## Golden development loop

Prove the following against real deployed infrastructure:

1. complete the supported OAuth authorization flow and obtain MCP authorization;
2. call MCP `tools/list` and verify the expected app/workspace surface is discoverable;
3. `apps.create` creates an app through the real AppsService path;
4. verify the real managed GitHub repository exists using trusted test/provider credentials;
5. `workspace.ensure` creates or wakes a real development workspace and returns a signed `preview_url`;
6. `workspace.read` reads canonical starter source;
7. load the real preview in Playwright;
8. establish a browser/page marker that detects full page reconstruction;
9. `workspace.write` makes a visible source change;
10. verify Vite HMR updates the rendered content without a full page reconstruction;
11. run at least one real `workspace.exec` command and verify the returned execution semantics;
12. `workspace.checkpoint` persists the development revision;
13. verify `vibeeasy/dev` advanced to the resulting checkpoint in real GitHub;
14. physically terminate/recreate the underlying development compute through a trusted cloud-test/provider mechanism that is not part of the public product API;
15. call `workspace.ensure` again through MCP;
16. verify the fresh workspace recovers the checkpoint from GitHub;
17. verify the preview renders the recovered version.

### HMR/process continuity

The public workspace contract intentionally does not expose provider process IDs/PIDs.

Do **not** add internal process identifiers to REST/MCP merely so this E2E can compare them.

Prove the user-visible HMR invariant through the browser (for example persistent page state/marker plus live DOM update without navigation/reconstruction). If a trusted provider-side test API can also prove the underlying dev process remained the same, record that as stronger evidence, but do not make provider identity part of the public protocol.

## Destructive recovery invariant

Once the golden loop is stable, also prove:

```text
checkpoint baseline
→ workspace.write an uncheckpointed visible edit
→ verify edit is visible through the same live preview
→ physically terminate/recreate development compute
→ workspace.ensure
→ verify uncheckpointed edit is gone
→ verify checkpoint baseline is restored
```

The mechanism used to terminate physical compute must not become an unauthenticated/public production endpoint.

Prefer a stable dedicated cloud-test fixture strategy where useful rather than creating/deleting excessive provider resources for every assertion.

## REST parity smoke

The golden mutation loop is MCP-first, but the deployed REST adapter must still receive a small real-cloud parity check because REST and MCP are both supported transports over the same services.

At minimum, after creating/ensuring the fixture through MCP, call one authenticated REST workspace read/status route such as:

```text
GET /v1/apps/:appId/workspace
```

and verify it observes the same logical workspace state without exposing Sandbox/provider identities.

Do not duplicate the entire editing/checkpoint sequence through REST.

## Provider assertions

The suite should distinguish:

```text
product/API failure
provider/setup failure
fixture failure
```

and emit useful diagnostics without exposing secrets.

Do not weaken:

```text
repository scoping
preview authentication
Sandbox credential isolation
OAuth scope enforcement
CIMD protections
```

for E2E convenience.

## `test:cloud` script

Add a dedicated root script that performs configuration preflight and runs only the cloud suite.

Example intent:

```text
node scripts/check-cloud-test-env.mjs && vitest run <cloud suite>
```

Exact implementation is flexible.

Cloud-test process environment/fixture variables are test-runner configuration, not Worker bindings. Keep that distinction explicit so Task 13 can remove legacy Worker `.env` guidance without accidentally removing legitimate cloud-test harness inputs.

## Acceptance criteria

- explicit cloud command fails when credentials/config are absent;
- ordinary PR CI does not run destructive cloud tests;
- OAuth + MCP tool discovery work against the deployed Worker;
- the golden agent development loop runs primarily through MCP;
- a narrow authenticated REST parity smoke succeeds;
- real GitHub durability is verified;
- real Cloudflare Sandbox development compute is exercised;
- HMR is proven without requiring public process IDs;
- checkpoint survives physical compute destruction/recreation;
- uncheckpointed changes do not survive destruction/recreation;
- no public test-only provider-control endpoint is introduced;
- provider/internal identifiers remain absent from normal agent-facing contracts.

## Documentation impact

Update active architecture/local-development docs only when the real test establishes or changes a durable product/setup contract.

Do **not** create `docs/status.md` or another manually maintained implementation-status file.

After the first real passing acceptance, record the exact tested deployment/environment, date, and pass/fail evidence in the task completion report and/or CI run/artifact. Durable invariants belong in active docs; temporal acceptance evidence belongs in CI/task history.

## Verification

Local/CI-safe:

```bash
corepack pnpm check
```

Configured real environment:

```bash
corepack pnpm test:cloud
```

Report exactly which real environment was tested and which provider assertions ran.

## Non-goals

- No production deployment Workflow in this task.
- No fake provider implementations presented as cloud acceptance.
- No claim of success when the suite was skipped.
- No resurrection of `/v1/apps/:id/sandbox/*` routes.
- No public Sandbox IDs/process IDs added for test convenience.
- No second MCP/service implementation inside the test harness.
