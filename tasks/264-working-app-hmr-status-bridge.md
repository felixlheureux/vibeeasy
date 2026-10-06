# Task 264 — Working-App HMR Status Bridge

**Status:** Queued — execute after Task 263.

**Priority:** P0

**Depends on:** [263 — Working-App Startup and Automatic Recovery UX](263-working-app-startup-and-recovery-ux.md).

**Successor:** [111 — Auth + Platform Sentry Defect Capture and Source Maps](111-sentry-defect-capture-and-source-maps.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome:
    once the embedded Working app is running, VibeEasy reflects Vite HMR
    connection/update/reconnect state without reloading a healthy iframe

[x] one development-only HMR event bridge
[x] one exact-origin postMessage trust boundary
[x] one viewer-status presentation
[x] <=3 milestones
[x] no startup/readiness redesign
[x] no production instrumentation
~~~

Mandatory split if implementation requires replacing Vite HMR, adding a generic runtime event bus, instrumenting production builds, or expanding iframe capabilities.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

After Tasks 261–263:

~~~text
WorkingAppViewer
→ secure cross-origin iframe
→ mounted only after preview readiness is available
→ initial startup/recovery handled by Task 263
~~~

Once loaded, the generated development app already uses Vite HMR.

Current Vite behavior provides lifecycle events such as:

~~~text
vite:ws:connect
vite:ws:disconnect
vite:beforeUpdate
vite:afterUpdate
vite:error
~~~

The dashboard currently has no trusted way to know whether the embedded development client is connected, updating or reconnecting.

## B. Product behavior — locked

The already-loaded Working app should remain visible while HMR state changes.

Target presentation:

~~~text
ready
→ Working · Private
→ small Ready/connected state; no overlay

before update
→ Updating…
→ keep iframe visible

after update
→ Ready
→ keep same iframe/document

websocket disconnect
→ Reconnecting…
→ keep existing rendered app visible

websocket reconnect
→ Ready

Vite compile/runtime HMR error
→ non-destructive in-view "Needs attention" state
→ preserve currently rendered app when possible
→ do not automatically reload iframe
~~~

Initial load/startup remains Task 263 and must not be reimplemented here.

## C. Bridge architecture

Use a development-only bridge inside the generated app runtime that listens to supported Vite HMR lifecycle events and sends a tiny typed message to its parent dashboard.

Conceptual flow:

~~~text
Vite HMR event
→ VibeEasy development bridge
→ window.parent.postMessage(
     bounded event,
     exact dashboard origin
   )

dashboard WorkingAppViewer
→ window message listener
→ validate event.origin == exact Project preview origin
→ validate event.source == iframe.contentWindow
→ validate strict bounded schema/version
→ update local viewer status only
~~~

The bridge must not send source code, console text, error stack, URLs, DOM, request data, form values or customer content.

## D. Message contract

Use a small versioned internal/browser-safe schema, for example:

~~~text
{
  source: "vibeeasy-working-app",
  version: 1,
  state:
    "connected"
    | "updating"
    | "reconnecting"
    | "error"
}
~~~

Exact names may be chosen during implementation, but payload remains fixed and content-free.

No arbitrary detail string from Vite is forwarded.
Do not send raw Vite error objects.

If a shared schema is useful for test/browser validation, own it in the narrowest browser-safe package. Do not make this a public MCP/REST contract unless another consumer actually needs it.

## E. Exact-origin security

Never use:

~~~text
postMessage(message, "*")
~~~

Sender targetOrigin is the exact canonical dashboard origin from VibeEasy environment configuration.

Receiver validates both:

~~~text
event.origin
= exact selected Project preview origin

event.source
= current iframe.contentWindow
~~~

A sibling/old Project iframe, attacker window or arbitrary third-party frame cannot update Working-app state.

On Project/account/frame replacement, remove/replace listeners and discard stale messages.

Official basis:
- https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage
- https://vite.dev/guide/api-hmr

## F. Where the bridge lives

Prefer one VibeEasy-owned development-only client module injected through the canonical starter/Vite development configuration.

Requirements:

~~~text
development only
not included in production WfP build
no runtime dependency on dashboard bundle
no Sentry/analytics
no new network endpoint
no package installed solely for bridge if Vite built-in HMR API is sufficient
~~~

Use import.meta.hot / documented Vite HMR client API.

Do not monkey-patch Vite websocket internals.

Before coding verify current pinned Vite version and exact supported event names/API from official docs/source.

## G. Iframe health / reload policy

An HMR disconnect is not a reason to reload the iframe.

~~~text
disconnect
→ Reconnecting presentation
→ Vite owns websocket reconnection
~~~

Only Task-263 authoritative readiness/session failure may eventually remount a frame.

If Vite performs a full reload through its normal HMR behavior, allow Vite/browser to own it. Do not duplicate it from dashboard.

No dashboard Reload button is required for beta unless actual real-browser evidence shows an unrecoverable state that Vite cannot recover.

## H. UX affordance

Status should be subtle and in-context:

~~~text
Ready
Updating…
Reconnecting…
Needs attention
~~~

Do not cover the whole app for ordinary updates.

For Reconnecting, use a small top/edge status affordance while keeping the existing rendered app visible.

For error, use non-technical copy such as:

~~~text
Your latest changes need attention.
~~~

Do not show Vite raw error stack/source frame in the dashboard shell. The generated app may still render its own Vite overlay inside the iframe; do not duplicate that content into VibeEasy.

## I. Trust / privacy boundary

The bridge carries state only.

Never send:

~~~text
source
stack traces
error messages
file paths
DOM text
console output
network URLs
tokens/cookies
customer-generated content
~~~

This is especially important because Task 112 later integrates browser Sentry; HMR bridge messages must not become a path for customer data into dashboard telemetry.

---

# Prohibited shortcuts

Do not:

~~~text
postMessage to *
trust only event.data without origin/source
forward raw Vite error/detail objects
reload iframe on websocket disconnect
poll HMR status from dashboard
replace Vite websocket/reconnect logic
instrument production/live app
add generic event bus/framework
expose HMR terminology prominently to non-technical users
~~~

---

## Goal

Let the embedded Working app communicate only its development update/connection state to the dashboard so users see Ready, Updating, Reconnecting or Needs attention without disruptive iframe reloads.

## Why now

Task 263 solves initial preview readiness and automatic startup recovery.

After the frame is successfully running, Vite already handles hot updates and websocket reconnection. VibeEasy should reflect that lifecycle rather than treating every transient disconnect as an unavailable preview or forcing the user to refresh manually.

## Required context

Read:

~~~text
AGENTS.md
docs/task-authoring.md
docs/control-panel-frontend.md
docs/testing.md
docs/external-dependency-research.md
tasks/261-secure-embedded-working-app-viewer.md
tasks/263-working-app-startup-and-recovery-ux.md
templates/starter/vite.config.ts
current starter entry/client source
current WorkingAppViewer implementation
packages/config/src/environments.ts
~~~

Inspect the actual current starter tree before choosing the injection point.

## External research questions

Before coding, record:

~~~text
Pinned Vite version:
Official HMR API/event docs checked:
Exact supported connect/disconnect/update/error events:
Whether import.meta.hot listener code is tree-removed from production build:
Any Cloudflare Vite-plugin interaction with HMR bridge:
Browser postMessage exact-origin behavior:
~~~

Use official Vite and MDN documentation/source.

## Locked decisions

~~~text
development-only bridge
Vite retains HMR/reconnect authority
dashboard only reflects state
exact-origin + exact-window postMessage validation
content-free versioned messages
no automatic iframe reload on disconnect
no production instrumentation
~~~

## Scope

### Expected to change

~~~text
starter development client/Vite bridge module
starter Vite config or entry integration
WorkingAppViewer message listener/status presentation
focused bridge/security tests
real browser HMR/reconnect acceptance
~~~

### May change if required

~~~text
one small internal/browser-safe bridge schema
template generation/acceptance fixture
docs/control-panel-frontend.md
docs/agent-interface.md terminology
~~~

### Do not change

~~~text
Task-263 startup polling/recovery
iframe sandbox/CSP except if exact postMessage behavior proves a narrowly required adjustment
workspace readiness contract
production WfP build/runtime
Sentry
deployment state
~~~

# Engineering proof obligations

Prove:

~~~text
iframe first connects
→ dashboard state Ready

source edit triggers HMR update
→ Updating
→ same iframe identity
→ Ready after update

HMR websocket disconnect
→ Reconnecting
→ iframe remains mounted
→ no dashboard reload

HMR reconnect
→ Ready

Vite error event
→ Needs attention
→ no raw error/source reaches parent

attacker window sends valid-looking message
→ ignored

old Project iframe sends message after navigation
→ ignored

wrong preview origin
→ ignored

malformed/oversized/future-version message
→ ignored

production/live build
→ bridge absent / no postMessage instrumentation

Sentry/privacy
→ message contains no customer/error content
~~~

## Implementation playbook

### Milestone 1 — development bridge

Add the smallest documented Vite HMR listeners and content-free exact-origin postMessage sender.

### Milestone 2 — trusted viewer receiver

Validate origin/source/schema and map events to subtle Working-app status without reloading the iframe.

### Milestone 3 — real HMR acceptance

Use real Chromium + development Sandbox: edit source, observe HMR state and DOM update without iframe replacement; force/reproduce websocket disconnect/reconnect using an existing safe test seam if available.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
git diff --check
~~~

Run the relevant starter/native/development-cloud HMR journey because mocked postMessage alone cannot prove actual Vite behavior.

# Acceptance criteria

- [ ] development Working app emits only bounded state-only HMR bridge messages;
- [ ] dashboard validates exact preview origin, exact iframe window and schema/version;
- [ ] Ready/Updating/Reconnecting/Needs attention presentation is non-technical and in-context;
- [ ] HMR updates and reconnects keep the iframe mounted;
- [ ] raw Vite/customer content never crosses the bridge;
- [ ] production/live builds contain no bridge behavior;
- [ ] actual HMR/reconnect browser proof passes.

# Stop condition

Stop when VibeEasy reflects real Vite development lifecycle without taking over Vite HMR/reconnect behavior.

# Non-goals

~~~text
No production telemetry bridge
No raw error forwarding
No custom websocket protocol
No generic iframe event bus
No automatic dashboard reload
No Sentry integration
~~~

# Completion report

Append:

~~~text
Implemented:
Pinned Vite research:
Bridge contract:
Origin/source validation:
HMR update evidence:
Disconnect/reconnect evidence:
Production exclusion evidence:
Privacy evidence:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
~~~
