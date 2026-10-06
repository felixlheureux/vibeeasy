# Task 261 — Secure Embedded Working-App Viewer

**Status:** Complete — deterministic/local browser proof and deployed-development bootstrap, framing, interaction and HMR acceptance passed on 2026-10-06.

**Priority:** P0

**Depends on:** completed [270 — Dedicated Preview Namespace, TLS, and Hostname Cutover](270-dedicated-preview-namespace-tls-cutover.md), completed [271 — Dedicated Live App Namespace and Legacy Production URL Cutover](271-dedicated-live-app-namespace-cutover.md), completed warm-preview Task 248, and the post-270 Project preview security model.

**Successor:** [262 — Project Overview Working/Live Product Model](262-project-overview-working-live-product-model.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome:
    the dashboard can embed the private working app safely inside the Project UI
    without exposing a shareable preview link

[x] one browser embedding/security boundary
[x] one existing warm-preview capability path
[x] one control-panel viewer component
[x] <=3 milestones
[x] no startup polling/HMR redesign
[x] one reviewable PR-sized diff
~~~

Mandatory split if implementation grows into custom HMR transport, working/live information architecture, production embedding, or a new preview proxy.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Current dashboard preview flow:

~~~text
Project Overview
→ PreviewOpen
→ window.open("about:blank")
→ POST /api/projects/:id/workspace/preview-url
→ Platform warm-only preview capability
→ raw signed Project preview URL
→ new browser tab navigates to Project preview origin
~~~

Current preview authorization flow:

~~~text
signed /s/:token capability
→ Project preview host
→ token verification
→ HttpOnly host-scoped preview cookie
→ redirect to clean path
→ ordinary preview requests require preview cookie
→ proxy to exact Project Sandbox dev role
~~~

Current dashboard CSP has default-src self and frame-ancestors none, but no frame-src allowance for Project preview origins.

Current preview responses do not establish an explicit dashboard-only frame-ancestors policy.

Primary files:

~~~text
apps/control-panel/src/features/projects/components/preview-open.tsx
apps/control-panel/src/features/projects/preview.ts
apps/control-panel/src/features/projects/api.ts
apps/control-panel/src/worker.ts
apps/control-panel/src/worker.test.ts

apps/platform/src/sandbox/preview-app.ts
apps/platform/src/ide/service.ts
packages/contracts/src/workspace.ts

packages/config/src/environments.ts
apps/control-panel/scripts/wrangler-config.ts
current preview/browser security tests
~~~

## B. Known-good repository patterns

Reuse:

~~~text
Task 248 warm-only capability issuance
previewNavigationUrl exact-origin/capability validation
host-scoped HttpOnly preview cookie
EnvironmentConfig.dashboardUrl
EnvironmentConfig.previewDomain / previewHostPrefix
dashboard Worker-owned CSP
Project-scoped preview hostname parsing/validation
account-scope cancellation and transient capability handling
~~~

Do not build an iframe through the dashboard BFF or proxy generated application bytes through dash.vibeeasy.dev.

## C. Target architecture

~~~text
dashboard Project page
→ current workspace/readiness says working app may be opened
→ request one fresh warm-preview capability
→ validate exact Project preview origin
→ assign capability to a cross-origin iframe
→ preview bootstrap establishes HttpOnly preview cookie
→ capability disappears from visible product UI
→ generated app runs directly from its Project preview origin
~~~

The working-app URL remains an implementation capability, not a user-facing/shareable product URL.

## D. Iframe security model — locked

Generated application content is untrusted and must stay cross-origin from the dashboard.

Use an iframe sandbox with the minimum capabilities required for the current starter application to function.

Initial expected allow-list:

~~~text
allow-scripts
allow-same-origin
allow-forms
~~~

Before coding, verify exact current browser behavior. Add another sandbox token only when a concrete starter/application behavior requires it and record why.

Explicitly do not allow by default:

~~~text
allow-top-navigation
allow-top-navigation-by-user-activation
allow-popups
allow-popups-to-escape-sandbox
allow-downloads
allow-modals
allow-presentation
~~~

If OAuth/popups/downloads later become a product requirement, they require a separate reviewed capability change.

Use referrerPolicy=no-referrer.

Do not grant camera, microphone, geolocation, clipboard-write, payment, fullscreen or other Permission Policy capabilities by default.

The iframe must have a meaningful accessible title such as Working app.

## E. CSP ownership

Two directions must be enforced.

### Dashboard → preview

Task 270 establishes the dedicated development preview namespace:

~~~text
prj-<canonical Project payload>.preview.vibeeasy.dev
~~~

Dashboard CSP must use the stable namespace family:

~~~text
frame-src https://*.preview.vibeeasy.dev
~~~

Do not generate an exact per-Project CSP that requires a full dashboard document reload when entering or switching Projects. Preserve ordinary SPA Project navigation.

The CSP wildcard is a namespace-level defense-in-depth boundary, not Project authorization.

Before assigning iframe src, application code must still validate that the URL is the exact canonical prj-<payload>.preview.vibeeasy.dev host for the currently selected Project using the canonical post-270 parser.

Use typed environment preview coordinates; do not hard-code development hostnames in React.

Do not loosen CSP to frame-src https://*.vibeeasy.dev or frame-src *.
### Preview → dashboard

Preview HTML responses must carry:

~~~text
Content-Security-Policy: frame-ancestors <exact dashboard origin>
~~~

Use the canonical EnvironmentConfig.dashboardUrl/derived binding.

Do not use frame-ancestors * or a broad parent-domain wildcard.

Do not replace customer application CSP wholesale. Merge/override only the embedding directive at the VibeEasy preview boundary in a way that preserves required generated-app response headers.

The implementation must be tested on proxied HTML and must not corrupt websocket/HMR responses or non-HTML assets.

Official browser basis:
- https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors
- https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe

## F. Capability / URL handling

Signed preview capability is sensitive navigation state.

It may exist transiently in:

~~~text
request result
component-local operation state
iframe src during bootstrap
~~~

It must not appear in:

~~~text
visible text
copy/share action
anchor href presented to user
TanStack Query cache
Zustand
localStorage/sessionStorage
analytics/Sentry context
generic logs
Project/deployment resource state
~~~

After preview bootstrap redirects to /, the iframe is expected to use the host-scoped cookie.

On Project/account/route change:

~~~text
abort pending capability request
clear iframe src/component
discard late result
~~~

## G. State / failure model

This task does not invent readiness polling.

Use the current warm-only rule:

~~~text
workspace not ready
→ viewer does not request capability
→ no iframe navigation

ready
→ explicit viewer activation may request one fresh capability
~~~

Task 263 later owns automatic readiness observation and startup/recovery UX.

For this task, iframe/capability failures remain inside the viewer surface, not a toast-only error.

Unknown capability response remains inspect-first; do not automatically replay it.

## H. External research findings to re-check

Current official guidance relevant to implementation:

~~~text
iframe sandbox
→ capability allow-list should be minimal

frame-ancestors
→ controls which parent origins may embed the preview response

postMessage
→ not required in this task; if later introduced, exact origin/source validation is mandatory

Vite HMR
→ no custom integration in this task
~~~

Do not add a cross-origin message listener preemptively.

---

# Prohibited shortcuts

Do not:

~~~text
iframe the preview without sandbox/CSP review
proxy generated app through dashboard origin
show/copy the raw preview URL
store capability in Query/localStorage/Zustand
allow top-level navigation from iframe
allow arbitrary popups/downloads/permissions
set frame-src *
use frame-src https://*.vibeeasy.dev
force full-document Project navigation for per-Project CSP
set frame-ancestors *
disable preview auth for embedding
reuse production/live URL as working app
add readiness polling/HMR bridge here
~~~

---

## Goal

Embed the private working app inside the authenticated dashboard using the existing warm-preview capability while preserving strict cross-origin isolation and hiding the ephemeral preview URL from the product UI.

## Why now

The existing Open Preview new-tab flow exposes a technical environment concept and makes the ephemeral working URL look shareable.

For VibeEasy's non-technical audience, the working app should feel like part of the product, not like a second hosted website.

The secure embedding primitive must land before the larger Project Overview redesign.

## Required context

Read:

~~~text
AGENTS.md
docs/task-authoring.md
docs/control-panel-frontend.md
docs/code-architecture.md
docs/testing.md
docs/configuration.md
docs/external-dependency-research.md
tasks/248-warm-only-dashboard-preview.md
tasks/270-dedicated-preview-namespace-tls-cutover.md
tasks/258-mcp-development-readiness-and-release-clarity.md
tasks/257-phase-k-project-workspace-ux-coherence.md
apps/control-panel/src/features/projects/components/preview-open.tsx
apps/control-panel/src/features/projects/preview.ts
apps/control-panel/src/features/projects/api.ts
apps/control-panel/src/worker.ts
apps/platform/src/sandbox/preview-app.ts
apps/platform/src/ide/service.ts
packages/contracts/src/workspace.ts
packages/config/src/environments.ts
~~~

## Locked decisions

~~~text
working app is embedded cross-origin
raw preview URL is never a user-facing/shareable link
existing signed preview capability/cookie model remains
dashboard never wakes cold compute
iframe is sandboxed
preview permits framing only by exact VibeEasy dashboard origin
dashboard CSP permits only https://*.preview.vibeeasy.dev and exact application validation binds the selected Project
no postMessage/HMR bridge
no production/live embedding
no new preview proxy
~~~

## Scope

### Expected to change

~~~text
apps/control-panel/src/features/projects/components/preview-open.tsx
apps/control-panel/src/features/projects/preview.ts
apps/control-panel/src/worker.ts
apps/control-panel/src/worker.test.ts

apps/platform/src/sandbox/preview-app.ts
preview security tests

packages/config environment projection if preview/dashboard CSP coordinates are missing
focused control-panel/browser tests
~~~

### May change if required

~~~text
apps/control-panel/src/features/projects/api.ts
apps/control-panel/scripts/wrangler-config.ts
apps/platform Wrangler/env projection
docs/control-panel-frontend.md
docs/agent-interface.md
~~~

### Do not change

~~~text
workspace.ensure semantics
Task-258 readiness contract
Project Overview information architecture
production deployment UI
WfP production routing
Browser Run
starter Vite/HMR behavior
~~~

# Engineering proof obligations

Prove:

~~~text
ready Project
→ one fresh capability request
→ validated exact preview host
→ cross-origin sandboxed iframe loads generated app

cold/stopped Project
→ no capability request
→ no iframe navigation
→ no compute start

signed bootstrap
→ preview cookie established
→ app continues from clean preview path
→ capability is not rendered/copyable/stored

foreign preview URL
→ rejected before iframe navigation

iframe tries top navigation
→ blocked

attacker origin tries framing preview
→ blocked by frame-ancestors

dashboard Project route
→ CSP allows https://*.preview.vibeeasy.dev
→ exact application validator accepts only the selected Project canonical prj- host
→ SPA Project switching does not require full-document reload
→ arbitrary external and sibling-invalid preview hosts are never mounted

account/Project navigation during pending capability
→ late capability discarded

capability response unknown
→ no automatic replay

HMR websocket/current app behavior
→ not regressed by iframe/CSP changes
~~~

## Implementation playbook

### Milestone 1 — preview/dashboard embedding security

Add exact CSP/frame ownership and focused header tests before rendering an iframe.

### Milestone 2 — embedded viewer component

Replace the new-tab preview action with a sandboxed embedded iframe using the existing transient capability path.

### Milestone 3 — real browser proof

Use real local Chromium and the existing deployed-development preview path after deterministic gates. Verify iframe bootstrap, app interaction, cross-origin isolation, no raw capability UI, and unchanged HMR connectivity.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
git diff --check
~~~

Then run the smallest existing local/development browser preview journey proving actual framing and HMR connectivity.

# Acceptance criteria

- [x] working app is embedded in the dashboard instead of opening the raw preview in a new tab;
- [x] iframe uses reviewed minimal sandbox/referrer policy;
- [x] dashboard CSP allows only the canonical preview-origin family needed for embedding;
- [x] preview HTML allows framing only by the exact dashboard origin;
- [x] signed preview capability is never exposed as a copy/share/product link or durable browser state;
- [x] cold/stopped dashboard view still cannot start compute;
- [x] account/Project changes safely discard iframe capability/state;
- [x] iframe embedding does not break current app/HMR connectivity;
- [x] deterministic and real-browser proof pass.

# Stop condition

Stop when secure embedding works. Do not redesign the Project mental model or add automatic startup/HMR status behavior; Tasks 262–263 own those.

# Non-goals

~~~text
No Working/Live redesign
No production iframe
No custom HMR bridge
No automatic readiness polling
No iframe popups/downloads/permissions expansion
No raw preview sharing
~~~

# Completion report

Append:

~~~text
Implemented:
Iframe sandbox:
Dashboard CSP:
Preview frame-ancestors:
Capability handling:
Security evidence:
Real browser/HMR evidence:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
- Task 262 product model
- Task 263 startup/recovery UX
~~~


## Implementation and local proof — 2026-10-06

Implemented: the existing warm-only dashboard action now mounts a private working-app
iframe directly at the selected Project preview origin. There is no new tab, visible
capability link, source proxy, readiness polling, HMR transport or production iframe.
Close/reopen is explicit; request failures stay inline and uncertain issuance requires
status inspection before another action. Cross-origin iframe load/error events cannot
establish app health, so this implementation makes no successful-load claim from them.

Iframe sandbox: exactly `allow-scripts allow-same-origin allow-forms`, with the accessible
Working app title, no-referrer and explicit denial of camera, microphone, geolocation,
clipboard-write, payment and fullscreen. No additional sandbox permissions were needed.

Dashboard CSP: Worker-owned frame-src uses the environment's dedicated preview namespace;
exact existing Project URL validation still precedes navigation. The deployment generator
sets Static Assets run_worker_first=true so built documents actually receive that CSP.
Vite local/hybrid HTML retains its existing routing because the strict deployed CSP blocks
Vite's development-only inline refresh preamble. No deployed unsafe-inline exception was
introduced. The generated development config/build are prepared locally, not published.

Preview frame-ancestors: proxied text/html responses pass through the narrow preview header
transformer. It replaces only framing directives in every customer CSP policy with the
exact configured dashboard origin, removes conflicting X-Frame-Options and preserves the
streamed body, other directives and headers. Non-HTML and 101 responses remain unchanged.
Existing EnvironmentConfig coordinates project through CONFIG_CONTRACT and generated
Worker binding types; no new policy knob or provider capability was added.

Capability handling: request results and iframe navigation remain component-local, outside
Query/storage/visible links/reporting. Account/Project identity keys replace the component
before reuse; route teardown aborts the wait, and operation identity rejects late callbacks.
Cold/stopped status does not request access or start compute. Runtime authorization,
coordination, signed bootstrap and host-only HttpOnly cookies retain their existing owners.

Security evidence: 28 focused preview tests pass, including actual authenticated proxy HTML,
customer/multiple CSP preservation and existing credential/cookie/HMR security cases.
Dashboard tests prove exact-host rejection, minimal sandbox/referrer/permission attributes,
no capability storage/text/links, inline inspect-first handling and cached Project/account
teardown. Real local Chromium proves embedded content, parent isolation, blocked top
navigation, forms and attacker-frame CSP rejection using owned HTTP fixtures and the real
header transformer. These HTTP fixtures do not prove actual provider bootstrap/HMR.

Real browser/HMR evidence: local dashboard/Auth/Platform/PostgreSQL browser journey passed,
including the new iframe security proof; finally cleanup ran and owned local services were
stopped. The hosted fixture has been updated for actual bootstrap/clean path, HttpOnly
cookie isolation, actual preview HTML framing rejection, source-edit HMR without document
reload and interactive generated-app behavior. It intentionally requires the canonical
deployed dashboard origin: deployed preview framing grants no localhost exception.
At the local-proof milestone, hosted execution awaited publication of the matching
Platform/dashboard changes. Read-only preflight passed. The approved development rollout
and hosted result are recorded below; production was excluded.

Tests: control-panel 110 tests, typecheck and base/development builds passed. Corrected
focused preview suite passed 28/28. Final corepack pnpm check passed 26/26 tasks and 1,590
tests, including PostgreSQL/workerd, builds, types, live-D1 and static checks. Cloud tooling
typecheck, architecture/docs/config checks and git diff --check passed. Existing bundle
size and lint warnings remain. Evidence: /tmp/vibeeasy-261-full-check-corrected.log,
/tmp/vibeeasy-261-preview-corrected.log and /tmp/vibeeasy-261-local-browser-fifth.log.

First-failure evidence: sandbox initially denied local sockets/Docker; required local tests
were rerun with authorized access. The initial Platform aggregate had an unchanged
Workflow concurrent-start assertion failure; the same eight-case suite passed in isolation
and the final normal aggregate passed. The first local browser run identified the Vite/CSP
routing issue, and the next identified a stale pre-258 response-shape assertion; that check
now validates the shared schema and exact cold process/preview state. A fixture initially
used the wrong local host prefix, then simulated a redirect outside Playwright interception;
corrected only those fixtures. The first full gate caught the header transformer attached
to the error path; it was moved to actual proxied HTML and the unchanged header assertion
then passed. No meaningful test was weakened, no runtime deadline increased, and no retry,
sleep or scheduling cap was introduced.

Research: reviewed current [HTML iframe sandbox specification](https://html.spec.whatwg.org/multipage/iframe-embed-object.html#attr-iframe-sandbox),
[CSP frame-ancestors](https://www.w3.org/TR/CSP3/#directive-frame-ancestors), the task's MDN
iframe/Permissions-Policy guidance, and [Cloudflare Static Assets Worker routing](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/)
and Response/best-practices docs. Checked pinned Playwright 1.63.0, React 19.3.0,
Vite 6.4.3, dashboard Wrangler 4.136.2 and Platform Wrangler 4.147.0; no dependency upgrade.
The sandbox allow-list remains valid and real Chromium verifies its relevant behavior.

Docs impact: updated architecture, frontend ownership, configuration projection and testing
docs in the same change. Hosted acceptance has now passed and this task is complete.
Task 262 has not started and is the next executable task.

Deviations: Vite local HTML routing remains intentionally separate from built/deployed CSP,
without weakening deployed policy. The local HTTP security fixture does not simulate
provider bootstrap. The existing local browser test's stale readiness assertion was aligned
with Task 258's current shared contract, retaining strict no-wake/ownership assertions.

Follow-ups intentionally not done: Task 262 product model, Task 263 startup/recovery UX,
Task 264 HMR bridge, production embedding, popups/downloads or observability.


## Development rollout and hosted acceptance — 2026-10-06

The operator approved development publication. The existing development launcher published
Platform and its preview/dispatch applications; the dashboard was published through its
existing generated deployment configuration and built assets. Auth, production,
infrastructure and database migrations were excluded.

Published versions:

- Platform: `910413a5-fea3-4eaf-a92a-9c26c8a07375`.
- Dashboard: `7c7efa6e-d002-44d9-add5-d25f212967ed`.
- Preview ingress: `1d016ec1-46bb-4335-82e6-ce2e0a700eca`.
- Dispatch (unchanged code): `04f7366f-6dc8-4fe6-846d-45273a17a209`.

Actual dashboard root and Project documents returned the strict CSP, including
`frame-src https://*.preview.vibeeasy.dev` and `frame-ancestors 'none'`.
The canonical hosted Chromium journey passed (1/1, 77.96 seconds): cold UI could not start
compute; the agent ensured the workspace; one explicit viewer action bootstrapped private
preview to its clean origin path; HttpOnly preview cookies remained isolated; the iframe
sandbox blocked parent access and top navigation; actual authorized preview HTML rejected
an attacker framing origin; an exact agent source edit delivered live HMR without document
reload; the generated application's button interaction succeeded; route navigation removed
the viewer; no signed capability appeared in product text or durable browser storage.
No dashboard ensure operation or automatic startup was added.

Owned acceptance Project `prj_01m49n9ay3e6xstehfh77gjv88` was cleaned up, with receipt
`2026-10-06T22:29:06.724Z`. Evidence: `/tmp/vibeeasy-261-hosted-browser.log`,
`/tmp/vibeeasy-261-deploy-platform.log` and `/tmp/vibeeasy-261-deploy-dashboard.log`.
Existing PostgreSQL SSL and MCP fixture discovery/issuer warnings remain; the journey
passed. The final deterministic gate remains 26/26 tasks and 1,590 tests. Task 261 is closed;
Task 262 is next.
