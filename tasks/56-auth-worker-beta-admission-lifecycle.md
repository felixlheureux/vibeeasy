# Task 56 — Auth Worker Beta Admission Lifecycle

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: make the dedicated Auth Worker enforce durable beta admission and converge personal workspace state during trusted account/sign-in lifecycle events.

```text
- 1–2 boundaries: apps/auth + Task-55 service seam
- <=3 milestones
- no OAuth protocol redesign
- one PR-sized diff
```

## Goal

Make admitted users able to establish a VibeEasy account/session while unadmitted users are rejected, with successful setup converging the Task-55 personal workspace through supported Better Auth hooks.

## Why now / dependency

Depends on Task 55. Task 57 assumes the human identity/account lifecycle is already safe.

## Required context

Read:

```text
tasks/24-closed-beta-access-and-personal-workspace.md
tasks/55-beta-admission-and-personal-workspace-persistence.md
tasks/46-separate-auth-worker.md
docs/architecture.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
apps/auth/**
```

## Current implementation / starting map

Inspect current Better Auth configuration/hooks in `apps/auth/**` and Task-55 service ownership. Do not reintroduce auth-server ownership into `apps/platform`.

## Locked decisions / invariants

```text
- Better Auth remains the human identity/session implementation;
- admission checks are server-side and durable;
- verified identity data, not arbitrary submitted email, drives admission;
- successful setup converges personal workspace through Task 55;
- no GitHub/Cloudflare side effects during account bootstrap;
- public failures do not enumerate another user's admission state.
```

## Implementation decisions still open

```text
- exact supported Better Auth hook/event used by pinned packages;
- exact safe public denial mapping;
- exact composition seam from apps/auth to Task-55 service.
```

## Scope

### Expected to change

```text
apps/auth/**
focused auth integration tests
small composition/wiring for Task-55 service
```

### Do not change in this task

```text
OAuth protected-resource semantics
CIMD/DCR
platform MCP handler
project lifecycle
maintainer admission CLI
```

## External research questions

Before coding verify in pinned Better Auth packages:

```text
1. Which supported hook/events can enforce admission before account establishment?
2. Which hook safely runs post-account convergence without trusting user-controlled identity fields?
```

Record the implementation consequence.

# Implementation playbook

## Milestone 1 — enforce admission in supported Auth Worker lifecycle

Wire durable admission checks through supported Better Auth hooks and return a safe expected denial for unadmitted users.

**Gate:** focused auth tests must prove unadmitted setup is blocked before continuing.

## Milestone 2 — converge personal workspace after trusted account setup

Call Task-55 convergence idempotently. Repeated sign-in/setup must not create duplicates or provider resources.

**Gate:** repeated/concurrent setup tests must pass.

# Failure / recovery cases to implement

```text
unadmitted identity
expired/revoked/used admission
repeated trusted setup
personal-workspace convergence retry
```

# Tests

```text
admitted setup succeeds
unadmitted setup fails without enumeration
repeated setup converges one workspace
provider APIs are not called
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm --filter @vibeeasy/auth test
corepack pnpm check
```

# Documentation impact

Update auth/account lifecycle docs only if durable behavior changes.

# Acceptance criteria

- [ ] Auth Worker enforces durable admission;
- [ ] successful trusted setup converges one personal workspace;
- [ ] repeated setup is idempotent;
- [ ] no provider side effects occur;
- [ ] platform does not regain Better Auth ownership;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when human beta admission/account setup is safe and Task 57 can focus only on OAuth resource authorization.

# Non-goals

```text
- No CIMD/DCR.
- No MCP tool changes.
- No admin UI.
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
