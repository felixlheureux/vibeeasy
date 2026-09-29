# Task 142 — Deliver Project preview HMR after source edits

**Priority:** P0

## Task-size gate

One outcome: a focused `workspace.write` to a running Project application updates an already open preview page through Vite HMR without full navigation. Keep implementation within the source-write/runtime observation and preview WebSocket proxy seams plus focused tests. Cold `workspace.ensure` reliability belongs to Task 141.

## Goal

Make live source edits appear in the existing Project preview page through HMR while preserving the page's in-memory state.

## Why now / dependency

Task 140's first real-cloud run that completed `workspace.ensure` then passed flat-host HTTPS bootstrap, page, Vite client, and asset requests, but the DOM never showed the marker written to `src/App.tsx` within 60 seconds. The initial run did not isolate file propagation from WebSocket delivery. A later diagnostic test added source reread, served-module polling, and WebSocket observation, but cold `workspace.ensure` failed before reaching those checks. Complete Task 141 first, then diagnose this separate HMR failure. Task 140 remains open for final ingress and HMR acceptance.

## Required context

Read `AGENTS.md`, `docs/README.md`, `docs/project-vocabulary.md`, `docs/code-architecture.md`, `docs/testing.md`, and `docs/external-dependency-research.md`. Inspect the pinned Sandbox SDK and Vite versions/config, official Cloudflare Sandbox preview/WebSocket docs, and official Vite HMR documentation/source for the exact behavior under test.

## Current implementation / starting map

- `apps/platform/src/ide/service.ts` and `mcp.ts` — authorized `workspace.write` path.
- `apps/platform/src/sandbox/files.ts` and `workspace.ts` — source write and dev server lifecycle.
- `apps/platform/src/sandbox/processes.ts` — standard Vite process readiness.
- `apps/platform/src/sandbox/preview-app.ts` and `proxy.ts` — authenticated preview and WebSocket upgrade to Sandbox port 5173.
- `apps/platform/src/sandbox/preview-security.test.ts` — existing narrow proxy/security test pattern.
- `tests/cloud/preview-hmr.cloud.test.ts` — actual source, served-module, WebSocket, DOM, and no-reload evidence.

Reuse the existing `HeadlessIdeService` → `WorkspaceRuntime` path and Sandbox preview proxy. The HMR failure can arise before or after the WebSocket boundary; locate the broken phase before editing. Do not assume a WebSocket opened merely because `/@vite/client` returned 200.

## Locked decisions / invariants

- The generated application's Vite server owns HMR; VibeEasy owns source edits, process lifecycle, ingress, and proxying.
- `workspace.write` remains whole-file desired-state replacement under one Project coordination lease.
- Preview host, signed authorization, and host-only `__Host-ve_preview` cookie stay Project-scoped and fail closed.
- Strip platform credentials and reserved cookies before sending any HTTP or WebSocket request to generated application code.
- Preserve byte/stream bounds and safe diagnostics; browser/source data is untrusted.
- Do not add page polling/reload as an HMR substitute or weaken the existing cloud assertion.

## External research questions

1. What WebSocket handshake/`101` semantics do the pinned Sandbox SDK and Workers runtime support through `sandbox.fetch()` and Worker response forwarding?
2. What host/protocol/path does the pinned Vite client choose for HMR behind a same-origin HTTPS reverse proxy, and what config is necessary, if any?
3. Does the pinned Sandbox file-write API guarantee that Vite's watcher observes the write, or is a supported write mode/event required?

Classify each answer as documented guarantee, pinned implementation behavior, observed cloud behavior, or assumption before coding. Any new hostname/timeout/runtime setting must use the canonical config owner in `docs/configuration.md`.

## Engineering proof obligations

- Source readback after `workspace.write` matches the desired bytes and the live Vite module serves those bytes.
- The browser establishes an authorized same-Project HMR WebSocket; upgrades preserve the necessary headers and do not leak platform credentials.
- A file edit produces a Vite update visible in an already open page with its JS sentinel intact and no full navigation.
- Missing/invalid preview authorization and cross-Project origin use remain denied for HTTP and WebSocket.
- A disconnected/failed HMR transport reports bounded, safe evidence instead of silently appearing successful.

## Implementation playbook

### Milestone 1 — Isolate the broken phase

After Task 141 permits a cold ensure, run the existing real-cloud HMR test with bounded diagnostics. Record source readback, served `src/App.tsx`, WebSocket open/close/frame evidence, Vite process state, and DOM result without logging source, cookies, or tokens. Determine whether the failure is file observation, Vite update generation, WebSocket upgrade/proxy, or browser client configuration.

### Milestone 2 — Fix the owning seam

Make the smallest change in the actual source-write, Vite process/config, or preview proxy boundary. Add focused tests for the discovered failure and its trust/recovery behavior. Keep the existing Project coordination and preview authorization path.

### Milestone 3 — Real-cloud proof

Run the full persistent-page HMR acceptance on `p-<payload>.vibeeasy.dev`, including no reload, same-origin WebSocket, source-to-DOM update, and cross-Project isolation. This supplies Task 140's remaining preview/HMR proof; Task 140 still owns final infrastructure/auth/API validation and closure.

## Failure / recovery cases

- Source readback succeeds but served Vite module is stale: inspect file watcher/process generation before retrying writes.
- Module is fresh but WebSocket is absent or closes: inspect handshake/proxy status and preserve auth checks.
- WebSocket is open but no update reaches DOM: inspect bounded Vite/browser event evidence and classify the responsible phase.
- HMR connection loses auth or targets another Project: deny rather than fall back to a shared preview or cross-origin connection.

## Tests and verification ladder

1. Focused source-write/process/proxy tests for the diagnosed seam.
2. Relevant preview security and routing tests, then `corepack pnpm check:architecture`.
3. `corepack pnpm check`.
4. `corepack pnpm test:cloud tests/cloud/preview-hmr.cloud.test.ts` after Task 141, with real HTTPS and browser WebSocket evidence.

The cloud suite must pass, not skip. A forced reload or a test that only checks updated source bytes is insufficient.

## Documentation impact

Update active preview/runtime docs only if the proven HMR or proxy contract changes. Keep Task 140 open until its final acceptance is complete.

## Acceptance criteria

- [ ] The failing phase is identified with bounded real-cloud evidence.
- [ ] A live Project source edit updates the already open page through authenticated same-origin HMR with no full navigation.
- [ ] Project origin/cookie/credential isolation holds for WebSocket upgrades.
- [ ] Focused tests and `corepack pnpm check` pass.
- [ ] The real-cloud preview HMR suite passes and Task 140 can consume its evidence.
- [ ] No alternate preview path or unrelated workspace feature is added.

## Stop condition

Stop after HMR delivery is proven. Do not turn this into cold Sandbox startup or new preview infrastructure work.

## Non-goals

- Cold `workspace.ensure` recovery (Task 141).
- Preview hostname/certificate/provider reconciliation (Task 140).
- A VibeEasy-owned replacement for framework HMR.

## Completion report

Report: diagnosed phase; authoritative seam and failure/recovery evidence; official Sandbox/Vite research; focused and full checks; real-cloud WebSocket/source/DOM/no-reload proof; docs impact and deviations.
