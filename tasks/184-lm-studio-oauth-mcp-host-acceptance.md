# Task 184 — LM Studio OAuth MCP Host Acceptance

**Priority:** P1 acceptance task — after Task 183 and after Task 178's final MCP discovery/feedback changes.

## Task-size gate — must pass before implementation

One outcome: prove that LM Studio itself can connect to VibeEasy as an OAuth-backed remote MCP host without manually injecting an access token.

```text
- LM Studio mcp.json/plugin host path;
- VibeEasy deployed development OAuth + MCP;
- one browser consent/login event when required;
- automated post-auth tool-call verification;
- no product auth redesign unless an actual standards-compatibility defect is found and split separately.
```

This is host interoperability acceptance, not part of deterministic CI.

---

# Goal

Demonstrate a fresh LM Studio installation/configuration can discover VibeEasy OAuth, authenticate through the real VibeEasy Auth flow, retain the resulting LM Studio-managed authorization, and make a real MCP tool call with a local model — without copying a VibeEasy bearer token into LM Studio configuration.

---

# Why now / dependency

Task 183 proves local model → injected-token MCP behavior cheaply and repeatedly.

Task 178 then finalizes discoverability/feedback.

This task proves the separate concern intentionally excluded from Task 183:

```text
LM Studio as an actual OAuth MCP host
→ VibeEasy protected-resource discovery
→ Auth authorization server
→ browser sign-in/consent
→ LM Studio callback/token storage
→ MCP tool call
```

Required order:

```text
183 → 178 → 184
```

Do not put browser OAuth into every Task-183 regression run.

---

# Required context

Read current:

```text
docs/testing.md
docs/local-development.md
docs/external-dependency-research.md
docs/agent-interface.md

tasks/172-gemini-mcp-browser-oauth-recovery.md
tasks/183-headless-local-llm-mcp-agent-acceptance.md

apps/auth/src/**
apps/platform/src/mcp/**
tests/cloud/oauth.ts
tests/cloud/mcp.ts
```

Use the final post-Task-178 MCP endpoint/tool descriptions.

---

# External research gate

At task authoring, official LM Studio docs state:

```text
- LM Studio supports remote MCP integrations backed by OAuth;
- adding an OAuth-backed MCP integration opens the service authorization page in a browser;
- after approval, LM Studio stores the token and exposes the server's tools;
- mcp.json is the persistent integration configuration path;
- the LM Studio API can invoke configured MCP servers as plugin integrations;
- calling configured mcp.json servers from the API requires the relevant server setting and LM Studio API authentication;
- when custom OAuth credentials are required, LM Studio documents callback
  http://127.0.0.1:33389/mcp-oauth-callback.
```

Authoritative sources to re-check:

```text
https://lmstudio.ai/docs/integrations/mcp-remote
https://lmstudio.ai/docs/developer/core/mcp
https://lmstudio.ai/docs/developer/core/authentication
https://lmstudio.ai/docs/app/mcp/deeplink
```

Research the current LM Studio behavior for:

1. Does a plain remote `mcp.json` entry with only VibeEasy's MCP URL successfully use protected-resource discovery + dynamic client registration?
2. Does LM Studio currently use DCR, CIMD, or require user-supplied OAuth client credentials for this server profile?
3. What documented interface, if any, exposes OAuth connection status to automation?
4. Can a dedicated/isolated LM Studio config/profile be selected through a supported mechanism?
5. Can browser authorization be initiated without relying on undocumented filesystem/token-store manipulation?

If official current interfaces do **not** support full headless OAuth automation, keep one explicit human browser-consent step. Do not intercept macOS browser launch, patch LM Studio's token store, reverse-engineer private files, or call that automation.

---

# Locked decisions / invariants

## No injected VibeEasy bearer token

Unlike Task 183, this acceptance must not use:

```json
"headers": {
  "Authorization": "Bearer ..."
}
```

for VibeEasy.

The point is to test LM Studio's OAuth-host behavior.

## No secret/token inspection

