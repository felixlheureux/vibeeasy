# Task 27 — Per-App Preview Origins

**Priority: P0 — beta security and UX invariant**

## Goal

Move live development previews from the current shared browser origin:

```text
https://sandbox.vibeeasy.dev/s/<signed-token>/
```

to deterministic per-app browser origins while preserving signed bootstrap, Vite assets, SPA routes, application cookies, and HMR WebSockets.

Locked target hostname form:

```text
app-<26-char-public-app-payload>.sandbox.vibeeasy.dev
```

Example mapping:

```text
app_01k...
→ app-01k....sandbox.vibeeasy.dev
```

The public app-ID payload is already canonical lowercase Crockford-style base32 and DNS-label safe. The hostname must use the **public encoded payload**, never the internal UUID.

When complete:

```text
App A → unique preview browser origin
App B → different origin
signed token for App A + App B host → rejected
App A control cookie on App A origin cannot route App B
HMR/absolute Vite asset paths work at /
unknown platform hosts fail closed
```

---

# Required context

Read before editing:

- `docs/architecture.md`
- `docs/agent-interface.md`
- `docs/code-architecture.md`
- `docs/testing.md`
- `docs/platform-infrastructure.md`
- `docs/local-development.md`
- `docs/task-authoring.md`
- `docs/external-dependency-research.md`
- Tasks 38–40/39 implemented contracts
- Tasks 24–26 implemented auth/project/MCP behavior

Inspect current code before applying paths literally.

---

# Current implementation / starting map

## Inspect first

```text
packages/protocol/src/ids.ts
packages/protocol/src/index.ts
apps/platform/src/index.ts
apps/platform/src/ide/service.ts
apps/platform/src/ide/preview-token.ts
apps/platform/src/sandbox/preview-app.ts
apps/platform/src/sandbox/proxy.ts
apps/platform/src/sandbox/runtime.ts
apps/platform/wrangler.jsonc
apps/platform/scripts/wrangler-config.mjs
apps/platform/tests/preview-token.test.ts
apps/platform/tests/preview-security.test.ts
apps/platform/tests/http.runtime.test.ts
infra/modules/cloudflare-platform/**
infra/environments/**
tests/cloud/**
```

Use Task 41's final test paths.

## Current concrete behavior

### One shared preview host

`wrangler.jsonc` currently defines:

```text
SANDBOX_HOSTNAME = sandbox.vibeeasy.dev
```

`HeadlessIdeService.ensure()` returns:

```text
https://sandbox.vibeeasy.dev/s/<signed-token>/
```

### Host routing is currently permissive

`src/index.ts` currently does:

```text
if hostname == SANDBOX_HOSTNAME
  → preview app
else
  → API app
```

So an unknown hostname falls into the API path. This task must make host classification explicit/fail-closed.

### Preview token currently carries app identity

Despite historical naming, `createWorkspaceToken()` is currently called with the internal app UUID. `verifyAndExtractWorkspaceId()` therefore effectively returns the app identity used to locate the Sandbox.

Clean up the naming while preserving token cryptographic behavior if doing so improves clarity; do not redesign signing unnecessarily.

### Preview routing cookie already has a useful security base

Current preview proxy:

```text
strips Authorization/platform cookies/internal proxy headers before Sandbox
strips generated-app Set-Cookie attempts for ve_sandbox_token
supports Response.webSocket pass-through on HTTP 101
```

Preserve these protections.

---

# Current Cloudflare research — 2026-09-23

## Wildcard preview hosts cannot use Worker Custom Domains

Cloudflare Worker **Custom Domains do not support wildcard DNS records**. They require an exact domain/subdomain match.

Official reference:

- https://developers.cloudflare.com/workers/configuration/routing/custom-domains/

Therefore do **not** try to configure:

```text
*.sandbox.vibeeasy.dev
```

as a Worker Custom Domain.

## Wildcard subdomain routing uses proxied wildcard DNS + Worker Route

