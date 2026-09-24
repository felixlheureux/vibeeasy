# Task 57 — Two-Origin OAuth Protected-Resource Contract

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: prove and harden the separated auth-origin OAuth authorization server → platform-origin MCP protected-resource flow.

```text
- auth Worker metadata/token issuance + platform resource-server validation
- <=3 milestones
- one protocol/recovery model
- no client-registration work
```

## Goal

Make the deployed auth/platform topology satisfy the current MCP OAuth contract with PKCE, protected-resource discovery, resource binding, issuer validation, and fail-closed token rejection.

## Why now / dependency

Depends on Tasks 46 and 56. Tasks 58–59 add compatibility mechanisms only after the core two-origin flow works.

## Required context

Read:

```text
tasks/24-closed-beta-access-and-personal-workspace.md
tasks/46-separate-auth-worker.md
tasks/TEMPLATE.md engineering-quality gate
docs/agent-interface.md
docs/testing.md
docs/external-dependency-research.md
apps/auth/**
apps/platform/src/mcp/**
apps/platform/src/http/session-verifier.ts or current equivalent
packages/protocol MCP/auth schemas if present
```

## Current implementation / starting map

Reuse Task-46 authorization-server/JWKS/resource-server boundaries. Inspect current MCP protected-resource metadata, token verifier, and official client tests before editing.

Do not collapse the two-origin topology merely because a Better Auth helper can host authorization-server and protected-resource behavior in one process.

## Current upstream research — revalidate before implementation

As of MCP `2026-07-28` and current Better Auth 1.7 guidance:

```text
- MCP SDK v2 is the stable line for the 2026-07-28 protocol;
- protected resources publish RFC 9728 Protected Resource Metadata;
- authorization servers publish RFC 8414 metadata;
- authorization code clients use PKCE S256;
- resource indicators/resource-bound tokens follow RFC 8707 semantics;
- authorization responses should include RFC 9207 `iss`, and clients validate it before redeeming the code;
- MCP 2026-07-28 is stateless at the protocol layer; auth correctness must not depend on hidden MCP session state;
- Better Auth's OAuth provider supports resource-bound JWT access tokens and exact redirect validation;
- Better Auth/MCP documentation recommends MCP SDK v2 and the 2026-07-28 profile.
```

Authoritative sources to re-check:

```text
MCP 2026-07-28 authorization specification / SDK v2 docs
RFC 9728 Protected Resource Metadata
RFC 8414 Authorization Server Metadata
RFC 8707 Resource Indicators
RFC 7636 PKCE
RFC 9207 Authorization Server Issuer Identification
Better Auth OAuth 2.1 Provider + MCP docs for pinned 1.7.x
```

## Locked decisions / invariants

```text
- auth Worker owns OAuth authorization/token/JWKS/authorization-server metadata;
- platform `/mcp` is the protected resource;
- resource identifier is the canonical platform MCP resource URL, not the auth origin;
- platform validates auth-issued JWTs locally through canonical issuer/JWKS semantics;
- product authorization remains in platform application services;
- PKCE S256, issuer, scope, expiry, signature, and resource/audience validation fail closed;
- refresh does not broaden granted scope/resource;
- unauthenticated requests receive standards-compliant discovery/challenge behavior without leaking token details;
- no permanent account-wide API key.
```

## Implementation decisions still open

```text
- exact current MCP SDK v2/Better Auth helper APIs after inspecting pinned packages;
- exact claim representation used by Better Auth for resource-bound access tokens;
- whether protected-resource metadata is emitted by current SDK helper or a small platform-owned route;
- exact focused integration fixture shape.
```

## Scope

### Expected to change

```text
apps/auth OAuth metadata/config/tests
apps/platform MCP protected-resource/resource-server validation/tests
small metadata/config adapters if required
```

### Do not change in this task

```text
DCR
CIMD network transport
admission persistence
project APIs
hosted-client certification
MCP application-service semantics unrelated to auth
```

## External research questions

Before coding verify against pinned MCP SDK v2 + Better Auth source/types:

