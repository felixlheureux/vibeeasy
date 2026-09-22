# Task 27 — Per-App Preview Origins

**Priority: P0 — beta security and UX invariant**

## Goal

Move live development previews from one shared browser origin to a deterministic per-app preview origin while preserving signed access bootstrap, Vite asset routing, SPA paths, and HMR WebSockets.

Target shape:

```text
app_<public-app-id-payload>.sandbox.vibeeasy.dev
```

or another canonical, reversible, protocol-owned hostname derived from the public app identity.

The exact hostname encoding must use a single canonical helper. Do not hand-roll it in multiple Workers/modules.

## Why this blocks beta

Generated applications are untrusted code. A shared preview origin allows unrelated apps to share browser-origin state such as:

```text
localStorage
IndexedDB
service workers
cache namespaces
ordinary application cookies
```

Per-app origins establish a meaningful browser isolation boundary and make normal absolute Vite/HMR paths simpler.

## 1. Canonical preview hostname helper

Add one shared canonical mapping in the smallest appropriate cross-runtime location, likely `packages/protocol`, because both URL generation and host parsing must agree.

Required properties:

```text
public app ID → exact preview hostname
preview hostname → canonical app ID or trusted internal identity
reject malformed/non-canonical variants
```

Do not expose raw internal UUIDs.

Do not let arbitrary customer-controlled hostnames select an app.

## 2. DNS / Worker routing

Configure the preview domain so wildcard per-app subdomains reach the existing platform Worker preview application.

Preserve the two-deployable architecture:

```text
apps/platform
apps/dispatch
```

Do not create a new preview microservice/Worker solely for this change.

Update infrastructure/config generation only where the wildcard route/domain contract requires it.

## 3. Signed bootstrap flow

Continue using signed, expiring preview authorization.

Preferred flow:

```text
workspace.ensure
→ return https://<app-origin>/s/<signed-token>/

first request
→ validate token signature/expiry
→ validate token app matches hostname app
→ establish HttpOnly preview routing session for this app origin
→ redirect/proxy to /

subsequent requests
→ same-origin preview cookie
→ /@vite/client
→ /src/*
→ /api/*
→ SPA routes
→ HMR WebSocket
```

The token must never authorize a different app merely by changing the hostname.

A valid cookie from App A must not route App B.

## 4. Reserved cookie isolation

Keep VibeEasy preview-routing cookies protected from generated application code.

Requirements:

- use a reserved cookie name/prefix;
- generated response `Set-Cookie` headers cannot overwrite the control cookie;
- do not forward Better Auth/OAuth/API credentials to app code;
- app cookies remain ordinary per-app-origin application state;
- preview control cookies are Secure/HttpOnly/SameSite-appropriate for the flow.

## 5. HMR WebSocket

Explicitly support and test the Vite HMR WebSocket through the per-app origin.

Do not consider HTTP asset proxying sufficient.

The real-cloud invariant is:

```text
open preview once
→ establish browser marker/state
→ workspace.write frontend source
→ existing page updates via HMR
→ no manual reload/navigation reconstruction required
```

Do not expose provider process IDs publicly to prove this.

## 6. Host routing

The platform Worker must route based on trusted host classification:

```text
api/auth/MCP host → platform API/auth
canonical per-app sandbox host → preview app
unknown host → reject/not found
```

A preview cookie must never cause an unknown API route/host to fall through into generated code.

## 7. Local development

Per-app subdomain behavior must remain testable locally without requiring public wildcard DNS.

Use a documented local host strategy or test host header support that does not weaken deployed validation.

Do not invent an entirely different local preview architecture.

## 8. Tests

Focused tests:

- canonical preview hostname encode/parse;
- malformed/wrong-prefix/non-canonical hosts rejected;
- token-app/hostname mismatch rejected;
- App A cookie cannot route App B;
- generated app cannot overwrite reserved routing cookie;
- platform auth/Authorization headers are stripped;
- absolute assets and SPA routes continue to proxy;
- WebSocket upgrade routes to the same app/runtime.

Real-cloud Task 12 extension:

- `workspace.ensure` returns a per-app origin;
- preview loads;
- HMR changes the existing browser page without full page reconstruction;
- two fixture apps receive distinct browser origins.

## Documentation impact

Update:

- `docs/architecture.md` preview trust boundary and origin model;
- `docs/local-development.md` local preview-host testing;
- `docs/platform-infrastructure.md` if wildcard DNS/routing ownership changes;
- generated Wrangler types if config/bindings change.

## Verification

Run focused preview/runtime tests and configuration validation, then:

```bash
corepack pnpm --filter @vibeeasy/platform types
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check
corepack pnpm test:cloud
```

The final command requires the configured real-cloud environment and must not be reported as passing if skipped.

## Acceptance criteria

- every app gets a distinct preview browser origin;
- origin mapping is canonical and shared;
- signed bootstrap remains app-scoped and expiring;
- HMR WebSocket works through the production preview proxy;
- application browser storage/cookies are origin-isolated across apps;
- VibeEasy auth/provider credentials never reach generated code;
- unknown hosts fail closed;
- Task 12 real-cloud HMR acceptance passes.

## Non-goals

- No custom production domains.
- No public/shareable unauthenticated previews.
- No preview collaboration permissions.
- No replacement for Vite HMR.
- No separate preview Worker/service.
