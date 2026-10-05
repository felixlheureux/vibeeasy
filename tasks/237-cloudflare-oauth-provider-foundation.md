# Task 237 — Cloudflare OAuth Authorization-Server Foundation

**Status:** Complete — 2026-10-04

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

- [x] workers-oauth-provider is pinned and owned by Auth;
- [x] OAUTH_KV is provisioned/configured through canonical infrastructure;
- [x] global_fetch_strictly_public is enabled for Auth;
- [x] OAuthAuthorizationServer is configured for exact issuer/resource/scopes;
- [x] CIMD and DCR capabilities pass isolated provider tests;
- [x] ChatGPT-shaped CIMD negotiates to supported none without custom transport;
- [x] DCR client_secret_post remains supported;
- [x] Better Auth human identity/session behavior is untouched;
- [x] no public OAuth cutover occurs;
- [x] focused/full deterministic gates pass.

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

## Execution evidence — 2026-10-04

Implemented: Auth owns exact `@cloudflare/workers-oauth-provider` 1.2.1 and one `createOAuthAuthorizationServer` factory. It consumes only the generated Auth issuer/resource/KV bindings, uses the shared scope catalogue plus `offline_access`, enables CIMD and provider-native DCR, and remains outside public routing. Generated types/configuration include `OAUTH_KV` and the committed strict-public flag. The existing deploy launcher resolves the KV coordinate from OpenTofu only for Auth.

Engineering evidence:

- Authoritative path reused: official split authorization-server API, Auth composition, `@vibeeasy/config`, OpenTofu outputs and generated Wrangler/types; existing Better Auth routes and Platform verifier remain intact.
- Invariants/atomicity/concurrency model: the provider owns protocol records and cryptography in KV; no PostgreSQL duplicate, custom storage or additional OAuth state machine. The factory holds no request state. Failure injection rejects the KV write without a successful registration or persisted client. KV proof is local; it does not establish cross-region consistency or exactly-once token consumption.
- Config/constant ownership: `VIBEEASY_OAUTH_KV_ID` is Auth-owned, derived from OpenTofu and binding-only. Local/types generation uses local KV even if a deployed ID is present; deployment rejects absent, invalid and placeholder IDs before writing output. Issuer/resource/scopes reuse canonical owners. No new secret or timing knob.
- Applicable contract/frontend/developer rules and proof: real workerd/KV/crypto under the existing shared zero-retry Worker policy; external metadata bytes alone are substituted, unexpected egress including JWKS fails. Root ownership audits include both new runtime configurations and the preserved explicit Task 231 egress lane. Biome includes the new source/tests/config owner.
- Shortcuts explicitly avoided: no public cutover, custom CIMD fetcher, auth-method rewrite, raw KV layout access, vendor patch, JWKS verifier, PostgreSQL OAuth duplicate, deployment, timeout increase or weakened test.

Research:

