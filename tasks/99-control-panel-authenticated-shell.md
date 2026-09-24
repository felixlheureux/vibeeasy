# Task 99 — Control Panel Authenticated Shell

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: create the minimal human control-panel shell and authenticate it through the existing separated Auth Worker → platform REST identity boundary.

```text
- frontend shell + auth redirect/session integration
- <=3 milestones
- one browser session/auth failure model
- no project/deployment UI features yet
```

## Goal

Make a beta user sign in through the dedicated Auth Worker and reach an authenticated control-panel shell whose platform REST calls resolve the same trustworthy principal without a second identity system.

## Why now / dependency

Depends on Tasks 56–59 and the Task-46 auth/platform separation. Tasks 100–103 add product UI on this shell.

## Required context

Read:

```text
tasks/33-control-panel-mvp.md
tasks/46-separate-auth-worker.md
docs/architecture.md
docs/code-architecture.md
docs/testing.md
apps/auth/**
platform REST session/identity boundary
existing frontend package/app if any
```

## Current implementation / starting map

Inspect current web/frontend build/deployment structure and Task-46 supported human REST authentication mechanism. Do not assume auth-origin cookies automatically authenticate platform-origin REST.

## Locked decisions / invariants

```text
- Auth Worker remains Better Auth/session owner;
- platform application services remain product-authorization owner;
- no second auth/session system;
- browser never receives GitHub/Cloudflare credentials;
- tokens/session material are kept only in the minimum secure browser mechanism required by Task-46 design;
- no business logic is duplicated into UI handlers;
- control panel is not IDE/chat.
```

## Implementation decisions still open

```text
- exact frontend package/deployment unit if not already present;
- exact Task-46-supported browser identity handoff mechanism;
- exact routing/shell framework using existing repo stack.
```

## Scope

### Expected to change

```text
control-panel frontend/shell package or current web surface
auth redirect/session wiring
small platform REST identity adapter changes only if current human boundary requires them
focused browser/frontend/auth tests
```

### Do not change in this task

```text
Better Auth server ownership
project list/create UI
deployment UI
browser IDE/chat
provider credentials/public IDs
```

# Implementation playbook

## Milestone 1 — minimal control-panel shell/routing

Create the smallest authenticated app shell with loading/error/unauthenticated states using existing frontend conventions.

**Gate:** build/test succeeds before auth wiring.

## Milestone 2 — canonical auth redirect/session integration

Unauthenticated users go to Auth Worker sign-in; successful sign-in returns to the control panel and platform REST derives a trustworthy principal through the existing supported boundary.

**Gate:** expired/wrong session fails safely; no same-origin shortcut.

## Milestone 3 — authenticated identity smoke

Add one minimal authenticated platform REST call/status to prove the shell can reach product APIs without exposing provider credentials.

# Failure / recovery cases to implement

```text
unauthenticated access
expired/invalid session
failed auth redirect/callback
platform REST auth failure
```

# Tests

```text
unauthenticated redirect
successful sign-in/session
expired session rejection
no second identity system
no provider credentials in browser state
```

# Verification ladder

```bash
# focused frontend/auth tests
corepack pnpm check
```

Run configured deployed browser auth smoke when available.

# Documentation impact

Update architecture/local-development docs if control-panel deployment/auth routing adds durable behavior/config.

# Acceptance criteria

- [ ] control-panel shell exists;
- [ ] Auth Worker remains sole human identity/session owner;
- [ ] authenticated browser reaches platform REST through supported boundary;
- [ ] unauthenticated/expired sessions fail safely;
- [ ] no second auth/session system exists;
- [ ] no provider credentials/internal IDs leak to browser;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when the authenticated shell works; do not add project/deployment UI.

# Non-goals

```text
- No project management UI.
- No deployment UI.
- No IDE/chat.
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
