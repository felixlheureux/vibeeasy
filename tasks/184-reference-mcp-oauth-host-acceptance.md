# Task 184 — Reference MCP OAuth Host Acceptance

**Task contract:** 2
**Kind:** acceptance
**Status:** suspended
**Priority:** P1
**Depends on:** [178](178-mcp-tool-usability-and-discovery.md)
**Open questions:** Tagged supported Inspector release containing the required OAuth-store fix must be verified before resumption; preserve the dated evidence below.

## Goal

Prove that a current standards-oriented MCP reference client can discover VibeEasy's protected resource and authorization server, complete a fresh OAuth flow, persist/reuse authorization in an isolated store, and invoke a real authenticated VibeEasy MCP tool without manually copying a bearer token.

---

### Why this task changed

Task 183 already proves the separate model-usability question:

```text
small local LLM
→ discovered VibeEasy tool schemas/descriptions
→ structured function calls
→ official MCP client
→ real Auth-issued token
→ real VibeEasy MCP/state
```

The original Task 184 proposed LM Studio as a second MCP host. That is no longer a good development dependency:

```text
- LM Studio is a large desktop/runtime install for a narrow acceptance need;
- Task 183 does not require LM Studio's native MCP host behavior to prove model usability;
- MCP Inspector is maintained by the MCP project specifically for inspecting/testing MCP servers;
- the current Inspector CLI has first-class remote OAuth, isolated storage, stored-auth reuse, refresh and tools/list/tools/call support.
```

Therefore:

```text
Task 183 = model/tool usability evidence.
Task 184 = reference OAuth MCP host evidence.
Task 185 = remove LM Studio from Task-183's long-term local inference runtime.
```

Do not try to combine those concerns again.

#### Superseded implementation cleanup — completed 2026-10-02

Removed the changes owned exclusively by commit `48af248a6caf51d2c840286af43077040c9c6aaa`:
the old host runner/helpers/tests and their configuration, fixture, lifecycle and
documentation additions. Task-183 inference behavior, Task-178 metadata and
Task-185 planning are preserved. The duplicate task file was already absent.
There is now one active Task-184 architecture. Active obsolete command/deeplink
references are absent from scripts/tests/docs/configuration.

---

## Scope

Held task: preserve the recorded human/upstream gate. This format migration does not resume work, authorize publication or turn historical/unrun evidence into a pass.

### Scope

#### Expected to add

Choose the smallest current-repo ownership, for example:

```text
scripts/mcp-oauth-host-acceptance.ts
```

with an explicit root command:

```bash
corepack pnpm test:mcp:oauth-host
```

A shell wrapper is acceptable only if the repository's TypeScript tooling would add no value; prefer existing Node/tsx conventions for portable process lifecycle/error parsing.

#### Expected to change

```text
package.json
docs/testing.md
docs/local-development.md
tasks/README.md
```

#### May change if required

```text
small test-local JSON schemas/parsers for Inspector CLI output
small typed helper for canonical development MCP URL
```

#### Do not change

```text
Auth/OAuth product implementation
MCP tool schemas/handlers
Task-183 local LLM harness
database schema/migrations
production configuration
control-panel UI
Inspector private/global configuration
normal pnpm check behavior
```

If acceptance exposes a real VibeEasy OAuth/MCP compatibility bug, stop, capture safe evidence, and create a separate implementation task. Do not patch Auth inside the acceptance runner.

---

### Stop condition

Stop when the official MCP Inspector proves fresh OAuth-backed VibeEasy MCP interoperability and a real authenticated `projects.list` call from isolated host-managed authorization state.

Do not continue into:

```text
local LLM inference
LM Studio compatibility
Gemini/Claude/ChatGPT acceptance
Auth implementation refactors
production deployment
GUI automation
general MCP client benchmarking
```

---

## Starting map and required context

The runner is already implemented. Inspect the dated implementation and upstream-release evidence below; execute only the remaining acceptance after its tagged-release prerequisite is verified. Do not rebuild completed runner work or convert an upstream merge into evidence of a supported release.

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Runner implemented; upstream Inspector #2517 is fixed by merged PR #2572, but full hosted acceptance remains suspended until the first tagged supported Inspector release containing that fix.
**Priority context:** P1 acceptance task — after Task 178. This task replaces the former LM Studio-specific host acceptance.

