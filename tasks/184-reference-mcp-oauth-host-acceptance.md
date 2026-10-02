# Task 184 — Reference MCP OAuth Host Acceptance

**Priority:** P1 acceptance task — after Task 178. This task replaces the former LM Studio-specific host acceptance.

## Task-size gate — must pass before implementation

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

# Goal

Prove that a current standards-oriented MCP reference client can discover VibeEasy's protected resource and authorization server, complete a fresh OAuth flow, persist/reuse authorization in an isolated store, and invoke a real authenticated VibeEasy MCP tool without manually copying a bearer token.

---

# Why this task changed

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

## Current branch merge residue — mandatory first cleanup

A concurrent implementation of the **superseded LM Studio version of Task 184** was pushed as commit `48af248a6caf51d2c840286af43077040c9c6aaa` and later merged with the Inspector/llama.cpp planning changes at merge commit `378b8a77a984214f5f8a618e2a93332b7789385c`.

That means the branch currently contains stale code/docs from the old architecture even though `tasks/README.md` points to this Inspector-based Task 184.

Treat commit `48af248...` as the exact stale implementation boundary.

Before implementing Inspector acceptance, remove or revert every change that exists **only** because of that superseded LM Studio OAuth-host task:

```text
DELETE entirely:
scripts/lm-studio-oauth-acceptance.ts
tests/llm-mcp/oauth-host.ts
tests/lm-studio-oauth-host.test.ts

REMOVE old-184-only edits from:
apps/platform/tests/integration/llm-mcp-fixture.integration.test.ts
biome.json
docs/local-development.md
docs/testing.md
package.json
tests/cloud/config.ts
tests/llm-mcp-harness.test.ts
tests/llm-mcp/fixture.ts
tests/llm-mcp/lm-studio.ts
tsconfig.llm-mcp.json
```

The obsolete duplicate task file `tasks/184-lm-studio-oauth-mcp-host-acceptance.md` is planning residue and must not remain as a second executable Task 184.

For surviving files, do **not** blindly revert the entire file to `main`. Re-read current branch contents and remove only changes owned exclusively by commit `48af248...`, preserving:

```text
- completed Task-183 local-LLM harness behavior;
- Task-178 tool usability work;
- unrelated concurrent fixes;
- this Task-184 Inspector plan;
- Task-185 llama.cpp migration plan.
```

Concrete expected cleanup outcomes before Inspector work starts:

```text
package.json:
  remove test:lmstudio:oauth
  add only the new test:mcp:oauth-host command when Inspector runner exists

docs/testing.md:
  remove "LM Studio OAuth host acceptance" active guidance
  replace with Inspector/reference-host acceptance

docs/local-development.md:
  remove LM Studio OAuth-host setup/plugin/API-token instructions
  retain Task-183 LM Studio local-inference instructions temporarily until Task 185
  add Inspector acceptance setup instead

tests/cloud/config.ts:
  remove any development acceptance configuration introduced solely for the old LM Studio host runner unless the Inspector runner independently and correctly needs the same canonical value through the existing config owner

tests/llm-mcp/lm-studio.ts:
  remove only old Task-184 host/plugin lifecycle additions
  retain Task-183 local inference support until Task 185

apps/platform/tests/integration/llm-mcp-fixture.integration.test.ts
tests/llm-mcp-harness.test.ts
tests/llm-mcp/fixture.ts
biome.json
tsconfig.llm-mcp.json:
  remove old-184-only coverage/include changes if no Inspector/Task-183 owner remains
```

After cleanup, run a repository search for:

```text
test:lmstudio:oauth
lm-studio-oauth-acceptance
LM Studio OAuth host acceptance
PLUGIN_ID = "mcp/vibeeasy-development"
lmstudio://add_mcp
```

Expected result: no active implementation/docs/task references remain.

Historical Task-183 LM Studio inference evidence is allowed and must not be rewritten.

**Cleanup gate:** do not start the Inspector implementation until the branch contains exactly one active Task 184 architecture and the stale commit-48af implementation is gone.

---

# Required context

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

# External research gate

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

# Locked decisions / invariants

## Use MCP Inspector, not LM Studio

