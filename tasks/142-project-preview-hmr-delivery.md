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


## Reviewed recommendations — 2026-09-29

### Cloudflare/Vite model to implement against

Pinned relevant stack: Vite resolves to 6.4.3, @cloudflare/vite-plugin is ^1.57.0, and Sandbox package/image are both 0.13.0-next.751.1. Keep the matched Sandbox package/image line while diagnosing this blocker.

Cloudflare documents two WebSocket patterns:

- exposePort() + proxyToSandbox() for SDK-managed public preview URL hostnames.
- sandbox.wsConnect(request, port) when a Worker has custom routing/authentication logic and needs to connect an incoming WebSocket to a Sandbox service.

VibeEasy intentionally owns the stable public origin p-<project-payload>.vibeeasy.dev plus Project-bound signed bootstrap/cookie authorization. Therefore the preferred fit is to keep VibeEasy's Worker-fronted authentication/routing and use wsConnect() only for the authenticated WebSocket transport. Do not replace the public origin with an SDK tokenized hostname or a tunnel.

Vite 6 expects a reverse proxy in front of the dev server to proxy the HMR WebSocket. Do not start by hard-coding server.hmr host/protocol/clientPort. First prove what URL the browser actually dials.

### Current-code diagnosis

apps/platform/src/sandbox/proxy.ts currently sends ordinary HTTP and WebSocket upgrades through the same sandbox.fetch() path. It also defines retryability from HTTP method alone, so an HMR WebSocket upgrade (which is a GET) is treated as retryable and can be replayed. That is a concrete transport bug regardless of whether it is the only HMR failure.

The current proxy should be split by transport after VibeEasy authorization has already succeeded:

