# Task 80 — Browser Session Quota

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: enforce the Task-78 active browser-session limit without killing arbitrary healthy sessions.

```text
- browser session service + durable/control-plane session state
- <=2 milestones
- one concurrency/limit failure model
```

## Goal

Bound active Browser Run sessions per configured user/app policy while reusing an existing healthy session where public semantics allow it.

## Why now / dependency

Depends on Tasks 71 and 78.

## Required context

Read `tasks/30-closed-beta-quotas-and-guardrails.md`, `tasks/71-browser-session-and-open-close.md`, `tasks/78-beta-quota-policy-foundation.md`, and current browser session service/tests.

## Locked decisions / invariants

```text
- limit is enforced before new provider session creation;
- healthy reusable session is preferred over creating duplicates when contract permits;
- limit denial is canonical/expected;
- do not kill a random active session to make room;
- Task 34 cleanup remains the stale-session backstop.
```

## Scope

Expected: browser session service/control state, tests, canonical error if needed. Do not change interaction/inspect/screenshot semantics.

# Implementation playbook

## Milestone 1 — race-safe active-session accounting

Implement the configured per-user/app limit at the browser service boundary and reuse existing session where valid.

**Gate:** concurrent open tests cannot exceed cap.

## Milestone 2 — provider-side-effect and error proof

Prove limit rejection creates no Browser Run session and returns the same semantic error through public adapters.

# Tests

```text
under cap succeeds
healthy reuse does not consume duplicate slot
concurrent opens respect cap
rejected open performs no provider create
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

# Acceptance criteria

- [ ] active browser sessions are bounded race-safely;
- [ ] healthy reuse works according to Task-71 semantics;
- [ ] rejection creates no provider session;
- [ ] no random-session eviction is introduced;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when browser-session cost is bounded; do not add cleanup policy or other quotas.

# Non-goals

```text
- No browser cleanup scheduler.
- No deployment/project quotas.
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