Success is proven by LM Studio being able to call VibeEasy after OAuth.

Do not read, print, snapshot or scrape LM Studio's stored VibeEasy access/refresh token.

## Use development, never production

Target the verified deployed **development** MCP/Auth origins from current environment config.

Do not connect this acceptance to production.

Do not deploy code automatically as part of the acceptance.

## Fresh authorization evidence

A machine with an old working LM Studio grant is not sufficient proof.

Acceptance must either:

```text
- use a supported isolated LM Studio test profile/config, or
- explicitly remove/revoke only the test integration/grant through supported UI/API before the run, or
- record that the human started from a confirmed unconnected integration and completed fresh authorization.
```

Never delete arbitrary LM Studio user configuration/token state.

## Browser interaction boundary

Prefer automation through documented APIs.

If current LM Studio intentionally opens the system browser and exposes no supported programmable authorization URL/control surface, allow exactly one assisted step:

```text
"Complete VibeEasy sign-in/consent in the browser, then return to the runner."
```

The runner must automate preflight and all post-auth verification.

This acceptance remains useful even with one consent step; it is not part of ordinary regression tests.

---

# Scope

## Expected to add

A focused runner or test entry point, for example:

```text
tests/llm-mcp/lm-studio-oauth.ts
or
scripts/lm-studio-oauth-acceptance.ts
```

Choose the location matching the final Task-183 tier.

Expose a command such as:

```bash
corepack pnpm test:lmstudio:oauth
```

## Expected to change

```text
package.json
docs/testing.md
docs/local-development.md
```

## May change if required

```text
small Task-183 LM Studio helper reuse
safe development-test configuration lookup
```

## Do not change

```text
Auth/OAuth implementation merely to simplify the test
MCP tool schemas/semantics
LM Studio private token/config files
production environment
ordinary pnpm check
```

If VibeEasy has a genuine interoperability defect, stop acceptance, capture the exact protocol evidence, and create a separate implementation task. Do not bury an auth fix inside the acceptance runner.

---

# Integration setup

Use VibeEasy's canonical development MCP URL from current typed environment configuration/documented output, not a copied stale literal when code can resolve it safely.

Persistent LM Studio integration concept:

```json
{
  "mcpServers": {
    "vibeeasy-development": {
      "url": "https://<current-development-platform>/mcp"
    }
  }
}
```

Do not add a bearer-token header.

Do not commit the user's `mcp.json`.

If LM Studio provides a current supported deeplink/install mechanism that improves setup, the runner may generate/open the configuration deeplink after displaying the exact non-secret config. Do not rely on undocumented app internals.

---

# Preflight

The runner should verify as much as current public interfaces permit:

```text
- lms / LM Studio version is supported;
- local model required by Task 183 is installed/loadable;
- LM Studio server can start/reuse safely;
- development MCP protected-resource endpoint is reachable;
- development Auth authorization-server metadata is reachable;
- VibeEasy MCP integration exists or provide supported installation action;
- LM Studio settings permit calling mcp.json servers from API;
- LM Studio API token is available when required for plugin calls.
```

Missing configuration must produce explicit instructions, not a passing skip.

Do not print LM Studio API tokens or VibeEasy credentials.

---

# Acceptance journey

## Phase 1 — fresh OAuth connection

Trigger VibeEasy through LM Studio's supported MCP host surface.

Observe:

```text
LM Studio
→ VibeEasy /mcp unauthenticated challenge/protected-resource metadata
→ Auth authorization metadata
→ browser authorization
→ VibeEasy sign-in
→ consent
→ LM Studio callback
→ authorization completes
```

Use a dedicated admitted development test account appropriate for acceptance.

Do not replay old signed authorization URLs.

Record only safe protocol evidence:

```text
route names without query strings
HTTP status classes when observable
LM Studio version
whether DCR/CIMD/custom credentials path was used
authorization success/failure category
```

Never record signed query strings, codes, cookies or tokens.

## Phase 2 — automated real MCP call through configured plugin