Cloudflare's current routing guidance for subdomain routing is:

```text
orange-clouded wildcard DNS record
*.sandbox.vibeeasy.dev
+
Worker Route
*.sandbox.vibeeasy.dev/*
→ platform Worker
```

If the Worker itself is effectively the origin and there is no real application origin, Cloudflare documents using a dummy proxied DNS value for wildcard routing.

Official references:

- https://developers.cloudflare.com/workers/configuration/routing/routes/
- https://developers.cloudflare.com/dns/manage-dns-records/reference/wildcard-dns-records/
- https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/hostname-routing/

### Infrastructure ownership consequence

Per `docs/platform-infrastructure.md`:

```text
long-lived wildcard DNS dependency
→ OpenTofu

Worker implementation/deployment config
→ Wrangler/CI
```

Use the current Cloudflare Terraform/OpenTofu provider resources after verifying pinned provider APIs. Do not have runtime code create DNS/routes.

If the Worker Route is better owned alongside long-lived DNS in the pinned Cloudflare provider, keeping both in OpenTofu is acceptable; choose one authoritative owner and document it. Do not configure the same route in both OpenTofu and Wrangler.

## WebSocket proxy behavior

Cloudflare Workers preserves a successful proxied WebSocket handshake through `Response.webSocket`; returning a `101` response with that WebSocket proxies the connection without requiring application-level message interception.

Current `SandboxProxyHandler` already follows that shape.

Official references:

- https://developers.cloudflare.com/workers/runtime-apis/response/
- https://developers.cloudflare.com/workers/examples/websockets/
- https://developers.cloudflare.com/sandbox/guides/websocket-connections/

### Implementation consequence

Do not replace the existing fetch/WebSocket proxy with a custom socket relay unless real HMR testing proves the current Sandbox proxy cannot preserve Vite's upgrade.

---

# Locked decisions / invariants

1. Each app receives a deterministic unique preview **origin**.
2. Canonical hostname is `app-<public-app-id-payload>.<preview-base-host>`.
3. Internal UUID never appears in the hostname.
4. Wildcard preview routing uses Cloudflare wildcard DNS + Worker Route, not wildcard Custom Domain.
5. One shared platform Worker continues serving API/auth/MCP and preview hosts.
6. Preview token remains signed, expiring, app-scoped bootstrap authorization.
7. Host app identity and token app identity must match.
8. Bootstrap URL should remove the signed token from the visible browsing URL after establishing the HttpOnly control cookie.
9. Generated app responses cannot overwrite VibeEasy's reserved preview-control cookie.
10. Platform auth/provider credentials never enter generated app requests.
11. HMR WebSocket must work on the same per-app origin.
12. Unknown hosts fail closed rather than defaulting to API.
13. No separate preview Worker/service.

## Implementation decisions still open

- exact reserved cookie name (`ve_preview` preferred over historical `ve_sandbox_token` if renamed cleanly);
- exact cookie SameSite value based on final bootstrap/browser tests;
- whether Worker Route ownership lives entirely in OpenTofu or route config lives in generated Wrangler while DNS stays OpenTofu — one owner only;
- exact local-browser hostname strategy; automated runtime tests may use synthetic Request hostnames without requiring public DNS.

---

# Canonical hostname contract

## Mapping helper belongs in `@vibeeasy/protocol`

Add one canonical helper pair, conceptually:

```ts
previewHostForApp(appId: AppId, baseHost: string): string
appIdFromPreviewHost(hostname: string, baseHost: string): AppId
```

or a similarly explicit parse/build API.

For public ID:

```text
app_<26-char-payload>
```

host label is:

```text
app-<26-char-payload>
```

Properties:

```text
lowercase only
DNS letters/digits/hyphen only
single canonical representation
round trip exact public app ID
reject uppercase/noncanonical/extra-label/wrong-base variants
no internal UUID exposed
```

Do not use app display name/slug in preview host identity; rename must not change browser origin.

---

