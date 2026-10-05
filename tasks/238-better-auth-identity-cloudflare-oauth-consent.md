# Task 238 — Better Auth Identity with Cloudflare OAuth Authorization and Consent

**Status:** Complete — 2026-10-04

**Priority:** P0  
**Parent:** [229 — ChatGPT-First CIMD OAuth Interoperability](229-chatgpt-first-class-cimd-auth.md)  
**Depends on:** [237 — Cloudflare OAuth Authorization-Server Foundation](237-cloudflare-oauth-provider-foundation.md)  
**Successor:** [239 — Platform Cloudflare OAuth Resource Server](239-platform-cloudflare-oauth-resource-server.md)

## Task-size gate — must pass before implementation

One outcome: switch the Auth Worker's public MCP authorization flow to Cloudflare OAuth Provider while Better Auth continues to authenticate the human user/session.

Verify:

~~~text
[x] provider foundation already exists
[x] this task owns Auth Worker authorize/login/consent integration only
[x] Platform resource validation remains Task 239
[x] Better Auth OAuth plugin/schema removal remains Task 240
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Human identity remains:

~~~text
Better Auth
→ getSession / sign-in / sign-up
→ user.id
~~~

MCP OAuth becomes:

~~~text
GET /authorize
→ OAuthAuthorizationServer.getOAuthApi(env).parseAuthRequest
→ Better Auth session required
→ provider describeConsent / beginConsent
→ VibeEasy consent presentation
→ approveConsent / denyConsent
→ completeAuthorization
→ provider code/token endpoints
~~~

The provider owns OAuth request validation, consent transaction state, authorization codes, grants and tokens.

## B. Known-good repository pattern

Reuse:

~~~text
existing native Auth sign-in/signup UI/presentation
same-origin POST protection
Better Auth session lookup
Cloudflare provider consent helpers exactly as documented
current safe authorization error rendering/redirect discipline
~~~

Do not preserve Better Auth's OAuth continuation protocol merely to avoid adapting the pages.

## C. State, race, and retry model

Before user sign-in:

~~~text
original /authorize request
→ validated/revalidated by Cloudflare provider
→ login flow preserves only bounded authorization continuation needed to return to /authorize
~~~

Consent:

~~~text
beginConsent
→ provider stores encrypted short-lived transaction in OAUTH_KV
→ form carries one-time handle + provider binding cookie

approve/deny
→ consumes handle once
→ never trusts reconstructed OAuth request from browser form
~~~

Lost browser navigation after account/session creation is not rollback. User can return to the validated authorization flow with the existing session.

## D. Trust and data-boundary model

Client name/domain/redirect/scopes come from untrusted CIMD/DCR metadata and must be escaped.

Consent UI must display provider-derived verified description, including redirect host and CIMD client domain when available.

Do not put raw OAuth request JSON, tokens or secrets in hidden inputs.

## E. External guarantees vs observations

Use current provider APIs:

~~~text
parseAuthRequest
lookupClient / describeConsent
beginConsent
approveConsent
denyConsent
completeAuthorization
AuthorizationError / CimdFetchError
~~~

Re-check exact pinned signatures from Task 237.

## F. Configuration and constant ownership

No new OAuth secret should be introduced unless provider consent-remembering is intentionally enabled.

Do not add CONSENT_SECRET merely to skip consent. Explicit consent remains the launch default unless the user directs otherwise.

## G. Applicable contract/developer rules

~~~text
Human identity → Better Auth session
OAuth protocol → Cloudflare provider helpers
Browser forms → current Auth native form security
Consent content → provider ConsentDescription + VibeEasy escaped presentation
Testing → real browser + PostgreSQL Better Auth session + workerd OAUTH_KV
~~~

---

## Goal

Replace Better Auth's MCP OAuth authorization/consent flow with Cloudflare OAuth Provider while preserving Better Auth as the sole human identity/session authority.

## Why now / dependency

Task 237 provides the protocol/storage foundation. This task performs the Auth-side cutover without yet changing Platform token validation, allowing the browser/OAuth flow to be proven at its own boundary.