### Required context

Read current:

```text
tasks/TEMPLATE.md
docs/testing.md
docs/local-development.md
docs/external-dependency-research.md
docs/agent-interface.md

tasks/172-gemini-mcp-browser-oauth-recovery.md
tasks/178-mcp-tool-usability-and-discovery.md
tasks/183-headless-local-llm-mcp-agent-acceptance.md

apps/auth/src/**
apps/platform/src/mcp/**
tests/cloud/oauth.ts
tests/cloud/mcp.ts
packages/contracts/src/auth.ts
packages/contracts/src/projects.ts
packages/config/src/environments.ts
```

Use the final Task-178 MCP tool descriptions and the canonical development environment coordinates.

Do not use Task-183's injected-token fixture to satisfy this task; this task must exercise an actual host-managed OAuth flow.

---

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome: prove VibeEasy's deployed development MCP endpoint interoperates with the **official MCP Inspector CLI as a real OAuth-capable remote MCP host**, from a fresh isolated authorization state through an authenticated tool call.

```text
- one reference MCP host: @modelcontextprotocol/inspector CLI;
- deployed development VibeEasy Auth + MCP;
- one browser sign-in/consent step when required by OAuth;
- isolated temporary Inspector OAuth storage;
- post-auth tools/list + tools/call verification;
- no local LLM dependency;
- no product auth redesign inside this acceptance task.
```

This is an explicit host/protocol acceptance task, not deterministic CI and not a second LLM evaluation task.

---

### External research gate

Before coding, re-check the current official MCP Inspector CLI documentation and exact package version.

Authoritative sources at task rewrite:

```text
MCP specification Inspector CLI:
https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/docs/docs/2026-07-28/tools/inspector/cli.mdx

Inspector CLI README:
https://github.com/modelcontextprotocol/inspector/blob/main/clients/cli/README.md

Inspector OAuth smoke guidance:
https://github.com/modelcontextprotocol/inspector/blob/main/docs/cli-smoke-testing.md
```

Current documented capabilities relevant to this task include:

```text
--server-url
--transport http
--method tools/list
--method tools/call
--tool-name
--tool-args-json
--format json
--relogin
--stored-auth-only
--use-stored-auth
--wait-for-auth
--list-stored-auth
--callback-url

MCP_STORAGE_DIR
MCP_INSPECTOR_OAUTH_STATE_PATH
```

The Inspector CLI shares an OAuth store across its clients, supports browser/loopback OAuth for protected remote servers, can reuse/refresh stored authorization, and supports an explicitly non-interactive `--stored-auth-only` mode.

Record before implementation:

```text
Inspector package/version:
protocol version negotiated:
default/current callback behavior:
OAuth storage precedence:
interactive OAuth behavior:
DCR/CIMD/static-client path actually observed:
tool-call JSON output shape:
task assumptions still valid:
```

Pin the exact Inspector package version used by the acceptance command or runner. Do not use an unbounded `@latest` in the durable command.

---

### Locked decisions / invariants

#### Use MCP Inspector, not LM Studio

Task 184 must not install, start or depend on:

```text
LM Studio
llmster
lms
local model weights
llama.cpp
```

Those are unrelated to OAuth host acceptance.

#### No manually injected VibeEasy bearer token

Do not satisfy this task with:

```text
--header 'Authorization: Bearer ...'
custom Authorization request headers
copied access tokens
manually edited Inspector OAuth state
```

Success must come from Inspector-managed OAuth.

#### Isolated credential storage is mandatory

Every acceptance run must use a fresh temporary storage root.

Set **both** variables because Inspector documents the OAuth-state-specific variable as higher precedence:

```bash
export MCP_STORAGE_DIR="<owned-temp-dir>"
export MCP_INSPECTOR_OAUTH_STATE_PATH="$MCP_STORAGE_DIR/oauth.json"
```

Before OAuth, run `--list-stored-auth` and prove:

```text
oauthStatePath resolves inside the owned temp directory
storedServerUrls is empty
```

Never read, rotate, revoke or delete the developer's normal `~/.mcp-inspector` state.

Clean the temporary directory after the run.