- Dependency/capability: Cloudflare Workers OAuth Provider. Pinned version/runtime: 1.2.1, workerd 1.20260921.1, compatibility date 2026-09-21. The npm stable version and repository package version both reported 1.2.1. Reviewed the [official provider repository](https://github.com/cloudflare/workers-oauth-provider), [authorization-server reference](https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/authorization-server.md), [resource-server reference](https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/resource-servers.md), [v1 changelog](https://developers.cloudflare.com/changelog/post/2026-10-01-workers-oauth-provider-1x/), [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/), [compatibility flags](https://developers.cloudflare.com/workers/configuration/compatibility-flags/), and [OpenAI authentication guidance](https://developers.openai.com/plugins/build/auth), then inspected installed source/types. Task assumptions remain valid: use the split API and strict-public flag, not custom transport. CIMD's fetch cache option requires date >=2024-11-11; the existing date qualifies.
- Pinned behavior: CIMD implements public `none` negotiation from ChatGPT-shaped `[none, private_key_jwt]`; private-key-only metadata fails. DCR supports `none`, `client_secret_basic` and `client_secret_post`; explicit methods are enforced. Public clients require S256, while confidential clients may omit PKCE upstream; this foundation's successful exchanges all exercise S256. Browser authorization policy belongs to Task 238.
- Defaults from pinned source/types: access token 3,600 seconds; refresh/grant lifetime 30 days; DCR registration 90 days with renewal; pending authorization code/grant KV TTL 600 seconds. Retained provider defaults, with no explicit-undefined lifetime options or custom overrides.
- Infrastructure capability: [Cloudflare provider 5.23.0 KV schema](https://github.com/cloudflare/terraform-provider-cloudflare/blob/v5.23.0/docs/resources/workers_kv_namespace.md) uses `cloudflare_workers_kv_namespace` with account/title and stable ID. Canonical namespace titles are `oauth-dev` / `oauth-prd`; no manually pasted IDs.
- Logging limitation observed: provider 1.2.1 emits CIMD and some renewal/revocation warnings outside `onError`. The hook suppresses its default OAuth wire-error logger only. Auth retains disabled observability/log collection and the foundation is not publicly mounted. Review this upstream logging boundary before enabling collection during cutover; do not claim the hook suppresses every provider diagnostic.

Pinned provider version: **1.2.1**, exact Auth manifest and lockfile; no unrelated dependency upgrade.

OAUTH_KV ownership: OpenTofu's `cloudflare-platform` module, exported through both environment roots as `oauth_kv_id`, destruction protected. The reviewed development-only plan created exactly one `oauth-dev` namespace (one added, zero changed/deleted). A subsequent full development plan refreshed the namespace and reported **no changes**. Production declaration/outputs were added but no production plan/apply or resource mutation occurred. No Worker was deployed and no protocol state was migrated.

CIMD/DCR capability proof: 15 isolated workerd tests passed, including discovery/scopes/S256, KV-backed DCR public/confidential registration and real code/token exchanges, audience validation, ChatGPT-shaped negotiation/exchange with no JWKS egress, missing/plain PKCE, unsupported DCR metadata, CIMD fetch/validation/private-only failure, missing KV, invalid issuer/resource, KV write outage and missing strict-public flag. The negative runtime truthfully advertises CIMD false and rejects lookup before fetching.

Tests: Auth unit **14/14**, PostgreSQL integration **24/24**, workerd **15/15**; focused lane/config generation regressions **8/8**. OpenTofu development validation and recursive format check passed. Final `corepack pnpm check` passed: **1,073 tests in 134 files**, all typechecks/builds, live starter D1, architecture/conventions, Biome, docs/config and Sandbox parity; **26/26 Turbo tasks**, zero cache hits (64.7 seconds). `git diff --check` passed.

Failure/recovery evidence: initial workerd assertions were corrected to the pinned discovery method order and missing-flag thrown error. Auth typing also exposed the preserved Task 231 TLS probe's unsupported `signal` property; its existing four-second cancellation now destroys the owned socket directly, without changing the observation budget or reviving that abandoned transport. The first full check reached the root ownership audit and revealed its missing explicit egress owner; the owner was added. The next full check passed all 1,073 tests and typechecks but stopped on existing Task 231 egress-config formatting; formatting was corrected. No timeout, retry, scheduling budget or assertion was weakened.

Provider/cloud/AX evidence: actual local provider-library/workerd/KV/crypto proof and real development namespace creation plus no-drift provider refresh. Hosted ChatGPT, deployed OAuth and AX acceptance were not run; public/tool contracts did not change. The preserved raw TLS capability probe was not rerun and its historical failure remains valid evidence.

Docs impact: updated architecture, configuration, infrastructure, naming, testing and local-development ownership docs plus infra README. They explicitly distinguish the isolated provider foundation from current public Better Auth OAuth.

Deviations from task: added a dedicated DB-free `test:worker` lane rather than placing workerd tests in the PostgreSQL integration runner; it runs in the ordinary full gate. Corrected the existing Task 231 probe typing, lane-audit omission and config formatting as required by that gate. No product scope expansion.

Follow-ups intentionally not done: Task 238 browser authorization/consent/public routing; Task 239 Platform token validation and RPC entrypoint; Task 240 old OAuth/schema removal; Task 241 development Worker deployment and fresh hosted ChatGPT acceptance. Upstream diagnostic review remains a cutover prerequisite if log collection is enabled.
