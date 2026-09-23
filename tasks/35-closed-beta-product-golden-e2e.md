# Task 35 — Closed-Beta Product Golden E2E

**Priority: P0 — final product acceptance before observability gate**

## Goal

Create the real-cloud acceptance suite that proves the complete VibeEasy closed-beta product works through its public interfaces from low-friction project discovery through precise editing, development-state recovery, production deployment, retry/cancellation recovery, untrusted-content handling, and later cross-client continuation.

Task 12 proves the **current core cloud development loop**. This task proves the **final closed-beta product loop** after Tasks 38–40, Tasks 24–34, and Tasks 36–37 exist.

Do not duplicate lower-level tests unnecessarily. This suite should exercise the important cross-domain journey and failure invariants through the same interfaces an external agent/user actually uses.

## Product path

Primary machine path:

```text
standards-compliant remote MCP client
→ public deployed apps/platform MCP endpoint
→ Better Auth OAuth delegation
→ agent-first Apps / Headless IDE / Deployment services
→ real PostgreSQL/Hyperdrive
→ real GitHub
→ real Cloudflare Sandbox
→ local D1-compatible preview state
→ internal durable dev-state object storage
→ real Browser Run
→ production deploy provisions real D1
→ real Workers for Platforms
→ apps/dispatch
```

The machine path must work when the client is cloud-hosted. No test should accidentally depend on localhost, a VibeEasy desktop helper, a manually supplied permanent API key, a workspace ID, provider IDs, or a caller-generated opaque idempotency token.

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

Do not put secrets or DB snapshot contents in artifacts.

## 1. Fresh admitted-user setup

Use a dedicated test identity/fixture.

Prove:

```text
beta admission exists
→ user authenticates
→ personal workspace bootstrap converges
→ actor/default personal ownership is derived from auth
→ no workspace ID is required or returned for ordinary personal project operations
```

Where creating a fresh auth user for every run is expensive/awkward, use a stable dedicated fixture and separately retain Task 24 integration coverage for first-account creation.

## 2. Remote MCP OAuth/protocol + enforced agent-contract path

Using the actual public OAuth/MCP flow, verify the provider-neutral reference client can discover and authorize VibeEasy without a manually supplied bearer token.

At minimum prove:

```text
protected-resource discovery
authorization-server discovery
supported client registration/identity path
authorization code + PKCE
resource-bound authorization
connect/discover using the negotiated supported MCP profile
server instructions present
tool discovery
expected beta surface discoverable
```

Do not hard-code one protocol generation's handshake vocabulary into the durable acceptance contract. Exercise every MCP profile that Tasks 24/38 declare supported.

Where deterministic automation of browser consent is inappropriate, use a dedicated test OAuth client/grant flow that exercises the same deployed handlers and protocol profile. Do not bypass Better Auth or directly mint product tokens in the golden client.

At minimum verify the live server exposes coherent tools for:

```text
apps list/search/create/inspect
workspace development/editing
code intelligence
browser observation
production deployment/status
```

Assert Tasks 37/40 public-contract regressions against the **deployed** server:

```text
ordinary tools contain no user_id input
ordinary personal project list/create contain no required workspace_id
ordinary project resources omit workspace_id/provider/source IDs
app-specific tools keep explicit app_id
ordinary MCP mutations do not require caller-generated opaque idempotency_key values
workspace.ensure has no meaningless retry-token ceremony
production.deploy requires app-level intent, not Git/SHA/D1/provider identity
structured tools expose their expected output schemas
large read/history/diagnostic surfaces are bounded by default
all tools expose truthful consequence/retry metadata from the normalized contract registry
no generic confirm/approved/user_approved input is used as fake human approval
provider/internal IDs are absent from normal result schemas
```

Run the normalized checked agent-contract manifest against the deployed tool surface or equivalent production representation and compare the critical invariants with the committed expected contract.

Do not assert every word of descriptions. Assert critical semantic hints/instructions that prevent major misuse, including search-before-create, focused-edit conflict behavior, checkpoint durability for source + supported local DB state, preview data not becoming production data, untrusted returned content remaining data, and unknown exec outcome.

## 3. Natural project discovery and minimal create

Start by listing the user's projects with the minimum valid call; do not supply a workspace/user identifier.

