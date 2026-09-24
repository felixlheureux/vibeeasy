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

Make admitted users able to establish a VibeEasy account/session while unadmitted users are rejected, with successful setup converging the Task-55 personal workspace through supported Better Auth lifecycle hooks.

## Why now / dependency

Depends on Task 55. Task 57 assumes the human identity/account lifecycle is already safe.

## Required context

Read:

```text
tasks/24-closed-beta-access-and-personal-workspace.md
tasks/55-beta-admission-and-personal-workspace-persistence.md
tasks/46-separate-auth-worker.md
tasks/TEMPLATE.md engineering-quality gate
docs/architecture.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
apps/auth/**
```

## Current implementation / starting map

Inspect current Better Auth configuration/hooks in `apps/auth/**` and Task-55 service ownership. Do not reintroduce auth-server ownership into `apps/platform`.

Known-good patterns to preserve:

```text
- Auth Worker owns Better Auth/session/OAuth identity lifecycle;
- platform consumes authenticated identity through its current neutral boundary;
- Task-55 service owns admission/personal-workspace persistence;
- expected public denial uses Better Auth/canonical public error behavior, never raw DB details.
```

## Current upstream research — revalidate before implementation

As of the current Better Auth 1.7 documentation:

```text
- `user.validateUserInfo` is the high-level identity-admission gate;
- it runs before create-user/link-account and on fresh provider sign-in identity data;
- `databaseHooks.user.create.before` is lower-level and better suited to record shaping/DB lifecycle, not the primary cross-auth-method identity policy;
- non-provider returning sign-ins are not revalidated by `validateUserInfo`; if admission/revocation must be checked for every new session, a supported session-create gate or equivalent current hook must enforce that policy;
- after hooks/database hooks run after the corresponding durable auth write and therefore any required VibeEasy convergence must be idempotent/recoverable.
```

Authoritative references to re-check against the pinned package/source before coding:

```text
https://better-auth.com/docs/concepts/users-accounts
https://better-auth.com/docs/concepts/database
https://better-auth.com/docs/reference/options
```

Do not implement route-name-specific sign-up blocking from memory if the current high-level identity callback covers the intended methods more correctly.

## Locked decisions / invariants

```text
- Better Auth remains the human identity/session implementation;
- admission checks are server-side and durable;
- verified/trusted identity data, not arbitrary submitted profile/email JSON, drives admission;
- admission revocation policy must apply at the lifecycle point where a new usable session/account would otherwise be established;
- successful setup converges personal workspace through Task 55;
- no GitHub/Cloudflare side effects during account bootstrap;
- public failures do not enumerate another user's admission state;
- required personal-workspace convergence is not fire-and-forget background work whose failure can be silently lost.
```

## Implementation decisions still open

```text
- exact supported Better Auth 1.7 hook/callback combination after inspecting pinned source/types;
- whether revocation is enforced at every session creation or only specific trusted identity flows, according to the beta product policy;
- exact safe public denial mapping;
- exact composition seam from apps/auth to Task-55 service.
```

## Scope

### Expected to change

```text
apps/auth Better Auth configuration/lifecycle composition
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

Before coding inspect the exact pinned Better Auth 1.7 types/source and verify:

```text
1. Does `validateUserInfo` cover every identity creation/link/sign-in method VibeEasy enables today?
2. Which supported hook can block creation of a new session for an existing user when durable admission has been revoked?
3. At what point is the Better Auth user row guaranteed durable so personal-workspace convergence can safely use its stable user ID?
4. How are hook/callback errors mapped publicly, and how can VibeEasy avoid email/admission enumeration?
5. Are direct server API invocations subject to the chosen hook/callback, or only HTTP middleware routes?
```

Record the concrete implementation consequence. Do not rely on endpoint path string matching when a supported semantic callback/hook exists.

## Engineering proof obligations

Prove:

```text
- submitted/unverified identity fields cannot bypass the admission decision;
- concurrent/repeated account/session establishment converges one personal workspace;
- a failure after the Better Auth user is committed but before workspace convergence leaves a recoverable state and succeeds on retry;
- revoked admission cannot continue producing new usable sessions if the locked beta policy says revocation is immediate;
- no hook path bypass exists between HTTP auth calls and direct Better Auth server API calls used by the product/tests.
```

Do not attempt a distributed transaction across Better Auth lifecycle and workspace/provider work. Use Task-55 convergence semantics to recover local partial completion.

# Implementation playbook

## Milestone 1 — enforce admission through supported identity/session lifecycle

### Deliverable

The Auth Worker uses the current Better Auth semantic policy hook(s) to deny unadmitted/revoked identity/session establishment according to the beta policy.

### Implementation direction

Prefer `validateUserInfo` for identity admission when confirmed by the pinned version. Add a supported session-create gate only where needed for returning non-provider sessions/revocation enforcement. Do not duplicate admission checks across every route.

### Validate before continuing

Focused Auth integration tests must exercise the real Better Auth handler/API path and prove unadmitted setup is blocked without account/session creation or enumeration.

**Gate:** do not proceed while any enabled auth method can bypass admission.

## Milestone 2 — converge personal workspace after trusted durable identity setup

### Deliverable

A successfully established trusted user converges Task-55 personal workspace state idempotently.

### Implementation direction

Use the stable Better Auth user ID after it is durable. Keep convergence synchronous where the product requires workspace readiness; if a hook failure occurs after user commit, preserve recoverability and let the next trusted setup/session retry converge rather than manufacturing rollback of the auth record.

Do not use background/fire-and-forget execution for a required invariant unless a durable retry mechanism is introduced and owned by this task.

### Validate before continuing

Repeated/concurrent setup and injected convergence-failure tests must pass.

# Failure / recovery cases to implement

```text
unadmitted identity
expired/revoked/used admission
repeated trusted setup
concurrent setup
Better Auth user commits then personal-workspace convergence fails
returning user whose admission was revoked
safe public denial without admission/email enumeration
```

# Tests

Required focused coverage:

```text
admitted account/session establishment succeeds
unadmitted establishment fails before usable session/account path completes
returning/revoked behavior matches the locked policy
repeated/concurrent setup converges one workspace
injected Task-55 convergence failure recovers on a later attempt
provider APIs are not called
real Better Auth handler/server API path is exercised rather than only a local helper
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/auth test:unit
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm check:architecture
corepack pnpm check
```

# Documentation impact

Update auth/account lifecycle docs only if durable behavior changes.

# Acceptance criteria

- [ ] Auth Worker enforces durable admission through supported Better Auth semantic lifecycle APIs;
- [ ] trusted identity, not caller-supplied profile data, drives admission;
- [ ] successful trusted setup converges one personal workspace;
- [ ] post-user-commit workspace failure is recoverable on retry;
- [ ] revocation behavior is explicit and tested for returning sessions;
- [ ] no provider side effects occur and platform does not regain Better Auth ownership;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when human beta admission/account setup is safe and Task 57 can focus only on OAuth resource authorization.

# Non-goals

```text
- No CIMD/DCR.
- No MCP tool changes.
- No admin UI.
- No custom replacement auth framework.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- Better Auth lifecycle path used:
- admission/revocation boundary:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
