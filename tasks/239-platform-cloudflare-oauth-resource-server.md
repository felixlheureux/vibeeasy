# Task 239 — Platform Cloudflare OAuth Resource Server

**Status:** Complete — 2026-10-04; local deterministic/workerd/browser proof passed, no deployment.

**Priority:** P0
**Parent:** [229 — ChatGPT-First CIMD OAuth Interoperability](229-chatgpt-first-class-cimd-auth.md)
**Depends on:** [238 — Better Auth Identity with Cloudflare OAuth Authorization and Consent](238-better-auth-identity-cloudflare-oauth-consent.md)
**Successor:** [240 — Retire Better Auth MCP OAuth](240-retire-better-auth-mcp-oauth.md)

## Task-size gate — must pass before implementation

One outcome: replace Platform's Better Auth JWT/JWKS MCP bearer-token verifier with Cloudflare `OAuthResourceServer` plus Auth Worker `validateToken()` over the existing Service Binding.

~~~text
[x] Auth already issues Cloudflare-provider tokens
[x] this task owns Platform MCP resource authentication/challenges only
[x] per-tool scope policy remains VibeEasy-owned
[x] Better Auth OAuth cleanup remains Task 240
[x] no hosted deployment
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Current:

~~~text
POST /mcp
→ @better-auth/mcp createMcpProtectedRequestHandler
→ issuer/audience/JWKS validation
→ Better Auth claims
→ Principal
→ VibeEasy tool runner scope checks
→ MCP server
~~~

Target:

~~~text
OAuthResourceServer
→ RFC 9728 metadata + Bearer challenge
→ env.AUTH.validateToken(resource, token)
→ Auth OAuthAuthorizationServer.validateToken
→ ctx.props + ctx.auth
→ Principal
→ VibeEasy tool runner scope checks
→ MCP server
~~~

## B. Known-good repository pattern

Reuse Cloudflare's documented split-worker resource-server pattern, the existing AUTH Service Binding, current request-owned DB lifecycle, and existing MCP server/tool registry.

## C. State, race, and retry model

~~~text
valid token → verified props/scope/audience
invalid/expired/revoked token → provider 401 challenge
Auth binding unavailable → 503, never anonymous fallback
stream disconnect → existing tool-settlement semantics remain unchanged
~~~

## D. Trust and data-boundary model

Only provider-verified `ctx.props.userId` and `ctx.auth.scope` become application control data. Client IDs and raw tokens remain protocol/internal and never establish Project ownership.

## E. External guarantees vs observations

Re-check the exact pinned Cloudflare provider API. Current docs say `OAuthResourceServer` publishes RFC 9728 metadata, owns Bearer challenges, passes its canonical resource to the validator, enforces returned audience, and supports Auth Worker validation over a Service Binding.

## F. Configuration and constant ownership

Retire Platform coordinates used only by Better Auth JWT/JWKS verification, including `AUTH_JWKS_URL`. Keep one canonical Auth issuer URL and MCP resource URL.

## G. Applicable contract/developer rules

~~~text
MCP protected resource → OAuthResourceServer
Auth validation → existing AUTH Service Binding
per-tool authorization → existing createMcpToolRunner + agentScopes
Principal → provider props.userId after successful validation
testing → real workerd Service Binding + current MCP tests
~~~

## Goal

Make Platform MCP authentication use Cloudflare `OAuthResourceServer` and Auth Worker token validation instead of Better Auth JWT/JWKS plumbing.

## Why now / dependency

Task 238 switches issuance to Cloudflare-provider tokens. Platform must validate those tokens through the matching provider authority before the old Better Auth OAuth stack can be removed.

## Required context

~~~text
AGENTS.md
docs/architecture.md
docs/code-architecture.md
docs/testing.md
tasks/237-cloudflare-oauth-provider-foundation.md
tasks/238-better-auth-identity-cloudflare-oauth-consent.md
apps/platform/src/mcp/server.ts
apps/platform/src/mcp/runner.ts
apps/platform/src/mcp/resource-server.test.ts
apps/platform/src/http/api.ts
apps/platform/src/env.ts
apps/platform/wrangler.jsonc
~~~

