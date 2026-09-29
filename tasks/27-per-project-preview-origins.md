# Task 27 — Per-Project Preview Origins — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> Preview hostname identity, routing, authorization/cookies, DNS/TLS infrastructure and HTTP/HMR acceptance are separate executable concerns.

## Goal

Give every Project a deterministic isolated preview browser origin while preserving signed authorization, generated-application cookies, normal HTTP/SPAs/assets, and Vite HMR WebSockets.

## Canonical environment naming

Development/test after Task 140:

```text
preview base used by Sandbox exposePort(): vibeeasy.dev
Project: p-<public-project-id-payload>.vibeeasy.dev
```

Development service origins remain separate:

```text
auth-dev.vibeeasy.dev → auth-dev
api-dev.vibeeasy.dev  → api-dev
```

Generated-app domain remains:

```text
apps.vibeeasy.dev
```

The abandoned development shapes are not canonical:

```text
*.sandbox-dev.vibeeasy.dev
*.sandbox-dev.vibeeasy.workers.dev
```

The flat first-level Project hostname keeps development previews inside free Universal SSL coverage (`*.vibeeasy.dev`) and avoids the deeper-wildcard Advanced Certificate Manager requirement.

Production preview naming is not changed implicitly by this development correction.

## Locked product invariants

```text
- canonical host uses public Project ID payload, never internal UUID or display slug;
- rename does not change preview origin;
- unknown/reserved first-level hosts fail closed;
- development Project host prefix is `p-` and only canonical p-* payload hosts dispatch as Project previews;
- host identity and signed preview authorization must agree;
- bootstrap token disappears from normal browser URL after establishing host-only control cookie;
- generated apps cannot overwrite reserved preview-control cookie;
- platform auth/provider credentials never enter generated app requests;
- wildcard routing uses one proxied wildcard DNS record + Worker Route, not per-Project routes/resources;
- broad `*.vibeeasy.dev` routing must not steal auth/API/apps/reserved service hosts;
- one platform Worker remains the preview/control server;
- HMR works on the same per-Project origin;
- development DNS/TLS/routing is declaratively owned and uses Universal SSL first-level coverage;
- Task 140 must remove abandoned deeper-wildcard/ACM development infrastructure and reconcile provider state;
- production naming is unchanged by Task 140.
```

## Executable child tasks

1. [x] [`67-preview-host-mapping-and-fail-closed-routing.md`](67-preview-host-mapping-and-fail-closed-routing.md) — original canonical Project host mapping + explicit fail-closed Worker routing foundation.
2. [x] [`68-preview-bootstrap-cookie-isolation.md`](68-preview-bootstrap-cookie-isolation.md) — host/token binding + token-free host-scoped control cookie flow.
3. [x] [`69-preview-wildcard-routing-infrastructure.md`](69-preview-wildcard-routing-infrastructure.md) — declarative wildcard DNS/Worker Route infrastructure foundation.
4. [x] [`70-preview-http-hmr-cloud-acceptance.md`](70-preview-http-hmr-cloud-acceptance.md) — HTTP/SPA/assets/HMR/cross-project behavior implementation and earlier provider evidence.
5. [`140-development-preview-custom-domain-routing.md`](140-development-preview-custom-domain-routing.md) — finish the owned-domain cutover to `auth-dev.vibeeasy.dev`, `api-dev.vibeeasy.dev`, and flat `p-<payload>.vibeeasy.dev` Project origins; remove obsolete nested-domain/ACM assumptions and resources; rerun real HTTPS/OAuth/MCP/preview/HMR acceptance.

## Why Task 140 reopens the environment gate

Earlier preview behavior/proxy tests were useful, but later real Chromium/Browser Run acceptance identified the provider/environment defect in the old nested `workers.dev` shape:

```text
project-<payload>.sandbox-dev.vibeeasy.workers.dev
→ ERR_SSL_VERSION_OR_CIPHER_MISMATCH
```

The first correction to `<project>.sandbox-dev.vibeeasy.dev` would still require a deeper wildcard certificate. The final development design instead uses the Cloudflare-recommended first-level preview shape:

```text
p-<payload>.vibeeasy.dev
```

which is covered by Universal SSL on the active full `vibeeasy.dev` zone.

Task 140 owns the complete development ingress correction and its real acceptance.

## Parent completion condition

Task 27 is complete for closed beta when Tasks 67–70 remain green **and Task 140 passes** on the final development Project origin.

Required final evidence:

```text
canonical development Project hostname = p-<payload>.vibeeasy.dev
real Universal-SSL HTTPS handshake succeeds
auth-dev/api-dev exact service origins remain correct
signed bootstrap/cookie flow works
HTTP/assets/SPA work
HMR WebSocket stays on same Project origin
malformed/reserved sibling hosts fail closed
old nested sandbox-dev development resources are absent
```

Do not implement this parent directly.
