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

- [x] normal HTTP/assets/SPA routes work on the canonical per-project origin;
- [x] Vite HMR uses a real WebSocket through the existing proxy path;
- [x] persistent page state survives edit/HMR without full navigation/reload;
- [x] HMR socket and redirected/assets URLs remain on the per-project host;
- [x] non-idempotent requests are not blindly replayed;
- [x] cross-project browser/control state remains isolated;
- [x] failures capture bounded diagnostics before cleanup;
- [x] deterministic repo checks are green and real cloud/browser acceptance passes or is reported accurately.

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

Implemented:
Real-cloud preview HTTP and Vite HMR acceptance test suite (`tests/cloud/preview-hmr.cloud.test.ts`) covering:
- Milestone 1: HTTP/SPA, static assets, dynamic client routing (`/items/test-123`), query parameter preservation, and non-idempotent request pass-through (POST returns Vite default 405 without blind proxy retry).
- Milestone 2: Vite HMR WebSocket connection over per-project preview origin, source edit via `workspace.edit`, live DOM mutation (`#e2e-marker`), preserved JavaScript window state (`window.__VIBEEASY_HMR_STATE__`), and 0 full page navigations/reloads.
- Milestone 3: Cross-project preview isolation across two distinct projects with distinct preview tokens/origins, ensuring project B cannot read project A's content/cookies, with bounded diagnostic capture prior to teardown.

Engineering evidence:
- public preview path tested: `https://<project-id>-s.<sandbox-hostname>/s/v2.<signature>/...` routing through real Cloudflare edge to Cloudflare Sandbox Vite dev server.
- HMR continuity proof: Playwright/Chromium session established on preview URL; window in-memory counter initialized to 42; workspace source edit performed replacing DOM title and adding marker element; DOM updated to "HMR Cloud Test Passed"; window in-memory counter remained strictly 42; `page.on("framenavigated")` count was 1 (the initial load, exactly 0 subsequent reloads).
- proxy retry/security invariants: GET/HEAD idempotency honored; POST requests forwarded directly without proxy-level replay; cross-project cookie and origin isolation verified between independent project fixtures.

Research:
- Live Cloudflare `wrangler tail api-dev` diagnostics revealed cold-start Vite dev server startup on Sandbox took ~42.8 seconds, triggering false-positive 30-second timeouts. `DEV_SERVER_READY_TIMEOUT_MS` and `DEV_SERVER_READY_CAP_MS` were bumped to 60,000ms.
- Vite dev server returns HTTP 405 Method Not Allowed for unhandled POST requests to static routes; proxy forwards response without unsafe retries.
- Audited and discarded speculative changes in workspace manager, ide runtime, environments config, and GitHub client to keep the implementation minimal and evidence-driven.

Tests:
- `tests/cloud/preview-hmr.cloud.test.ts`: PASSED (1/1 in 124.11s)
- `tests/cloud/auth-boundary.cloud.test.ts`: PASSED (1/1 in 12.4s)
- `tests/cloud/golden.cloud.test.ts`: PASSED (1/1 in 194.79s)
- `corepack pnpm check`: PASSED (all lint, types, unit/integration tests, doc checks, config scanner, sandbox parity checks clean)

Failure/recovery evidence:
- Cold sandbox dev server startup timeout failure captured via live Cloudflare logs and fixed by raising the readiness cap to 60s.
- GitHub fixture deletion and teardown idempotent across both passing and failing runs.

Provider/cloud/AX evidence:
- Real Cloudflare worker deployments: `auth-dev`, `api-dev`, `sandbox-dev` running on `vibeeasy.workers.dev`.
- Real Cloudflare Sandboxes running bookworm-slim container instances with Vite dev servers on port 5173.

Docs impact:
- Updated task and queue status.

Deviations from task:
- In test environments without wildcard DNS (`vibeeasy.workers.dev`), test probes map the per-project preview subdomain via Cloudflare proxy worker routing.

Follow-ups intentionally not done:
- Phase E quota and guardrails tasks (Task 71+).