```text
1. What exact protected-resource metadata/challenge shape does MCP 2026-07-28 require for a remote resource?
2. What exact resource identifier must be sent in authorize/token/refresh requests and represented in Better Auth tokens?
3. What claims must platform verify locally in addition to JWT signature/issuer/expiry?
4. How does refresh preserve resource and granted scope in the pinned Better Auth implementation?
5. Does any helper assume the authorization server and protected resource share an origin? If so, keep VibeEasy's two-origin invariant and implement the standards-compliant split explicitly.
6. What current protocol-version headers/client path should integration tests use so they prove the 2026-07-28 flow rather than a legacy fallback?
```

Record the exact official/spec/source conclusion before editing.

## Engineering proof obligations

Prove through the real auth/platform transport path:

```text
- unauthenticated `/mcp` produces the expected authorization discovery/challenge path;
- protected-resource metadata points only to the intended auth issuer;
- valid authorization-code + PKCE flow obtains a token for the canonical platform resource;
- wrong issuer/resource/audience/signature/expiry/scope is rejected before application service execution;
- refresh cannot increase scope or switch protected resource;
- auth acceptance does not depend on sticky MCP session state;
- local JWKS validation uses the canonical issuer/JWKS source and bounded caching behavior already established by Task 46.
```

A direct call to the token verifier is not sufficient proof of the public OAuth/MCP contract.

# Implementation playbook

## Milestone 1 — metadata + challenge contract

### Deliverable

Platform publishes current RFC 9728 protected-resource metadata/challenge semantics referencing the canonical Auth Worker authorization server; Auth Worker publishes canonical authorization-server metadata/JWKS.

### Implementation direction

Use official MCP SDK/Better Auth mechanisms where they support the two-origin topology. Do not invent a VibeEasy-specific discovery document.

### Validate before continuing

Exercise the built/local Worker HTTP path and official/current MCP client discovery where practical. Assert exact canonical issuer/resource URLs and no legacy wrong-origin fallback.

**Gate:** fix metadata/discovery before testing token issuance.

## Milestone 2 — authorization-code/PKCE/resource integration

### Deliverable

A real authorization-code flow using PKCE S256 obtains a token bound to platform `/mcp` through Auth Worker handlers.

### Implementation direction

Use the current SDK/client APIs. Do not manufacture JWTs inside the acceptance test as the only success proof.

### Validate before continuing

Valid flow succeeds; missing/wrong PKCE, resource switching, scope expansion, redirect mismatch, and issuer mismatch fail through the public protocol path.

## Milestone 3 — platform resource-server rejection matrix + refresh

### Deliverable

Platform verifies the complete local JWT/resource contract before MCP application behavior executes, and refresh retains the authorized resource/scope.

### Validate before continuing

Use negative tokens/flows that each violate one invariant; assert canonical auth errors/challenges rather than provider exception prose.

# Failure / recovery cases to implement

```text
missing bearer token / discovery challenge
wrong issuer
wrong resource/audience
expired/not-yet-valid token if applicable
bad signature / unknown key
insufficient scope
resource or scope expansion on refresh
authorization response issuer mismatch
PKCE mismatch
```

# Tests

Use official/current MCP client APIs and real Better Auth handlers where practical. Do not direct-call application services and call it OAuth acceptance.

Keep normal CI deterministic; use local Worker/auth integration without external SaaS.

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm check:architecture
corepack pnpm check
```

Run the configured auth-origin → platform-origin real-cloud smoke when this task owns/deploys the required environment; if unavailable, report it as unavailable rather than passing it implicitly.

# Documentation impact

Update durable OAuth topology/version/profile docs when verified current behavior changes them. Do not document DCR/CIMD choices here.

# Acceptance criteria

- [ ] RFC 9728 protected-resource metadata + OAuth authorization-server metadata represent the two-origin topology correctly;
- [ ] authorization code + PKCE S256 works through the real handlers;
- [ ] resource-bound token works against canonical platform `/mcp`;
- [ ] invalid issuer/resource/signature/expiry/scope fails before product execution;
- [ ] refresh cannot broaden scope/resource;
- [ ] platform does not host Better Auth authorization-server endpoints or depend on hidden MCP session state;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when the core OAuth protected-resource flow is proven independently of DCR/CIMD compatibility.

# Non-goals

```text
- No DCR.
- No CIMD fetching.
- No hosted-vendor certification.
- No proprietary auth token format.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- public OAuth/MCP path exercised:
- claims/resource invariants verified:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
