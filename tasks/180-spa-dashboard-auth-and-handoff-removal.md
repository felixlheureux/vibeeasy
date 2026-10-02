# Task 180 — Restore SPA dashboard authentication and remove cross-origin handoff

**Priority:** P0 — execute immediately on `fix-gemini-mcp-auth` before additional dashboard feature work.

## Task-size gate — explicit migration exception

This is intentionally a larger executable migration under the repository's **unsplittable migration exception**.

The human explicitly requested one task that fully fixes the dashboard authentication UX **and removes the superseded implementation, tests and durable handoff state**. Do not split the behavior switch and cleanup into separate independently-lived implementations, because that would leave one of these undesirable intermediate states:

```text
- two dashboard login authorities/surfaces remain supported at once;
- dead handoff endpoints/database state remain after the dashboard no longer uses them;
- the dashboard becomes SPA-authenticated but still flashes away on routine identity refetch;
- shared auth presentation drifts because only one consumer was migrated.
```

Treat this as one atomic product migration with three tightly coupled milestones:

```text
1. restore same-origin SPA sign-in/sign-up using the existing server auth authority;
2. make session refresh/sign-out preserve SPA continuity without weakening account fencing;
3. remove the now-unused dashboard handoff protocol, durable state and tests.
```

The expected implementation diff is larger than the normal 30–90 minute task envelope, but the outcome is singular and the cleanup is part of correctness, not optional follow-up work. Do not use this exception to add social login, password reset, production auth redesign, new identity providers, or unrelated frontend cleanup.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Re-read the current branch before editing. The branch state at task authoring is:

```text
Dashboard private read:
browser
→ dash Worker /api/identity
→ Platform /v1/control-panel/identity
→ current session verification
→ authenticated accountScope

Current dashboard unauthenticated entry (to remove):
SessionView
→ AuthEntry
→ dash Worker POST /api/auth/start
→ Platform /session/dashboard-handoff/start
→ Auth /dashboard-handoff/start
→ PostgreSQL dashboard_handoffs
→ auth.vibeeasy.dev/dashboard/sign-in
→ Better Auth session
→ one-time-token + receipt
→ dash /api/auth/finish
→ Platform /session/dashboard-handoff/redeem
→ Auth /dashboard-handoff/redeem
→ dashboard host-only session cookie
→ full document return to dashboard

Existing simple dashboard credential path underneath the branch history:
dash same-origin adapter / session facade
→ Platform session facade
→ Auth Better Auth email/password handler
→ checked host-only HttpOnly dashboard cookie projection

MCP/OAuth path to preserve:
external MCP/OAuth client
→ auth.vibeeasy.dev
→ Auth Better Auth OAuth/MCP pages and handlers
→ /sign-in or /sign-up
→ /consent when required
→ authorization code/token
→ platform /mcp protected resource
```

The desired authoritative dashboard path after this task is:

```text
dashboard React SPA
→ same-origin dash /api/sign-in or /api/sign-up
→ Platform narrow session facade
→ Auth service binding / Better Auth
→ dash Worker checks/projects only host-only HttpOnly cookies
→ 204/safe JSON-free success
→ React invalidates identity
→ private shell renders without document navigation
```

Auth remains the only identity/session authority. Platform remains a narrow service-boundary facade. The dashboard Worker remains a same-origin BFF/adapter. React never receives a session token, bearer token, one-time token, Better Auth session JSON, provider credential, or authorization secret.

## B. Known-good repository patterns to reuse

Reuse, do not replace:

```text
apps/control-panel/src/lib/api/client.ts
  same-origin fetch boundary, no-store credentials, typed safe failure mapping

apps/control-panel/src/features/auth/queries.ts
  canonical identity query and refetch behavior

apps/control-panel/src/lib/query/isolation.ts
apps/control-panel/src/lib/query/scope.tsx
  private-cache cancellation/discard and account-scope fencing

apps/platform/src/http/session-facade.ts
  narrow service-binding forwarding to Auth with origin checks

apps/control-panel/src/worker.ts
  checked host-only HttpOnly Set-Cookie projection and same-origin mutation checks

packages/contracts/src/auth.ts
  canonical email/password validation

packages/ui/**
  shared shadcn/Vega visual primitives and auth presentation ownership

apps/auth/src/pages.ts + apps/auth/src/presentation.tsx
  Auth-owned server-rendered MCP/OAuth sign-in/sign-up/consent using the same shared UI package
```

Do not create a second session library, a dashboard OAuth client, a parent-domain cookie, a browser token bridge, a new auth service, or a generic BFF framework.

## C. State, race and retry model

Record the final model in the completion report.

Required behavior:

```text
Authoritative identity
  = fresh server-validated Better Auth session through Platform/Auth.

Browser credential submission
  = one same-origin mutation.
  If the browser loses a response after the server created a session, do not blindly resubmit credentials.
  Recover by re-reading /api/identity.

Duplicate submit
  = UI disables/guards an in-flight credential mutation so one click/Enter creates one request.
  Server correctness must not depend on the client guard.

Background identity refetch
  = keep current private UI mounted while the previous authenticated identity remains unresolved/refetching.
  Do not show a full-page loader solely because isFetching=true.

Resolved same-account identity
  = preserve private UI and cache.

Resolved account change / logout / auth.required
  = synchronously suspend private rendering before paint, cancel private work, discard old account cache, invalidate router state, then expose the next account/login surface.

Sign-out
  = revoke/invalidate the server session through the existing Auth path, clear the dashboard host-only cookie, discard private client state, and show the SPA login surface.
  It must not require a full document redirect.

Cross-tab session change
  = retain BroadcastChannel-driven identity invalidation.
  One tab signing out/changing account cannot leave another tab showing stale private data after its server recheck resolves.
```

Cancellation is not rollback. A committed login/logout followed by a lost browser response must be recoverable by identity inspection.

## D. Trust and data boundary

```text
email/password
  transient form input only; never URL, log, query cache, localStorage or telemetry.

dashboard session cookie
  host-only + HttpOnly; no Domain attribute; Secure in HTTPS; never read by JS.

Auth session/OAuth state
  Auth-owned. OAuth continuation remains opaque and Auth-origin only.

dashboard identity response
  public-safe { authenticated: true, accountScope }; no email/token/provider IDs required.

accountScope
  cache-fencing value only, not authorization.

return paths / dashboard handoff nonce / receipts
  remove from the dashboard login path entirely when handoff is deleted.

server errors
  map to safe generic credential/session errors. Never forward Better Auth/provider raw bodies to React.
```

## E. External guarantees vs repository behavior

Before editing security-sensitive auth behavior, re-check:

```text
- pinned Better Auth 1.7.5 server API / email sign-in / email sign-up behavior;
- current Better Auth cookie requirements used by the existing session facade;
- current RFC 10017 / browser-based-app BFF guidance only where it materially affects the design;
- current Cloudflare Service Binding behavior already relied on by Platform → Auth.
```