- ordinary HTTP -> existing sanitized sandbox.fetch(http://localhost:5173/...) path with its bounded GET/HEAD retry policy.
- WebSocket upgrade -> one sanitized sandbox.wsConnect(request, 5173) call, no replay/retry of the upgrade.

A historical Cloudflare Sandbox issue reported a Vite HMR bridge failure on Sandbox 0.10.0; Cloudflare reported it fixed in 0.11.0. The current pinned line is newer. Do not add a workaround for that historical defect unless real-cloud evidence reproduces it on 0.13.0-next.751.1.

### Recommended proxy implementation

Detect Upgrade: websocket before the ordinary HTTP retry loop. The request must already have passed canonical p-<payload>.vibeeasy.dev host classification, valid Project-bound preview authorization, host/project identity agreement, and workspace-ready checks.

Use a dedicated WebSocket request sanitizer. Strip Authorization, Better Auth/VibeEasy platform cookies, preview-control cookies before forwarding to generated application code, Cloudflare/internal identity headers, caller-provided x-vibeeasy-* and x-forwarded-* values. Preserve the WebSocket handshake fields required by the browser/Vite, including Upgrade, Connection, Origin, Sec-WebSocket-Key, Sec-WebSocket-Version, and Sec-WebSocket-Protocol (Vite uses the vite-hmr subprotocol).

Do not rewrite Origin to localhost. Preserve the external browser origin. If trusted forwarding headers are needed by generated application code, recreate them only from server-trusted values after stripping caller copies.

Call sandbox.wsConnect() exactly once for the upgrade and return the resulting 101/WebSocket response. A failed upgrade maps to preview.unavailable with bounded internal diagnostics; it must not trigger a second WebSocket attempt.

Keep response-cookie protection for generated application responses. Do not allow generated code to overwrite VibeEasy's host-only preview-control cookie.

### Vite configuration recommendation

Do not add server.hmr host/protocol/clientPort unless browser evidence proves Vite is targeting the wrong origin. With a functioning same-origin reverse proxy, the desired socket is wss://p-<same-project>.vibeeasy.dev on the page origin.

Also review the starter's server.allowedHosts: true. Vite documents the fully permissive setting as a DNS-rebinding risk. Prefer the narrowest host policy that works with VibeEasy's proxy. If the upstream request reaching Vite uses Host localhost:5173, localhost is sufficient for the internal hop; if the external Host is intentionally preserved, allow only the owned .vibeeasy.dev host family needed by the platform. Do not enable permissive CORS as a workaround.

### Diagnostic decision tree

After workspace.write, isolate the failing phase in this order:

A. workspace.read still returns old bytes -> source-write bug.
B. workspace.read returns new bytes but GET /src/App.tsx remains stale -> Vite filesystem observation or wrong dev-process generation.
C. served module is fresh but no HMR WebSocket exists -> browser client/upgrade routing bug.
D. HMR WebSocket opens then closes before the edit -> proxy/SDK bridge or authorization bug.
E. WebSocket stays open and module is fresh but no update frame is emitted -> Vite watcher/update-generation bug.
F. update frame reaches the client but DOM does not change -> React Fast Refresh/module-boundary or test-fixture behavior.

Do not change the file-write implementation until this ladder proves that file notification is the failing seam. Cloudflare's Sandbox file APIs do not document a requirement for synthetic touch commands, polling watchers, or browser reload after writeFile().

### Focused regression tests

Add tests proving:

- ordinary GET still uses sandbox.fetch and retains the bounded HTTP retry behavior.
- WebSocket upgrade calls wsConnect exactly once with target port 5173 and never enters the HTTP retry loop.
- WebSocket sanitization strips platform credentials/control cookies while preserving Origin and Sec-WebSocket-Protocol.
- wsConnect failure produces canonical preview.unavailable and no second upgrade attempt.
- invalid or cross-Project preview authorization is rejected before wsConnect is invoked.

### Real-cloud HMR proof

Strengthen tests/cloud/preview-hmr.cloud.test.ts so the HMR socket itself is identified and validated, rather than accepting any WebSocket observed by Playwright. Assert that the socket origin is wss://p-<same-project>.vibeeasy.dev, it is open before the source edit, it remains usable through the edit, and received Vite update/frame evidence is captured when the browser API exposes it.

Fail the test if Vite falls back to localhost, workers.dev, another Project origin, or a Sandbox-internal hostname. Vite documents a direct-HMR fallback when reverse proxy WebSocket support fails; that fallback is not acceptable proof for VibeEasy.

The final proof remains: source readback matches desired bytes; served /src/App.tsx contains the marker; same-origin HMR WebSocket is healthy; no full navigation occurs; the in-memory sentinel survives; the DOM shows the new marker; Project isolation remains intact.

### Do not switch to tunnels

Cloudflare recommends tunnels for some public Sandbox URL use cases, but a tunnel URL would change VibeEasy's stable Project origin and bypass the current host/token/cookie ingress model. Task 142 is not authorization to replace p-<payload>.vibeeasy.dev with trycloudflare.com or named-tunnel URLs.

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

- [x] The failing phase is identified with bounded real-cloud evidence.
- [x] A live Project source edit updates the already open page through authenticated same-origin HMR with no full navigation.
- [x] Project origin/cookie/credential isolation holds for WebSocket upgrades.
- [ ] Focused tests and `corepack pnpm check` pass.
- [x] The real-cloud preview HMR suite passes and Task 140 can consume its evidence.
- [x] No alternate preview path or unrelated workspace feature is added.

## Stop condition

Stop after HMR delivery is proven. Do not turn this into cold Sandbox startup or new preview infrastructure work.

## Non-goals

- Cold `workspace.ensure` recovery (Task 141).
- Preview hostname/certificate/provider reconciliation (Task 140).
- A VibeEasy-owned replacement for framework HMR.

## Completion report

Report: diagnosed phase; authoritative seam and failure/recovery evidence; official Sandbox/Vite research; focused and full checks; real-cloud WebSocket/source/DOM/no-reload proof; docs impact and deviations.

## Implementation evidence — 2026-09-29

The failing phase was preview query bootstrap: Vite 6 sends its WebSocket authentication as `?token=...`, and the preview middleware interpreted that application parameter as a VibeEasy bootstrap token. The browser observed a failed Project-origin socket followed by a failed direct `wss://localhost:5173` fallback. Wrangler tail showed the upgrade request at the Project origin and upstream port. Bootstrap now consumes only `ve_token`; authorized Vite query parameters pass through. The proxy sends upgrades once through `sandbox.wsConnect()` and keeps HTTP GET retry separate.

The real-cloud `tests/cloud/preview-hmr.cloud.test.ts` passed after deployment to development. It asserts source readback, the served module, a healthy same-origin socket and Vite update frame, DOM update, preserved in-memory sentinel, no navigation, and distinct Project origins. Focused preview security tests and platform typecheck passed.

The repository-wide `corepack pnpm check` remains red for unrelated baseline issues: `tests/diagnose.test.ts` supplies only `CLOUDFLARE_API_TOKEN` in a diagnostic CLI test and fails earlier on its missing `CLOUDFLARE_ACCOUNT_ID`; repository Biome also reports errors in untouched files. Architecture, docs, config, sandbox parity, test convention, and changed-file Biome checks passed. Keep the full-check acceptance item open until the baseline gate is repaired.
