# Task 68 — Preview Bootstrap and Cookie Isolation

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: bind preview authorization to canonical per-project host identity and convert signed preview URLs into a host-scoped HttpOnly bootstrap cookie flow.

```text
- preview token/bootstrap/proxy boundary
- <=3 milestones
- one browser/security failure model
- no DNS/Worker Route infrastructure
```

## Goal

Make a signed preview token establish authorization only for the matching canonical per-project preview host, then remove the token from normal browser URLs while preserving reserved-cookie, cache, referrer, and credential isolation.

## Why now / dependency

Depends on Task 67. Task 69 routes wildcard DNS to this already-safe host/bootstrap model.

## Required context

Read:

```text
tasks/27-per-project-preview-origins.md
tasks/67-preview-host-mapping-and-fail-closed-routing.md
tasks/TEMPLATE.md engineering-quality gate
docs/agent-interface.md
docs/testing.md
apps/platform/src/ide/preview-token.ts
apps/platform/src/sandbox/preview-app.ts
apps/platform/src/sandbox/proxy.ts
```

## Current implementation / starting map

Reuse existing signed-token cryptography, Task-67 trusted project host identity, and current inbound/outbound proxy sanitation. Current proxy code already strips platform credentials and blocks a reserved control-cookie name; preserve that security boundary rather than reimplementing it in transport handlers.

## Locked decisions / invariants

```text
- host-selected project identity and token project identity must match exactly;
- bootstrap token is signed, expiring, project-scoped, and purpose-scoped;
- token expiry/verification uses one canonical helper and constant-time cryptographic verification supplied by the runtime/library;
- after bootstrap, ordinary browsing URL contains no signed preview token;
- bootstrap responses are non-cacheable and must not leak the token through normal referrer behavior;
- preview control cookie is Secure, HttpOnly, Path=/, host-only, and preferably uses a `__Host-` prefix when compatible with current local/dev strategy;
- no Domain attribute is set for the control cookie;
- SameSite is chosen from the actual top-level navigation/embed behavior, not copied from memory;
- generated apps cannot overwrite/delete the reserved control cookie through upstream Set-Cookie;
- generated app requests never receive platform Authorization, Better Auth session cookies, preview bootstrap tokens, Cloudflare control headers, or other control-plane credentials;
- application-owned cookies remain normal browser state for that one project preview origin;
- bootstrap credentials are never logged or returned in structured errors/telemetry.
```

## Implementation decisions still open

```text
- exact `__Host-*` reserved cookie name;
- exact SameSite value proven by browser/runtime tests;
- exact token transport parameter/path and redirect target;
- whether local HTTP development needs a deliberately separate non-production cookie name/config rather than weakening deployed Secure semantics.
```

## Scope

### Expected to change

```text
apps/platform/src/ide/preview-token.ts
apps/platform/src/sandbox/preview-app.ts
apps/platform/src/sandbox/proxy.ts
preview security/runtime tests
small preview URL issuer changes if required
```

### Do not change in this task

```text
wildcard DNS/Worker Route
HMR provider acceptance
Sandbox lifecycle
OAuth/session architecture
Cloudflare Access product integration
```

## External research questions

Before coding, verify current browser/cookie standards and Worker behavior relevant to this exact flow:

```text
1. `__Host-` cookie requirements (Secure, Path=/, no Domain) in current browsers/test runtime;
2. SameSite behavior required for top-level preview navigation and any control-panel embedding that actually exists;
3. Worker Headers/Set-Cookie iteration behavior so multiple application cookies are preserved while the reserved control cookie is filtered;
4. whether redirects preserve any sensitive query URL in Referer under the chosen response headers/navigation path.
```

Do not weaken host-only/Secure semantics simply because localhost tests are inconvenient; use an explicit local-only strategy if required.

## Engineering proof obligations

Prove:

```text
- token for project A cannot bootstrap project B host;
- tampered/expired/wrong-purpose token fails before Sandbox lookup/proxy;
- successful bootstrap issues only the host-scoped control cookie and redirects to a token-free URL;
- bootstrap response uses Cache-Control no-store (or equivalent strict non-cache policy) and a referrer policy that prevents token propagation;
- browser history/current URL after bootstrap contains no usable token;
- generated app Set-Cookie can set ordinary application cookies but cannot overwrite/expire the reserved control cookie;
- platform Authorization/session/control cookies and internal forwarding headers are absent from the upstream generated-app request;
- sibling project preview origins cannot receive each other's control/application cookies by host scope;
- cookie/token values never appear in telemetry/error output.
```

