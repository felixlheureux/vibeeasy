# Task 239 — Platform Cloudflare OAuth Resource Server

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

- [ ] Platform MCP uses `OAuthResourceServer`;
- [ ] Auth Service Binding `validateToken` is the sole MCP token validator;
- [ ] Better Auth issuer/JWKS verification is removed;
- [ ] `globalThis.fetch` monkey patch is removed;
- [ ] RFC 9728 metadata/challenges come from the provider;
- [ ] exact audience/resource enforcement passes;
- [ ] verified user/scopes feed existing Principal/tool authorization;
- [ ] scope and Project ownership enforcement remain intact;
- [ ] human REST session verification remains unchanged;
- [ ] focused/workerd/full gates pass.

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

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Resource-server topology:
Service Binding validation:
Scope/Principal mapping:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