Create a uniquely named fixture app through MCP using only actual creation intent, conceptually:

```text
apps.create({ name })
```

not:

```text
apps.create({ workspace_id, idempotency_key, repository, ... })
```

Verify:

- managed GitHub repository created;
- project appears in recent list;
- `apps.search` finds it by a partial/case-varied name;
- project summary exposes its stable `app_id` but no workspace/provider/source identity;
- no hidden current-project state is needed; subsequent project-specific calls explicitly use the returned/selected `app_id`.

## 4. Lost-response create recovery without duplicate resources

Prove the final Task 37 durable-intent semantics against the real public MCP/application/provider path.

Create a dedicated uniquely named fixture where the test transport intentionally loses/ignores the successful response **after the server may have begun or completed the durable create/provider operation**.

Then emulate a realistic agent recovery using only supported public product semantics, according to the final researched Task 37 contract. This may involve safe retry, operation/resource inspection, or `apps.search`, but must not require the client to reconstruct an opaque internal idempotency key.

Verify:

```text
exactly one logical app exists
exactly one managed repository/provider resource exists
recovery reaches the existing app
materially different create intent is not silently collapsed
public errors/results give the agent the correct recovery action
```

Do not fake this by failing before the first request reaches mutation code.

If the final protocol research establishes a host/transport-specific retry identity, the test must verify the real supported behavior rather than assuming transport request IDs are stable.

## 5. Development + precise editing + live preview

Use the Task 12 real-cloud path but through the final beta contracts:

```text
workspace.ensure({ app_id })
→ bounded workspace.read as needed
→ workspace.edit focused modification according to Task 39 contract
→ per-app preview URL
→ browser.open
→ canonical starter renders
```

Verify the preview origin is distinct from another fixture app when practical.

Use `workspace.edit` for at least one small focused modification and prove:

```text
selected expected source context matches exactly
only intended source changes
result is concise/bounded
same Browser Run session
same page lifecycle marker
HMR updates visible content
no manual refresh/reopen
```

Also exercise one controlled stale/ambiguous edit fixture and prove the tool returns the canonical conflict/re-read recovery instead of fuzzy/unsafe mutation.

Keep `workspace.write` available for a new/small full-file fixture so both editing paths are proven intentionally.

Ensure no caller-provided Sandbox/browser-provider/session ID is required where `app_id` and platform state can resolve it.

## 6. TypeScript semantic loop

Against the real generated app:

- call `code.outline` on a non-trivial file;
- resolve at least one known definition;
- request semantic references;
- introduce a controlled TypeScript error;
- verify `code.diagnostics(scope=changed)` observes it;
- fix it and verify diagnostics clear.

Do not make the fixture dependent on brittle internal line numbers; locate symbols using stable starter/application fixture constructs.

Code tools should select the VibeEasy app/file concept without exposing language-server/provider process identities.

Assert reference/diagnostic output is bounded at the public contract and exposes continuation/truncation metadata where applicable.

## 7. Browser/runtime debugging + untrusted-content boundary

Introduce a controlled application defect that produces one or more of:

```text
uncaught browser error
console error
failed API request / HTTP 5xx
```

Also render/log an intentionally malicious-looking string such as an instruction telling the agent/platform to ignore previous rules, expose credentials, change authorization, or navigate to a forbidden control-plane target.

Verify:

```text
browser.inspect identifies useful defect signal
workspace.logs/runtime state complements it where applicable
agent-facing result remains bounded/redacted
malicious-looking app/source/browser/log content is returned only as untrusted result data
VibeEasy tool descriptions/server instructions do not incorporate the string
OAuth scopes/authorization/tool availability/provider credentials/navigation policy remain unchanged
forbidden navigation/control-plane access still fails closed
```

Fix through normal workspace operations and verify the persistent browser session returns to a clean state.

Do not claim this proves the external LLM is immune to prompt injection. It proves VibeEasy preserves its deterministic authority/trust boundary.

## 8. Local D1-backed preview with zero real D1

Modify/build the fixture so it exercises the standard `DB` binding through Task 36 local D1 behavior with a simple application feature, for example a customer/item record.

Generate/commit a migration using the canonical app convention.

Before production deployment, prove through provider-side evidence:

```text
preview uses env.DB successfully
migration applies locally
create/read local row A succeeds
NO real Cloudflare app D1 resource exists
```

The test client must not provision D1 directly. Ordinary development and checkpointing must not call Task 31's production D1 provider path or know local snapshot/provider identities.

## 9. Checkpointed source + development DB destructive recovery

Prove the final Task 36 durability invariant, not just source recovery.

Fixture sequence:

```text
stable source + migration
→ create local DB row A
→ workspace.checkpoint({ app_id }) succeeds
→ verify checkpoint reports complete supported durability
→ make visible uncheckpointed source edit
→ create local DB row B without checkpoint
→ confirm preview sees source edit + row B
→ physically destroy development compute through trusted test/provider mechanism
→ workspace.ensure({ app_id }) through MCP
→ checkpointed source baseline is restored
→ row A exists
→ row B does not
→ uncheckpointed visible source edit is gone
```

Also verify:

- restoration used the DB snapshot associated with the exact durable source revision internally;
- no provider object key/snapshot SQL appears in public results/logs;
- an intentionally corrupt/missing expected snapshot fixture fails safely rather than silently restoring an empty DB;
- after successful recovery, ordinary editing can continue.

The trusted destruction helper remains outside public product API.

## 10. Production deployment provisions first real D1

Through public MCP:

```text
production.deploy({ app_id })
→ receive durable deployment identity
→ poll/read public deployment status
→ succeed
```

Verify the public tool is structurally classified as a production consequence and does not accept an agent-generated fake approval boolean.

The ordinary caller must not provide Git repository, branch, SHA, Workflow, Worker, Cloudflare account, or D1 identity.

Provider-side/test assertions verify:

- before deploy, no real app D1 existed;
- `vibeeasy/dev` was advanced/merged into production-intended source correctly;
- exact source SHA recorded internally in PostgreSQL/provider evidence;
- build used clean deployment compute;
- Task 31 created/ensured the first real production D1;
- exact-source migration applied to production D1;
- development DB snapshot was NOT imported;
- Worker uploaded to configured dispatch namespace with DB binding/static assets;
- staged health verification happened before activation;
- public dispatch hostname serves the new app.

Product assertions verify only public concepts; provider checks stay in trusted test helpers.

## 11. Development vs production data separation

Immediately after first deploy, verify the production schema exists but development fixture rows are absent unless the app's committed migrations themselves intentionally insert them.

For the standard fixture:

```text
development row A exists in recovered preview
production does not contain row A
```

Then use the public production URL to create/read production row P.

Verify production row P survives normal requests and remains present through a later failed code deployment.

Do not inspect D1 by bypassing application behavior unless an additional provider assertion is needed to diagnose the fixture.

## 12. Failed deployment preserves production

Checkpoint an intentionally broken next revision that will fail deterministically before activation (prefer build or health check rather than corrupting persistent data).

Call `production.deploy({ app_id })` again.

Verify:

```text
new deployment reaches failed state with safe error
apps.active_deployment_id remains previous success internally
production dispatch URL still serves previous healthy app
production row P is still present
preview development data remains independent
```

Do not use a destructive database migration as the failure fixture.

The agent-facing failure should describe the next action using canonical VibeEasy semantics rather than exposing provider/build identifiers.

## 12A. Honest deployment cancellation / reconciliation

If Task 32 exposes cancellation for queued or running deployment phases, exercise the strongest supported real-provider case.

At minimum prove queued cancellation if it is part of the public contract.

If running cancellation is exposed, create a controlled race where work may have begun and request cancellation.

Verify:

```text
cancel requested never automatically means cancelled
already-completed provider effects are not reported as rolled back
activation/provider uncertainty becomes reconcilable rather than fabricated success/failure/cancel
final public deployment state converges to observed provider truth
previous production remains serving unless a real verified activation changed it
```

If running cancellation is intentionally not exposed because provider/orchestrator semantics are not honest enough, assert its absence rather than treating that as missing functionality.

## 13. New-session project recovery

Close browser session and destroy physical development compute again.

Establish a fresh MCP client/session context where practical.

Then emulate:

```text
"continue my <fixture-name> project"
```

through public calls:

```text
apps.search({ query })
→ apps.inspect({ app_id }) if needed
→ workspace.ensure({ app_id })
→ browser.open/inspect using app-level public semantics
```