After authorization, use LM Studio's native API with the persistent configured MCP plugin.

Conceptually:

```json
{
  "model": "<local model>",
  "input": "Show me my VibeEasy Projects.",
  "store": false,
  "integrations": [
    {
      "type": "plugin",
      "id": "mcp/vibeeasy-development",
      "allowed_tools": ["projects.list"]
    }
  ]
}
```

Use the exact current plugin ID/shape discovered from official LM Studio behavior.

Prove:

```text
- LM Studio makes a structured projects.list call;
- VibeEasy authorizes it using LM Studio-managed OAuth state;
- no custom VibeEasy Authorization header was supplied by the runner;
- result belongs to the dedicated acceptance account;
- no invalid tool call occurs.
```

Verify Project truth independently through an authorized deterministic client/dashboard/DB-safe acceptance path where practical. Do not trust the model's prose alone.

## Phase 3 — persistence across LM Studio restart

If current supported LM Studio lifecycle makes this safe:

```text
- stop only the test-owned server/daemon process;
- restart;
- issue the same plugin-backed read;
- prove authorization remains usable without another manual token paste.
```

A second browser prompt may be legitimate if the token/grant expired; report actual behavior rather than weakening VibeEasy security.

Do not make refresh-token lifetime assumptions that are not guaranteed by the current clients/spec.

---

# Optional negative evidence

When practical without destroying a human's LM Studio config:

```text
- revoke/expire the dedicated VibeEasy test grant or use a clean profile;
- prove the next plugin call does not silently bypass OAuth;
- reconnect through normal authorization.
```

This is optional unless current supported isolation makes it safe and cheap.

Never delete all LM Studio OAuth state.

---

# Automation boundary

The command should automate:

```text
preflight
LM Studio daemon/server/model readiness
development endpoint checks
plugin invocation after authorization
structured tool-call assertions
safe cleanup of test-owned local processes
final pass/fail summary
```

It may require one human action:

```text
browser sign-in + consent
```

only when current LM Studio offers no supported way to automate that interaction.

Do not use brittle macOS GUI scripting, AppleScript click coordinates, browser-extension automation, or private token-store edits to claim full automation.

---

# Failure / recovery cases

```text
LM Studio does not discover OAuth
→ capture challenge/metadata behavior and fail acceptance.

DCR rejected
→ record exact safe registration error and compare with Task-172 compatibility contract.

LM Studio requires custom client credentials
→ verify current docs; do not invent/embed a secret. Record compatibility gap.

browser callback not reached
→ record safe callback/error category; no token scraping.

user denies consent
→ acceptance fails cleanly; retry requires fresh authorization.

VibeEasy account not admitted
→ clear product denial; no workaround.

configured plugin unavailable through API
→ identify required LM Studio setting/API-token permission; no fallback to injected VibeEasy bearer token.

stored authorization stale/revoked
→ require normal reauthorization; no manual bearer copy.

development service unavailable
→ fail preflight as environment unavailable, not model failure.
```

---

# Verification

Run deterministic repository checks for any helper/doc/script changes:

```bash
corepack pnpm test:conventions
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
git diff --check
```

Host acceptance separately:

```bash
corepack pnpm test:lmstudio:oauth
```

This command is not part of ordinary CI.

Record:

```text
LM Studio version
local model
target environment = development
fresh OAuth path used
DCR/CIMD/client-registration behavior observed
browser step manual/automated
tool called
restart persistence result
unsupported/blocking behavior
```

---

# Documentation impact

`docs/testing.md`:

```text
LM Studio OAuth host acceptance
- deployed development provider/client interoperability;
- explicit opt-in;
- may require browser consent;
- not pnpm check;
- no bearer-token injection.
```

`docs/local-development.md`:

```text
one-time LM Studio VibeEasy integration setup
OAuth acceptance command
required LM Studio server settings/API token
safe removal/reconnection guidance
difference from Task-183 ephemeral injected-token tests
```

Do not turn LM Studio into a required product client or ordinary development prerequisite.

