# Task 35 — Closed-Beta Product Golden E2E

**Priority: P0 — final product acceptance before observability gate**

## Goal

Create the real-cloud acceptance suite that proves the complete VibeEasy closed-beta product works through its public interfaces from project discovery through production deployment and later recovery.

Task 12 proves the **core cloud development loop**. This task proves the **closed-beta product loop** after Tasks 24–34 exist.

Do not duplicate lower-level tests unnecessarily. This suite should exercise the important cross-domain journey and failure invariants through the same interfaces an external agent/user actually uses.

## Product path

Primary machine path:

```text
standards-compliant MCP client
→ deployed apps/platform MCP endpoint
→ Better Auth OAuth
→ Apps / Headless IDE / Deployment services
→ real PostgreSQL/Hyperdrive
→ real GitHub
→ real Cloudflare Sandbox
→ real Browser Run
→ real D1
→ real Workers for Platforms
→ apps/dispatch
```

Human/UI smoke:

```text
real browser
→ control panel
→ Better Auth session
→ same REST/application services
```

Do not import application services into the golden client and call them directly.

## Environment and gating

Use a dedicated beta/staging fixture environment with explicit configuration.

The root command should be unambiguous, for example:

```bash
corepack pnpm test:beta
```

It must fail fast with a clear message when required configuration is missing.

Do not report a skipped suite as passing.

Ordinary PR CI must not run destructive beta-cloud acceptance automatically.

Record:

```text
tested environment
platform release SHA
date
provider fixture identities only in protected CI artifacts/logs as appropriate
pass/fail per major stage
```

Do not put secrets in artifacts.

## 1. Fresh admitted-user setup

Use a dedicated test identity/fixture.

Prove:

```text
beta admission exists
→ user authenticates
→ personal workspace bootstrap converges
→ no workspace ID is required by the MCP client for ordinary project operations
```

Where creating a fresh auth user for every run is expensive/awkward, use a stable dedicated fixture and separately retain Task 24 integration coverage for first-account creation.

## 2. MCP interoperability path

Using the actual public OAuth/MCP flow:

```text
initialize
→ verify server instructions present
→ tools/list
→ verify expected beta surface discoverable
```

At minimum verify the live server exposes coherent tools for:

```text
apps list/search/create/inspect
workspace development
code intelligence
browser observation
production deployment/status
```

Do not assert every word of descriptions. Assert critical semantic hints/instructions that prevent major misuse, such as search-before-create, checkpoint durability, and unknown exec outcome.

## 3. Natural project discovery

Start by listing the user's projects without supplying `workspace_id`.

Create a uniquely named fixture app through MCP.

Verify:

- managed GitHub repository created;
- project appears in recent list;
- `apps.search` finds it by a partial/case-varied name;
- no provider identity leaks through normal results.

## 4. Development + live preview

Use the Task 12 real-cloud path but through the final beta contracts:

```text
workspace.ensure
→ per-app preview URL
→ browser.open
→ canonical starter renders
```

Verify the preview origin is distinct from another fixture app when practical.

Write a visible frontend change and prove:

```text
same Browser Run session
same page lifecycle marker
HMR updates visible content
no manual refresh/reopen
```

## 5. TypeScript semantic loop

Against the real generated app:

- call `code.outline` on a non-trivial file;
- resolve at least one known definition;
- request semantic references;
- introduce a controlled TypeScript error;
- verify `code.diagnostics(scope=changed)` observes it;
- fix it and verify diagnostics clear.

Do not make the fixture dependent on brittle internal line numbers; locate symbols using stable starter/application fixture constructs.

## 6. Browser/runtime debugging loop

Introduce a controlled application defect that produces one or more of:

```text
uncaught browser error
console error
failed API request / HTTP 5xx
```

Verify:

```text
browser.inspect identifies useful signal
workspace.logs/runtime state complements it where applicable
agent-facing result remains bounded/redacted
```

Fix through normal workspace operations and verify the persistent browser session returns to a clean state.

## 7. D1-backed app behavior

Modify/build the fixture so it exercises the standard D1 path with a simple application feature, for example a small customer/item record.

Generate/commit a migration using the canonical app convention.

Checkpoint the stable state.

Do not directly provision D1 from the test client; production deployment must own it.

## 8. Checkpoint/destructive development recovery

Preserve Task 12's source invariant:

```text
checkpoint stable baseline
→ make a visible uncheckpointed edit
→ confirm browser sees edit
→ physically destroy development compute through trusted test/provider mechanism
→ workspace.ensure through MCP
→ uncheckpointed edit is gone
→ checkpoint baseline restored
```

The trusted destruction helper remains outside public product API.

## 9. Production deployment

Through public MCP:

```text
production.deploy(app)
→ receive durable deployment identity
→ poll/read public deployment status
→ succeed
```

Provider-side/test assertions verify:

