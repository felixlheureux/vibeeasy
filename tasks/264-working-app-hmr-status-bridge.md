# Task 264 — Working-App HMR Status Bridge

**Status:** Complete — 2026-10-06. Local/native acceptance passed; no hosted migration or deployment.

**Priority:** P0

**Depends on:** [263 — Working-App Startup and Automatic Recovery UX](263-working-app-startup-and-recovery-ux.md).

**Successor:** [265 — Compact Top Navigation Dashboard Shell](265-compact-top-navigation-dashboard-shell.md).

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

- [x] development Working app emits only bounded state-only HMR bridge messages;
- [x] dashboard validates exact preview origin, exact iframe window and schema/version;
- [x] Ready/Updating/Reconnecting/Needs attention presentation is non-technical and in-context;
- [x] HMR updates and reconnects keep the iframe mounted;
- [x] raw Vite/customer content never crosses the bridge;
- [x] production/live builds contain no bridge behavior;
- [x] actual HMR/reconnect browser proof passes.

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


## Completion — 2026-10-06

**Implemented:** The starter v2 Vite plugin injects a guarded virtual module only
for development serving with the platform-provided dashboard origin. The IDE
passes that non-secret origin for initial dev-server launch and checkpoint resume.
The existing viewer maps accepted states to Ready / Updating… / Reconnecting… /
Needs attention and keeps the app visible, without adding API requests or changing
iframe identity. Task 263 still owns initial readiness and capability issuance.