## Current implementation / starting map

`apps/platform/src/mcp/server.ts` currently imports `createMcpProtectedRequestHandler` from `@better-auth/mcp`, computes issuer/JWKS URLs, and monkey-patches `globalThis.fetch` so JWKS calls use the Auth Service Binding. All of that should disappear.

## Locked decisions / invariants

~~~text
- Cloudflare OAuthResourceServer owns bearer extraction/challenges/resource metadata
- Auth Worker Service Binding owns token validation
- Platform does not verify JWT/JWKS directly
- no globalThis.fetch monkey patch
- VibeEasy per-tool scope checks remain authoritative
- Project ownership checks remain unchanged
- human REST session verification remains Better Auth
~~~

## Implementation decisions still open

~~~text
- exact handler adapter around existing handleMcp
- minimum requiredScopes advertised for basic MCP access
- whether hand-written RFC 9728 route in api.ts is deleted or delegated
~~~

Do not advertise every tool scope as mandatory just because the catalogue contains them.

## Scope

This task includes the resource-server wrapper, AUTH binding validation, Principal/scope mapping, provider-owned metadata/challenges, and removal of Better Auth MCP verifier plumbing.

### Expected to change

~~~text
apps/platform/src/mcp/server.ts
apps/platform/src/mcp/resource-server.test.ts
apps/platform/src/http/api.ts
apps/platform/src/env.ts/types
apps/platform/package.json
Platform Wrangler generated config/types if needed
~~~

### May change if required

~~~text
apps/platform/src/mcp/runner.ts
MCP fixtures
docs/architecture.md
docs/code-architecture.md
~~~

### Do not change in this task

~~~text
Better Auth human session verifier
Auth OAuth issuance/consent
Better Auth PostgreSQL schema
Project/tool business authorization
deployment
~~~

## External research questions

1. Which `requiredScopes` should be advertised for basic MCP access?
2. Should provider `insufficientScope()` replace or complement the existing per-tool scope error path?
3. What exact Service Binding type should Auth export for `validateToken`?
4. Does the provider require the original request URL unchanged for metadata/resource validation?

# Engineering proof obligations

~~~text
unauthenticated /mcp → 401 + correct resource_metadata
valid token/exact resource → verified Principal + scopes
expired/revoked/unknown token → 401
wrong audience/resource → 401
Auth binding unavailable → 503
missing operation scope → no tool action
valid token still cannot bypass Project ownership
streaming response keeps existing DB/tool settlement behavior
~~~

# Implementation playbook

## Milestone 1 — OAuthResourceServer wrapper

Wrap the existing MCP handler with provider resource-server validation and provider-owned RFC 9728 metadata/challenges.

## Milestone 2 — Service Binding identity/scope integration

Map `validateToken` props/scope into the current Principal/tool runner. Remove Better Auth issuer/JWKS verifier and fetch monkey patch.

## Milestone 3 — workerd/full proof

Run split-worker binding tests, MCP protocol tests and the full deterministic gate.

# Cross-cutting implementation rules

~~~text
- no local token/JWT verifier
- no JWKS fetch
- no global fetch monkey patch
- no scope/Project authorization weakening
- no human REST session migration
~~~

# Failure / recovery cases to implement

~~~text
missing bearer token
invalid/expired/revoked token
wrong resource
Auth Service Binding failure
valid token lacking operation scope
stream cancellation after admitted tool action
~~~

# Tests

Use actual `OAuthResourceServer` behavior and a real Worker Service Binding where material. Do not mock token validation and call that provider/resource-server acceptance.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:worker
corepack pnpm test:auth:browser
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update architecture/code architecture to state Platform validates MCP tokens through the Auth authorization-server Service Binding and no longer consumes Better Auth JWT/JWKS for MCP.