# Expected touch points

## Expected to change

```text
packages/protocol/src/**
apps/platform/src/index.ts
apps/platform/src/ide/service.ts or Task-40 PreviewUrlIssuer
apps/platform/src/ide/preview-token.ts
apps/platform/src/sandbox/preview-app.ts
apps/platform/src/sandbox/proxy.ts only where cookie/host behavior requires it
preview/runtime tests
infra/modules/cloudflare-platform/**
infra/environments/** if new zone/base-host inputs are needed
apps/platform/wrangler/config generation if routing/config belongs there
tests/cloud browser/golden assertions
```

## Do not change in this task

```text
Sandbox lifecycle/hydration
project identity semantics
MCP auth
Browser Run observation
production dispatch/custom domains
customer application Vite config unless real HMR evidence proves a required compatible adjustment
```

---

# Implementation playbook

## Milestone 0 — verify deployed routing ownership and pinned Cloudflare provider APIs

### Deliverable

Before code edits, determine:

```text
Cloudflare zone containing vibeeasy.dev
current API host routing owner
current sandbox.vibeeasy.dev DNS/Worker routing owner
pinned OpenTofu Cloudflare provider version/resources for wildcard DNS + Worker Route
whether generated Wrangler currently owns any routes
```

Choose exactly one route owner.

### Preferred ownership

Given current `docs/platform-infrastructure.md`:

```text
wildcard DNS → OpenTofu
Worker code → Wrangler/CI
```

If route resource cleanly belongs with DNS in the pinned provider, OpenTofu may own both wildcard DNS + preview Worker Route. Do not duplicate route declarations.

### STOP-AND-FIX gate

Do not touch production DNS/routes until the current environment's existing records/routes are inventoried and import requirements are understood. Existing resources must be imported before OpenTofu apply where applicable.

---

## Milestone 1 — add canonical preview-host mapping in protocol package

### Deliverable

Implement and test canonical build/parse helpers using the existing public `app_` encoded ID payload.

Tests:

```text
round trip app ID
wrong base host rejected
missing app- prefix rejected
wrong payload length/characters rejected
uppercase/noncanonical rejected
extra labels rejected according to contract
rename/display-name has no effect on host
```

### STOP-AND-FIX gate

Do not change platform routing until host parsing is deterministic and independently tested.

---

## Milestone 2 — make host classification explicit/fail-closed

### Deliverable

Refactor top-level platform routing so it distinguishes:

```text
API/auth/MCP host
canonical per-app preview host
unknown host
```

Conceptually:

```text
hostname == apiHostname
→ API

parsePreviewHost(hostname, previewBaseHost) succeeds
→ preview app with trusted host-selected app identity

otherwise
→ 404 / canonical host rejection
```

Derive API hostname from trusted platform config such as `BETTER_AUTH_URL`; do not maintain another independently typed API hostname if avoidable.

Do not let a preview cookie or token turn an unknown host into a preview route.

### Local behavior

`localhost`/local dev behavior may require an explicit local classification branch based on trusted environment config. Keep it narrow and test-only/local; do not weaken deployed host validation.

### Validation

Focused Worker/runtime tests for exact API host, valid preview host, malformed preview host, and unknown host.

### STOP-AND-FIX gate

Unknown host must fail closed before bootstrap/cookie work proceeds.

---

## Milestone 3 — bind preview authorization to both host and signed token

### Deliverable

Preview handling receives/trusts the app identity derived from the canonical hostname, then validates signed bootstrap/cookie identity against it.

Preferred internal flow:

```text
request hostname
→ parse canonical public app ID
→ internal app UUID via canonical parseId
→ preview handler(app identity)
```

Signed token verification returns token app identity.

Require:

```text
host app == token app
```

before any Sandbox lookup/proxy.

Rename historical token function names from `WorkspaceToken` to preview/app terminology if the migration is local and clarifies the invariant. Do not change token cryptography/version without reason.

### Tests