**Research / pinned Vite:** Checked the [Vite 6 HMR API](https://v6.vite.dev/guide/api-hmr),
[HTML/plugin hooks](https://v6.vite.dev/guide/api-plugin), pinned Vite 6.4.3 client
implementation and [MDN postMessage trust guidance](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage).
The documented hot lifecycle events and development plugin restriction supply the
bridge. The pinned client starts its socket asynchronously and does not replay
initial connection events; initial document readiness remains Task 263's baseline.
Its disconnect/ping recovery can reload the document. The dashboard neither
replaces that mechanism nor reloads the iframe. Native proof used Sandbox 1.0.0,
Cloudflare Vite plugin 1.57.1 and the pinned native image. Current Cloudflare and
Playwright/Chromium local-network documentation were checked for the fixture.
Documented APIs, pinned implementation behavior and observed local results remain
separate claims; no hosted/global behavior is inferred.

**Bridge contract:** Exactly `{source: "vibeeasy-working-app", version: 1,
state: "connected" | "updating" | "reconnecting" | "error"}`. Listeners ignore
all Vite event bodies. The target is the exact process-configured dashboard origin,
never `*`, browser input or a referrer. Direct top-level application viewing sends
nothing. Disposal removes the registered listeners.

**Origin/source validation:** The receiver requires the selected preview origin,
the current iframe's `contentWindow`, current account scope and a strict finite
version-1 schema. Extra/oversized fields, other windows/origins, arrays/strings,
future versions and old frame messages are ignored. Listeners/state are discarded
on viewer replacement. Accepted messages are untrusted local presentation hints;
they establish no authorization, readiness, durable state or telemetry.

**HMR update evidence:** Chromium loaded the actual canonical starter running Vite
and the Cloudflare plugin in the native development image. A source edit changed
the rendered marker and emitted updating/connected states while preserving both
iframe and document identity. An actual compiler error produced Needs attention;
restoring valid source recovered Ready. The existing authenticated native Sandbox
HTTP/WebSocket HMR case also passed.

**Disconnect/reconnect evidence:** Stopping the receipt-owned development container
emitted Reconnecting… while preserving the rendered application and iframe.
Restart restored the actual application and Ready with the same iframe and one
preview capability. Vite performed its own document reload. This passed both the
isolated browser journey and the complete local dashboard/Auth/Platform smoke,
including the explicit rendered-app/document recovery assertions.

**Production exclusion / privacy:** Built actual production assets and Worker with
the origin present, then recursively verified no bridge identifier, parent
postMessage, Vite socket listener or dashboard-origin instrumentation remained.
Every captured bridge message had exactly three fixed fields, including during a
compiler error; the private compiler marker never entered dashboard text. There
is no source/error forwarding, telemetry integration or production bridge.

**Immutable source:** Added retained starter v2 manifest and migration 0011 activating
it for new Project selections. Retained v1 and existing Project source remain
unchanged. Final descriptor is
`starter/2/sha256:3aed49d8b8ca05d52ef3de9cec7f442a01632beb6844d27646550fa2f6695c73`;
initial Git SHA is `26db7e5818b5fffd1b36b30b610d524326c25e96`. Real native
materialization/rematerialization verified that exact SHA. PostgreSQL migration
proof verifies the active v2 descriptor, retained v1 and existing immutable
selection/activation constraints. Only the unused task-created local v2 row and
its exact migration receipt were reconciled while the manifest was finalized;
no hosted database was modified.

**Tests:** `corepack pnpm check` passed: 26 tasks, 1,618 tests, including real
PostgreSQL/workerd and starter live-D1 checks. Dashboard suite: 136 passed;
focused workspace/registry: 33 passed. Dashboard/Platform/tooling typechecks,
dashboard build, architecture, docs, lint and `git diff --check` passed. The
explicit local Chromium smoke with `--working-app-hmr` passed. Final v2 native
Git rematerialization passed (34.30s fixture; verified zero owned residue). The
retained v1/v2 native pair passed earlier; the final authenticated native HMR
case passed in the combined run whose v2 fixture clock failure is recorded below.

**Timeout / fixture diagnosis:** Preserved failures and reran the v2 case unchanged
in isolation after verified cleanup. The existing 30s outer Vitest clock expired
while the second materialization's bounded filesystem/Git operations continued
completing, rather than an inner operation becoming stuck. The combined failure
reached the second Git sequence; the isolated failure reached second source writes.
Only the new v2 case's outer clock changed from 30s to 60s to cover two complete
materializations; each production operation retains its independent 30s deadline
and v1's test clock is unchanged. The resulting exact-SHA proof measured 34.30s.
No blanket retry, sleep, worker cap or product timeout increase was introduced.

Browser startup failures were separately preserved and reproduced. Dependencies
on the Docker Desktop host mount were replaced with a container-owned Linux volume,
retained across stop/start and removed with the verified container. A tmpfs trial
first needed executable permission and then discarded dependencies on restart;
that trial was removed. A separate Docker probe proved dynamically published
ports change on restart (63685 → 63691), explaining why an otherwise-ready server
could not answer at the old fixture URL. The fixture now requests a fixed local
port; a bind race fails admission without retry. The readiness clock stays 30s.
Chromium local-network blocking was diagnosed independently from dashboard socket
traffic; a dedicated disposable test context grants loopback permission, with no
product iframe-capability or browser-security-policy changes.

**Docs impact:** Updated architecture, application standard, configuration,
control-panel frontend and testing docs; advanced the task queue. Public REST/MCP
contracts and deployment semantics are unchanged.

**Provider tests / deviations:** Executed real local native Sandbox transport/Git
and native-image Chromium/Vite acceptance. Browser HTTP routing and readiness DTOs
adapt the owned local fixture to the canonical preview origin; actual Vite sockets,
updates, errors and reconnects remain real. This is local image/browser proof,
not hosted preview bootstrap, Cloudflare provider routing or release publication.
Hosted suites were not run because this closeout used the task's local/native
acceptance path and performed no hosted migration/deployment. The exact owned
browser/container resources and known interrupted local fixture rows were cleaned;
the task's local launcher was stopped. Unrelated pre-existing Docker resources and
the user's notes were preserved.

**Follow-ups intentionally not done:** No source retrofit for existing Projects,
production instrumentation, generic event bus, custom HMR transport, runtime
exception telemetry, readiness redesign, navigation redesign or deployment.
Task 265 is next.