#### Development only

Target canonical deployed **development** MCP/Auth endpoints.

Never use production.

Resolve the MCP URL from the current typed environment/configuration seam where practical; do not duplicate a stale hostname in several files.

No deployment occurs automatically in this task.

#### Fresh authorization evidence

The first authenticated connection must start from the proven-empty isolated store.

Before interactive OAuth, deliberately run:

```text
tools/list + --stored-auth-only
```

against the protected VibeEasy endpoint.

Expected proof:

```text
- it does not silently succeed as an unauthenticated server;
- Inspector exits with its documented auth-required/no-stored-token class;
- no browser opens in this preflight.
```

This negative preflight proves the later green result actually used authorization.

#### Browser boundary

Use Inspector's supported interactive OAuth flow.

One human action is allowed:

```text
complete VibeEasy sign-in + consent in the browser
```

Do not replace this with:

```text
AppleScript coordinates
browser-extension automation
private Inspector token-store edits
OAuth code scraping
manual bearer-token copy
```

If the current CLI can cleanly expose a supported authorization handoff that the runner can wait on, use it; otherwise inherit a real terminal and let Inspector own browser launch/loopback callback.

---

## Behavior and acceptance

- [ ] AC1: Task 184 contains no LM Studio/local-model dependency; exact tested MCP Inspector version is pinned for the acceptance command;
- [ ] AC2: every run uses an isolated temporary Inspector OAuth store; `--list-stored-auth` proves the isolated store is empty before login;
- [ ] AC3: empty-store `--stored-auth-only tools/list` fails with the documented auth-required/no-token class; Inspector performs fresh VibeEasy OAuth through the browser/loopback flow without manually injected bearer tokens;
- [ ] AC4: Auth sign-in and consent use the real development Auth pages; actual DCR/CIMD/static-client behavior is recorded accurately;
- [ ] AC5: post-login stored auth is observed through Inspector's supported listing command without reading raw tokens; non-interactive stored-auth `tools/list` succeeds;
- [ ] AC6: non-interactive stored-auth `projects.list` succeeds; tool output is validated as structured MCP data rather than prose;
- [ ] AC7: no VibeEasy access/refresh token, cookie, code, password or signed URL is logged or persisted as a repo artifact; only runner-owned temp state/processes are cleaned;
- [ ] AC8: a real VibeEasy compatibility defect becomes a separate implementation task rather than an acceptance-script workaround; docs and deterministic repository checks remain green.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery cases

```text
Inspector package unavailable
→ fail with pinned package/version guidance; no fallback client.

development MCP unavailable
→ fail preflight as environment unavailable.

empty-store stored-auth-only unexpectedly succeeds
→ fail: auth protection may be bypassed/misconfigured.

Inspector cannot discover authorization metadata
→ capture safe HTTP/error category and fail host acceptance.

DCR/CIMD incompatibility
→ record actual mechanism/error and create separate VibeEasy compatibility task if needed.

browser sign-in denied/not admitted
→ clean failure; do not bypass admission.

browser callback fails
→ record callback/error category; no token scraping.

interactive OAuth succeeds but stored-auth-only fails
→ fail persistence/reuse acceptance.

tools/list succeeds but projects.list fails
→ record real MCP/tool error; do not switch to injected bearer token.

runner interrupted
→ terminate owned child, delete owned temp store, leave user Inspector state untouched.
```

Use bounded process timeouts. The interactive OAuth timeout may be materially longer than ordinary RPC calls but must still be finite and documented.

---

---

## Implementation plan

### Milestone 1 — pinned Inspector runner + isolated auth preflight

#### 1. Resolve/pin Inspector

Use a pinned current package invocation, conceptually:

```bash
pnpm dlx @modelcontextprotocol/inspector@<tested-version> --cli ...
```

or an equivalent exact-version invocation.

Do not add the package to production dependencies.

Do not silently install/update unrelated packages.

#### 2. Create owned temporary auth state

Create a secure temporary directory owned by the runner.

Set:

```text
MCP_STORAGE_DIR
MCP_INSPECTOR_OAUTH_STATE_PATH
```

to that directory for **every** Inspector child process.

Run:

```text
--server-url <development MCP>
--list-stored-auth
```