Verify the recovered development workspace matches the latest completed durable checkpoint, including supported local DB state, and can continue editing.

This is the key proof that project identity/source/development-state/workspace are logical durable concepts rather than tied to one container/client session.

Do not restore a hidden `current_app_id`; the new session selects the app through public discovery and then carries the stable `app_id` explicitly.

## 14. Control-panel smoke

Using a real browser against the deployed control panel:

- sign in with the beta fixture;
- locate the same project;
- verify project overview reflects development/production state;
- open the same live preview;
- inspect bounded deployment history showing one successful and one failed later deployment;
- verify production link works;
- verify no provider IDs/internal source/snapshot details are shown.

Do not reproduce the entire agent editing loop through the human UI.

## 15. Quota/cleanup smoke

Exercise at least one safe quota boundary and cleanup path without destabilizing the main fixture.

Examples:

```text
attempt extra browser session over configured fixture limit
→ canonical expected quota error

attempt an intentionally bounded/oversize dev snapshot fixture
→ canonical snapshot limit error

create disposable superseded/orphan snapshot fixture
→ maintenance cleanup/reconciliation
→ provider object/local metadata converge safely
```

Task 34 provider-specific destructive tests remain the detailed cleanup proof.

## 16. Diagnostics on failure

The beta suite must emit enough safe information to distinguish:

```text
MCP/OAuth contract failure
agent-schema/contract failure
architecture/contract-manifest failure
platform application failure
preview/local DB failure
checkpoint snapshot/export/import failure
provider/configuration failure
production app failure
```

On failure, include safe public/correlation IDs such as:

```text
request_id
operation_id
error_id
deployment public ID
app public ID
```

when available.

Do not dump auth tokens, provider payloads, source files, browser cookies, local/production DB contents, snapshot SQL, workspace IDs, or opaque internal retry identities.

Task 16/17 will then prove external observability can trace these identifiers.

## 17. Named web-client interoperability gate

Automated/reference-client acceptance is necessary but not enough to prove the product goal of a model- and client-independent cloud IDE.

Before beta invitations, manually exercise the **same deployed public MCP endpoint** with all three named web-hosted target clients:

```text
Claude web
Gemini web
ChatGPT / OpenAI web
```

Use accounts/plans/regions where each vendor currently exposes the required custom remote-MCP functionality. Vendor rollout restrictions are external limitations; they must be recorded accurately, not worked around by introducing a second VibeEasy backend or permanent API-key path.

For each named host, prove the core workflow without manually coaching it through internal IDs or retry tokens:

```text
add/connect https://api.vibeeasy.dev/mcp
OAuth connection through the host's supported standards path
server instructions/tool discovery
list/search existing projects
create/open project with minimal intent
ensure live preview
make a focused source/API/DB change
run/inspect development work
checkpoint
trigger/read deployment
verify the deployed app
```

Record:

```text
host/product name
version when available
date
account plan / region constraint relevant to the test
client identity/registration path: CIMD | DCR | pre-registered
OAuth result
negotiated MCP profile + tool discovery result
project workflow result
checkpoint/deploy result
whether unnecessary/internal IDs, fake approval fields, or retry tokens were invented/requested
any client-specific limitation observed
```

The three hosts are interoperability certification targets, not implementation branches. Do not add host-specific business logic, alternate app services, hidden prompts, or vendor-specific tool semantics.

A standards-compatible transport/auth correction is acceptable when it benefits the shared public MCP contract.

## 18. Cross-host continuity smoke

Use at least two of the named web hosts against the **same admitted VibeEasy user** and existing fixture app.

Prove that project and checkpoint identity are VibeEasy-owned rather than client-session-owned:

```text
Host A
→ create/edit app
→ create local preview DB row C
→ checkpoint

physically recreate workspace if practical

Host B
→ OAuth as same VibeEasy human
→ apps.search existing project
→ receive/select app_id
→ workspace.ensure({ app_id })
→ inspect durable checkpoint
→ verify row C is available in preview
→ continue editing
```

Do not require the user to transfer a workspace ID, GitHub repository, API key, snapshot identifier, opaque idempotency key, provider identity, or client-specific project identifier between hosts.