# Implementation playbook

## Milestone 1 — host + token binding

### Deliverable

Preview handler consumes the trusted Task-67 project identity and validates token identity/purpose/expiry against it before any runtime access.

### Implementation direction

Keep token verification in the existing preview-token seam. Do not make proxy code parse project identity from arbitrary request headers or query strings independently.

### Validate before continuing

Focused tests prove A-token/A-host success and A-token/B-host, tampered, expired, wrong-purpose failure.

**Gate:** runtime/Sandbox must not be touched on failed authorization.

## Milestone 2 — token-to-cookie bootstrap

### Deliverable

One bootstrap request converts the signed token to a protected host-only cookie and redirects to the clean application URL.

### Implementation direction

Prefer a `__Host-*` cookie in deployed HTTPS environments. Set `Secure`, `HttpOnly`, `Path=/`, no `Domain`, explicit SameSite, bounded Max-Age/Expires. Add `Cache-Control: no-store` and a strict referrer policy on token-bearing bootstrap responses. Do not persist the token in localStorage/sessionStorage or expose it to generated JavaScript.

### Validate before continuing

Browser/runtime test proves clean URL/history, correct cookie attributes, and no cross-host cookie availability.

## Milestone 3 — proxy credential/cookie isolation

### Deliverable

Existing proxy sanitation remains the single request/response trust firewall for generated apps.

### Implementation direction

Preserve all non-reserved Set-Cookie headers correctly, including multiple Set-Cookie values, while stripping the exact reserved control-cookie name case-insensitively. Strip inbound control-plane credentials before setting only the proxy headers VibeEasy intentionally synthesizes.

### Validate before continuing

Tests cover multiple ordinary Set-Cookie headers plus reserved overwrite/delete attempts and platform credential stripping.

# Prohibited shortcuts specific to this task

```text
- Domain=.sandbox... or another parent-domain control cookie;
- storing preview token in localStorage/sessionStorage/generated app JavaScript;
- leaving token-bearing URLs cacheable or relying only on the redirect to prevent leakage;
- using SameSite as cross-subdomain isolation (host-only scoping is the isolation mechanism);
- forwarding the original Cookie header and then trying to redact selected values inside generated code;
- collapsing multiple Set-Cookie headers into one comma-joined value;
- accepting any valid token without checking the Task-67 host project identity.
```

# Failure / recovery cases to implement

```text
wrong-host token
tampered/expired/wrong-purpose token
reserved cookie overwrite/delete attempt
multiple application Set-Cookie headers
platform auth cookie/bearer/header leakage
unknown host from Task 67
local HTTP development versus deployed Secure-cookie behavior
```

# Tests

```text
A token + A host succeeds
A token + B host fails before runtime access
bootstrap redirects token away and is no-store/referrer-safe
control cookie is host-only/Secure/HttpOnly/Path=/ and no Domain
generated app cannot overwrite/delete control cookie
ordinary application cookies still work
platform credentials absent from proxied request
sibling project browser context does not receive A's cookies
```

# Verification ladder

```bash
# focused preview security/runtime tests
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check:architecture
corepack pnpm check
```

# Documentation impact

Update preview security/bootstrap docs only for implemented behavior.

# Acceptance criteria

- [x] preview authorization is bound to both canonical host and signed project-scoped token/cookie;
- [x] token-bearing bootstrap response is non-cacheable/referrer-safe and normal URL is token-free;
- [x] control cookie is host-only and browser-protected with no parent Domain;
- [x] generated apps cannot replace/delete the reserved cookie but can use ordinary application cookies;
- [x] platform credentials/control headers are never forwarded to generated code;
- [x] sibling project origins remain browser-state isolated;
- [x] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when per-project preview authorization/cookie isolation is correct; do not implement DNS/HMR infrastructure.

# Non-goals

```text
- No wildcard DNS.
- No browser observation API.
- No custom WebSocket relay.
- No Cloudflare Access integration.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- host/token binding:
- cookie isolation attributes:
- proxy credential/cookie filtering:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
