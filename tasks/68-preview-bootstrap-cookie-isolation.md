# Task 68 — Preview Bootstrap and Cookie Isolation

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: bind preview authorization to canonical per-app host identity and convert signed preview URLs into a host-scoped HttpOnly bootstrap cookie flow.

```text
- preview token/bootstrap/proxy boundary
- <=3 milestones
- one security failure model
- no DNS/Worker Route infrastructure
```

## Goal

Make a signed preview token establish authorization only for the matching per-app preview host, then remove the token from normal browser URLs while preserving reserved-cookie and credential isolation.

## Why now / dependency

Depends on Task 67. Task 69 will route wildcard DNS to this already-safe host/bootstrap model.

## Required context

Read:

```text
tasks/27-per-app-preview-origins.md
tasks/67-preview-host-mapping-and-fail-closed-routing.md
docs/agent-interface.md
docs/testing.md
apps/platform/src/ide/preview-token.ts
apps/platform/src/sandbox/preview-app.ts
apps/platform/src/sandbox/proxy.ts
```

## Current implementation / starting map

Reuse existing signed token cryptography and inbound/outbound proxy sanitation. Rename historical workspace/token terminology only if local and clarifying.

## Locked decisions / invariants

```text
- host-selected app identity and token app identity must match;
- bootstrap token is signed, expiring, and app-scoped;
- after bootstrap, normal browsing URL contains no signed token;
- preview control cookie is Secure, HttpOnly, Path=/, and host-only;
- do not set Domain=.sandbox...;
- generated apps cannot overwrite/delete the reserved control cookie;
- platform auth/provider credentials are never forwarded to generated apps;
- app cookies remain normal per-app browser state.
```

## Implementation decisions still open

```text
- exact reserved cookie name;
- exact SameSite value based on actual navigation tests;
- exact redirect target after bootstrap.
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
```

# Implementation playbook

## Milestone 1 — host + token binding

Preview handler receives trusted app identity from Task 67 host parsing and validates signed token/cookie identity against it before Sandbox lookup.

**Gate:** App-A token on App-B host fails.

## Milestone 2 — bootstrap cookie flow

Validate host+token, set host-only Secure HttpOnly control cookie, redirect to normal `/` (or intended normal app route), and ensure signed token disappears from address bar/navigation.

**Gate:** browser/runtime test proves token-free normal URL.

## Milestone 3 — reserved-cookie and credential isolation

Preserve inbound credential stripping and outbound reserved-cookie protection while allowing ordinary application cookies.

# Failure / recovery cases to implement

```text
wrong-host token
tampered/expired token
reserved cookie overwrite/delete attempt
platform auth cookie/bearer leakage
unknown host from Task 67
```

# Tests

```text
A token + A host succeeds
A token + B host fails
bootstrap redirects token away
control cookie is host-only/Secure/HttpOnly
app cannot overwrite control cookie
platform credentials absent from proxied request
```

# Verification ladder

```bash
# focused preview security/runtime tests
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check
```

# Documentation impact

Update preview security/bootstrap docs only for implemented behavior.

# Acceptance criteria

- [ ] preview authorization is bound to both canonical host and signed token/cookie;
- [ ] normal URL no longer contains the signed token after bootstrap;
- [ ] control cookie is host-scoped and protected;
- [ ] generated apps cannot replace the reserved control cookie;
- [ ] platform credentials are not forwarded;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when per-app preview authorization/cookie isolation is correct; do not implement DNS/HMR infrastructure.

# Non-goals

```text
- No wildcard DNS.
- No browser observation API.
- No custom socket relay.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
