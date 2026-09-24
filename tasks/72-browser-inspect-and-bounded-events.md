# Task 72 — Browser Inspect and Bounded Event Capture

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add compact incremental browser observation over the Task-71 persistent session.

```text
- browser event capture + inspect result contract
- <=3 milestones
- one bounded-observation failure model
- no interaction/screenshot work
```

## Goal

Make `browser.inspect` return bounded semantic page state plus incremental console/page/network failure events without leaking cookies, credentials, raw CDP state, or giant DOM/HTML.

## Why now / dependency

Depends on Task 71. Task 73 uses this observation layer to verify interactions.

## Required context

Read:

```text
tasks/28-browser-observation.md
tasks/71-browser-session-and-open-close.md
docs/agent-interface.md
docs/testing.md
current Browser Run/CDP adapter and protocol schemas
```

## Current implementation / starting map

Reuse Task-71 session ownership. Treat all page-derived content as untrusted result data.

## Locked decisions / invariants

```text
- inspect is the cheap/default browser validation tool;
- capture console error/warn, uncaught page errors, request failures, HTTP 4xx/5xx, navigation changes;
- no arbitrary request/response bodies by default;
- no cookies/auth headers/user-entered secrets;
- repeated inspect uses a stable cursor/sequence and does not resend unbounded history;
- semantic/accessibility/text summary preferred over full DOM;
- all page-derived strings are untrusted data and bounded.
```

## Implementation decisions still open

```text
- exact cursor representation;
- exact default/max event/text bounds;
- exact semantic page summary mechanism supported by pinned browser stack.
```

## Scope

### Expected to change

```text
browser runtime adapter event capture
IDE browser service
protocol schemas/typed MCP tool for browser.inspect
focused bounded-event/trust tests
```

### Do not change in this task

```text
browser.interact
browser.screenshot
session creation semantics
navigation policy beyond observation
```

## External research questions

Verify pinned Browser Run/CDP/Playwright event APIs and lifecycle behavior needed for console/page/request/response/navigation capture.

# Implementation playbook

## Milestone 1 — bounded incremental event buffer

Capture normalized safe events per logical browser session with monotonic cursor/sequence, bounded count/string sizes, and no sensitive request data.

**Gate:** event-bound/redaction tests pass.

## Milestone 2 — semantic page observation

Return current URL/title and bounded semantic/accessibility/text summary without dumping full DOM/HTML.

**Gate:** fixture page inspection is compact and deterministic enough for tests.

## Milestone 3 — public `browser.inspect`

Expose cursor/max-event options and compact structured result through typed MCP/service path.

# Failure / recovery cases to implement

```text
cursor too old/invalid
session closed/lost
very noisy console/network stream
malicious-looking page text
oversized page metadata
```

# Tests

```text
stable cursor progression
bounded/truncated events
no cookie/header/body leakage
console/page/network normalization
malicious imperative page text remains result data only
MCP result shape is compact/provider-neutral
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Run real Browser Run inspect smoke when configured.

# Documentation impact

Update browser observation/trust-boundary docs for implemented inspect semantics.

# Acceptance criteria

- [ ] `browser.inspect` returns compact semantic page state;
- [ ] console/page/network/navigation events are incremental and bounded;
- [ ] sensitive headers/cookies/bodies are absent;
- [ ] page content remains untrusted result data;
- [ ] provider/CDP identifiers remain internal;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when agents can cheaply observe rendered/runtime failures; do not add interaction or screenshots.

# Non-goals

```text
- No raw DOM dump.
- No interaction DSL.
- No screenshots.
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