```text
App A token + App A host succeeds
App A token + App B host fails
malformed/expired/tampered token fails
valid token cannot override hostname-selected app
```

### STOP-AND-FIX gate

Never rely on token alone for routing after per-app host identity exists.

---

## Milestone 4 — make signed URL a bootstrap, then remove token from address bar

### Deliverable

`workspace.ensure` returns conceptually:

```text
https://app-<payload>.sandbox.vibeeasy.dev/s/<signed-token>
```

Bootstrap route:

```text
validate host + token
→ set reserved Secure HttpOnly preview-control cookie on THIS host
→ redirect to /
```

Normal `/`, `/src/*`, `/@vite/*`, `/api/*`, SPA routes and WebSocket requests then use the host-scoped control cookie.

Do not keep the signed token in the normal application URL after bootstrap.

Avoid supporting arbitrary `/s/<token>/<application-path>` if not needed for the product. The bootstrap route is authorization establishment, not an application path namespace.

### Cookie requirements

```text
Secure
HttpOnly
Path=/
host-scoped (do not set Domain=.sandbox.vibeeasy.dev)
SameSite chosen/tested for actual navigation flow
```

Host-only cookie is important: a parent-domain cookie would weaken app-origin isolation.

### STOP-AND-FIX gate

Browser test must show address becomes `/` (or requested normal app route) with token absent before continuing.

---

## Milestone 5 — preserve reserved-cookie and credential isolation

### Deliverable

Adapt existing proxy sanitation to the final cookie name/flow.

Prove generated app cannot:

```text
overwrite/delete preview routing cookie
receive Better Auth session cookie
receive OAuth bearer token
receive x-vibeeasy-* control headers from inbound user request
receive Cloudflare/provider credentials
```

Application cookies remain normal host-only/per-app browser state.

Do not strip arbitrary application cookies just because VibeEasy also has a control cookie; isolate only the reserved platform cookie/credentials.

### STOP-AND-FIX gate

Cross-app cookie test must prove App A application/control cookies do not route App B.

---

## Milestone 6 — infrastructure: wildcard DNS + Worker Route

### Deliverable

For each deployed environment that needs previews, establish:

```text
proxied wildcard DNS: *.sandbox.<environment-domain>
Worker Route: *.sandbox.<environment-domain>/* → apps/platform Worker
```

For the current intended base:

```text
*.sandbox.vibeeasy.dev
```

according to environment/domain ownership.

Do not use wildcard Custom Domain.

### TLS

Verify Cloudflare certificate coverage for the chosen hostname depth in the actual zone/account. Do not assume wildcard certificate behavior from memory; provider acceptance must prove HTTPS works for generated app labels.

### Config

Keep `SANDBOX_HOSTNAME` (or rename to `PREVIEW_BASE_HOST`) as the trusted **base host**, not the full per-app host.

If renamed, update generated Worker types/config/docs consistently.

### Validation

OpenTofu formatting/validation and a deployed DNS/HTTPS smoke in the designated environment.

### STOP-AND-FIX gate

Do not report routing complete until a real arbitrary `app-<valid-payload>` hostname resolves via HTTPS to the platform Worker.

---

## Milestone 7 — prove normal HTTP/SPAs/assets through root origin

### Deliverable

Through the per-app origin, verify:

```text
/
/@vite/client
/src/*
/api/*
SPA history route
query strings
redirects as applicable
```

continue to proxy correctly.

Because the token path is gone after bootstrap, absolute Vite paths should naturally stay on the same app origin.

Preserve manual redirect behavior already used by the proxy; do not accidentally follow generated-app redirects inside the platform Worker if current semantics require returning them to the browser.

### Gate

HTTP preview acceptance must be green before debugging HMR/WebSocket.

---

## Milestone 8 — prove Vite HMR WebSocket on the per-app origin

### Deliverable

Keep the existing `SandboxProxyHandler` 101/`Response.webSocket` pass-through unless evidence proves it insufficient.

