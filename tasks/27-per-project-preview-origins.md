# Task 27 — Per-Project Preview Origins — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original Task 27 combined protocol hostname identity, Worker host routing, preview authorization/cookies, Cloudflare DNS/Worker Route infrastructure, HTTP proxy behavior, and HMR acceptance. These are separate executable tasks.

## Goal

Give every project a deterministic isolated preview browser origin while preserving signed authorization, generated-application cookies, normal HTTP/SPAs/assets, and Vite HMR WebSockets.

## Locked product invariants

```text
- canonical host uses public project ID payload, never internal UUID or display slug;
- rename does not change preview origin;
- unknown hosts fail closed;
- host identity and signed preview authorization must agree;
- bootstrap token disappears from normal browser URL after establishing host-only control cookie;
- generated apps cannot overwrite reserved preview-control cookie;
- platform auth/provider credentials never enter generated app requests;
- wildcard routing uses proxied wildcard DNS + Worker Route, not wildcard Custom Domain;
- one platform Worker remains the preview/control server;
- HMR must work on the same per-project origin.
```

## Executable child tasks

1. [`67-preview-host-mapping-and-fail-closed-routing.md`](67-preview-host-mapping-and-fail-closed-routing.md) — canonical project host mapping + explicit fail-closed Worker routing.
2. [`68-preview-bootstrap-cookie-isolation.md`](68-preview-bootstrap-cookie-isolation.md) — host/token binding + token-free host-scoped control cookie flow.
3. [`69-preview-wildcard-routing-infrastructure.md`](69-preview-wildcard-routing-infrastructure.md) — declarative wildcard DNS/Worker Route infrastructure.
4. [`70-preview-http-hmr-cloud-acceptance.md`](70-preview-http-hmr-cloud-acceptance.md) — real HTTP/SPA/assets/HMR/cross-project isolation acceptance.

## Parent completion condition

Task 27 is complete when Tasks 67–70 are complete and the real per-project origin is isolated, token-safe, routable, and HMR-capable.

Do not implement this parent directly.