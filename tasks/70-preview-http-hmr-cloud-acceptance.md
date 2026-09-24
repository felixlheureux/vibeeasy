# Task 70 — Preview HTTP and HMR Cloud Acceptance

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: prove the final per-app preview origin works for normal HTTP/SPAs/assets and Vite HMR WebSockets through the real Cloudflare route.

```text
- real preview/proxy acceptance + only evidence-driven proxy fixes
- <=3 milestones
- one runtime/browser failure model
- no DNS/auth redesign
```

## Goal

Prove a bootstrapped per-app preview origin serves normal application traffic and preserves live Vite HMR without page reload or cross-app browser-state leakage.

## Why now / dependency

Depends on Tasks 67–69. This closes the Task-27 parent plan with real provider/browser evidence.

## Required context

Read:

```text
tasks/27-per-app-preview-origins.md
tasks/67-preview-host-mapping-and-fail-closed-routing.md
tasks/68-preview-bootstrap-cookie-isolation.md
tasks/69-preview-wildcard-routing-infrastructure.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/sandbox/proxy.ts
tests/cloud/**
```

## Current implementation / starting map

Preserve the existing `Response.webSocket` 101 proxy path unless real evidence proves it insufficient. Do not build a custom relay preemptively.

## Locked decisions / invariants

```text
- absolute Vite assets/routes stay on the per-app origin;
- HMR uses the same per-app host;
- persistent browser session survives source edit via HMR;
- app A and app B browser state/control cookies are isolated;
- no provider/runtime IDs leak into public responses;
- no forced reload is accepted as an HMR substitute.
```

## Implementation decisions still open

```text
- exact cloud fixture content;
- only evidence-driven small proxy/Vite compatibility fixes.
```

## Scope

### Expected to change

```text
tests/cloud preview/browser fixtures
focused preview runtime tests
apps/platform/src/sandbox/proxy.ts only if real failure requires it
starter Vite config only if current supported behavior genuinely requires it
```

### Do not change in this task

```text
DNS ownership
preview token/cookie architecture
Browser Run product API
Sandbox lifecycle
```

## External research questions

If HMR fails, verify current Cloudflare Sandbox/Vite/WebSocket behavior and pinned source/types before changing proxy architecture.

# Implementation playbook

## Milestone 1 — HTTP/SPA/assets acceptance

Through a real per-app origin prove `/`, `/@vite/client`, source/assets, API path, query strings, redirects, and one SPA history route work after bootstrap.

**Gate:** normal HTTP acceptance must be green before HMR changes.

## Milestone 2 — HMR persistent-page acceptance

Open page, set a JS marker, perform `workspace.edit/write`, observe rendered update over HMR, and prove marker/page session remains without full navigation/reload.

**Gate:** if red, capture WebSocket/preview diagnostics before changing proxy code.

## Milestone 3 — cross-app isolation + cleanup

Prove two app origins do not share control/application cookies or route each other's preview identity, then clean fixtures.

# Failure / recovery cases to implement

```text
asset path routed to wrong host
WebSocket upgrade rejected/dropped
full page reload instead of HMR
cross-app cookie/control leakage
provider route unavailable
```

# Tests

Real browser/cloud acceptance is required for completion; mock-only HMR proof is insufficient.

# Verification ladder

```bash
# focused preview/runtime tests
corepack pnpm check
# configured real-cloud preview/HMR acceptance
```

# Documentation impact

Update preview/HMR docs only for verified final behavior.

# Acceptance criteria

- [ ] normal HTTP/assets/SPA routes work on per-app origin;
- [ ] Vite HMR works through real WebSocket proxy;
- [ ] persistent page state survives edit/HMR without reload;
- [ ] HMR socket uses the per-app host;
- [ ] cross-app browser/control state remains isolated;
- [ ] `corepack pnpm check` is green;
- [ ] real cloud/browser acceptance passes or is reported accurately as unavailable/failed.

# Stop condition

Stop when Task 27's per-app preview origin is proven end to end; do not continue into browser-observation product work.

# Non-goals

```text
- No Browser Run API.
- No custom WebSocket relay unless real evidence requires a narrow fix.
- No preview infrastructure redesign.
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