Task 184 must not install, start or depend on:

```text
LM Studio
llmster
lms
local model weights
llama.cpp
```

Those are unrelated to OAuth host acceptance.

## No manually injected VibeEasy bearer token

Do not satisfy this task with:

```text
--header 'Authorization: Bearer ...'
custom Authorization request headers
copied access tokens
manually edited Inspector OAuth state
```

Success must come from Inspector-managed OAuth.

## Isolated credential storage is mandatory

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

## Development only

Target canonical deployed **development** MCP/Auth endpoints.

Never use production.

Resolve the MCP URL from the current typed environment/configuration seam where practical; do not duplicate a stale hostname in several files.

No deployment occurs automatically in this task.

## Fresh authorization evidence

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

## Browser boundary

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

# Scope

## Expected to add

Choose the smallest current-repo ownership, for example:

```text
scripts/mcp-oauth-host-acceptance.ts
```

with an explicit root command:

```bash
corepack pnpm test:mcp:oauth-host
```

A shell wrapper is acceptable only if the repository's TypeScript tooling would add no value; prefer existing Node/tsx conventions for portable process lifecycle/error parsing.

## Expected to change

```text
package.json
docs/testing.md
docs/local-development.md
tasks/README.md
```

## May change if required

```text
small test-local JSON schemas/parsers for Inspector CLI output
small typed helper for canonical development MCP URL
```

## Do not change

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

# Implementation playbook

## Milestone 1 — pinned Inspector runner + isolated auth preflight

### 1. Resolve/pin Inspector

Use a pinned current package invocation, conceptually:

```bash
pnpm dlx @modelcontextprotocol/inspector@<tested-version> --cli ...
```

or an equivalent exact-version invocation.

Do not add the package to production dependencies.

Do not silently install/update unrelated packages.

### 2. Create owned temporary auth state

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

### 3. Prove auth is required before login

Run a non-interactive command equivalent to:

```bash
... --cli   --transport http   --server-url "$MCP_URL"   --stored-auth-only   --method tools/list   --format json
```

Assert the documented auth-required/no-stored-token exit category.

Do not treat a green unauthenticated result as success.

**Gate:** the acceptance begins from a demonstrably empty isolated authorization state and VibeEasy challenges it.

---

## Milestone 2 — real browser OAuth + authenticated MCP operations

### 1. Interactive authorization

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

### 2. Verify stored authorization exists without printing it

After the interactive command succeeds:

```text
--list-stored-auth
```

must show the exact development server URL as stored.

Do not read the OAuth JSON file directly to inspect tokens.

### 3. Non-interactive reuse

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

### 4. Real tool call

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

## Milestone 3 — refresh/reuse evidence + cleanup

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

# Safe evidence / privacy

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

# Failure / recovery cases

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

# Verification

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

# Documentation impact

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

# Acceptance criteria

- [ ] Task 184 contains no LM Studio/local-model dependency;
- [ ] exact tested MCP Inspector version is pinned for the acceptance command;
- [ ] every run uses an isolated temporary Inspector OAuth store;
- [ ] `--list-stored-auth` proves the isolated store is empty before login;
- [ ] empty-store `--stored-auth-only tools/list` fails with the documented auth-required/no-token class;
- [ ] Inspector performs fresh VibeEasy OAuth through the browser/loopback flow without manually injected bearer tokens;
- [ ] Auth sign-in and consent use the real development Auth pages;
- [ ] actual DCR/CIMD/static-client behavior is recorded accurately;
- [ ] post-login stored auth is observed through Inspector's supported listing command without reading raw tokens;
- [ ] non-interactive stored-auth `tools/list` succeeds;
- [ ] non-interactive stored-auth `projects.list` succeeds;
- [ ] tool output is validated as structured MCP data rather than prose;
- [ ] no VibeEasy access/refresh token, cookie, code, password or signed URL is logged or persisted as a repo artifact;
- [ ] only runner-owned temp state/processes are cleaned;
- [ ] a real VibeEasy compatibility defect becomes a separate implementation task rather than an acceptance-script workaround;
- [ ] docs and deterministic repository checks remain green.

---

# Stop condition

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

# Completion report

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
