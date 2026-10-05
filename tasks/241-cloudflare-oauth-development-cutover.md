# Task 241 — Cloudflare OAuth Development Cutover and ChatGPT Acceptance

**Priority:** P0
**Parent:** [229 — ChatGPT-First CIMD OAuth Interoperability](229-chatgpt-first-class-cimd-auth.md)
**Depends on:** [240 — Retire Better Auth MCP OAuth and PostgreSQL OAuth State](240-retire-better-auth-mcp-oauth.md)

## Task-size gate — must pass before implementation

One outcome: deploy the completed Cloudflare OAuth architecture to development and prove a fresh real ChatGPT CIMD connection can authenticate and execute MCP.

~~~text
[x] implementation already complete locally
[x] owns development infra/app cutover + hosted acceptance
[x] no new architecture unless acceptance finds a concrete blocker
[x] no Gemini acceptance requirement
[x] no production rollout
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
ChatGPT
→ Platform RFC 9728 metadata
→ Auth OAuthAuthorizationServer
→ CIMD via global_fetch_strictly_public
→ provider negotiates ChatGPT to mutually supported none
→ S256 PKCE
→ Better Auth human sign-in/session
→ Cloudflare provider consent/grant/code/token in OAUTH_KV
→ Platform OAuthResourceServer
→ Auth Service Binding validateToken
→ VibeEasy Principal + per-tool scopes
→ MCP
~~~

## B. Known-good repository pattern

Use existing deployment scripts, OpenTofu outputs, cloud preflight and hosted MCP OAuth acceptance tooling. Do not manually edit provider resources.

## C. State, race, and retry model

Development OAuth state is disposable. Cut over coherently: provision OAUTH_KV/config, deploy Auth, deploy matching Platform, then create a fresh client connection. If deploy outcome is uncertain, inspect deployed release/config before retry.

## D. Trust and data-boundary model

Safe evidence may include release SHAs, public metadata URLs/client ID, status categories and safe correlation IDs. Never log cookies, codes, state, verifier, client secret, tokens, consent handle, raw KV records or credentials.

## E. External guarantees vs observations

Re-check current ChatGPT public metadata and OpenAI auth docs immediately before acceptance. Do not require `private_key_jwt` when Cloudflare provider correctly negotiates a mutually supported `none` method.

## F. Configuration and constant ownership

Prove exact development OAUTH_KV, `global_fetch_strictly_public`, canonical issuer/resource, AUTH Service Binding, and absence of old Better Auth OAuth/JWKS config.

## G. Applicable contract/developer rules

~~~text
deployment → existing deploy/infra tooling
Auth provider → real Cloudflare Worker/KV
resource validation → real Service Binding
browser → real hosted ChatGPT OAuth
MCP → real authenticated read/tool request
~~~

## Goal

Prove the Cloudflare-provider OAuth architecture works end to end in development with ChatGPT as a first-class CIMD client.

## Why now / dependency

Tasks 237–240 replace the old protocol stack locally. Parent 229 cannot close until the real hosted ChatGPT flow succeeds.

## Required context

~~~text
AGENTS.md
docs/local-development.md
docs/testing.md
docs/configuration.md
tasks/229-chatgpt-first-class-cimd-auth.md
tasks/237-cloudflare-oauth-provider-foundation.md
tasks/238-better-auth-identity-cloudflare-oauth-consent.md
tasks/239-platform-cloudflare-oauth-resource-server.md
tasks/240-retire-better-auth-mcp-oauth.md
scripts/deploy-platform.ts
scripts/mcp-oauth-host-acceptance.ts
scripts/cloud-preflight.ts
~~~

## Current implementation / starting map

No historical Better Auth OAuth connection or Gemini proof counts. Use a fresh ChatGPT connection after both development Workers and OAUTH_KV configuration are current.

## Locked decisions / invariants

~~~text
- ChatGPT CIMD is launch-critical
- none + S256 is valid/current first-class ChatGPT auth when negotiated by Cloudflare provider
- private_key_jwt is not required unless current provider/ChatGPT contract makes it required
- DCR remains compatibility
- Gemini is not a close criterion
- no production rollout
- no manual provider-state edits
~~~

## Implementation decisions still open

~~~text
- exact fresh ChatGPT connection UI flow at execution time
- whether an existing development OAUTH_KV namespace should be recreated/cleaned
- exact safe acceptance diagnostics needed
~~~

## Scope

This task includes development infra apply, Auth/Platform deployment, metadata smoke, fresh ChatGPT OAuth, authenticated MCP read, DCR compatibility smoke and safe evidence/docs.

### Expected to change

~~~text
deployment/acceptance scripts only if needed
task completion evidence
active docs for final deployed contract
~~~

