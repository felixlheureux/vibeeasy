# Task 71 — Browser Session Lifecycle and Open/Close

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: establish the Headless IDE browser-runtime boundary and a persistent authorized browser session with safe `browser.open` / `browser.close` semantics.

```text
- IDE browser service + narrow provider port + public session contract
- <=3 milestones
- one session lifecycle failure model
- no inspect/interact/screenshot implementation
```

## Goal

Let an authorized app open/reuse one logical browser session against its current preview origin and close it idempotently without exposing provider session IDs/tokens.

## Why now / dependency

Depends on Task 70's stable per-app preview origins. Tasks 72–74 build observation/interaction capabilities on this session boundary.

## Required context

Read:

```text
tasks/28-browser-observation.md
tasks/70-preview-http-hmr-cloud-acceptance.md
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/ide/**
current Cloudflare Browser Run bindings/types
```

## Current implementation / starting map

Inspect current IDE application-service/provider-port patterns. Browser provider SDK/CDP objects must stay behind an IDE-owned runtime interface.

## Locked decisions / invariants

```text
- browser observation belongs to Headless IDE domain;
- no separate microservice unless runtime constraints prove necessary;
- app authorization happens before provider session use;
- provider browser/session IDs remain internal;
- public session ID exists only if cross-call addressing requires it;
- browser session is scoped to authorized app + canonical preview origin;
- close is idempotent;
- opening browser never exposes preview control token in normal result/telemetry.
```

## Implementation decisions still open

```text
- whether public browser_session_id is required;
- exact durable/control-plane session metadata location;
- exact reuse semantics for one healthy session.
```

## Scope

### Expected to change

```text
apps/platform/src/ide browser service/runtime port
Cloudflare Browser Run adapter
protocol schemas/typed tool registration for open/close
focused session authorization/lifecycle tests
```

### Do not change in this task

```text
browser.inspect event model
browser.interact
screenshots
maintenance cleanup beyond exposing closeable state
```

## External research questions

Verify pinned Browser Run/CDP session creation, reuse, lifetime, close behavior, and Worker binding constraints.

# Implementation playbook

## Milestone 1 — browser runtime port + safe session model

Add the narrow IDE-owned interface and normalize provider session state to product concepts.

**Gate:** provider types/IDs do not leak above adapter.

## Milestone 2 — `browser.open`

Authorize app, resolve/ensure preview, create/reuse session according to explicit semantics, navigate to preview, and return bounded public page/session metadata.

**Gate:** focused authorization/reuse tests pass.

## Milestone 3 — `browser.close`

Close provider session idempotently and converge local session state.

# Failure / recovery cases to implement

```text
inaccessible app
provider session creation failure
preview unavailable
stale/dead provider session on reuse
repeated close
```

# Tests

```text
authorization
public/provider ID separation
open/reuse semantics
preview token not exposed
close idempotency
provider loss normalization
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Run a real Browser Run open/close smoke when configured.

# Documentation impact

Update architecture/local-development docs for browser-session ownership/provider config.

# Acceptance criteria

- [ ] narrow IDE browser runtime boundary exists;
- [ ] authorized app can open/reuse a browser session;
- [ ] provider IDs/tokens remain internal;
- [ ] close is idempotent;
- [ ] preview control tokens/credentials are not exposed;
- [ ] focused tests and `corepack pnpm check` are green;
- [ ] configured provider smoke is reported accurately.

# Stop condition

Stop when persistent browser session lifecycle is reliable; do not implement inspection/interaction/screenshot features.

# Non-goals

```text
- No raw Playwright/CDP public API.
- No browser inspect events.
- No screenshot product.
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
