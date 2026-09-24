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

Make the deployed auth/platform topology satisfy the beta MCP OAuth contract with PKCE, resource binding, issuer/JWKS validation, and fail-closed token rejection.

## Why now / dependency

Depends on Tasks 46 and 56. Tasks 58–59 add compatibility mechanisms only after the core two-origin flow works.

## Required context

Read:

```text
tasks/24-closed-beta-access-and-personal-workspace.md
tasks/46-separate-auth-worker.md
docs/agent-interface.md
docs/testing.md
docs/external-dependency-research.md
apps/auth/**
apps/platform/src/mcp/**
apps/platform/src/http/session-verifier.ts or current equivalent
```

## Current implementation / starting map

Reuse Task-46 authorization-server/JWKS/resource-server boundaries. Inspect current MCP protected-resource metadata and official client tests before editing.

## Locked decisions / invariants

```text
- auth Worker owns OAuth authorization/token/JWKS/authorization-server metadata;
- platform /mcp is the protected resource;
- resource/audience is canonical platform /mcp URL, not auth origin;
- platform validates auth-issued tokens locally through canonical issuer/JWKS semantics;
- product authorization remains in platform application services;
- PKCE S256 and scope/resource binding fail closed;
- no permanent account-wide API key.
```

## Implementation decisions still open

```text
- exact metadata fields required by the pinned MCP/Better Auth versions;
- exact focused integration fixture shape.
```

## Scope

### Expected to change

```text
apps/auth OAuth metadata/config/tests
apps/platform MCP protected-resource/resource-server tests
small metadata/config adapters if required
```

### Do not change in this task

```text
DCR
CIMD network transport
admission persistence
project APIs
hosted-client certification
```

## External research questions

Verify current official MCP + Better Auth behavior for:

```text
1. protected-resource metadata and authorization-server metadata;
2. authorization code + PKCE S256;
3. resource/audience binding and refresh semantics;
4. issuer/JWKS validation expected by current clients.
```

# Implementation playbook

## Milestone 1 — metadata/resource contract

Make platform protected-resource metadata point to the canonical auth authorization server and ensure auth metadata/JWKS is canonical.

**Gate:** focused metadata tests pass.

## Milestone 2 — authorization-code/PKCE/resource integration

Exercise the real auth handlers through the supported client path and obtain a token bound to platform `/mcp`.

**Gate:** valid flow succeeds and scope/resource expansion attempts fail.

## Milestone 3 — platform resource-server rejection matrix

Prove valid token acceptance and rejection of wrong issuer/resource/audience/signature/expiry/scope through the actual MCP handler.

# Failure / recovery cases to implement

```text
wrong issuer
wrong resource/audience
expired token
bad signature
insufficient scope
consent scope expansion attempt
```

# Tests

Use official/current MCP client APIs where practical; do not direct-call application services and call it OAuth acceptance.

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/auth test
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Run the configured auth-origin → platform-origin cloud smoke when available; skipped is not a pass.

# Documentation impact

Update durable OAuth topology docs only if verified current behavior changes them.

# Acceptance criteria

- [ ] canonical metadata exposes the two-origin topology;
- [ ] authorization code + PKCE works;
- [ ] resource-bound token works against platform `/mcp`;
- [ ] invalid issuer/resource/signature/scope fails closed;
- [ ] platform does not host Better Auth authorization-server endpoints;
- [ ] focused tests and `corepack pnpm check` are green;
- [ ] configured cloud smoke is reported accurately.

# Stop condition

Stop when the core OAuth protected-resource flow is proven independently of DCR/CIMD compatibility.

# Non-goals

```text
- No DCR.
- No CIMD fetching.
- No hosted-vendor certification.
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