Do not upgrade Better Auth, Hono, React, Cloudflare packages, shadcn or TanStack as part of this task unless the existing pinned API makes the required behavior impossible. If an upgrade becomes necessary, stop and document why instead of silently widening scope.

## F. Configuration and constants

Do not add a new dashboard-auth TTL, handoff nonce, retry interval, parent cookie domain, OAuth client ID, or runtime auth toggle.

This task should **remove** the handoff-specific constants:

```text
DASHBOARD_HANDOFF_TTL_SECONDS
DASHBOARD_HANDOFF_NONCE_BYTES
MAX_DASHBOARD_HANDOFF_BYTES
DashboardHandoffNonceSchema
DashboardReturnPathSchema
DashboardHandoff* schemas/results
```

after all live consumers are removed.

Keep existing canonical credential size/validation ownership in `@vibeeasy/contracts`.

## G. Applicable rule → owner → proof map

```text
Form
→ docs/control-panel-frontend.md Form contract
→ @tanstack/react-form + ControlPanelSignInSchema / ControlPanelSignUpSchema
→ invalid fields send no request; click and Enter each produce one mutation; server still validates independently.

Shared UI
→ packages/ui/**
→ one reusable auth credential presentation shared by dashboard React and Auth SSR
→ no duplicate substantial card/field/social/terms composition in apps/auth and apps/control-panel.

Auth/cache recovery
→ SessionView + query isolation/scope owners
→ background refetch does not blank UI; resolved account/session transition cannot paint stale private data.

Same-origin browser security
→ apps/control-panel/src/worker.ts + apps/platform/src/http/session-facade.ts
→ foreign Origin/Sec-Fetch mutation rejected; browser receives only checked host-only HttpOnly cookies.

Testing
→ docs/testing.md control-panel/auth/browser rules
→ focused unit/integration tests plus one real backend/browser dashboard login/signup/logout/account-transition journey.
```

---

## Goal

Make dashboard authentication a smooth same-origin React SPA experience backed by the existing Auth authority, while preserving MCP/OAuth hosted Auth pages and completely removing the superseded cross-origin dashboard handoff implementation.

## Why now / dependency

Tasks 172, 174 and 173 are completed historical work and must not be rewritten or marked incomplete. They established and proved the cross-origin handoff because Task 173 selected Auth-origin interactive login for the dashboard.

Human review after implementation changed the product decision:

```text
- MCP/OAuth should keep Auth-origin login/consent.
- VibeEasy's own dashboard should not navigate to another app just to authenticate.
- Security-critical session/token material must remain server-side/HttpOnly.
- the dashboard should feel like a real SPA.
- auth visuals must have one reusable shadcn/Vega owner so Auth and dashboard do not drift.
- obsolete handoff code/state/tests should be removed instead of retained "just in case."
```

This task supersedes the **dashboard-entry architecture** selected by Task 173 without reopening its completed record or undoing the Gemini/MCP OAuth fixes that motivated the branch.

Task 175 remains separate: it owns default parallel test/check reliability, not auth UX. Do not absorb its workspace-concurrency investigation here.

## Required context

Read before editing:

```text
tasks/TEMPLATE.md
docs/task-authoring.md
docs/control-panel-frontend.md
docs/code-architecture.md
docs/testing.md
docs/configuration.md
docs/local-development.md
docs/external-dependency-research.md

tasks/172-gemini-mcp-browser-oauth-recovery.md
tasks/173-shared-dashboard-and-oauth-auth-ui.md
tasks/174-auth-to-dashboard-session-handoff.md

apps/control-panel/src/features/auth/**
apps/control-panel/src/routes/_dashboard.tsx
apps/control-panel/src/routes/signup.tsx
apps/control-panel/src/app/dashboard-layout.tsx
apps/control-panel/src/worker.ts
apps/control-panel/src/lib/api/client.ts
apps/control-panel/src/lib/query/{isolation,scope,keys}.ts*

apps/platform/src/http/session-facade.ts
apps/platform/src/http/control-panel-identity.ts
apps/platform/src/http/session-verifier.ts

apps/auth/src/{auth,options,index,pages,presentation}.ts*
apps/auth/src/dashboard-handoff.ts
apps/auth/src/dashboard-pages.ts

packages/ui/**
packages/contracts/src/auth.ts
packages/contracts/src/index.ts
packages/db/src/schema/dashboard-handoffs.ts
packages/db/src/schema/index.ts
packages/db/migrations/0009_dapper_jimmy_woo.sql

relevant dashboard/auth/browser tests listed below
```

Inspect current files before editing. This task is written against `fix-gemini-mcp-auth` at authoring time; newer correct changes win over stale line-level wording.

---

## Current implementation / starting map

### Dashboard

Current unauthenticated `SessionView` renders `AuthEntry`.

`AuthEntry` auto-submits a hidden native form to:

```text
POST /api/auth/start
```

The dashboard Worker creates browser proof and starts the durable handoff. It returns a loading document that navigates to Auth. Auth renders `/dashboard/sign-in` or `/dashboard/sign-up`, completes the handoff, and sends the browser back through:

```text
GET /api/auth/finish?intent=...&receipt=...
```

That causes a full document round trip and second SPA boot.

### Auth

Auth currently has two human credential modes:

```text
/sign-in, /sign-up, /consent
  OAuth/MCP / direct Auth pages — KEEP.

/dashboard/sign-in, /dashboard/sign-up
  dashboard-handoff-specific pages — REMOVE.
```

`apps/auth/src/presentation.tsx` renders the Auth pages with shared `@vibeeasy/ui` primitives.

### Shared UI

`packages/ui` is good and must stay. The branch already deduplicated primitive shadcn/Vega UI.

However, the **credential composition itself** still lives substantially in Auth presentation code. Reintroducing a dashboard SPA form must not copy/paste that whole visual tree back into `apps/control-panel`.

Create/reshape one transport-agnostic shared credential presentation component under `packages/ui` so:

```text
Auth SSR:
  supplies native <form>, hidden OAuth continuation, native field inputs/actions.

Dashboard SPA:
  supplies TanStack Form-controlled fields, mutation handlers and SPA links.

Shared package:
  owns layout/card/header/social-button arrangement/field spacing/terms/common copy treatment.
  It must not import TanStack Router, TanStack Query, TanStack Form, Better Auth, Hono or server code.
```

A slot/composition API is preferred over a mega-component with transport logic.

### Session refresh jank

Current `SessionView` suspends all private rendering when:

```ts
identity.isPending ||
identity.isFetching ||
(identity.isSuccess && activeScope !== identity.data.accountScope)
```

The `identity.isFetching` condition means focus/reconnect/background revalidation can replace the entire dashboard with "Checking your session."

