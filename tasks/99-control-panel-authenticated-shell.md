# Task 99 — Control Panel Authenticated Shell

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: create the minimal human control-panel shell and authenticate it through the existing separated Auth Worker → platform identity boundary without introducing a second or weaker browser-auth system.

```text
- one small frontend deployment unit + existing auth/platform boundary
- <=3 milestones
- one browser session/auth handoff failure model
- no project/deployment UI features yet
```

## Goal

Make a beta user sign in through the dedicated Auth Worker and reach the canonical control panel at:

```text
https://dash.vibeeasy.dev
```

whose platform REST calls resolve the same trustworthy VibeEasy principal, while keeping auth/session secrets away from untrusted preview origins and browser storage.

There is intentionally **no separate development dashboard hostname**. During the current pre-production phase, `dash.vibeeasy.dev` is the stable human-facing control-panel origin and connects to the **development** Auth/Platform infrastructure behind it. Later production cutover changes the upstream environment/configuration, not the user-facing dashboard URL.

## Why now / dependency

Depends on Tasks 56–59 and the Task-46 auth/platform separation. Tasks 100–103 add product UI on this shell.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/33-control-panel-mvp.md
tasks/46-separate-auth-worker.md
tasks/56-auth-worker-beta-admission-lifecycle.md
docs/architecture.md
docs/code-architecture.md
docs/control-panel-frontend.md
docs/testing.md
docs/external-dependency-research.md
apps/auth/**
apps/platform/src/http/session-verifier.ts
apps/platform/src/http/session-facade.ts
apps/platform/src/http/context.ts
root package.json / current frontend packages if any
current deployment/config conventions
```

## Current implementation / starting map

At task-authoring time there is no control-panel frontend package.

The platform REST auth path currently derives a principal through a narrow session verifier that forwards only incoming cookie/authorization credentials to the Auth Worker/service binding. That means browser origin/cookie scope is a real security boundary; do not assume an auth-origin cookie appears automatically on platform/control origins.

## Current upstream research — revalidate before implementation

Current supported patterns relevant to this task:

```text
- Better Auth has a framework client (`better-auth/react`) and reactive `useSession` when direct browser auth-server interaction is the selected supported boundary;
- Better Auth validates browser origins through trustedOrigins/Fetch Metadata protections;
- Better Auth session cookies are opaque secrets and should remain HttpOnly rather than copied to JS storage;
- Better Auth documents Safari/ITP limitations for cross-domain auth-cookie setups;
- Better Auth supports cross-subdomain cookies, but broad Domain cookies enlarge the credential exposure surface;
- Cloudflare's current first-party React path is React + TypeScript + Vite + Cloudflare Vite plugin/Workers Static Assets;
- Workers Static Assets supports SPA fallback without requiring an SSR framework.
```

Authoritative sources to re-check:

```text
https://better-auth.com/docs/concepts/client
https://better-auth.com/docs/concepts/cookies
https://better-auth.com/docs/reference/security
https://developers.cloudflare.com/workers/framework-guides/web-apps/react/
https://developers.cloudflare.com/workers/static-assets/
```

## Locked decisions / invariants

```text
- Auth Worker remains Better Auth/session owner;
- platform services remain product authorization/business-logic owner;
- no second user/session database or custom token system;
- do not enable a broad `.vibeeasy.dev` (or equivalent parent-domain) session cookie as a shortcut because generated preview origins are untrusted descendants of the product domain family;
- Better Auth session/access secrets are never stored in localStorage/sessionStorage/IndexedDB or exposed to application JS solely to make cross-origin fetch easier;
- browser never receives GitHub/Cloudflare/Doppler/provider credentials;
- control panel does not trust a client-side session object as authorization; platform re-authenticates every product request;
- CORS/trusted-origin policy is explicit and minimal if browser performs cross-origin requests;
- no business logic is duplicated into frontend loaders/actions;
- control panel is human oversight, not IDE/chat;
- if no frontend exists at implementation time, prefer the smallest React + TypeScript + Vite SPA using the current Cloudflare Vite/static-assets path unless research identifies a concrete SSR/server-rendering requirement;
- do not introduce Next.js/TanStack Start/full SSR merely for authentication or routing convenience.
```

## Implementation decisions still open

```text
- exact frontend app/deployment unit name/path;
- canonical deployed human control-panel origin is locked to `https://dash.vibeeasy.dev`; do not create a separate dev/staging dashboard hostname for the current beta workflow;
- current deployed dashboard upstream is the development Auth/Platform infrastructure until production cutover; environment routing belongs in server-side deployment/configuration, not in a different public dashboard hostname;
- exact Task-46-supported secure browser identity handoff;
- whether a narrow same-origin BFF/proxy seam is required to preserve HttpOnly session credentials without broad cookie domain;
- exact Task-99 auth/BFF topology within the frontend architecture contract;
- exact package versions after revalidating `docs/control-panel-frontend.md`; use its core stack and approved optional dependency choices rather than selecting competing libraries.
```

## Scope

### Expected to change

```text
new/current control-panel frontend package/deployment config
auth client/redirect/session shell
small platform/auth adapter changes only if the current supported human identity boundary needs a narrowly scoped browser handoff
focused frontend/auth/browser tests
root workspace/scripts/config only as required for the new deployable
```

### Do not change in this task

```text
Better Auth authorization-server ownership
MCP OAuth architecture
project list/create UI
deployment UI
browser IDE/chat
provider credentials/public provider IDs
```

## External research questions

Before coding answer from current code + pinned docs:

```text
1. What final Task-46/56 human REST identity mechanism is actually implemented after auth/platform split?
2. Can the control panel consume it while keeping session credentials HttpOnly and host-scoped?
3. If control/auth/platform are separate origins, what exact CORS/trustedOrigins/cookie/SameSite behavior is required and supported in Safari/other browsers?
4. Is a narrow first-party control-panel Worker/BFF necessary to keep browser auth same-origin? If yes, what exact identity assertion crosses to platform and how is it authenticated so the browser cannot forge it?
5. Does the repo already contain a frontend stack by implementation time? If not, confirm current supported React/Vite/Cloudflare plugin versions and static-assets deployment.
```

Do not choose cross-subdomain cookies or bearer-token JS storage simply because they are easy.

# Engineering proof obligations

Prove:

```text
- unauthenticated user cannot obtain product data from platform REST;
- successful sign-in results in a platform Principal verified server-side;
- expired/revoked session stops authorizing product requests even if stale UI state says signed in;
- browser JS cannot read the long-lived Better Auth session secret;
- preview/generated-app origins do not receive control-panel/Auth session cookie;
- CORS/trusted origins are an allowlist, never reflected `*` with credentials;
- logout/session expiry clears or invalidates cached user-specific UI state before another user can see it;
- no provider secret/internal auth assertion appears in browser bundle/source maps/network responses;
- auth handoff does not create a network/database hot path for MCP token validation or alter Task-46 MCP architecture.
```

## Prohibited shortcuts for this task

```text
- Domain=.vibeeasy.dev auth cookie shared with preview subdomains;
- localStorage/sessionStorage bearer/session token;
- frontend-generated `x-user-id` trusted by platform;
- permissive credentialed CORS origin reflection;
- direct frontend Better Auth DB/session access;
- embedding auth-server secret/JWT signing material in frontend;
- duplicating platform authorization checks in React and treating them as security;
- adding a large SSR/full-stack framework without a requirement current React/Vite SPA cannot satisfy.
```

# Implementation playbook

## Milestone 1 — minimal production-shaped SPA/deployment shell

### Deliverable

A small frontend package builds/deploys using the current Cloudflare static-assets path with routes for unauthenticated/authenticated/error shell states.

The deployed beta shell is served from `https://dash.vibeeasy.dev`. It may currently proxy/bind to development Auth/Platform services, but that environment choice is not encoded into a second dashboard hostname.

### Implementation direction

If no frontend exists, start with React + TypeScript + Vite and current Cloudflare Vite plugin/static assets. Configure SPA fallback deliberately. Keep API base URLs/config typed and build-time/environment-owned; never hardcode production secrets.

Do not add product data/business features yet.

### Validate before continuing

Build, unit/component test, and deployed/local Worker asset routing work before auth integration.

## Milestone 2 — canonical secure auth/session handoff

### Deliverable

Sign-in through Auth Worker establishes only the credentials required by the researched human browser boundary, and platform REST independently derives the same principal.

### Implementation direction

Reuse Better Auth's client/session APIs only where appropriate to the selected origin model. Prefer HttpOnly/secure credential transport. If a BFF is required, keep it a narrow auth/product-request adapter—not a second product service—and authenticate its internal call to platform with a server-held capability that browsers cannot manufacture.

### Validate before continuing

Test:

```text
unauthenticated
successful sign-in
expired/revoked session
logout
wrong/untrusted origin
preview origin attempt
```

**Gate:** do not add product UI while auth boundary has unresolved cookie/CORS/security behavior.

## Milestone 3 — one authenticated product identity smoke

### Deliverable

The shell makes one minimal product REST read through the real platform identity/context path and renders a safe authenticated state.

### Validate before continuing

Browser/network test confirms no provider credentials/internal auth assertions/session token are exposed to JS-visible state unnecessarily.

# Failure / recovery cases to implement

```text
unauthenticated navigation
expired/revoked session while app open
failed login/callback
Auth Worker unavailable
platform REST auth unavailable
CORS/trusted-origin rejection
user A logout then user B login in same browser
```

# Tests

Required focused coverage:

```text
authenticated/unauthenticated route shell
session expiry/revocation
logout cache clearing
trusted-origin/CORS policy
preview origin isolation
server-side principal proof
no long-lived auth/provider secrets in browser storage/bundle
```

# Verification ladder

```bash
# frontend package typecheck/test/build
# focused auth/platform integration tests
corepack pnpm check
# configured deployed browser auth smoke
```

# Documentation impact

Update architecture/local-development/platform-infrastructure docs for:

```text
control-panel deployment/origin (`dash.vibeeasy.dev` is canonical; no separate dev dashboard)
current dashboard → development Auth/Platform upstream mapping and later production cutover model
human browser auth handoff
CORS/trusted origins
explicit cookie scope/isolation
```

# Acceptance criteria

- [x] minimal production-shaped control-panel shell exists at `https://dash.vibeeasy.dev`;
- [x] no separate development dashboard hostname/deployment surface is introduced;
- [x] current dashboard deployment reaches development Auth/Platform infrastructure through explicit server-side configuration/bindings;
- [x] Auth Worker remains sole human identity/session owner;
- [x] platform independently verifies the authenticated principal for product REST;
- [x] session credentials remain HttpOnly/secure and are not broadly scoped to preview origins;
- [x] expired/revoked/logout behavior invalidates access/cache safely;
- [x] no second auth system/provider credentials are introduced;
- [x] focused tests and `corepack pnpm check` are green;
- [x] deployed auth smoke passes or is reported accurately.

# Stop condition

Stop when the authenticated shell works securely through the real auth/platform boundary. Do not add project/deployment product UI.

# Non-goals

```text
- No project management UI.
- No deployment UI.
- No IDE/chat.
- No SSR framework unless proven necessary by research.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- browser/session trust boundary:
- origin/cookie isolation:
- server-side principal proof:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```

## Completion evidence — 2026-09-30

The dashboard SPA and Worker are deployed at `dash.vibeeasy.dev`; the Worker binds to `api-dev`, which verifies dashboard session requests through the Auth Worker. OpenTofu added the exact dashboard Custom Domain and wildcard-route exclusion (2 added, 0 changed/destroyed). The focused real-cloud Playwright flow signed in a temporary admitted user, verified server-side identity, observed a Secure/HttpOnly cookie confined to the dashboard host, rejected preview-origin sign-out, and verified logout. Temporary user/admission fixtures were cleaned by the cloud test world.

Cloudflare's Vite plugin emitted the static-asset/Worker bundle with SPA fallback. Better Auth's server-side sign-in accepted the canonical Auth Origin from the Platform facade. Chromium sent `Origin: null` for the initial form POST under `Referrer-Policy: no-referrer`; the dashboard now uses `same-origin` referrer policy so a same-origin form carries a verifiable Origin without sending a referrer to preview or other origins. The initial browser failure was fixed and the same live test passed.

`corepack pnpm check` passed with pre-existing Biome warnings. `tofu test` passed (2 tests); the development OpenTofu plan and apply had exactly the two additions above. The dashboard Worker dry run, deployment, Platform deployment, and focused cloud browser test passed.
