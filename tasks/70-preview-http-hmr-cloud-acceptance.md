# Task 70 — Preview HTTP and HMR Cloud Acceptance

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: prove the final per-project preview origin works for normal HTTP/SPAs/assets and Vite HMR WebSockets through the real Cloudflare route.

```text
- real preview/proxy acceptance + only evidence-driven proxy fixes
- <=3 milestones
- one runtime/browser failure model
- no DNS/auth redesign
```

## Goal

Prove a bootstrapped per-project preview origin serves normal application traffic and preserves live Vite HMR over a real WebSocket upgrade without full page reload, cross-project state leakage, or unsafe proxy retries.

## Why now / dependency

Depends on Tasks 67–69. This closes the Task-27 parent plan with real provider/browser evidence.

## Required context

Read:

```text
tasks/27-per-project-preview-origins.md
tasks/67-preview-host-mapping-and-fail-closed-routing.md
tasks/68-preview-bootstrap-cookie-isolation.md
tasks/69-preview-wildcard-routing-infrastructure.md
tasks/TEMPLATE.md engineering-quality gate
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/sandbox/proxy.ts
apps/platform/src/sandbox/ide-runtime.ts
tests/cloud/**
```

## Current implementation / starting map

Current proxy behavior already:

```text
- strips control-plane credentials from generated-app requests;
- synthesizes trusted proxy headers;
- retries only GET/HEAD;
- preserves upstream 101 + Response.webSocket when present;
- returns preview.unavailable on proxy failure.
```

Preserve those invariants. This task is acceptance-first: change proxy/runtime code only when the real failing evidence identifies a concrete incompatibility.

## Current upstream research — revalidate before implementation

Current Cloudflare/Sandbox guidance establishes:

```text
- Worker WebSocket upgrades are represented through a 101 response carrying `response.webSocket`;
- WebSocket/HMR application traffic through the preview proxy is separate from the Sandbox SDK Worker↔container transport mode;
- Sandbox SDK's older HTTP/WebSocket internal transports are deprecated in favor of RPC, but that does not mean browser HMR WebSockets should be removed;
- current stable/@next Sandbox package/image lines must remain aligned when deploying container-backed Workers;
- arbitrary sleeps/full test retries are not a substitute for observing WebSocket/HMR readiness.
```

Re-check pinned `@cloudflare/sandbox` source/types and current Vite behavior only if the real cloud trace fails.

## Locked decisions / invariants

```text
- absolute Vite assets/routes stay on the canonical per-project origin;
- HMR socket uses the same per-project hostname and browser cookie/origin state;
- HMR is a genuine WebSocket upgrade path, not polling or forced navigation;
- persistent browser session survives source edit via HMR;
- project A and project B browser/application/control cookies remain isolated;
- no provider/runtime IDs or control credentials leak into public/upstream generated-app traffic;
- no forced reload is accepted as an HMR substitute;
- non-idempotent HTTP methods are never blindly retried by the proxy;
- provider/control-plane telemetry may aid diagnosis but is not a synchronization oracle.
```

## Implementation decisions still open

```text
- exact cloud fixture content and DOM marker;
- exact browser/CDP/Playwright instrumentation for detecting full navigation versus HMR update;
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
Sandbox lifecycle/transport migration unless directly required by a proven preview failure and separately scoped
```

## External research questions

If acceptance fails, capture evidence first, then verify the exact relevant upstream behavior:

```text
1. Does the pinned Sandbox `fetch()` path preserve 101/webSocket responses exactly as expected?
2. Does current Vite derive HMR host/protocol/port correctly behind the trusted forwarded host/proto headers VibeEasy supplies?
3. Is failure caused by Cloudflare route/TLS, Worker proxy, Sandbox service exposure, or Vite client configuration?
4. Is the pinned Sandbox package/image line aligned in the deployed environment?
```

Do not redesign the proxy from generic memory before locating the failing layer.

## Engineering proof obligations

Prove with the real deployed route:

```text
- bootstrap → clean URL → `/` works;
- `/@vite/client`, JS/CSS/assets, query strings, redirects, and an SPA history route preserve the per-project origin;
- HMR WebSocket request upgrades successfully through Worker → Sandbox and stays connected;
- a focused source edit changes rendered DOM without a full navigation/reload;
- a marker placed only in page JS memory survives the update, proving continuity;
- browser records no cross-project cookie/control leakage between two project origins;
- POST/other non-idempotent proxy requests are not replayed after an ambiguous upstream failure;
- diagnostics identify whether a failure is DNS/TLS/routing/auth/proxy/runtime/Vite before cleanup.
```