Remove that UX without weakening account switching/private-cache isolation.

---

## Locked decisions / invariants

1. **Dashboard login stays on `dash.vibeeasy.dev`.** Email/password sign-in and signup render and submit inside the React SPA. No navigation to `auth.vibeeasy.dev` for ordinary dashboard credentials.

2. **Auth remains the identity authority.** Dashboard does not implement password verification, session persistence or user lifecycle. The same Better Auth + PostgreSQL identity used by MCP remains authoritative.

3. **MCP/OAuth stays on Auth.** Keep `auth.vibeeasy.dev/sign-in`, `/sign-up`, `/consent`, Better Auth OAuth metadata, DCR/CIMD/Gemini fixes and protected-resource behavior.

4. **No dashboard OAuth-client workaround.** Do not make the dashboard an OAuth public client merely to obtain its own first-party session.

5. **No token in JavaScript.** Browser-visible auth state is the safe identity endpoint only. Session/bearer/one-time tokens stay server-side/HttpOnly.

6. **Host-only cookie remains mandatory.** Do not set `Domain=.vibeeasy.dev`. Do not share the Auth browser cookie with the dashboard.

7. **Same-origin BFF boundary remains mandatory.** React talks only to `/api/*` on the dashboard origin for dashboard auth/product requests.

8. **Shared shadcn/Vega UI remains canonical.** Keep `@vibeeasy/ui`; do not move primitives back into individual apps. Shared auth presentation must not depend on either app's state/router/runtime.

9. **TanStack Form owns dashboard credential forms.** Native Auth SSR forms remain native. Dashboard SPA forms use TanStack Form with canonical Zod schemas.

10. **Background refetch must not blank the authenticated app.** `isFetching` alone is not a reason to destroy private rendering.

11. **Resolved identity change still fails closed before paint.** When a refetch resolves to logout or another account, old private UI/cache must be suspended/discarded before the next painted frame can expose it.

12. **Sign-out is SPA-native.** A successful dashboard sign-out must not require a 303/full document reload.

13. **Remove the dashboard handoff, do not leave a dormant fallback.** No `AuthEntry`, handoff routes, handoff DB model, one-time-token handoff plugin use, handoff browser runner, or unused security constants after migration.

14. **Pre-release databases are explicitly disposable for this migration.** The human confirmed VibeEasy has not been deployed for real and authorized resetting the local and shared development databases. Migration `0009_dapper_jimmy_woo.sql` exists only for the now-abandoned dashboard handoff and is currently the last committed control-plane migration. Remove that migration and its matching snapshot/journal entry instead of adding a compensating DROP migration. Reset every persistent non-production database that may have applied it, then replay the cleaned canonical migration history from zero. Do not carry dead pre-release schema history merely to preserve compatibility with disposable data.

15. **No unrelated auth capabilities.** Google/Apple remain whatever current branch truth says they are; password reset, verification, organizations and global logout are not added here.

---

## Implementation decisions still open

The implementing agent may choose:

```text
- exact name/API of the shared packages/ui credential-layout component;
- whether dashboard sign-in and sign-up use one generic feature component or two thin wrappers;
- whether auth API functions return void or a tiny typed success sentinel;
- exact local mutation hook names;
- exact forward migration filename generated by the repository migration tooling;
- exact safe inline error copy consistent with existing UX.
```

Do not choose:

```text
- cross-origin dashboard login;
- parent-domain cookies;
- JS-readable tokens;
- duplicate credential presentation;
- keeping the handoff as a fallback path;
- a second auth/session authority.
```

---

## Scope

This task includes:

```text
- same-origin SPA dashboard sign-in;
- same-origin SPA dashboard sign-up;
- SPA-native sign-out;
- identity refresh UX correction;
- preserving account/cache fencing;
- shared auth visual composition;
- removing dashboard handoff runtime code;
- forward database cleanup for dashboard_handoffs;
- removing handoff-only contracts/config/plugin use;
- replacing/removing obsolete tests and browser journeys;
- updating durable docs/queue references for the new implemented architecture.
```

### Expected to change

```text
apps/control-panel/src/features/auth/**
apps/control-panel/src/routes/signup.tsx
apps/control-panel/src/worker.ts
apps/control-panel/src/app/dashboard-layout.tsx
apps/control-panel/src/app/app.test.tsx
apps/control-panel/src/worker.test.ts
apps/control-panel/package.json                       # only if imports/deps genuinely change

apps/platform/src/http/session-facade.ts
apps/platform/src/http/session-facade.test.ts
apps/platform/tests/integration/oauth-browser.integration.test.ts or replacement dashboard browser coverage
apps/platform/tests/integration/dashboard-handoff-browser.integration.test.ts  # remove/replace

apps/auth/src/index.ts
apps/auth/src/options.ts
apps/auth/src/pages.ts
apps/auth/src/presentation.tsx
apps/auth/tests/**
apps/auth/package.json                               # remove handoff-only dependency/use only if now unused

packages/ui/**
packages/ui/package.json                            # exports for shared credential presentation

packages/contracts/src/auth.ts
packages/contracts/src/auth.test.ts
packages/contracts/src/index.ts

packages/db/src/schema/index.ts
packages/db/src/schema/dashboard-handoffs.ts        # delete
packages/db/migrations/0009_dapper_jimmy_woo.sql  # delete; handoff-only and pre-release
packages/db/migrations/meta/0009_snapshot.json      # delete
packages/db/migrations/meta/_journal.json           # remove the 0009 journal entry cleanly

docs/control-panel-frontend.md
docs/architecture.md
docs/code-architecture.md                           # only if current text describes handoff ownership
docs/configuration.md                               # remove handoff-only config/constants only where present
docs/local-development.md
docs/testing.md
tasks/README.md
```

### Files expected to be deleted when no newer consumer exists

```text
apps/control-panel/src/features/auth/components/auth-entry.tsx

apps/auth/src/dashboard-handoff.ts
apps/auth/src/dashboard-pages.ts
apps/auth/tests/dashboard-handoff.integration.test.ts

apps/platform/tests/integration/dashboard-handoff-browser.integration.test.ts

packages/db/src/schema/dashboard-handoffs.ts
```

Also delete any generated/test-only helper whose only purpose is the dashboard handoff after proving no remaining consumer. Do not delete generic Auth/MCP OAuth browser infrastructure just because it was extended during Tasks 172–174.

### Expected handoff-only code to remove from surviving files

