# Task 58 — Better Auth DCR Compatibility

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: enable bounded standards-compliant Dynamic Client Registration on the Auth Worker using the pinned Better Auth mechanism.

```text
- apps/auth only plus focused auth/MCP integration tests
- <=2 milestones
- one compatibility failure model
- no CIMD networking
```

## Goal

Enable DCR as a safe client-registration compatibility path without creating a parallel registration store or weakening OAuth authorization/resource binding.

## Why now / dependency

Depends on Task 57. DCR should only be added after the core OAuth protected-resource flow is green.

## Required context

Read:

```text
tasks/24-closed-beta-access-and-personal-workspace.md
tasks/57-two-origin-oauth-protected-resource-contract.md
docs/external-dependency-research.md
apps/auth/**
```

## Current implementation / starting map

Inspect pinned Better Auth packages/options and existing OAuth registration tests.

## Locked decisions / invariants

```text
- use Better Auth's supported DCR mechanism;
- no custom client-registration persistence;
- registration does not grant user authorization;
- redirect URI validation remains standards-compliant;
- normal consent/scopes/resource binding still apply;
- no wildcard/arbitrary redirect relaxation;
- closed-beta body/rate bounds apply.
```

## Implementation decisions still open

```text
- exact Better Auth option names in pinned version;
- exact safe registration limits.
```

## Scope

### Expected to change

```text
apps/auth Better Auth configuration
focused DCR tests
small config/docs updates if required
```

### Do not change in this task

```text
CIMD
platform resource-server semantics
personal workspace
hosted-client certification
```

## External research questions

Verify current Better Auth DCR API, redirect URI requirements, supported metadata, and abuse/rate-limit controls.

# Implementation playbook

## Milestone 1 — enable bounded DCR through Better Auth

Use the pinned supported option/configuration. Do not fork protocol behavior.

**Gate:** valid and malformed registration tests pass.

## Milestone 2 — prove DCR client → OAuth → platform MCP

Use the Task-57 flow to prove a registered client still requires normal OAuth authorization and receives a correctly resource-bound token.

# Failure / recovery cases to implement

```text
unsafe redirect URI
malformed metadata
unsupported registration field
registration without authorization
```

# Tests

```text
valid registration
unsafe registration rejection
registered client completes normal OAuth
registration alone grants no platform access
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/auth test
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

# Documentation impact

Update auth setup docs only if DCR becomes a durable supported compatibility path.

# Acceptance criteria

- [ ] DCR uses Better Auth's supported implementation;
- [ ] redirect/client metadata validation is bounded and fail-closed;
- [ ] DCR does not bypass consent/scopes/resource binding;
- [ ] no parallel registration store exists;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when DCR is a safe registration compatibility path; do not continue into CIMD.

# Non-goals

```text
- No CIMD.
- No vendor-specific client forks.
- No admin registration UI.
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