Parse the safe JSON and assert:

```text
resolved OAuth path == owned temp oauth.json
stored server set == empty
```

#### 3. Prove auth is required before login

Run a non-interactive command equivalent to:

```bash
... --cli   --transport http   --server-url "$MCP_URL"   --stored-auth-only   --method tools/list   --format json
```

Assert the documented auth-required/no-stored-token exit category.

Do not treat a green unauthenticated result as success.

**Gate:** the acceptance begins from a demonstrably empty isolated authorization state and VibeEasy challenges it.

---

### Milestone 2 — real browser OAuth + authenticated MCP operations

#### 1. Interactive authorization

Run Inspector in its supported interactive OAuth mode against the same server URL and same isolated store.

The runner should print only:

```text
Opening VibeEasy authorization in your browser.
Complete sign-in and consent, then return here.
```

Inspector owns:

```text
protected-resource discovery
authorization-server discovery
client registration/metadata behavior
PKCE/state
loopback callback
code exchange
token persistence
```

The VibeEasy account credential stays in the browser. The runner must never request or log the password.

Use a dedicated admitted development acceptance account.

#### 2. Verify stored authorization exists without printing it

After the interactive command succeeds:

```text
--list-stored-auth
```

must show the exact development server URL as stored.

Do not read the OAuth JSON file directly to inspect tokens.

#### 3. Non-interactive reuse

Now run:

```text
--stored-auth-only
--method tools/list
--format json
```

and prove it succeeds without browser interaction.

Validate:

```text
- tool list is non-empty;
- expected VibeEasy Project tools exist;
- current protocol/session completes;
- output parses through a small bounded schema.
```

#### 4. Real tool call

Run a stored-auth-only call equivalent to:

```text
tools/call
tool = projects.list
args = {}
format = json
```

Validate the structured tool result against the current public result schema when the Inspector envelope exposes it cleanly.

At minimum prove:

```text
- tool invocation succeeded;
- result is a VibeEasy projects.list result, not model prose;
- no manually supplied Authorization header was used.
```

If a dedicated acceptance Project exists for the account, assert its public Project identity/name appears. Do not require destructive fixture creation solely for this read acceptance.

**Gate:** fresh OAuth followed by non-interactive stored-auth `tools/list` and `projects.list` succeeds.

---

### Milestone 3 — refresh/reuse evidence + cleanup

If Inspector stored state includes a refresh token and the current CLI's `--use-stored-auth` path documents refresh behavior, exercise it once through the CLI rather than reading secrets.

Acceptable proof:

```text
interactive OAuth
→ successful call
→ later --use-stored-auth / --stored-auth-only call succeeds
```

Do not manipulate token expiry manually.

Do not require a long wait merely to force refresh.

Record what was actually observed:

```text
stored access reuse only
or
refresh grant observed/supported by Inspector output
```

Cleanup:

```text
- terminate only runner-owned child processes;
- delete only runner-owned temporary storage;
- never revoke/delete the developer's normal Inspector state;
- do not revoke the acceptance grant unless current supported CLI semantics make that explicit and safe.
```

---

## Removal and documentation

### Safe evidence / privacy

Safe to report:

```text
Inspector version
development MCP host
method names
exit codes/error categories
protocol version
registered client mechanism category (DCR/CIMD/static if observable)
tool names
projects.list public-safe fixture/result summary
OAuth store path under owned temp directory
browser step completed
```

Never report:

```text
access token
refresh token
authorization code
PKCE verifier
session cookie
password
signed authorization URL/query
raw oauth.json
client secret
DATABASE_URL
```

Do not include the Inspector temp auth directory as a build artifact.

---

### Documentation impact

Update `docs/testing.md`:

```text
Reference MCP OAuth host acceptance
- official MCP Inspector CLI
- deployed development endpoint
- isolated OAuth store
- browser-assisted first authorization
- stored-auth-only replay
- explicit opt-in, not CI
```

Update `docs/local-development.md`:

```text
no LM Studio requirement for OAuth testing
pinned Inspector command
test:mcp:oauth-host
dedicated dev account prerequisite
isolated-store behavior
browser consent boundary
common auth-required/DCR/callback failures
```

Do not make Inspector a prerequisite for ordinary development.

