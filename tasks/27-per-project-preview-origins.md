# Task 27 — Per-Project Preview Origins — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> Preview hostname identity, routing, authorization/cookies, DNS/TLS infrastructure and HTTP/HMR acceptance are separate executable concerns.

## Goal

Give every Project a deterministic isolated preview browser origin while preserving signed authorization, generated-application cookies, normal HTTP/SPAs/assets, and Vite HMR WebSockets.

## Canonical environment naming

Development/test:

```text
base:    sandbox-dev.vibeeasy.dev
Project: <project-host>.sandbox-dev.vibeeasy.dev
```

Reserved:

```text
sandbox.vibeeasy.dev
```

The reserved hostname is not consumed by development.

Nested Project hosts under `vibeeasy.workers.dev` are not the canonical beta preview architecture.

## Locked product invariants

```text
- canonical host uses public Project ID payload, never internal UUID or display slug;
- rename does not change preview origin;
- unknown hosts fail closed;
- host identity and signed preview authorization must agree;
- bootstrap token disappears from normal browser URL after establishing host-only control cookie;
- generated apps cannot overwrite reserved preview-control cookie;
- platform auth/provider credentials never enter generated app requests;
- wildcard routing uses proxied wildcard DNS + Worker Route, not per-Project routes/resources;
- one platform Worker remains the preview/control server;
- HMR works on the same per-Project origin;
- development custom-domain DNS/TLS is declaratively owned and certificate coverage includes the exact deeper wildcard;
- production naming is not changed implicitly by development work.
```

## Executable child tasks

1. [x] [`67-preview-host-mapping-and-fail-closed-routing.md`](67-preview-host-mapping-and-fail-closed-routing.md) — canonical Project host mapping + explicit fail-closed Worker routing.
2. [x] [`68-preview-bootstrap-cookie-isolation.md`](68-preview-bootstrap-cookie-isolation.md) — host/token binding + token-free host-scoped control cookie flow.
3. [x] [`69-preview-wildcard-routing-infrastructure.md`](69-preview-wildcard-routing-infrastructure.md) — declarative wildcard DNS/Worker Route infrastructure model.
4. [x] [`70-preview-http-hmr-cloud-acceptance.md`](70-preview-http-hmr-cloud-acceptance.md) — existing HTTP/SPA/assets/HMR/cross-project behavior implementation and earlier provider evidence.
5. [`140-development-preview-custom-domain-routing.md`](140-development-preview-custom-domain-routing.md) — move development/test from unsupported nested `workers.dev` preview hosts to `sandbox-dev.vibeeasy.dev`, provision exact wildcard DNS/Worker routes/certificate coverage, and rerun real public HTTPS/HMR acceptance.

## Why Task 140 reopens the environment gate

The earlier preview behavior/proxy tests were useful, but later real Chromium and Browser Run acceptance identified a provider/environment defect:

```text
project-<payload>.sandbox-dev.vibeeasy.workers.dev
→ ERR_SSL_VERSION_OR_CIPHER_MISMATCH
```

The `vibeeasy.dev` zone is now available in the development Cloudflare account, so the correct fix is to deploy the already-designed custom-domain route rather than weaken TLS or change Project isolation.

Task 140 owns only that environment/routing correction and its real acceptance.

## Parent completion condition

Task 27 is complete for closed beta when Tasks 67–70 remain green **and Task 140 passes** on the canonical development Project origin.

Required final evidence:

```text
canonical development Project hostname = *.sandbox-dev.vibeeasy.dev
real HTTPS handshake succeeds
signed bootstrap/cookie flow works
HTTP/assets/SPA work
HMR WebSocket stays on same Project origin
malformed/sibling hosts fail closed
```

Do not implement this parent directly.