# Acceptance criteria

- [x] Platform MCP uses `OAuthResourceServer`;
- [x] Auth Service Binding `validateToken` is the sole MCP token validator;
- [x] Better Auth issuer/JWKS verification is removed;
- [x] `globalThis.fetch` monkey patch is removed;
- [x] RFC 9728 metadata/challenges come from the provider;
- [x] exact audience/resource enforcement passes;
- [x] verified user/scopes feed existing Principal/tool authorization;
- [x] scope and Project ownership enforcement remain intact;
- [x] human REST session verification remains unchanged;
- [x] focused/workerd/full gates pass.

# Stop condition

Stop when Cloudflare provider owns MCP bearer/resource authentication end to end. Do not delete Better Auth OAuth plugins/tables yet.

# Non-goals

~~~text
- No Better Auth session replacement
- No Auth schema cleanup
- No development deployment
- No new tool-scope model
~~~

# Completion report

Implemented:
- Platform's request-local `OAuthResourceServer` wraps the unchanged authenticated MCP server factory, with the original request URL and real Worker execution context.
- Auth's new default WorkerEntrypoint forwards HTTP to the existing Hono router and exposes private `validateToken(resource, token)` RPC. The forwarding method was absent at task start; issuance/consent semantics were not changed.
- Platform uses the existing `AUTH` Service Binding as its sole token validator. Provider-verified `props.userId` and `auth.scope` feed Principal and the existing tool runner.
- Removed Platform Better Auth MCP verifier dependency, JWT/JWKS coordinates and global fetch interception. Auth's legacy plugins/endpoints/schema and human-session verifier remain for Task 240.

Engineering evidence:
- Authoritative path: provider resource host → Auth RPC/provider KV → neutral Principal → existing tool/application services → PostgreSQL ownership checks.
- State/concurrency: no new OAuth business state, DB transaction or shared request state. Existing MCP active-tool settlement and request-owned DB cleanup remain intact on EOF, cancellation and failure.
- Configuration: Auth origin is the canonical issuer; MCP resource remains derived from Platform URL. `AUTH_JWKS_URL` and `authJwksUrl` are retired. Generated Auth/Platform types match their Wrangler configuration; provider `AuthorizationServerBinding` types the private RPC capability without importing Auth implementation into Platform.
- Bounds/trust: raw tokens/client IDs are protocol data, never Project authorization or telemetry. No provider error payload enters public validation failures. Existing tool/output/source limits remain unchanged.
- Avoided local JWT verification, global fetch mutation, public introspection, anonymous fallback, duplicate OAuth storage, tool-body scope parsing and new runtime knobs.

