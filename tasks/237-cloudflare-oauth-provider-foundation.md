# Task 237 — Cloudflare OAuth Authorization-Server Foundation

**Priority:** P0  
**Parent:** [229 — ChatGPT-First CIMD OAuth Interoperability](229-chatgpt-first-class-cimd-auth.md)  
**Depends on:** [230 — Better Auth upgrade/audit](230-better-auth-1-7-7-upgrade-audit.md)  
**Successor:** [238 — Better Auth identity + Cloudflare OAuth authorization flow](238-better-auth-identity-cloudflare-oauth-consent.md)

## Task-size gate — must pass before implementation

This file is an executable coding-agent task, not an epic.

Verify before coding:

~~~text
[x] one dominant outcome: establish Cloudflare Workers OAuth Provider as the MCP authorization-server foundation
[x] no public OAuth cutover yet
[x] no Platform resource-server migration yet
[x] no Better Auth OAuth-table cleanup yet
[x] one storage/provider boundary: OAUTH_KV + OAuthAuthorizationServer
[x] <=3 milestones
~~~

If provisioning OAUTH_KV requires an unrelated infrastructure redesign, split only that infrastructure defect instead of widening this task.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Current MCP OAuth authority is Better Auth:

~~~text
apps/auth/src/options.ts
→ @better-auth/mcp + @better-auth/cimd
→ Better Auth OAuth routes / PostgreSQL OAuth tables
→ Platform @better-auth/mcp JWT/JWKS verification
~~~

Target foundation introduced by this task:

~~~text
@cloudflare/workers-oauth-provider
→ OAuthAuthorizationServer
→ OAUTH_KV
→ CIMD + DCR + PKCE + grants/tokens
~~~

Human identity remains:

~~~text
Better Auth
→ users/accounts/sessions
→ email/password and future social login
→ dashboard/Auth browser session
~~~

## B. Known-good repository pattern

Reuse:

~~~text
typed config ownership in @vibeeasy/config
OpenTofu-owned Cloudflare resources
generated Wrangler config/types
Auth Worker Hono routing
Service Binding-compatible WorkerEntrypoint exports
focused workerd tests before cloud acceptance
~~~

Use Cloudflare's official split authorization-server/resource-server API. Do not build a local OAuth abstraction around it.

## C. State, race, and retry model

OAuth provider state is package-owned in OAUTH_KV:

~~~text
client registrations
authorization grants
access/refresh tokens
consent transactions
~~~

VibeEasy does not duplicate those records in PostgreSQL.

This task does not expose the provider publicly yet. A failed foundation/configuration step is corrected forward; there is no dual-write between Better Auth OAuth tables and OAUTH_KV.

## D. Trust and data-boundary model

Trusted configuration:

~~~text
issuer
canonical MCP resource
scope catalogue
KV binding
compatibility flags
~~~

Untrusted:

~~~text
CIMD URL/document
DCR metadata
redirect URIs
OAuth request parameters
~~~

The Cloudflare package owns validation of those OAuth inputs.

Never log codes, tokens, secrets, consent handles or client secrets.

## E. External guarantees vs observations

Current official/current-source facts reviewed 2026-10-04:

~~~text
@cloudflare/workers-oauth-provider current repository package version: 1.2.1
split OAuthAuthorizationServer / OAuthResourceServer API is recommended
MCP 2026-07-28 supported
CIMD supported when clientIdMetadataDocumentEnabled=true
CIMD requires global_fetch_strictly_public
DCR remains supported for compatibility
S256 PKCE is built in
CIMD currently negotiates ChatGPT [none, private_key_jwt] to none because private_key_jwt assertion validation is not implemented
DCR supports none, client_secret_basic and client_secret_post
OAuth state is stored in OAUTH_KV
~~~

Re-check package version/docs before coding.

## F. Configuration and constant ownership

Add:

~~~text
OAUTH_KV
→ Cloudflare KV binding owned by Auth infrastructure

global_fetch_strictly_public
→ committed Auth Worker compatibility flag

issuer/resource/scopes
→ derived/canonical config, not new secrets
~~~