Real browser sequence:

```text
open bootstrap URL once
→ redirected to /
→ set persistent JS marker
→ workspace.edit/write frontend source
→ existing page updates via HMR
→ marker remains
→ no full navigation/reload
```

Also verify HMR socket host/origin is the per-app preview host rather than shared sandbox hostname.

### STOP-AND-FIX gate

Do not “fix” HMR by exposing provider process IDs or forcing browser reloads. Investigate actual Vite/Sandbox WebSocket routing.

---

## Milestone 9 — prove browser-origin isolation with two apps

### Deliverable

Real browser/cloud fixture with App A + App B:

```text
different origins
localStorage A invisible to B
IndexedDB namespace isolated by origin
App A application cookie unavailable to B
App A preview-control cookie cannot route B
service worker registration from A cannot control B
```

You do not need a permanent service worker in the starter; a controlled fixture may prove scope isolation.

### Gate

Do not complete from URL-string tests alone. Browser-origin isolation is the product/security invariant.

---

## Milestone 10 — local testing strategy + docs

### Deliverable

Document two local levels:

```text
runtime/unit tests
→ construct requests with canonical preview hostnames directly; no public DNS required

manual browser per-app origin
→ use a documented local hostname/hosts strategy only if needed
```

Do not introduce a second preview architecture just for localhost.

Update:

```text
docs/architecture.md
docs/local-development.md
docs/platform-infrastructure.md
```

Regenerate Worker types/config if bindings/vars changed.

---

# Verification ladder

Run in order:

```bash
# protocol host encode/parse tests
# preview token/security tests
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
# OpenTofu fmt/validate via existing repo commands
corepack pnpm check
```

Then configured real-cloud acceptance:

```bash
corepack pnpm test:cloud
```

Extend Task 12 cloud acceptance with per-app origin + two-app isolation/HMR checks. If cloud configuration is unavailable, report unavailable rather than pass.

---

# Acceptance criteria

- canonical hostname is derived reversibly from the public app ID payload and never exposes internal UUID;
- each app has a distinct browser origin;
- unknown platform hosts fail closed;
- wildcard preview traffic is implemented with proxied wildcard DNS + Worker Route, not wildcard Custom Domain;
- infrastructure routing has one authoritative owner and validates in OpenTofu/Wrangler as appropriate;
- signed bootstrap token is scoped to the same app selected by hostname;
- bootstrap establishes a host-only Secure/HttpOnly control cookie and removes token from normal visible URL;
- App A token/cookie cannot route App B;
- generated app cannot overwrite reserved routing cookie or receive platform auth/provider credentials;
- normal assets/API/SPA paths proxy from `/` on the per-app origin;
- Vite HMR WebSocket updates the existing page without reload/reconstruction;
- real browser evidence proves localStorage/IndexedDB/cookie/service-worker origin isolation across two apps;
- no separate preview service or provider ID is added to the public contract;
- `corepack pnpm check` and configured real-cloud acceptance are green.

# Stop condition

Stop when canonical mapping, fail-closed host routing, host+token authorization, infrastructure routing, HTTP proxy, HMR, and two-app browser isolation are all proven; docs match the deployed model; and no Browser Run/production-domain work is included.

Do not continue into Task 28 automatically.

# Non-goals

- No custom production domains.
- No public unauthenticated share links.
- No preview collaboration permission system.
- No Browser Run observation.
- No separate preview Worker/service.
- No wildcard Worker Custom Domain.
- No provider process IDs exposed for HMR proof.

# Completion report

Report:

```text
Implemented:
- hostname mapping
- host/token/cookie routing
- DNS/Worker route ownership
Research:
- pinned Cloudflare route/DNS provider mechanism
- TLS/wildcard behavior
Tests:
- protocol
- preview/security
- runtime
- pnpm check
Cloud evidence:
- wildcard DNS/HTTPS: pass/fail
- HMR: pass/fail
- two-app origin isolation: pass/fail
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