---

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification

Repository checks:

```bash
corepack pnpm test:conventions
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
git diff --check
```

Explicit host acceptance:

```bash
corepack pnpm test:mcp:oauth-host
```

This command is never part of ordinary `pnpm check` or unattended CI because fresh browser consent is intentionally human-assisted.

Record:

```text
Inspector version
target = development
empty-store challenge result
OAuth discovery/registration path
browser consent result
stored-auth reuse result
tools/list result
projects.list result
cleanup result
```

---

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`184-reference-mcp-oauth-host-acceptance`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Report exactly:

```text
Implemented:
Inspector research/version:
Target environment:
Isolated-store preflight:
OAuth discovery/registration path:
Browser authorization evidence:
Stored-auth reuse evidence:
MCP tools/list evidence:
projects.list evidence:
Secrets/privacy:
Cleanup:
Tests:
Docs impact:
Compatibility gaps:
Deviations from task:
Follow-ups intentionally not done:
```

## Upstream release gate — MCP Inspector #2517 / PR #2572

Task 184 is **no longer waiting for an upstream code fix**. Inspector issue #2517 was closed as completed on 2026-10-05 by merged PR #2572. The remaining gate is publication of the first tagged supported Inspector release that contains merge commit `ff8f590b919557f96e6a9a87903270601d250891` (or an equivalent later commit containing the same fix).

Upstream references:

- https://github.com/modelcontextprotocol/inspector/issues/2517 — closed as completed
- https://github.com/modelcontextprotocol/inspector/pull/2572 — merged 2026-10-05 into `v2/main`
- merge commit: `ff8f590b919557f96e6a9a87903270601d250891`
- latest tagged release at this verification: **2.9.0**, which predates #2572

VibeEasy's real development acceptance independently reproduced the same defect on published Inspector 2.9.0:

```text
fresh Inspector-managed OAuth
→ success

separate --stored-auth-only tools/list
→ success

MCP protocol
→ 2026-07-28

tools discovered
→ 26

stored-auth-only projects.list
→ success

--list-stored-auth
→ zero server URLs

--use-stored-auth
→ exit 3 / no_stored_token
```

Historical source inspection of Inspector 2.9.0 confirmed the cause:

```text
shared OAuth storage
→ issuer-bound credentials under
  servers[serverUrl].byIssuer[issuer]

native OAuth storage getTokens
→ issuer-aware

CLI stored-auth helper paths
→ legacy top-level state.tokens / state.clientInformation only
```

PR #2572 implements the required correction through a shared issuer-aware credential resolver and routes listing, reuse, refresh and wait behavior through it. Its merged regression coverage includes:

```text
[x] issuer-scoped credentials appear in --list-stored-auth
[x] --use-stored-auth reuses issuer-scoped access credentials
[x] refresh uses matching issuer-specific client information
[x] refresh persists token rotation to the same issuer
[x] --wait-for-auth observes newly persisted issuer-scoped credentials
[x] legacy top-level credentials still work
[x] multiple issuers never cause arbitrary credential selection
[x] missing credentials remain explicit
[x] refresh failures remain safe/explicit
```

The fix lives in the Inspector CLI stored-auth path and its tests. VibeEasy requires no Auth/token-store workaround.

### Task-184 policy while awaiting a tagged release

Do **not**:

```text
edit VibeEasy Auth
inject bearer tokens
scrape/read Inspector private OAuth files
flatten issuer-scoped credentials locally
patch node_modules in the VibeEasy runner
vendor a private Inspector fork into VibeEasy
downgrade acceptance requirements
mark Task 184 complete
```

Do:

```text
- keep the current VibeEasy runner/tests/docs;
- monitor Inspector releases for the first tagged version containing #2572 / merge commit ff8f590b...;
- do not switch the durable acceptance pin to v2/main, a branch, or an arbitrary Git SHA as final acceptance;
- once a tagged supported release contains the fix, verify release/source ancestry and update the exact Inspector pin;
- rerun the same isolated-store fresh-browser-OAuth acceptance unchanged;
- require --list-stored-auth, --use-stored-auth, stored-auth-only tools/list and projects.list all to pass;
- record actual refresh behavior if exercised.
```

