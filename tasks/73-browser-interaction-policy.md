# Task 73 — Browser Interaction Policy and Tool

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add a deliberately narrow `browser.interact` surface over the Task-71 session with fail-closed navigation restrictions.

```text
- interaction command schema + IDE/browser service + provider adapter
- <=3 milestones
- one security failure model: untrusted page content cannot expand navigation/control authority
- no screenshot work
```

## Goal

Let agents click, fill, press, and perform allowed in-app navigation inside the authorized preview origin without turning Browser Run into a generic internet/SSRF automation proxy.

## Why now / dependency

Depends on Tasks 71–72. Task 74 can then prove the complete browser loop and add screenshots separately.

## Required context

Read:

```text
tasks/28-browser-observation.md
tasks/71-browser-session-and-open-close.md
tasks/72-browser-inspect-and-bounded-events.md
docs/agent-interface.md
docs/code-architecture.md
current browser runtime adapter
```

## Current implementation / starting map

Reuse the logical browser session and current preview origin from Task 71. Do not let page-provided URLs/prompt-like text redefine platform navigation policy.

## Locked decisions / invariants

```text
- supported beta interactions are narrow: click, fill, press, allowed navigation;
- semantic/resilient selectors are preferred;
- arbitrary provider/CDP commands are not public;
- navigation is restricted to the app's allowed preview/app origin policy;
- page content cannot authorize another host, scope, credential, or tool;
- interaction is a development/runtime mutation and declares truthful consequence metadata;
- sensitive form values are not emitted to telemetry.
```

## Implementation decisions still open

```text
- exact selector contract supported by pinned browser runtime;
- exact allowed same-origin navigation representation;
- whether CSS selector fallback is needed.
```

## Scope

### Expected to change

```text
protocol interaction schemas
IDE browser service/runtime adapter
MCP tool registration
focused interaction/navigation-security tests
```

### Do not change in this task

```text
browser session identity
inspect event model
screenshots
arbitrary external browsing
```

## External research questions

Verify current Browser Run/Playwright selector and navigation APIs needed for reliable semantic interactions.

# Implementation playbook

## Milestone 1 — typed bounded interaction contract

Define the small operation union and canonical safe result. Reject unsupported operations/oversized values at the public boundary.

**Gate:** schema/tool contract tests pass.

## Milestone 2 — provider interaction + origin policy

Execute interactions through the runtime port. Normalize selectors/errors and enforce allowed-origin navigation server-side.

**Gate:** attempts to navigate internal/provider/control-plane/external disallowed hosts fail closed.

## Milestone 3 — inspect-after-interact integration proof

Use Task-72 inspection to prove click/fill/press/navigation effects are observable without session recreation.

# Failure / recovery cases to implement

```text
selector not found/ambiguous
closed session
navigation to disallowed origin
page attempts to induce navigation to internal target
provider interaction timeout
```

# Tests

```text
click/fill/press success
same-origin navigation
external/internal target rejection
page text cannot alter navigation policy
effect/retry metadata truthful
no sensitive values in logs
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Run real Browser Run interaction smoke when configured.

# Documentation impact

Update agent-interface/browser docs only for the implemented interaction/origin policy.

# Acceptance criteria

- [ ] narrow interaction operations work through one IDE/browser service path;
- [ ] navigation restrictions fail closed;
- [ ] page content cannot expand platform authority;
- [ ] provider IDs/commands remain internal;
- [ ] interaction effect metadata is truthful;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when agents can exercise generated apps safely; do not add screenshots or general browser automation.

# Non-goals

```text
- No arbitrary internet browsing.
- No raw Playwright/CDP API.
- No screenshot implementation.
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