```text
apps/control-panel/src/worker.ts
  /api/auth/start
  /api/auth/finish
  proof-cookie generation/parsing
  handoff response parsing
  loading-document use if no longer needed elsewhere in this Worker
  BETTER_AUTH_URL requirement if it exists only for handoff

apps/platform/src/http/session-facade.ts
  /dashboard-handoff/start
  /dashboard-handoff/redeem
  handoff schemas/body-size branches

apps/auth/src/index.ts
  createDashboardAuthPages registration/import

apps/auth/src/options.ts
  oneTimeToken plugin/config/disabled paths if no remaining feature uses it

packages/contracts/src/auth.ts + index.ts
  DASHBOARD_HANDOFF_*
  DashboardHandoff*
  DashboardReturnPathSchema
  related exports/tests

configuration/generated Worker types
  DASHBOARD_URL/BETTER_AUTH_URL projections that existed solely for handoff on the wrong service
  only remove fields after checking all remaining consumers
```

### Must remain

```text
apps/auth/src/pages.ts /sign-in /sign-up /consent OAuth/MCP behavior
Gemini DCR/CIMD compatibility changes
OAuth browser tests that prove hosted/client authorization behavior
MCP auth/protected-resource behavior
@vibeeasy/ui package and shared assets/styles
dashboard /api/identity
dashboard product API mappings
Platform independent authorization
host-only cookie checks
Origin/Sec-Fetch mutation checks
BroadcastChannel account-change invalidation
AccountScopeProvider + private query isolation
```

### Do not change in this task

```text
MCP scopes or tool contracts
Gemini hosted-client compatibility semantics
Project/workspace contracts
deployment/preview behavior
social provider implementation
password-reset implementation
production cutover/domain strategy
Task 175 parallel-runner reliability
completed task completion reports
```

---

## External research questions

Before coding, answer only what is needed:

1. In pinned Better Auth 1.7.5, confirm the exact server handler behavior and Set-Cookie response for `/api/auth/sign-in/email` and `/api/auth/sign-up/email`. Confirm the existing Platform service-binding facade can safely forward these without browser access to Auth-origin cookies.

2. Confirm no remaining non-dashboard feature uses `oneTimeToken()` before removing it from `apps/auth/src/options.ts`.

3. Confirm current Better Auth sign-up lifecycle/admission hooks used by the branch still enforce closed-beta admission for dashboard signup through the same `sign-up/email` handler. Dashboard must not get a special bypass.

4. Confirm current browser/BFF security guidance still supports server-held session credentials with host-only HttpOnly cookies and same-origin mutations. This is a validation of the locked architecture, not permission to redesign it.

For every material finding, record pinned version, official source/source-code location and implementation consequence in the completion report.

---

# Engineering proof obligations

## Happy path

Prove in a real browser/backed local journey:

```text
fresh unauthenticated dashboard
→ React login appears on dash origin
→ valid email/password submits without document navigation
→ identity becomes authenticated
→ dashboard shell/projects appear

fresh admitted signup
→ React signup appears on dash origin
→ valid account creation uses existing Auth lifecycle
→ dashboard becomes authenticated without visiting auth origin

dashboard sign-out
→ server session revoked / dashboard cookie cleared
→ private cache discarded
→ React login appears
→ no full document navigation
```

Use a navigation counter/performance entry/Playwright URL observation or equivalent browser assertion so "SPA" is actually proven rather than inferred from component tests.

## Form behavior

Prove:

```text
- invalid email/password never sends auth request;
- password bytes are not normalized/trimmed unexpectedly;
- one click submits once;
- Enter submits once;
- in-flight submit cannot generate duplicate browser requests;
- server independently rejects malformed/oversized input;
- safe inline error is rendered for invalid credentials;
- signup uses ControlPanelSignUpSchema and sign-in uses ControlPanelSignInSchema.
```

## Background identity UX

Prove with deterministic client tests:

```text
authenticated dashboard + identity refetch pending
→ existing private shell remains rendered
→ no full-page "Checking your session" loader

same account resolves
→ shell remains stable

401 resolves
→ private shell is suspended before login surface becomes paintable
→ old private queries are cancelled/discarded

different accountScope resolves
→ old scope is suspended/discarded before new scope renders
```

Do not weaken the existing delayed-account-response/account-switch tests to make this pass.

## Security / trust

Prove at Worker/facade boundaries:

```text
- foreign Origin sign-in/signup/sign-out is rejected;
- cross-site Sec-Fetch is rejected;
- malformed/oversized body is rejected before Auth;
- only host-only HttpOnly Path=/ cookies are projected;
- Secure is required for HTTPS projection;
- Domain cookies or malformed cookie attributes fail closed;
- browser does not receive Better Auth session JSON/token;
- product endpoints still independently authorize the session.
```

## Lost response / recovery

Add one focused test or extend an existing browser test:

```text
login commits server-side but browser response is discarded/unknown
→ client recovers by identity inspection / retry UI action
→ no requirement to repeat password submission blindly

sign-out commits but response is lost
→ subsequent identity inspection resolves unauthenticated
→ stale private cache is discarded
```

Do not build an elaborate exactly-once protocol. The point of the simpler BFF path is that authoritative session inspection is the recovery mechanism.

## Cleanup

Mechanically prove no active implementation references remain for:

```text
DashboardHandoff
dashboard_handoffs
dashboard-handoff
/api/auth/start
/api/auth/finish
/dashboard/sign-in
/dashboard/sign-up
ve_dashboard_handoff
ve_dashboard_auth
DASHBOARD_HANDOFF_
```

Historical completed task markdown may still mention them and must not be rewritten. Architecture checks/search assertions should scope active code/docs appropriately.

---

# Implementation playbook

## Milestone 1 — Same-origin SPA credential flow with one shared visual composition

### 1. Shared UI composition

Refactor `packages/ui` so the substantial common auth presentation has one owner.

Desired shape is conceptually:

```tsx
<AuthCredentialsLayout ...>
  <AuthCredentialsFormSlot>
    // consumer-owned actual form fields/actions
  </AuthCredentialsFormSlot>
</AuthCredentialsLayout>
```

or an equivalent small composition API.

Shared owner should cover the repeated visual product language:

```text
- AuthLayout / brand placement
- card/header/title/description arrangement
- social-login placement where applicable
- separator placement
- field-group spacing/treatment
- submit/footer treatment
- terms copy/treatment
- common login/signup headings and descriptions where safe
```

Consumer-specific owner:

```text
Auth SSR
  native form action
  hidden OAuth query
  authenticated "Continue" mode
  consent/OAuth continuation
  server error flag

Dashboard SPA
  TanStack Form field state
  client validation
  mutation pending state
  Router sign-in/signup links
  inline mutation error
```

Do not create a shared component that imports either consumer's transport/state stack.

Add the export to `packages/ui/package.json`. Remove duplicated markup from Auth presentation and dashboard implementation after both use the shared owner.

### 2. Dashboard feature API

In `apps/control-panel/src/features/auth/api.ts` add narrow functions for:

```text
signIn(credentials, signal?)
signUp(credentials, signal?)
signOut(signal?)
```

Use the same-origin API client or a small extension of it. Do not expose raw `Response` objects to presentation.