## Required context

Read:

~~~text
AGENTS.md
docs/architecture.md
docs/code-architecture.md
docs/testing.md
tasks/172-gemini-mcp-browser-oauth-recovery.md
tasks/173-shared-dashboard-and-oauth-auth-ui.md
tasks/237-cloudflare-oauth-provider-foundation.md
apps/auth/src/index.ts
apps/auth/src/pages.ts
apps/auth/src/presentation.ts
apps/auth/src/auth.ts
apps/auth/src/options.ts
apps/auth/tests/oauth-pages.integration.test.ts
apps/auth/tests/dcr.integration.test.ts
~~~

Official:

~~~text
workers-oauth-provider docs/authorization-server.md
workers-oauth-provider docs/consent-page.md
OpenAI plugin auth docs
~~~

## Current implementation / starting map

Current sign-in/consent pages call Better Auth prelogin, oauth2/continue and oauth2/consent endpoints with Better Auth-specific signed query parameters.

Those OAuth-specific page dependencies must be replaced. Credential/session handling remains Better Auth.

## Locked decisions / invariants

~~~text
- Better Auth authenticates users
- Cloudflare provider validates OAuth requests and owns grants/tokens
- existing VibeEasy sign-in/signup visual experience stays
- consent remains explicit
- consent displays client name, scopes, redirect host and CIMD domain where applicable
- provider one-time consent transaction handle replaces Better Auth signed OAuth envelope
- no custom authorization-code/token logic
- no Platform validation change in this task
~~~

## Implementation decisions still open

~~~text
- exact routing shape for /authorize versus /consent while preserving the provider's advertised authorizeEndpoint
- exact bounded return-to-authorize mechanism across Better Auth sign-in
- whether GET /consent remains a presentation alias or /authorize owns the consent page directly
~~~

Do not preserve obsolete paths merely for compatibility if the new provider no longer needs them.

## Scope

This task includes:

~~~text
public Auth OAuth authorization route
Better Auth session bridge
sign-in/signup continuation adaptation
Cloudflare consent helper integration
authorization browser tests
~~~

### Expected to change

~~~text
apps/auth/src/index.ts
apps/auth/src/pages.ts
apps/auth/src/presentation.ts
Auth OAuth/browser integration tests
provider composition module from Task 237
~~~

### May change if required

~~~text
@vibeeasy/ui auth presentation
Auth route tests
docs/auth/architecture sections
~~~

### Do not change in this task

~~~text
Platform MCP resource-server verifier
Better Auth human session/account model
PostgreSQL OAuth table cleanup
package removal of @better-auth/mcp/cimd
Neon reset/deployment
~~~

## External research questions

Before coding answer:

1. What exact provider authorization endpoint path is configured?
2. How should AuthorizationError with and without trusted redirectUri be rendered/redirected?
3. What does describeConsent return for ChatGPT CIMD versus DCR clients?
4. How do beginConsent binding cookies interact with VibeEasy's current CSP/referrer policy?
5. What state must survive a Better Auth login before the user returns to /authorize?

## Engineering proof obligations

Unauthenticated user:

~~~text
valid OAuth request
→ sign-in page
→ Better Auth credentials/session
→ return to same validated authorization request
~~~

Consent:

~~~text
client metadata shown safely
approve → code redirect with state + iss
deny → access_denied redirect with state + iss
tampered/reused handle → fail locally
foreign Origin → fail
~~~

ChatGPT-shaped CIMD:

~~~text
client_id URL resolves through provider
client name/domain/scopes/redirect displayed
S256 authorization request accepted
~~~

DCR:

~~~text
registered client authorizes through same page
client_secret_post registration remains usable
~~~

## Implementation playbook

### Milestone 1 — provider-owned authorize route + Better Auth session bridge

Route the provider's authorization endpoint before generic provider fetch. Use Better Auth only to determine authenticated user identity.

### Milestone 2 — consent transaction + current VibeEasy UI