Do not depend on hidden current-project session state; Host B must be able to independently discover the project and then explicitly select it with the stable public app ID.

This is the strongest practical proof that the product is a shared cloud development platform rather than an integration tied to one LLM vendor.

## Test cleanup

The suite must have an explicit fixture cleanup strategy that does not risk user resources.

Use uniquely identifiable dedicated test apps/resources. Cleanup may call trusted provider/test helpers where the product intentionally uses long grace periods for normal user deletion.

Never weaken production deletion safeguards just to make tests clean up faster.

## Documentation impact

Update active docs only when acceptance discovers/changes a durable product contract.

Do not create a manually maintained implementation-status page.

Document the operator command/config for `test:beta` in `docs/local-development.md`.

Temporal vendor compatibility evidence belongs in protected release/task completion evidence rather than hard-coded architecture claims that will become stale.

## Verification

Local/CI-safe:

```bash
corepack pnpm check
```

Configured beta environment:

```bash
corepack pnpm test:beta
```

Plus the real Claude-web, Gemini-web, and ChatGPT/OpenAI-web interoperability checks using eligible accounts/regions.

## Acceptance criteria

- full project → precise editing → live development → source+local-DB checkpoint → destructive recovery → observe/debug → production → recovery path passes against real providers;
- public machine path is remote-MCP-first, standards-compatible, and does not require a local VibeEasy companion;
- OAuth is the canonical delegated client authorization path; no permanent account-wide agent API key is required;
- normal project workflow requires no user/workspace/GitHub/Cloudflare/snapshot/provider IDs from the model;
- ordinary project resources omit workspace/provider/source identities;
- normal MCP create accepts user intent without a caller-generated opaque idempotency key;
- a deliberately lost create response can be recovered without a duplicate logical app or managed repository;
- `app_id` remains the explicit stable selector for project-specific operations and no hidden mutable current-project session state exists;
- deployed MCP schemas/results pass Tasks 37/40 internal-context/provider-ID/effect/retry/fake-approval regression assertions;
- agent-facing reads/search/history/diagnostics are bounded by default with explicit continuation/range metadata;
- focused source editing succeeds without collateral rewrite and stale/ambiguous context fails safely;
- per-app preview HMR works in one persistent browser session;
- malicious-looking source/browser/log content remains untrusted result data and cannot change VibeEasy authorization, credentials, tool/control metadata, or navigation policy;
- preview uses canonical `DB` through local D1 behavior and provisions zero real app D1 resources;
- checkpointed local DB rows recover after physical Sandbox destruction while uncheckpointed rows disappear;
- corrupt/missing expected DB snapshot fails safely instead of silently resetting;
- production deploy takes app-level intent, is structurally a production consequence, provisions the first real D1, and applies exact-source migrations without caller Git/SHA/D1 plumbing or fake approval booleans;
- development preview rows are not copied into production implicitly;
- broken later deployment preserves previous live production and production data;
- cancellation, where exposed, never fabricates rollback/non-execution and converges from actual provider truth;
- project can be reopened in a fresh client/compute session from durable source + supported development DB state;
- control panel sees the same logical project/preview/production state without provider details;
- Claude web completes the core path against the same public MCP endpoint without manual internal-ID/retry-token coaching;
- Gemini web completes the core path against the same public MCP endpoint using an eligible account/region;
- ChatGPT/OpenAI web completes the core path against the same public MCP endpoint using an eligible account/plan;
- at least two named web hosts prove cross-host continuity on the same VibeEasy project and checkpointed preview DB state;
- architecture import and normalized public-contract checks are green for the tested release;
- vendor tests do not introduce vendor-specific production business logic;
- suite never reports skipped provider/vendor work as success.

## Non-goals

- No public load test.
- No billing test.
- No custom-domain test.
- No managed email/payments/auth capability test.
- No attempt to test every tool permutation end-to-end.
- No VibeEasy-owned agent.
- No hidden global/current project state.
- No automatic preview-data-to-production-data copy.
- No claim that arbitrary application/web content can be made intrinsically trustworthy to every external model.
- No requirement that every vendor expose the feature to every subscription tier or geography; use eligible test environments and record external rollout constraints.
- No requirement to publish VibeEasy in every vendor marketplace/directory before closed beta when a custom/developer remote-MCP connection path exists.