If the existing generic `postNoContent` maps all network mutation failures to `MutationOutcomeUnknown`, decide whether credential submission needs a dedicated safe API helper so invalid credentials (401/400) remain expected inline errors while network/lost-response can direct identity inspection. Reuse existing error classes rather than inventing another global error framework.

### 3. Dashboard Worker endpoints

Add/restore:

```text
POST /api/sign-in
POST /api/sign-up
POST /api/sign-out
```

All must:

```text
- require same dashboard Origin and non-cross-site Fetch Metadata;
- parse bounded request bodies;
- validate shared Zod contracts independently of React;
- call explicit Platform session facade paths only;
- never proxy arbitrary Auth paths;
- inspect Auth/Platform status;
- project only checked host-only session cookies;
- discard provider/Auth response bodies from browser success path;
- return 204 (preferred) or a minimal safe typed result;
- use no redirect on success.
```

For invalid credentials/admission, return canonical safe error semantics suitable for inline SPA rendering. Do not reflect raw Better Auth messages.

Sign-out should return 204 after checked clearing cookie projection.

### 4. Platform session facade

Retain existing `/session/sign-in` as the server boundary and add the smallest symmetric `/session/sign-up` if it does not exist.

Both should:

```text
- validate canonical contracts;
- call Auth through service binding;
- forward only needed headers;
- copy Set-Cookie for the trusted downstream dashboard adapter;
- avoid exposing secret/session material in telemetry;
- preserve Better Auth lifecycle/admission hooks.
```

Do not make the browser call Platform directly.

### 5. Dashboard React login/signup

Replace `AuthEntry` with SPA form components.

Suggested ownership:

```text
features/auth/components/credentials-form.tsx
  or sign-in-form.tsx + sign-up-form.tsx if cleaner

SessionView
  chooses authenticated children vs sign-in UI

routes/signup.tsx
  renders SPA signup route directly, no Auth redirect
```

Requirements:

```text
- TanStack Form owns values/validation/submission.
- use ControlPanelSignInSchema / ControlPanelSignUpSchema directly.
- shared @vibeeasy/ui auth composition owns visual structure.
- submit mutation stays on current document.
- success invalidates/refetches identity and transitions through SessionView.
- sign-in ↔ signup uses TanStack Router navigation.
- preserve requested shadcn/Vega design.
- no duplicate local Card/Button/Input implementation; continue @vibeeasy/ui exports.
```

**Milestone gate:** sign-in and signup work end-to-end on dash origin with no Auth-origin navigation and no handoff endpoint use.

---

## Milestone 2 — Stable private shell during revalidation + SPA sign-out

### 1. Fix SessionView fetch behavior

Change the full-screen suspension condition.

Initial pending identity may show `LogoLoader`.

Do **not** suspend merely because `identity.isFetching` is true while a validated current identity/scope is still active.

Preserve the layout-effect fencing model so when the fetch resolves to:

```text
same account
  nothing private is discarded.

different account
  activeScope becomes null before paint; old private state is cancelled/discarded; router invalidates; new scope may render only after cleanup.

SessionRequired / logout
  activeScope becomes null before paint; old private state is cancelled/discarded; login may render after cleanup.

unexpected auth failure
  do not silently retain stale private UI forever.
  preserve existing safe unavailable/retry UX, but transition only after a resolved failure rather than while ordinary refetch is pending.
```

Be careful with React layout-effect ordering. Do not "fix" the flash by simply allowing stale authenticated children to remain after a resolved 401/account change.

### 2. SPA-native sign-out

Replace the native:

```html
<form method="post" action="/api/sign-out">
```

in `DashboardLayout` with an app-owned button/mutation.

On successful or authoritatively observed sign-out:

```text
- suspend private rendering;
- discard/cancel private cache;
- invalidate identity/router;
- BroadcastChannel peers are notified through existing session-change behavior;
- login renders in-place.
```

If the sign-out response is lost, inspect identity rather than issuing repeated revocation blindly.

Keep keyboard/accessibility semantics and disabled/pending feedback. Do not use a toast as the only state.

**Milestone gate:** routine focus/reconnect identity checks do not visibly replace the dashboard; sign-out stays within the SPA and account changes remain fail-closed.

---

## Milestone 3 — Delete the handoff architecture and clean durable/test residue

Do this only after Milestones 1–2 are green.

### 1. Remove dashboard handoff runtime code

Delete the files listed in **Files expected to be deleted**.

Remove all imports/routes/constants/helpers used solely by handoff.

Expected removals include:

```text
AuthEntry
DashboardHandoffService
HandoffRejected
handoffNonce / handoffHash
createDashboardAuthPages
/dashboard-handoff/start
/dashboard-handoff/redeem
/dashboard/sign-in
/dashboard/sign-up
/api/auth/start
/api/auth/finish
proof cookies
receipt/intent handling
one-time-token handoff support
```

Do not remove `loadingDocument` globally if OAuth still uses it in Auth pages. Remove only dead consumers/exports.

### 2. Remove handoff contracts

From `packages/contracts/src/auth.ts` and `index.ts`, remove all handoff-specific schemas/constants/exports once no live code consumes them.

Update `auth.test.ts` to remove obsolete handoff validation tests and retain credential/session contract tests.

Do not remove `ControlPanelSignInSchema`, `ControlPanelSignUpSchema`, `SessionSignInSchema`, identity schema or agent scopes.

### 3. Remove the pre-release handoff migration and reset persistent databases

The human explicitly confirmed there is no real deployed/customer database state to preserve and authorized destructive reset of local/development databases.

Current branch facts at task authoring:

```text
packages/db/migrations/0009_dapper_jimmy_woo.sql
  is the latest control-plane migration;
  creates only dashboard_handoffs;
  has no durable product state worth preserving.

packages/db/migrations/meta/0009_snapshot.json
  exists only because of 0009.

packages/db/migrations/meta/_journal.json
  ends with the 0009 entry.
```

Clean the repository history back to the canonical schema:

```text
DELETE:
packages/db/migrations/0009_dapper_jimmy_woo.sql
packages/db/migrations/meta/0009_snapshot.json
packages/db/src/schema/dashboard-handoffs.ts

EDIT:
packages/db/migrations/meta/_journal.json
  remove exactly the 0009 journal record and leave prior ordering intact.

packages/db/src/schema/index.ts
  remove dashboardHandoffs export/import.
```

Then run the repository's normal generation command after the live schema is clean:

```bash
corepack pnpm db:generate
```

Expected result: no replacement migration for the removed handoff table. If Drizzle generates any migration, inspect it carefully: keep it only if it reflects another legitimate current schema delta already present on the branch. Do not create a new DROP migration for dashboard_handoffs.

#### Reset local PostgreSQL

This is an explicitly authorized destructive reset, unlike routine `db:stop`.