Replace Better Auth OAuth signed-envelope/prelogin/consent calls with provider parse/describe/begin/approve/deny/complete helpers.

Preserve current credential UI and security headers unless provider cookie/form semantics require a narrowly justified change.

### Milestone 3 — browser/integration proof

Run real browser sign-in → consent → callback flow for CIMD and synthetic DCR profiles.

# Cross-cutting implementation rules

~~~text
- no duplicate OAuth validator
- no raw OAuth body in form state
- no client metadata rendered unescaped
- no broad CSP weakening
- no parent-domain cookies
- no implicit consent
~~~

# Failure / recovery cases to implement

~~~text
unknown/invalid client
CIMD fetch failure
invalid redirect
invalid scope/resource
unauthenticated user
credential failure
consent handle expired/reused/tampered
deny
lost navigation after successful login
~~~

Follow provider typed error guidance; never redirect to an unvalidated client URI.

# Tests

Use real Better Auth PostgreSQL session behavior plus real provider OAUTH_KV behavior and Playwright/browser-generated form semantics.

Do not manually synthesize Origin as browser proof.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/auth test:unit
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm test:auth:browser
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update Auth architecture/browser-auth docs to state Better Auth owns identity/session while Cloudflare provider owns MCP OAuth authorization/grants/tokens.

# Acceptance criteria

- [x] public authorization endpoint is Cloudflare-provider owned;
- [x] Better Auth session supplies the user identity only;
- [x] current sign-in/signup UX continues through OAuth;
- [x] provider consent transaction helpers replace Better Auth OAuth continuation plumbing;
- [x] safe consent displays client/scopes/redirect/CIMD identity details;
- [x] approve/deny and error redirects follow provider trust rules;
- [x] ChatGPT-shaped CIMD browser authorization passes;
- [x] DCR confidential/public authorization remains green;
- [x] Platform verifier is intentionally unchanged;
- [x] focused/browser/full gates pass.

# Stop condition

Stop when Auth publicly issues Cloudflare-provider authorization codes/tokens through the existing human identity UX.

Do not migrate Platform token validation or delete Better Auth OAuth schema yet.

# Non-goals

~~~text
- No Platform OAuthResourceServer migration
- No Better Auth account/session replacement
- No legacy schema cleanup
- No development deployment
- No consent auto-skip
~~~

# Completion report

Report exactly:

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Better Auth identity bridge:
Consent transaction model:
CIMD/DCR browser proof:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~


## Implementation evidence — 2026-10-04

Implemented:
- Root discovery and `/oauth/*` use the existing Cloudflare authorization server. `/authorize` bridges a real Better Auth human session to provider consent; `/consent` accepts only the provider handle and decision.
- Credential pages preserve/revalidate a bounded original query without sending OAuth fields into Better Auth credential handlers. Existing shared presentation, CSP, same-origin POST policy and callback-navigation document remain.

Engineering evidence:
- Authoritative path reused: `createOAuthAuthorizationServer` + provider helpers; `createAuth` + existing credential/admission/session behavior; shared React SSR credential UI.
- Invariants/atomicity/concurrency model: encrypted ten-minute provider KV transaction and independent per-transaction host-only binding cookie; sequential replay fails after consumption. No VibeEasy OAuth records, custom token/code issuance or custom KV transaction protocol. Provider KV consumption is the pinned helper's read/delete behavior; this evidence does not claim globally atomic consumption of simultaneous duplicate POSTs.
- Config/constant ownership: existing 64 KiB encoded form cap also bounds query bytes before parsing; shared `agentScopes` descriptions reject unsupported scopes. Provider owns cookie/transaction/token lifetimes. No new environment variable or secret. Miniflare/esbuild are pinned test dependencies matching the installed toolchain.
- Applicable rules and proof: actual PostgreSQL identity/admission, actual workerd KV/crypto/Hyperdrive and native Chromium submissions; only external CIMD bytes/callbacks are substituted. Added lint ownership for new Auth fixtures/configs.
- Shortcuts avoided: no reconstructed consent request/scopes from forms, implicit approval, custom OAuth validator, parent-domain cookie, CSP relaxation, mocked PostgreSQL or mocked provider protocol.