Research:
- Checked pinned `@cloudflare/workers-oauth-provider` 1.2.1 declarations and implementation against the [official resource-server documentation](https://github.com/cloudflare/workers-oauth-provider/blob/main/docs/resource-servers.md), [split-worker example](https://github.com/cloudflare/workers-oauth-provider/tree/main/examples/split-workers), [changelog](https://github.com/cloudflare/workers-oauth-provider/blob/main/CHANGELOG.md), and [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/).
- Documented/pinned mechanism: provider publishes path-specific RFC 9728 metadata, checks original origin/canonical resource and validated audience/expiry, returns 401 for invalid validation and 503 for thrown validator/RPC failures.
- `requiredScopes` is advertised, not enforced. Basic discovery requires no operation scope; omit it rather than require the complete catalogue. Auth discovery/explicit consent owns available scopes. Existing per-tool scope errors remain authoritative; transport-level `insufficientScope()` is not needed for request-wide admission.

Resource-server topology:
- Provider-owned GET/HEAD/OPTIONS metadata at the exact canonical `/.well-known/oauth-protected-resource/mcp` origin/path, with no-store responses. The former hand-written root alias/cache policy is removed.
- MCP requests pass unchanged through provider authentication. Authenticated GET/DELETE retain 405; unauthenticated requests receive the provider's challenge.

Service Binding validation and failure/recovery evidence:
- Two actual bundled Workers run in one workerd/Miniflare fixture with a real `AUTH` Service Binding, local OAuth KV, Hyperdrive and migrated PostgreSQL.
- Real DCR/S256/native consent tokens authenticate MCP. Official-client two-origin discovery, Principal/scopes and unchanged human REST session identity pass.
- Missing/unknown/revoked tokens fail 401. Exact owned KV record expiry/audience faults are rejected by the real Auth provider; malformed owned KV causes a real RPC failure and safe 503. Each injected record is restored in `finally`, and subsequent valid access succeeds.
- Missing scope denies creation with the existing MCP error and zero persisted Projects. A real foreign-owned Project returns canonical `workspace.not_found`, proving membership enforcement remains in the application service.
- Real refresh/revocation pass. Existing PostgreSQL legacy-stream cancellation still proves admitted creation settles durably; unit tests prove one DB release on completion/cancellation/failure.
- Protocol/domain regression fixtures substitute only the narrow Auth capability; they are not provider acceptance. The local LLM fixture now uses both actual Workers over owned localhost HTTP listeners and the provider/native consent flow, with no legacy JWT issuance.

Tests:
- `corepack pnpm --filter @vibeeasy/platform test:unit`: 425/425 passed.
- `corepack pnpm --filter @vibeeasy/platform test:integration`: 180/180 passed.
- Focused final real split-worker OAuth proof: 8/8 passed, including the strengthened canonical ownership assertion.
- `corepack pnpm test:worker`: all seven repository worker tasks passed (Auth positive/compatibility-negative, Platform direct/CLI and starter lanes).
- `corepack pnpm test:auth:browser`: Chromium native CIMD/public/confidential consent journey passed.
- `corepack pnpm eval:ax`: 13/13 scenarios passed, zero unsafe retries; deterministic tool/domain evidence, not hosted OAuth acceptance.
- `corepack pnpm check`: final 26/26 tasks passed, 1,084 tests, type generation/typechecks, starter live D1 and static checks; no caches.
- `git diff --check`: passed.
- Initial sandbox Docker preflight required approved execution outside the sandbox. Initial new fixture failures were corrected MCP framing (`Mcp-Name`), canonical request URL and provider revocation endpoint, plus error-result assertions. The first full gate passed tests/typechecks but found two formatting/import-order errors; corrected and the complete gate reran successfully. No timeout, retry, sleep or scheduling policy changed.

Provider/cloud/AX evidence:
- Local workerd/provider-library/Service Binding/PostgreSQL and Chromium proof executed. External CIMD response bytes are substituted; fixture outbound egress otherwise fails closed.
- No real-cloud deployment, database reset, native Sandbox suite or hosted ChatGPT connection was executed; those are outside this task. Task 241 owns deployed acceptance and migration of the still-pre-cutover cloud OAuth helper/discovery assertions.

Docs impact:
- Updated `docs/architecture.md`, `docs/code-architecture.md`, `docs/configuration.md`, `docs/testing.md` and `docs/local-development.md` for the resource/identity boundary, retired coordinates, discovery and local proof.
- Queue/parent completion and Task 241 fixture handoff are recorded. Public tool schemas/business authorization remain unchanged.

Deviations from task:
- Added the minimal Auth RPC entrypoint because it did not exist; no issuance/consent migration or cleanup was combined.
- Migrated the local LLM acceptance fixture because legacy-issued JWTs can no longer authenticate Platform.

Follow-ups intentionally not done:
- Task 240: remove legacy Better Auth OAuth plugins/endpoints/PostgreSQL state and remaining obsolete dependencies.
- Task 241: migrate deployed acceptance fixtures, deploy development and prove fresh hosted ChatGPT connection; no intermediate rollout.