Stop VibeEasy local processes first. Reset the owned local Compose PostgreSQL data volume, recreate the service, then replay the cleaned migrations:

```bash
corepack pnpm db:stop || true
docker compose -f docker/docker-compose.yml -p docker down --volumes
corepack pnpm db:up
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/vibeeasy-postgres corepack pnpm db:migrate
```

Before running the destructive Compose command, verify the Compose project/service/volume are the repository-owned local resources (`docker`, `vibeeasy-postgres`, `postgres_data`) and no unrelated container/volume is targeted. Do not generalize this into a broad Docker cleanup.

Recreate any required admitted local test user through the existing `pnpm admission` workflow after migration. Do not preserve old local sessions/accounts/projects merely for convenience.

#### Reset the shared Neon development database

Reset the **development** Neon control-plane database used by `auth-dev` / `api-dev`. Do not destroy/recreate the OpenTofu Neon project itself unless infrastructure state specifically requires it; Hyperdrive and long-lived infrastructure should keep their stable provider identity.

Obtain the authoritative development database URL through the existing protected infrastructure/configuration path (OpenTofu/Doppler; never print or commit it). Against that exact development database:

```text
1. verify it is the VibeEasy development database, never production;
2. terminate/stop application traffic or accept a short development outage;
3. drop all application-owned schema contents / recreate the clean public schema using the repository's approved PostgreSQL mechanism;
4. remove the Drizzle migration journal/state as part of that schema reset;
5. run the cleaned committed migrations from zero;
6. recreate only the minimum admitted development account(s) required for testing through existing admission tooling;
7. redeploy/restart Auth/Platform only if needed for them to observe the clean state;
8. prove /ready and dashboard/Auth identity paths work against the rebuilt database.
```

Prefer dropping/recreating schema contents over destroying the Neon project because OpenTofu owns the project/Hyperdrive coordinates and the project has `prevent_destroy = true`. The goal is **database state reset**, not infrastructure churn.

Never run the reset against the production environment. `production.destructiveTestsAllowed=false` remains authoritative even though the product is pre-release. If a separate production Neon database exists, leave it untouched unless the human gives a second explicit environment-specific instruction after its identity is verified.

#### Ephemeral test databases

Testcontainers databases are already disposable and must continue to apply the cleaned committed migrations from an empty database. No persistent reset step is required for them; their passing migration/integration suites prove fresh installability.

#### Reset completion evidence

Record without secrets:

```text
- local Compose volume identity and reset command;
- local migration count/latest migration after rebuild;
- development environment identity (not URL/password);
- development reset mechanism used;
- development migration count/latest migration after rebuild;
- minimal development users/data recreated intentionally;
- confirmation that dashboard_handoffs does not exist in either persistent database;
- confirmation that 0009 is absent from the committed migration journal.
```

Do not retain compatibility code for the discarded database state.

### 4. Remove handoff-only tests; replace with correct SPA evidence

Delete tests whose asserted product behavior no longer exists. This is not "deleting tests to make green"; the product contract itself has changed.

Expected obsolete test file:

```text
apps/platform/tests/integration/dashboard-handoff-browser.integration.test.ts
apps/auth/tests/dashboard-handoff.integration.test.ts
```

Remove handoff-only cases from:

```text
apps/control-panel/src/worker.test.ts
apps/control-panel/src/app/app.test.tsx
apps/auth/tests/auth.test.ts
apps/auth/tests/oauth-pages.integration.test.ts
other files found by semantic search
```

Replace them with focused proof of the new contract:

```text
control-panel component tests
  form validation/pending/success/error
  no AuthEntry/native redirect
  background identity refetch stability
  account/logout fencing

Worker tests
  same-origin sign-in/signup/sign-out
  body/schema bounds
  safe error mapping
  cookie projection rejection matrix
  no redirects on success

Platform integration
  sign-in/sign-up facade reaches real Auth/DB
  admission still enforced
  no session secret leakage

Browser integration
  real dashboard React page login/signup/logout without document navigation
  focus/reconnect revalidation stability
  account switch/cross-tab behavior as practical

OAuth browser regression
  Auth /sign-in /sign-up /consent still complete the real OAuth path
  Gemini/MCP behavior from Task 172 remains untouched
```

Do not preserve tests for deleted handoff endpoints as "legacy compatibility" unless a currently deployed supported client genuinely calls them. The dashboard was the only intended caller.

### 5. Dependencies/build cleanup

After code removal, inspect dependency graph.

Likely:

```text
better-auth one-time-token plugin
  plugin import/config can disappear, but better-auth itself remains.

@vibeeasy/ui / React / ReactDOM in Auth
  remain because Auth SSR presentation uses shared React/shadcn markup.

loading-document
  remains if OAuth still uses it.

dashboard BETTER_AUTH_URL env
  remove from dashboard Worker config/types if it was only needed to validate handoff target.

DASHBOARD_URL on Auth
  remove only if no remaining Auth behavior needs it after handoff deletion.
  Search first; do not remove a still-required config coordinate.
```

Run unused/dead-code checks through normal TypeScript/Biome/architecture gates rather than manually leaving commented fallback code.

**Milestone gate:** active code contains one dashboard auth path only, handoff table is forward-dropped, handoff-specific code/tests/config are gone, and OAuth/MCP Auth pages remain green.

---

# Failure / recovery cases

Implement and test the cases applicable to the new path:

```text
invalid email/password
  safe inline error; no document navigation; no raw provider message.

closed-beta/admission denial on signup
  safe inline error; no session cookie installed.

Auth unavailable
  SPA remains on auth surface with retryable connection error; no redirect loop.

Platform unavailable
  same as above; no fallback to direct public Auth fetch from browser.

sign-in response lost after server commit
  identity inspection can recover authenticated state.

sign-out response lost after server commit
  identity inspection can recover unauthenticated state.

background identity refetch slow
  current authenticated shell stays visible.

background identity resolves 401
  old private state disappears before login is paintable.

background identity resolves another accountScope
  old account state is cancelled/discarded before new account renders.

cross-tab logout/account change
  BroadcastChannel invalidation causes peers to re-check and fence correctly.

malformed/oversized auth body
  rejected before upstream Auth work.

foreign/cross-site mutation
  403, no cookie changes.

Auth returns malformed/unsafe cookie
  dashboard adapter fails closed; no cookie projected.

database reset
  clean local PostgreSQL and the verified shared Neon development database replay the edited migration history from zero; dashboard_handoffs and migration 0009 are absent afterward.
```

---

# Verification ladder

Run focused checks first and fix failures before proceeding.