- `vibeeasy/dev` was advanced/merged into production-intended source correctly;
- exact source SHA recorded in PostgreSQL/provider evidence;
- build used clean deployment compute;
- D1 exists and migration applied;
- Worker uploaded to configured dispatch namespace with DB binding/static assets;
- staged health verification happened before activation;
- public dispatch hostname serves the new app.

Product assertions verify only public concepts; provider checks stay in trusted test helpers.

## 10. Production data persistence

Use the public production URL to create/read a record through the app's API/UI.

Verify that data survives normal requests and remains present through a later failed code deployment.

Do not inspect D1 by bypassing application behavior unless an additional provider assertion is needed to diagnose the fixture.

## 11. Failed deployment preserves production

Checkpoint an intentionally broken next revision that will fail deterministically before activation (prefer build or health check rather than corrupting persistent data).

Call `production.deploy` again.

Verify:

```text
new deployment reaches failed state with safe error
apps.active_deployment_id remains previous success
production dispatch URL still serves previous healthy app
previously created D1 data is still present
```

Do not use a destructive database migration as the failure fixture.

## 12. New-session project recovery

Close browser session and destroy physical development compute.

Establish a fresh MCP client/session context where practical.

Then emulate:

```text
"continue my <fixture-name> project"
```

through public calls:

```text
apps.search
→ apps.inspect if needed
→ workspace.ensure
→ browser.open/inspect
```

Verify the recovered development workspace matches the latest durable checkpoint and can continue editing.

This is the key proof that project identity/source/workspace are logical durable concepts rather than tied to one container/client session.

## 13. Control-panel smoke

Using a real browser against the deployed control panel:

- sign in with the beta fixture;
- locate the same project;
- verify project overview reflects development/production state;
- open the same live preview;
- inspect deployment history showing one successful and one failed later deployment;
- verify production link works;
- verify no provider IDs/internal source details are shown.

Do not reproduce the entire agent editing loop through the human UI.

## 14. Quota/cleanup smoke

Exercise at least one safe quota boundary and one cleanup path without destabilizing the main fixture.

Examples:

```text
attempt extra browser session over configured fixture limit
→ canonical expected quota error

create disposable browser/build fixture
→ maintenance cleanup
→ provider resource gone/local state converged
```

Task 34 provider-specific destructive tests remain the detailed cleanup proof.

## 15. Diagnostics on failure

The beta suite must emit enough safe information to distinguish:

```text
MCP/OAuth contract failure
platform application failure
provider/configuration failure
fixture assumption failure
production app failure
```

On failure, include safe IDs such as:

```text
request_id
operation_id
error_id
deployment public ID
app public ID
```

when available.

Do not dump auth tokens, provider payloads, source files, browser cookies, or customer DB content.

Task 16/17 will then prove external observability can trace these identifiers.

## 16. Manual real-client interoperability gate

Automated protocol acceptance is not enough to prove the product goal of "any LLM/client."

Before beta invitations, manually exercise the deployed MCP endpoint with at least **two unrelated real MCP hosts/LLM clients**.

For each, verify:

```text
OAuth connection
server instructions/tool discovery
list/search existing projects
create/open project
ensure live preview
make a source change
checkpoint
trigger/read deployment
```

Record client/version/date and any client-specific limitation in the task completion evidence or protected release checklist.

Do not add client-specific server behavior unless it is compatible with the general MCP contract.

## Test cleanup

The suite must have an explicit fixture cleanup strategy that does not risk user resources.

Use uniquely identifiable dedicated test apps/resources. Cleanup may call trusted provider/test helpers where the product intentionally uses long grace periods for normal user deletion.

Never weaken production deletion safeguards just to make tests clean up faster.

## Documentation impact

Update active docs only when acceptance discovers/changes a durable product contract.

Do not create a manually maintained implementation-status page.

Document the operator command/config for `test:beta` in `docs/local-development.md`.

Temporal pass evidence belongs in CI/task completion artifacts.

## Verification

Local/CI-safe:

```bash
corepack pnpm check
```

Configured beta environment:

```bash
corepack pnpm test:beta
```

Plus the two-real-client manual interoperability checks.

## Acceptance criteria

- full project → live development → observe/debug → checkpoint → production → recovery path passes against real providers;
- public machine path is MCP-first and standards-compliant;
- normal project workflow never requires workspace/GitHub/Cloudflare IDs;
- per-app preview HMR works in one persistent browser session;
- code intelligence works against the real workspace;
- browser observation detects/fixes an intentional defect;
- production deploy includes real D1 migration/binding and real dispatch routing;
- broken later deployment preserves previous live production and data;
- project can be reopened in a fresh client/compute session from durable source;
- control panel sees the same logical project/preview/production state;
- at least two unrelated real MCP hosts/LLM clients complete the core path manually;
- suite never reports skipped provider work as success.

## Non-goals

- No public load test.
- No billing test.
- No custom-domain test.
- No managed email/payments/auth capability test.
- No attempt to test every tool permutation end-to-end.
- No VibeEasy-owned agent.