Research:
- Checked current official [authorization-server reference](https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/authorization-server.md), [consent helpers](https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/consent-page.md), Cloudflare Workers best practices and OpenAI plugin authentication docs against pinned provider 1.2.1 source/types.
- Confirmed `/authorize`, typed errors with trusted redirect context, ConsentDescription fields, encrypted browser-bound handle and provider cookies. Checked installed Miniflare 5 types/source for worker manifest/Hyperdrive/KV/outbound setup; current upstream README still describes older constructor examples, so the pinned supported types govern this fixture.

Better Auth identity bridge:
- Signup/login and admitted personal Workspace lifecycle stay authoritative. Lost navigation recovers by inspecting the established session and returning to the revalidated authorization request; no repeated signup is required.

Consent transaction model:
- React escapes client metadata; presentation includes requested scopes, redirect host, CIMD publisher domain/self-registration notice and loopback warning. Approval uses only stored provider request state; denial preserves state/issuer. Provider binding cookies are preserved/cleared and anti-framing headers coexist with the stronger existing CSP.

CIMD/DCR browser proof:
- Chromium passed ChatGPT-shaped CIMD and synthetic public/confidential DCR login → explicit consent → approve/deny → owned callback → actual provider token exchange. Browser-generated Origin/Referer, CSP, cookie attributes/clearance, long/repeated continuation parameters, safe metadata, returning-user consent, admitted/denied signup and signup recovery-to-token exchange passed.

Tests:
- Auth unit: 14 tests passed.
- Auth integration: 28 tests across 5 files passed; strengthened six-case provider page suite additionally passed token-exchange negative matrices.
- Platform retained legacy verifier: 2 tests passed; local OAuth-to-MCP fixture: 1 test passed.
- Browser acceptance: passed, including final strengthened signup callback/token proof.
- Final `corepack pnpm check`: passed, 26/26 Turbo tasks and 1,077 tests, plus live local-D1/static checks. `git diff --check` passed. Final docs/queue link validation passed after closeout.

Failure/recovery evidence:
- Local failure for unknown client/invalid redirect/CIMD outage; trusted scope/resource/PKCE errors preserve error/state/issuer redirects. Wrong verifier/secret/redirect/resource and code reuse fail. Tampered, unbound and reused handles fail locally; missing human session fails. Verified ten-minute KV expiration metadata and deterministic missing-record expiry boundary (no ten-minute sleep).
- Initial full gate found the local LLM fixture still using the superseded native envelope; corrected it to actual legacy SDK continuation, retaining real JWT-to-MCP proof. A subsequent full run passed all test/typecheck tasks but failed final formatting on the modified LLM Vitest config; corrected that file. No timeout increase or blanket retry was added.

Provider/cloud/AX evidence:
- Local actual Cloudflare provider/workerd and Chromium proof only. No cloud deployment, hosted ChatGPT acceptance or real CIMD network claim; hosted cutover remains Task 241. Agent tool semantics are unchanged; no AX change is required.

Docs impact:
- Updated architecture, code architecture, configuration, local development and testing docs to describe the Auth public provider flow and the intentionally incomplete Platform migration.

Deviations from task:
- `/authorize` owns GET consent presentation; `/consent` is POST-only. No legacy GET alias is retained.
- Browser acceptance now runs the whole Auth Worker in workerd with real KV/Hyperdrive rather than importing Hono into Node. The old JWT resource browser assertions belong to the separately retained actual legacy SDK verifier/fixture tests until Task 239; no mock replaces their token or MCP path.

Follow-ups intentionally not done:
- Tasks 239–241: Platform validation, Better Auth OAuth/plugin/schema/config retirement, local LLM/cloud acceptance migration and coordinated development deployment/hosted ChatGPT proof. No database reset, production change or consent auto-skip.