Do not invent configurable OAuth timeouts unless the provider exposes a required supported option and VibeEasy has a concrete policy need.

BETTER_AUTH_SECRET remains owned by Better Auth human identity/session behavior.

## G. Applicable contract/developer rules

~~~text
External dependency
→ exact @cloudflare/workers-oauth-provider release + official source/docs
→ pinned package and focused tests

Infrastructure coordinate
→ OpenTofu + generated Wrangler config
→ exact OAUTH_KV binding, no manually pasted production IDs

Auth boundary
→ Auth Worker owns authorization server
→ Platform remains resource server

Testing
→ real workerd/KV binding where provider behavior is material
~~~

---

## Goal

Introduce a fully configured Cloudflare OAuthAuthorizationServer foundation in the Auth Worker, backed by OAUTH_KV and safe CIMD networking, without switching public OAuth traffic yet.

## Why now / dependency

Task 231 proved that hand-built node:tls IP pinning is not a viable Workers path. Cloudflare's own OAuth provider is specifically designed for remote MCP OAuth on Workers and uses global_fetch_strictly_public as the platform SSRF boundary.

This task replaces custom OAuth plumbing with the provider foundation required by Tasks 238–241.

## Required context

Read:

~~~text
AGENTS.md
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
docs/testing.md
docs/external-dependency-research.md
tasks/229-chatgpt-first-class-cimd-auth.md
tasks/230-better-auth-1-7-7-upgrade-audit.md
tasks/231-worker-safe-cimd-metadata-transport.md
apps/auth/src/index.ts
apps/auth/src/auth.ts
apps/auth/src/options.ts
apps/auth/wrangler.jsonc
apps/auth/scripts/wrangler-config.ts
apps/auth/package.json
packages/config/src/contract.ts
infra/**
~~~

Official/current:

~~~text
https://github.com/cloudflare/workers-oauth-provider
https://developers.cloudflare.com/changelog/post/2026-10-01-workers-oauth-provider-1x/
https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/authorization-server.md
https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/resource-servers.md
https://developers.openai.com/plugins/build/auth
~~~

## Current implementation / starting map

Better Auth 1.7.7 is current and remains the human identity/session authority. Its MCP/CIMD plugins are still active.

No OAUTH_KV binding currently exists.

Auth Worker compatibility flags currently include nodejs_compat but not global_fetch_strictly_public.

## Locked decisions / invariants

~~~text
- Better Auth remains human identity/session authority
- Cloudflare Workers OAuth Provider becomes MCP OAuth protocol authority
- use split OAuthAuthorizationServer architecture
- CIMD enabled
- DCR retained for compatibility
- ChatGPT CIMD uses provider negotiation; do not require private_key_jwt when none is mutually supported
- OAUTH_KV is the provider's OAuth state store
- no custom CIMD network transport
- no custom OAuth storage adapter
- no public route cutover in this task
~~~

## Implementation decisions still open

~~~text
- exact provider factory/module name
- exact KV namespace resource naming through existing environment conventions
- whether Auth default export becomes WorkerEntrypoint now or in Task 239, provided existing fetch Service Binding behavior remains intact
- exact provider TTL defaults after current docs review
~~~

## Scope

This task includes:

~~~text
provider dependency
provider factory/config
OAUTH_KV infrastructure/binding
global_fetch_strictly_public
generated Worker types
isolated provider discovery/CIMD/DCR tests
~~~

### Expected to change

~~~text
apps/auth/package.json
apps/auth/src provider/config module
apps/auth/wrangler.jsonc
apps/auth/scripts/wrangler-config.ts
packages/config/src/contract.ts if binding/config ownership requires it
infra Cloudflare KV resources/outputs
generated Worker config/types/tests
pnpm-lock.yaml
~~~

### May change if required

~~~text
apps/auth/src/index.ts for a non-public provider composition seam
infra docs
docs/configuration.md
docs/architecture.md
~~~

### Do not change in this task

~~~text
public /authorize/token/register routing
current Better Auth OAuth plugins/routes
Auth sign-in/consent flow
Platform MCP token validation
PostgreSQL Auth schema
development deployment
~~~

## External research questions

Before coding answer:

1. What is the current stable workers-oauth-provider release?
2. What exact compatibility-date/flag requirements apply to CIMD fetch and Cache API?
3. What token/client/grant TTL defaults are current in that release?
4. What exact DCR methods are supported and how does current ChatGPT-style CIMD negotiate?
5. What OpenTofu/Wrangler pattern should own the KV namespace in this repository?

Record exact official source and implementation consequence.

---

# Engineering proof obligations

Provider construction:

~~~text
canonical issuer/resource/scopes accepted
CIMD truthfully advertised only with required compatibility flag
DCR endpoint capability present in provider configuration
S256 advertised/enforced by provider
~~~

CIMD:

~~~text
ChatGPT-shaped metadata [none, private_key_jwt]
→ provider negotiates none
→ no JWKS/private_key_jwt fetch required
~~~

DCR:

~~~text
none works
client_secret_post works
unsupported metadata fails closed
~~~

Infrastructure:

~~~text
OAUTH_KV exists through canonical infra/config
generated types expose binding
no OAuth provider secret is added
~~~

## Implementation playbook

### Milestone 1 — dependency + infra/config foundation

Add the pinned provider dependency, OAUTH_KV resource/binding and global_fetch_strictly_public through canonical owners.

Gate:

~~~bash
corepack pnpm config:scan
corepack pnpm --filter @vibeeasy/auth typecheck
~~~

### Milestone 2 — OAuthAuthorizationServer factory

Create one Auth-owned provider instance/factory with canonical issuer, MCP resource, agentScopes + offline_access, CIMD enabled and DCR compatibility configured.

Do not route production requests to it yet.

### Milestone 3 — isolated workerd/provider proof

Prove discovery, ChatGPT-shaped CIMD negotiation, DCR none/client_secret_post, PKCE metadata and KV-backed state using provider-level tests.

~~~bash
corepack pnpm --filter @vibeeasy/auth test:unit
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm check
~~~

# Cross-cutting implementation rules

~~~text
- no custom OAuth framework
- no custom CIMD fetcher
- no raw KV records outside provider APIs
- no hard-coded provider resource IDs
- no public cutover
- no Better Auth identity replacement
~~~

# Failure / recovery cases to implement

~~~text
missing OAUTH_KV binding
missing global_fetch_strictly_public
invalid provider issuer/resource
CIMD metadata fetch/validation failure
DCR unsupported method
KV/provider failure
~~~

Use provider-native typed errors/wire behavior where available.

# Tests

Use real provider APIs and a real Workers KV binding under workerd for provider behavior. Mocks may cover pure local config mapping only.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm --filter @vibeeasy/auth test:unit
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm config:scan
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update architecture/configuration docs to record the new MCP OAuth provider/storage boundary, but state that public routing still uses the old path until Task 238.

# Acceptance criteria

- [ ] workers-oauth-provider is pinned and owned by Auth;
- [ ] OAUTH_KV is provisioned/configured through canonical infrastructure;
- [ ] global_fetch_strictly_public is enabled for Auth;
- [ ] OAuthAuthorizationServer is configured for exact issuer/resource/scopes;
- [ ] CIMD and DCR capabilities pass isolated provider tests;
- [ ] ChatGPT-shaped CIMD negotiates to supported none without custom transport;
- [ ] DCR client_secret_post remains supported;
- [ ] Better Auth human identity/session behavior is untouched;
- [ ] no public OAuth cutover occurs;
- [ ] focused/full deterministic gates pass.

# Stop condition

Stop when the provider foundation is green and ready for the browser authorization cutover.

Do not migrate public OAuth routes or Platform validation.

# Non-goals

~~~text
- No Better Auth identity replacement
- No public OAuth cutover
- No Platform resource-server migration
- No schema cleanup
- No development deployment
- No private_key_jwt implementation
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
Pinned provider version:
OAUTH_KV ownership:
CIMD/DCR capability proof:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