```bash
# shared contracts/UI
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/ui typecheck

# auth OAuth pages and lifecycle
corepack pnpm --filter @vibeeasy/auth test:unit
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm --filter @vibeeasy/auth typecheck

# Platform facade/auth integration
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform typecheck

# dashboard
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel build

# real local browser/backend journeys
corepack pnpm test:dashboard:local
corepack pnpm test:auth:browser

# repository boundaries/docs
corepack pnpm check:architecture
corepack pnpm docs:check

# full deterministic gate
corepack pnpm check
```

If the branch still requires Task 175's serial workaround for a known unrelated parallel test-runner failure, report that explicitly and run the documented serial diagnostic only as secondary evidence. Do not silently redefine serial execution as the new required gate; Task 175 owns that root cause.

Also run:

```bash
git diff --check
```

and a semantic search proving no active handoff residue outside historical task/completion records.

Do not perform cloud/development deployment without explicit operator authorization. Local real-browser + real PostgreSQL/service-binding-equivalent evidence is required. If cloud rollout is separately authorized, record it as extra evidence, not a prerequisite invented by this task.

---

# Documentation impact

Update active docs to describe the final architecture:

```text
docs/control-panel-frontend.md
  dashboard login/signup/sign-out are same-origin SPA flows;
  Auth remains MCP/OAuth hosted UI;
  background identity revalidation preserves shell;
  account changes still suspend/purge before rendering.

docs/architecture.md
  remove durable dashboard handoff as active architecture;
  preserve Auth Worker / Platform protected-resource split.

docs/code-architecture.md
  update only if it names dashboard handoff as a required dependency boundary.

docs/configuration.md
  remove handoff-only config/constant descriptions.

docs/local-development.md
  dashboard auth testing no longer requires cross-origin handoff journey;
  Auth service still required because Platform forwards credential operations.

docs/testing.md
  replace handoff browser proof with SPA dashboard auth browser proof;
  keep OAuth browser proof distinct.

tasks/README.md
  mark Task 180 complete only after implementation/evidence.
```

Do **not** rewrite Tasks 173/174 completion reports. They are historical evidence of what was implemented and why. Active docs describe current truth; completed task files preserve history.

---

# Acceptance criteria

The task is complete only when all applicable statements are observably true:

- [x] unauthenticated dashboard renders the VibeEasy credential UI on `dash.vibeeasy.dev` without navigating to Auth;
- [x] dashboard sign-in uses TanStack Form + canonical shared Zod validation and one same-origin mutation;
- [x] dashboard signup uses TanStack Form + canonical signup validation and existing Auth admission/lifecycle;
- [x] successful sign-in/signup establishes only checked host-only HttpOnly dashboard credentials and does not expose token/session JSON to JavaScript;
- [x] successful sign-in/signup transitions into the authenticated dashboard without a full document navigation/reload;
- [x] dashboard sign-out revokes/clears access and returns to the SPA login surface without a 303/full-document reload;
- [x] routine `identity.isFetching` background revalidation does not replace the authenticated shell with the full-screen loader;
- [x] resolved logout/account change still suspends old private rendering before paint and discards old private queries/state;
- [x] cross-tab identity invalidation remains correct;
- [x] Auth-origin `/sign-in`, `/sign-up`, `/consent` remain functional for OAuth/MCP;
- [x] Gemini/MCP DCR/CIMD/OAuth changes from Task 172 remain intact;
- [x] substantial auth visual composition has one reusable `@vibeeasy/ui` owner; dashboard and Auth do not maintain copied credential-card markup;
- [x] `AuthEntry` and dashboard handoff start/finish browser flow are removed;
- [x] Auth dashboard-specific handoff pages/service are removed;
- [x] Platform handoff facade routes are removed;
- [x] handoff-specific one-time-token use is removed if no other consumer exists;
- [x] handoff-specific contracts/constants/exports are removed;
- [x] handoff migration `0009_dapper_jimmy_woo.sql`, its snapshot and journal entry are removed because the human explicitly authorized pre-release DB reset;
- [x] the repository migration history installs cleanly from zero with no replacement handoff DROP migration;
- [x] the repository-owned local PostgreSQL volume is destructively reset and rebuilt from the cleaned migrations;
- [x] the verified shared Neon development database is destructively reset at the schema/data level and rebuilt from the cleaned migrations;
- [x] no production database/infrastructure is destroyed or reset;
- [x] handoff-only tests are deleted/replaced with SPA auth tests rather than retained as dead compatibility baggage;
- [x] active code search contains no handoff runtime references except historical migration/task text where intentionally retained;
- [x] foreign-origin/cross-site credential mutations fail closed;
- [x] malformed/oversized credentials fail before Auth;
- [x] Auth/Platform outage and invalid credentials produce recoverable safe SPA errors without loops;
- [x] lost login/logout response recovery is based on authoritative identity inspection, not blind duplicate side effects;
- [ ] focused tests, local real-browser journeys, architecture/docs checks and the applicable full repository gate pass — focused/local/boundary checks and serial diagnostic passed; default parallel gate remains with Task 175 (see completion report);
- [x] active docs describe the SPA dashboard + hosted MCP/OAuth hybrid accurately;
- [x] no unrelated provider, Project, deployment or Task-175 work is included.

---

# Stop condition

Stop when the dashboard has one smooth SPA authentication path, hosted Auth remains exclusively the MCP/OAuth interactive authority, account isolation is preserved, and the old dashboard handoff implementation/state/tests are fully removed.

Do not continue into social login, password reset, global logout, production deployment, new dashboard features, Project/workspace changes or test-runner parallelism work.

---

# Non-goals

```text
- no Better Auth replacement;
- no Auth Worker removal;
- no MCP OAuth redesign;
- no dashboard-as-OAuth-client flow;
- no parent-domain cookies;
- no browser-accessible access/session tokens;
- no Google/Apple implementation;
- no password reset/email verification;
- no organization/team auth;
- no new generic auth SDK/package;
- no new state manager for auth;
- no unrelated UI redesign;
- no Task 175 parallel-runner fix;
- no production/cloud rollout unless separately authorized.
```

---

# Completion report

Implemented: **Complete, 2026-10-02**, with the existing Task-175 default-check limitation recorded below. Dashboard credential forms use TanStack Form and the canonical Zod schemas; login/signup/logout stay in the SPA, preserve deep-link login, clear password state after submission and inspect unknown mutation outcomes. Background identity verification keeps the authenticated shell visible while the existing mutation guard stays closed.

Architecture after migration: Browser → same-origin dashboard BFF → Platform session facade → existing Better Auth authority. Each independently reachable credential boundary validates bounded JSON; the BFF requires the exact Origin and acceptable Fetch Metadata. Success returns 204 with checked host-only HttpOnly cookies, no token JSON or redirect. PostgreSQL/Better Auth remain session/admission truth; React state is transient and identity inspection controls private rendering. Auth-native sign-in/signup/consent remain the MCP/OAuth interaction path.