Task 184 completes only after a tagged supported Inspector release containing #2572 passes the existing gate without VibeEasy-specific workarounds.

---

## Implementation and acceptance evidence — 2026-10-02

Implemented: `test:mcp:oauth-host` invokes exact Inspector 2.9.0 via Corepack/pnpm
from `scripts/mcp-oauth-host-acceptance.ts`. Its small owning helper handles
bounded child processes, safe parsing, phase order, isolation and cleanup. The
superseded commit-48af host implementation is removed without changing completed
Task-183 inference behavior. No Auth/MCP product changes or deployment occurred.

Inspector research/version: npm registry resolved 2.9.0; its downloaded CLI help
and exact bundled source were inspected. Official
[CLI documentation](https://github.com/modelcontextprotocol/inspector/blob/main/clients/cli/README.md),
[smoke guidance](https://github.com/modelcontextprotocol/inspector/blob/main/docs/cli-smoke-testing.md),
[environment/storage documentation](https://github.com/modelcontextprotocol/inspector/blob/main/docs/environment-variables.md),
[release history](https://github.com/modelcontextprotocol/inspector/releases), and
[current CLI source](https://github.com/modelcontextprotocol/inspector/blob/main/clients/cli/src/cli.ts)
were checked. Inspector uses MCP client/core 2.2.0, separately from the repository's
2.0.0 SDK. Explicit `--protocol-era auto` avoids Inspector's legacy default.
Callback is pinned to its documented loopback default, 127.0.0.1:6276.
OAuth-state override precedes storage directory; secret-store and client-config
isolation are also necessary. A private encrypted file store and owned client
config path prevent normal keychain/config influence. Auth takes up to ten
minutes; other children take up to 120 seconds including package resolution;
combined collected output is capped at 1 MiB. These local acceptance budgets live
in `HOST_BOUNDS`, not product configuration.

Target environment: canonical `getDerivedCoordinates(getEnvironmentConfig("development"))`;
`https://api-dev.vibeeasy.dev/mcp`. No selectable production target.

Isolated-store preflight: Inspector's supported list-stored-auth command confirmed
exact owned oauth.json path and zero stored server URLs, before and after the
negative connection. Empty-store stored-auth-only tools/list returned exit 3,
`auth_required`. The sandbox initially blocked external networking; the permitted
run reached development. Temporary state was removed on both failures and the
real runs.

OAuth discovery/registration path: Inspector owns resource/AS discovery, client
registration, PKCE/state, callback and exchange. No static client, CIMD URL,
Authorization header or fixture-issued token was supplied. DCR is consistent
with the pinned provider's default native/public metadata and VibeEasy's advertised
fallback, but actual registration mechanism was not independently observed and
is reported as unobserved.

Browser authorization evidence: the final real Inspector process reported
`Authorization complete.` and returned valid Project discovery. Browser sign-in,
dedicated-account identity and consent presentation were not independently
observed/confirmed by the operator in chat. No browser automation or credential
capture was used.

Stored-auth reuse evidence: separate native stored-auth-only processes initialized
and invoked real tools successfully with the same isolated store, without
interactive OAuth. **Full acceptance failed:** post-login list-stored-auth reported
zero stored server URLs and use-stored-auth returned exit 3, `no_stored_token`.
Pinned source explains the mismatch: `OAuthStorageBase.saveTokens(..., {issuer})`
writes `byIssuer[issuer].tokens` and removes legacy `tokens`; native getTokens
reads the issuer slot. CLI listing/findStoredToken/use-stored-auth read only
legacy top-level tokens, and joinServerOAuthState does not project issuer tokens
there. This is a source-backed upstream Inspector compatibility gap, not evidence
that VibeEasy dropped persisted authorization. No raw OAuth file was read to make
this diagnosis. A search-result milestone corroborated the same issue category;
no issue ID or upstream fixed-release guarantee is asserted. Refresh grants were
not independently observed.

MCP tools/list evidence: native stored-auth-only discovery returned all 26 tools,
including projects.list/search/inspect. Negotiated protocol: **2026-07-28**.

projects.list evidence: native stored-auth-only tools/call with `{}` succeeded;
structuredContent validated through `ProjectsListResultSchema`, with zero Projects.
This is a valid read result; no destructive fixtures, account-membership claim,
page-completeness claim or model prose were used.

Secrets/privacy: inherited Inspector overrides, unrelated credentials and debug
settings are excluded. Signed URLs/raw stdout/stderr, auth state, tokens, passwords
and Project content are suppressed. Supported listing output is parsed in memory;
OAuth/secret files are never read by the runner. Errors expose allowlisted categories
and numeric exits. No credentials are stored as repository artifacts.

Cleanup: each child is bounded and its owned POSIX process group is terminated
before temporary storage removal; signal interruption triggers the same cleanup.
Owned directories disappeared after every actual run. Developer Inspector state,
keychain, model runtime and grants were neither deleted nor revoked. SIGKILL
recovery and Windows descendant cleanup were not proven.

Tests: focused helper + preserved LLM harness tests passed **23/23**. The new helper
suite covers safe schemas/categories, ambient-setting isolation, unauthenticated
success rejection, missing observable OAuth completion, phase order, failed auth,
failed native reuse, issuer-listing diagnostics and interrupted cleanup. Real
Node child tests prove output-cap enforcement during collection and termination
on deadline/cancellation, including SIGTERM-resistant children. Tooling typecheck,
conventions, architecture, docs and whitespace checks passed. Full default
`corepack pnpm check` passed after rerunning outside the sandbox for Docker and
Wrangler access; final verification is recorded below. Explicit hosted acceptance
exits 1 for the upstream listing/reuse gap and is **not a pass**.

Docs impact: updated testing.md and local-development.md for the actual runner,
prerequisites, bounds, isolation, failure behavior and current upstream limitation.
This task and README preserve pending full acceptance status. No public product
contract or architecture change.

Compatibility gaps: Inspector 2.9.0 legacy CLI stored-auth helpers miss issuer-scoped
tokens. Rerun this same gate with an explicitly researched, supported exact release
that corrects those helpers; obtain operator browser/account confirmation. Do not
edit token stores, inject bearer tokens, downgrade the assertions or patch Auth.

Deviations from task: added separate secret-store/client-config isolation required
by current Inspector implementation. On the observed empty post-auth listing,
native stored-auth checks run only to capture useful safe diagnostics; the command
still fails the full gate. The duplicate superseded task file was already absent.

Follow-ups intentionally not done: upstream patch/publication, Task 185 inference
migration, hosted Gemini/other hosts, Auth changes, deployments, provider mutations,
forced token-expiry/refresh, GUI automation or a generalized evaluation framework.

### Upstream follow-up verification — 2026-10-02

Rechecked after the blocker policy update: npm's current published version remains
**2.9.0**. Official issue [#2517](https://github.com/modelcontextprotocol/inspector/issues/2517)
is open, assigned to the **2.10.0 milestone**, and shows no linked development PR.
The [release history](https://github.com/modelcontextprotocol/inspector/releases)
still identifies 2.9.0 as latest. Current main's CLI source still defines stored
server state using top-level tokens/clientInformation and performs the legacy-only
lookup. No fixed supported release was found, so the pin and acceptance assertions
remain unchanged. No new hosted OAuth run or full repository check was needed;
this follow-up changes only task evidence. Task 184 remains pending upstream.


### Upstream follow-up verification — 2026-10-05

Rechecked after the upstream notification:

```text
Inspector issue #2517
→ closed as completed

PR #2572
→ merged into v2/main on 2026-10-05
→ merge commit ff8f590b919557f96e6a9a87903270601d250891

latest tagged release
→ 2.9.0
→ published 2026-09-30
→ predates #2572
```

PR #2572 directly covers the VibeEasy-reported failure class: issuer-keyed listing, stored-auth reuse, matching client information during refresh, rotation write-back, wait-for-auth, legacy fallback, and multiple-issuer safety. The upstream implementation gap is therefore closed.

No hosted acceptance rerun is justified yet because the current durable runner intentionally pins a tagged supported release, and 2.9.0 does not contain the fix. Task 184 remains suspended only on **release publication**, not on further Inspector implementation work. When the first tagged release containing #2572 is available, verify the release contains the merge/fix, update the exact pin, and run the existing acceptance gate without VibeEasy-specific OAuth changes.
