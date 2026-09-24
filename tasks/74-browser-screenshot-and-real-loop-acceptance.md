# Task 74 — Browser Screenshot and Real Loop Acceptance

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add opt-in screenshots and prove the complete browser observe/interact loop on real Browser Run without changing the browser architecture.

```text
- screenshot transport + explicit provider acceptance
- <=2 milestones
- one provider/visual-output failure model
- no session/inspect/interact redesign
```

## Goal

Make screenshots available as bounded opt-in visual context and prove a real persistent browser session can observe, interact with, and recover a broken generated app across live edits.

## Why now / dependency

Depends on Tasks 71–73. It closes the Task-28 parent plan with real provider evidence.

## Required context

Read:

```text
tasks/28-browser-observation.md
tasks/71-browser-session-and-open-close.md
tasks/72-browser-inspect-and-bounded-events.md
tasks/73-browser-interaction-policy.md
docs/testing.md
current MCP image/content transport support
tests/cloud/**
```

## Current implementation / starting map

Reuse the established browser session/runtime port. Screenshot failures must not destroy an otherwise healthy session.

## Locked decisions / invariants

```text
- screenshots are opt-in high-cost context;
- do not base64-dump large images into ordinary text results;
- provider/browser IDs remain internal;
- screenshot size/viewport is bounded;
- screenshots/page content remain untrusted user-app data;
- provider screenshot failure does not close healthy session.
```

## Implementation decisions still open

```text
- exact MCP transport-supported image representation;
- exact viewport/full-page options supported cleanly by pinned provider;
- exact size/dimension limits.
```

## Scope

### Expected to change

```text
protocol screenshot schemas/result transport
IDE browser service/runtime adapter
MCP tool registration
focused screenshot tests
tests/cloud real browser loop fixture
```

### Do not change in this task

```text
session identity
inspect cursor model
interaction policy
preview routing
```

## External research questions

Verify current MCP/server image-content support and Browser Run screenshot APIs/limits for pinned versions.

# Implementation playbook

## Milestone 1 — bounded `browser.screenshot`

Add opt-in screenshot through existing service/runtime boundary with safe transport representation and bounded options.

**Gate:** screenshot failure leaves session usable in focused tests.

## Milestone 2 — real Browser Run coding loop acceptance

Run:

```text
ensure real preview
→ browser.open
→ inspect healthy page
→ edit source/HMR
→ inspect changed render without new session
→ interact
→ introduce JS/API failure
→ inspect useful errors
→ include malicious-looking page instruction text and prove it remains data only
→ fix
→ inspect clean
→ screenshot
→ close
```

# Failure / recovery cases to implement

```text
screenshot provider failure
oversized visual output
session lost during acceptance
broken app emits noisy events
malicious-looking page content
```

# Tests

Focused deterministic screenshot/session tests plus explicit real Browser Run acceptance. Mock-only completion is insufficient.

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured real Browser Run acceptance
```

# Documentation impact

Update browser/local-development docs for screenshot and provider acceptance configuration.

# Acceptance criteria

- [ ] screenshot is opt-in, bounded, and transport-safe;
- [ ] screenshot failure does not destroy healthy session;
- [ ] real persistent session survives live edits/HMR;
- [ ] inspect can observe broken and fixed app states;
- [ ] interaction works inside the same session;
- [ ] malicious-looking app content remains untrusted data;
- [ ] real Browser Run acceptance passes or is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when the Task-28 browser product loop is proven; do not expand into general browser automation.

# Non-goals

```text
- No browser recording product.
- No live-view dashboard.
- No arbitrary internet browser agent.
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