### May change if required

~~~text
narrow implementation corrections discovered by hosted acceptance
cloud preflight for OAUTH_KV/provider checks
~~~

### Do not change in this task

~~~text
production
Gemini-specific workaround
new OAuth architecture
automatic checkpoint tasks 233–236
~~~

## External research questions

1. What does ChatGPT `client.json` currently advertise?
2. Does OpenAI still prefer CIMD when supported?
3. Is `global_fetch_strictly_public` still required by the pinned Cloudflare provider?
4. What provider version is actually deployed/pinned?

# Engineering proof obligations

~~~text
Platform protected-resource metadata → exact Auth issuer
Auth metadata → CIMD + S256 + correct resource/issuer
fresh ChatGPT → stable CIMD client_id → metadata fetch → sign-in → consent → callback → token exchange
authenticated tools/list succeeds
authenticated bounded read succeeds
scope + Project ownership enforced
synthetic DCR compatibility remains green
wrong/missing bearer → 401
wrong resource token → reject
foreign/missing Origin on Auth mutation → reject
~~~

# Implementation playbook

## Milestone 1 — development cutover

Task 240 regenerates the single pre-release PostgreSQL baseline without Better Auth OAuth/JWKS tables. Existing persistent local/Neon development journals are incompatible. Plan and explicitly authorize the development database reset/recreation and operator account/admission recreation before deploying consumers; Task 240 performs no persistent reset. Do not copy old OAuth clients/grants/tokens into KV.

Apply/prove OAUTH_KV/config, deploy Auth then Platform via canonical scripts, inspect exact releases/readiness.

## Milestone 2 — metadata + fresh ChatGPT OAuth

Run metadata smoke, create a fresh ChatGPT connection, and observe only safe phase/status evidence.

## Milestone 3 — MCP + compatibility closeout

Run authenticated MCP read, DCR compatibility smoke, and full deterministic gate if code changed during acceptance.

# Cross-cutting implementation rules

~~~text
- no stale connection as acceptance
- no secret logging
- no manual KV record creation
- no production
- no Gemini workaround
- no fallback to Better Auth OAuth
~~~

# Failure / recovery cases to implement

~~~text
infra/deploy response uncertain
Auth deploy succeeds but Platform deploy fails
CIMD fetch denied
consent/browser continuation fails
token exchange fails
Service Binding validation fails
MCP scope/ownership fails
~~~

Preserve safe phase evidence and fix the owning layer; never reintroduce old OAuth plumbing.

# Tests

Hosted ChatGPT evidence is mandatory. Synthetic/local tests from prior tasks are prerequisites, not substitutes.

# Verification ladder

~~~bash
corepack pnpm cloud:preflight
corepack pnpm test:mcp:oauth-host
corepack pnpm check
~~~

Plus explicit development deploy/metadata/ChatGPT acceptance using existing scripts/current product UI.

# Documentation impact

Update active architecture/local-development/testing/auth docs to the deployed split. Parent 229 closes only when docs no longer describe Better Auth as MCP OAuth issuer.

# Acceptance criteria

- [ ] development OAUTH_KV/config is exact and healthy;
- [ ] Auth and Platform deploy the intended matching architecture;
- [ ] public metadata/discovery is correct;
- [ ] fresh ChatGPT uses CIMD successfully;
- [ ] sign-in + explicit consent succeeds;
- [ ] token exchange succeeds using Cloudflare provider negotiation;
- [ ] authenticated ChatGPT MCP read succeeds;
- [ ] resource/scope/ownership enforcement remains correct;
- [ ] DCR compatibility smoke remains green;
- [ ] safe hosted evidence is recorded;
- [ ] docs reflect deployed architecture;
- [ ] parent 229 can close.

# Stop condition

Stop after real development ChatGPT acceptance and parent-229 closeout evidence. Do not proceed to production or Gemini certification.

# Non-goals

~~~text
- No production deployment
- No Gemini certification
- No private_key_jwt implementation
- No automatic checkpoint work
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Development infra/deploy:
Current ChatGPT metadata:
CIMD negotiation:
Browser OAuth result:
Authenticated MCP proof:
DCR compatibility:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~

## Task 239 handoff

Platform now validates only Cloudflare-provider tokens over Auth RPC. The deployed-cloud fixture in `tests/cloud/oauth.ts` and its discovery assertions in `tests/cloud/auth-boundary.cloud.test.ts` still target the pre-cutover deployment; migrate them to provider DCR, native consent, the Auth-origin issuer and path-specific provider metadata before cutover acceptance. They were not executed as Task 239 evidence. Platform `AUTH_JWKS_URL` and its derived coordinate are already retired; basic resource discovery advertises no mandatory operation scopes.