Removed code/state/tests: Dashboard AuthEntry, start/finish adapters, Auth dashboard-specific pages/service, Platform handoff routes, one-time-token plugin usage, handoff contracts/exports, schema/export, handoff-only tests and migration 0009 plus snapshot/journal entry. No compensating DROP migration. Configuration/type projections no longer carry dashboard handoff coordinates. Semantic search across active apps/packages/scripts/tests/config/docs finds no abandoned handoff runtime reference; historical completed tasks remain unchanged.

Shared UI ownership: `packages/ui/src/auth-credentials.tsx` owns credential layout/card/copy/social/separator/field-group/submit/footer presentation. Auth supplies native fields/hidden continuation and dashboard supplies TanStack fields/SPA links. The shared UI has no application/session state dependencies. Google/Apple remain unavailable placeholders.

Session/cache fencing evidence: AccountScope-based layout effects suspend mismatched private rendering before paint, cancel/discard old private work and invalidate routes before adopting a new account. Stable same-account identity objects do not restart cleanup. Dashboard tests preserve delayed account-switch/private-data assertions and cover background revalidation and peer invalidation. Real browser signup switches accounts with distinct scopes and no previous account's Project rows; a peer tab returns to login after logout.

Research: Inspected pinned Better Auth 1.7.5 credential route implementations and session-cookie behavior, its [official credential docs](https://better-auth.com/docs/authentication/email-password), [cookie docs](https://better-auth.com/docs/concepts/cookies) and [release notes](https://github.com/better-auth/better-auth/releases/tag/v1.7.5); reviewed the [OAuth browser security specification](https://www.rfc-editor.org/rfc/rfc10017.html). Inspected TanStack Form-core 1.33.5 submit/reset behavior and [validation docs](https://tanstack.com/form/latest/docs/framework/react/guides/validation). Reviewed Cloudflare [service bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/), [Worker practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) and [Wrangler dev](https://developers.cloudflare.com/workers/wrangler/commands/#dev). Used app-local Wrangler 4.136.2 for the built dashboard because root Wrangler's older workerd cannot implement its configured compatibility date; no dependency upgrade. Documented APIs establish supported mechanisms; pinned source establishes body/cookie/submit implementation; local browser runs establish observed behavior, not hosted-browser guarantees.

Tests: Focused Auth unit (12), Auth PostgreSQL integration (23), Platform facade unit (6), Platform PostgreSQL integration (121), preserved OAuth browser journey (1), and final dashboard suite (62) passed. `pnpm db:generate` reports no schema changes. Ordinary `corepack pnpm check` failed in dashboard Projects/overview async waits under concurrent workspace load; this remains Task 175's separate known gate, with no timeouts/assertions/scheduling weakened. The documented `pnpm_config_workspace_concurrency=1 corepack pnpm check` diagnostic passed: full typecheck, package tests, Platform unit (318), runtime (23), integration (121), root (144), starter and live-D1 checks, dashboard production build, conventions, architecture, lint, docs, config and Sandbox parity. Biome completed with existing warnings. After that diagnostic, final logout inspection-only recovery received a focused regression; dashboard tests (62) and dashboard typecheck passed. A requested second full diagnostic was declined and was not run. `git diff --check` passed. Serial success is secondary evidence, not a replacement definition of the default gate.

Real-browser evidence: Existing local browser runner passed against the built dashboard Worker/static assets under its actual CSP, real Platform/Auth bindings and local PostgreSQL. Chromium 1280×720 and 375×812 exercised invalid/corrected credential entry, admitted signup by keyboard, denied signup, safe bad-password errors, cookie policy, account switching, Project list/overview/read fixtures, desktop/mobile shell, logout and absence of document reloads. Additional proof loses committed login/logout acknowledgements, preserves their real Set-Cookie headers and verifies one mutation each plus cross-tab logout. This is viewport emulation, not native-mobile or hosted TLS acceptance. Fixtures/browser contexts are cleaned; no credentials, traces or screenshots were recorded.

Failure/recovery evidence: Worker tests reject foreign/same-site/cross-site credential requests, malformed/oversized JSON and unsafe/malformed cookies before exposing credentials; upstream bodies/errors/cookies on failure are discarded. UI tests prove duplicate-submit prevention and unknown-outcome inspection without credential replay. A focused logout test proves that mutation-response loss followed by identity outage keeps repeated recovery inspection-only. Successful local backend mutations with lost acknowledgements converge through identity reads. An earlier regression-test expectation incorrectly assumed a standalone logout button would unmount after 401; the owning SessionView performs that unmount, already covered by the full-app logout tests. The focused test now proves its actual boundary: two unavailable inspections and exactly one mutation.

Database cleanup/reset evidence: Verified Compose service `vibeeasy-postgres` belongs to this repository and owns volume `docker_postgres_data`. Stopped/removed only that Compose `postgres` service, removed only that volume, recreated it with `--no-deps --wait`, then replayed nine cleaned migrations. Unrelated `spyro-db` and its distinct volume were preserved. Final local SQL proof: migrations=9, obsolete handoff table absent, users=0. For shared development, protected `platform/dev_ops` configuration plus OpenTofu state verified Neon project `vibeeasy-development` (`morning-king-41483545`), matching database identity/connection coordinates and `destructiveTestsAllowed=true`. Reset only application `public` and Drizzle `drizzle` schemas, then replayed nine migrations. Final development proof: migrations=9, obsolete table absent, users=0. No secret connection URL was logged or committed. Neon project, branches, Hyperdrive, infrastructure state and production were not reset. Temporary browser admission/accounts were provisioned through existing fixture/admission lifecycle and cleaned; no persistent test accounts remain.

Provider/cloud/AX evidence: Shared Neon development reset/migration and deployed Auth/Platform readiness were checked; existing dashboard identity responded unauthenticated. No Worker deployment, hosted SPA auth acceptance, fresh hosted Gemini test, real assistant AX run or production mutation was performed. Local OAuth browser proof preserves the SDK/MCP authorization journey; it is not hosted Gemini evidence.

Docs impact: Updated active architecture, code architecture, configuration, control-panel frontend, local-development and testing docs to describe SPA dashboard authentication alongside Auth-native MCP/OAuth, shared UI ownership, bounded BFF/session adapters and browser proof. Completed Tasks 173/174 retain their historical reports.

Deviations from task: No architectural deviation. The default parallel repository gate remains failing as explicitly anticipated by this task's Task-175 exception; the serial diagnostic and focused final proof are recorded separately. Cloud rollout is outside the authorized task and is not required for implementation completion. Acceptance statements about the dashboard origin describe configured behavior proven locally, not a deployed new dashboard release.

Follow-ups intentionally not done: Task 181 presentation cleanup, Task 175 parallel reliability, hosted/cloud rollout and fresh Gemini/Task-35 acceptance; social login, password reset, global logout, Project/deployment changes and production database work.