# Implementation playbook

## Milestone 1 — HTTP/SPA/assets acceptance

### Deliverable

The real preview origin serves ordinary generated-application traffic after Task-68 bootstrap.

### Implementation direction

Use the public preview path, not a privileged Sandbox URL. Assert URL/origin after redirects. Include at least one method/body request if the starter app exposes a suitable endpoint so proxy body/header behavior is exercised without adding fake production behavior.

### Validate before continuing

Real cloud/browser assertions for `/`, `/@vite/client`, assets, query string, redirect, and SPA history route are green.

**Gate:** do not touch HMR proxy code while basic route/TLS/auth traffic is still failing.

## Milestone 2 — persistent-page HMR acceptance

### Deliverable

One real page receives a source update through Vite HMR and preserves JS/browser session state.

### Implementation direction

Capture browser navigation count/load events and WebSocket/network evidence before editing. Set an in-memory sentinel that a full reload would erase, then use public workspace editing/checkpoint/runtime flow required by the fixture. Wait on the actual rendered condition, not a fixed sleep.

### Validate before continuing

Rendered update appears, HMR socket remains on same origin, and sentinel/navigation evidence proves no full reload.

## Milestone 3 — cross-project isolation + diagnostics/cleanup

### Deliverable

Two project preview origins remain isolated and failures preserve enough bounded diagnostics before fixture teardown.

### Implementation direction

Reuse cloud fixture ownership and diagnostic-before-cleanup patterns. Capture bounded browser console/network/WebSocket status plus relevant platform error IDs; never dump cookies/tokens.

### Validate before continuing

A/B cookie/origin checks pass and cleanup is idempotent.

# Prohibited shortcuts specific to this task

```text
- testing direct Sandbox/exposePort URLs instead of the public preview origin;
- treating HTTP 200 from `/` as proof HMR works;
- accepting page reload because final DOM eventually changed;
- adding arbitrary sleeps or blanket test retries instead of polling observable readiness;
- building a custom WebSocket relay before proving the existing 101 passthrough fails;
- retrying POST/PUT/PATCH/DELETE through proxy on transport failure;
- changing Sandbox internal transport because browser HMR itself uses WebSocket;
- asserting stale `wrangler containers instances` telemetry as runtime truth.
```

# Failure / recovery cases to implement

```text
DNS/TLS route failure
bootstrap authorization failure
asset/redirect host escape
WebSocket upgrade rejected/dropped
HMR falls back to full reload
non-idempotent request ambiguous failure
cross-project cookie/control leakage
runtime replacement during active preview
```

# Tests

Real browser/cloud acceptance is required for completion; mock-only HMR proof is insufficient. Local runtime tests should still cover proxy retry/header/WebSocket mapping deterministically.

# Verification ladder

```bash
# focused preview/proxy/runtime tests
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check

# configured real-cloud preview/HMR acceptance
corepack pnpm test:cloud
```

Run the exact repository cloud command/config for the designated environment and report preflight/unavailable conditions accurately.

# Documentation impact

Update preview/HMR docs only for verified final behavior or a researched mechanism change.

# Acceptance criteria

- [ ] normal HTTP/assets/SPA routes work on the canonical per-project origin;
- [ ] Vite HMR uses a real WebSocket through the existing proxy path;
- [ ] persistent page state survives edit/HMR without full navigation/reload;
- [ ] HMR socket and redirected/assets URLs remain on the per-project host;
- [ ] non-idempotent requests are not blindly replayed;
- [ ] cross-project browser/control state remains isolated;
- [ ] failures capture bounded diagnostics before cleanup;
- [ ] deterministic repo checks are green and real cloud/browser acceptance passes or is reported accurately.

# Stop condition

Stop when Task 27's per-project preview origin is proven end to end; do not continue into Browser Run product work.

# Non-goals

```text
- No Browser Run API.
- No custom WebSocket relay without evidence.
- No preview infrastructure redesign.
- No unrelated Sandbox SDK migration.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- public preview path tested:
- HMR continuity proof:
- proxy retry/security invariants:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