---

# Acceptance criteria

- [ ] acceptance starts from fresh/unconnected LM Studio VibeEasy authorization evidence;
- [ ] LM Studio reaches VibeEasy through standard remote MCP OAuth behavior;
- [ ] no VibeEasy access token is manually copied/injected into LM Studio config or request headers;
- [ ] current DCR/CIMD/custom-client path is identified and recorded accurately;
- [ ] browser authorization reaches VibeEasy sign-in and consent through current Auth pages;
- [ ] LM Studio completes its OAuth callback/token management without VibeEasy-specific client hacks;
- [ ] post-auth LM Studio API call invokes configured VibeEasy MCP plugin;
- [ ] local model successfully calls at least `projects.list`;
- [ ] tool result is verified independently of final model prose;
- [ ] LM Studio/VibeEasy secrets, cookies, codes and tokens never appear in artifacts/logs;
- [ ] restart/persistence behavior is tested when supported safely;
- [ ] unsupported full OAuth automation remains an explicit assisted browser step rather than brittle GUI/private-state automation;
- [ ] any discovered VibeEasy protocol incompatibility becomes a separate implementation task;
- [ ] docs and deterministic repository checks remain green.

---

# Stop condition

Stop when LM Studio has proven real OAuth-backed VibeEasy MCP interoperability and an authenticated tool call with a local model.

Do not continue into:

```text
Gemini/Claude/ChatGPT acceptance
OAuth implementation refactors
production deployment
general LM Studio plugin packaging
GUI automation
token-store reverse engineering
```

---

# Completion report

Report exactly:

```text
Implemented:
LM Studio research/version:
Target environment:
Fresh integration setup:
OAuth discovery/registration path:
Browser authorization evidence:
Post-auth MCP/tool evidence:
Independent product-state evidence:
Restart/persistence evidence:
Secrets/privacy:
Tests:
Docs impact:
Compatibility gaps:
Deviations from task:
Follow-ups intentionally not done:
```


## Implementation evidence — 2026-10-02; live acceptance pending

Implemented: `test:lmstudio:oauth` invokes the explicit interactive runner at
`scripts/lm-studio-oauth-acceptance.ts`. `tests/llm-mcp/oauth-host.ts` owns safe
installation configuration, canonical development discovery checks, native
plugin evidence and the bounded read-only account oracle. Reuses Task-183
lifecycle, lock, model/context, request/response bounds and existing cloud-test
DB credential. Ordinary checks typecheck/lint the runner and execute deterministic
parser/lifecycle tests. No product Auth/MCP behavior changed.

LM Studio research/version: checked official [remote OAuth](https://lmstudio.ai/docs/integrations/mcp-remote),
[configured MCP API](https://lmstudio.ai/docs/developer/core/mcp),
[API authentication](https://lmstudio.ai/docs/developer/core/authentication),
[deeplink](https://lmstudio.ai/docs/app/mcp/deeplink),
[native chat](https://lmstudio.ai/docs/developer/rest/chat), and
[API changelog](https://lmstudio.ai/docs/developer/api-changelog).
These document URL-only OAuth installation, browser authorization, persistent
`mcp/<name>` plugin identity, API token/settings, structured tool output,
`allowed_tools` and `store:false`. No supported isolated profile or programmable
OAuth connection-status/initiation endpoint was found in these docs; the runner
uses supported installation and assisted browser consent. DCR/CIMD behavior is
not inferred from generic OAuth support. Installed CLI reports commit `69d945a`;
initial daemon/server were stopped; no app bundle was found at the standard
`/Applications/LM Studio.app` path, so the GUI version remains unverified. Actual app version is requested from About
for every run rather than equating CLI commit/llmster version with app version.
Existing pinned MCP 2.0.0, Auth/OAuth 1.7.5 and PostgreSQL client source/config were
inspected; the runner supplies no VibeEasy OAuth credentials to LM Studio.

Target environment: committed `development` only, through
`getEnvironmentConfig`/`getDerivedCoordinates`; no environment or MCP URL override.
Real deployed preflight passed: `/mcp` POST returned 401 with the canonical
protected-resource metadata challenge; protected-resource and authorization-server
metadata matched the development resource/issuer and advertised registration.
All fetches are bounded and reject redirects/unexpected metadata coordinates.
This is metadata proof, not an LM Studio OAuth-host acceptance pass.

Fresh integration setup: supported URL-only config and install deeplink are
printed without writing user configuration. Operator must confirm unconnected
state, use a dedicated admitted account with an active Project, and confirm
browser callback/tools before inference. Live setup remains pending.

OAuth discovery/registration path: discovery preflight passed; LM Studio's actual
DCR/CIMD/custom-client choice remains unobserved. Runner separately records
operator-reported `dcr`, `cimd`, or `unknown`; custom credentials fail for separate
compatibility investigation. Advertised registration does not certify DCR usage.

Browser authorization evidence: pending; no browser login/consent was performed.
No UI scripting, private profile/token inspection or signed-URL capture.

Post-auth MCP/tool evidence: implemented exact native configured-plugin and
`projects.list` call assertions, canonical input/result checks, invalid/malformed
call rejection, nonempty unique canonical Project IDs and call/page bounds.
Live native call not executed; final model prose cannot satisfy the assertions.

Independent product-state evidence: real local PostgreSQL integration passed
against the existing Auth/OAuth/MCP fixture. Returned Project IDs/names must
belong to the specified account through workspace membership and remain active.
Wrong account and wrong names fail. Queries use parameters, read-only transaction,
row/statement/connect bounds and connection cleanup. This verifies returned
Project ownership/state, not page completeness. Live development-account
verification is pending; no account/Project/provider resources were created.

Restart/persistence evidence: owned API-server restart support implemented;
deterministic tests prove developer-owned server preservation and owned restart.
Live restart/tool proof pending. No app/daemon restart or refresh-lifetime proof
is claimed; an existing server is explicitly reported as untested for restart.

Secrets/privacy: neither VibeEasy tokens nor LM Studio token stores are read.
Only `LM_API_TOKEN` authenticates loopback LM Studio API requests. Tool data,
account email, prose, reasoning, signed URLs, database errors and credentials
are suppressed from runner reports. Existing externally enabled LM Studio logs
remain operator-managed, as documented. Schema/provider failures cannot print
raw values. No credentials or user config artifacts were written.

Tests: focused root parser/lifecycle tests passed (16 tests); focused real
PostgreSQL fixture passed (one integration test); full default `corepack pnpm
check` passed, including root/integration/runtime checks, build, local D1,
conventions, architecture, lint, docs, configuration and Sandbox parity. Changed
harness typecheck and whitespace checks passed. Initial sandbox Docker/network
access failed; focused integration, full gate and development metadata preflight
passed with the required external access. `test:lmstudio:oauth` failed preflight
with explicit missing `VIBEEASY_CLOUD_TEST_DATABASE_URL` instructions, before
any lifecycle acquisition or inference. This failure is not a passing skip.

Docs impact: updated `docs/testing.md` and `docs/local-development.md` for opt-in
native host acceptance, prerequisites/settings, assisted setup, cleanup and proof
limits. Queue entry remains unchecked until live host acceptance succeeds.

Compatibility gaps: none established; fresh host interoperability is untested.
A runtime API error is suppressed and instructs normal setup/reauthorization;
a confirmed product protocol defect must become a separate task.

Deviations from task: persistence automation restarts only a safely owned API
server, not the GUI/daemon. Freshness/browser/registration evidence is explicitly
operator-reported because no documented programmable/isolation interface was
found. Live completion is deferred for missing private acceptance configuration
and the required fresh human browser step; implementation is ready to run.

Follow-ups intentionally not done: no deployment, auth redesign, bearer injection,
private-store manipulation, global configuration deletion, GUI automation,
negative grant revocation, other-host acceptance or production access.
