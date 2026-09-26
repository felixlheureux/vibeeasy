# Task 71 — Browser Session Lifecycle and Open/Close

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: establish the Headless IDE browser-runtime boundary and a persistent authorized Browser Run session with safe `browser.open` / `browser.close` semantics.

```text
- IDE browser service + narrow provider port + public session contract
- <=3 milestones
- one provider-session lifecycle/reconciliation failure model
- no inspect/interact/screenshot implementation
```

## Goal

Let an authorized Project acquire/reuse one logical browser session against its current canonical preview origin and close it idempotently without exposing provider session IDs, CDP URLs, or provider credentials.

## Why now / dependency

Depends on Task 70's stable per-project preview origins. Tasks 72–74 build observation/interaction capabilities on this lifecycle boundary.

## Required context

Read:

```text
tasks/28-browser-observation.md
tasks/70-preview-http-hmr-cloud-acceptance.md
tasks/TEMPLATE.md engineering-quality gate
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/ide/**
apps/platform/src/ide/coordinator* current project-scoped volatile-state pattern
current Cloudflare Browser Run binding/types after adding dependency/config
```

## Current implementation / starting map

There is currently no Browser Run product implementation. Reuse existing architecture patterns:

```text
Headless IDE application service owns product semantics
a narrow IDE-owned BrowserRuntime port hides provider types
provider adapter owns Cloudflare Browser Run/CDP/Playwright details
ProjectCoordinator/Durable Object is the existing project-scoped volatile coordination boundary
PostgreSQL is reserved for durable VibeEasy business state, not transient provider browser connections
```

Do not add a public Browser Run API wrapper or let MCP handlers own provider sessions.

## Current upstream research — revalidate before implementation

Cloudflare Browser Run currently provides:

```text
- persistent browser sessions through CDP/Playwright;
- typed Worker binding session management including acquire/connect/session operations;
- reconnect/reuse as the recommended way to avoid repeated cold browser startup;
- explicit provider session close;
- keep-alive is inactivity-based, not a guarantee of permanent provider lifetime;
- Browser Run guardrails can restrict HTTP/HTTPS requests to allowed hostnames;
- provider/CDP session IDs and debugger URLs are provider credentials/coordinates, not VibeEasy public resource IDs.
```

Authoritative references to re-check:

```text
https://developers.cloudflare.com/browser-run/cdp/
https://developers.cloudflare.com/browser-run/cdp/session-management/
https://developers.cloudflare.com/browser-run/features/reuse-sessions/
https://developers.cloudflare.com/browser-run/playwright/
current Browser Run guardrails documentation/changelog
pinned Cloudflare Browser binding/Playwright types
```

Do not choose Puppeteer/Playwright/CDP from memory; inspect current Worker-native support and choose the narrowest stable provider mechanism that supports Tasks 72–74.

## Locked decisions / invariants

```text
- browser observation belongs to the Headless IDE domain;
- no separate deployable/microservice unless current Worker runtime constraints actually require one;
- project authorization happens before any provider session lookup/use;
- provider browser session IDs, target IDs, debugger URLs, API tokens, and CDP objects remain adapter-internal;
- public browser session ID exists only if multiple addressable logical sessions are genuinely required; default beta design is one logical session per project;
- browser session is scoped to authorized project + canonical preview origin;
- opening/reusing a browser must not expose the signed preview bootstrap token in public result/telemetry;
- provider session expiration/loss is expected ephemeral infrastructure, not corrupt durable product state;
- reconnect/reuse must validate provider liveness instead of trusting stale cached session identity;
- close is convergent/idempotent from the VibeEasy product perspective;
- provider-side hostname guardrails are used when they can express the beta network policy correctly; application-layer navigation checks remain defense-in-depth rather than the only guard;
- browser provider credentials come from typed environment/config seams, never tool input.
```

## Implementation decisions still open

```text
- exact provider library/API (`@cloudflare/playwright`, Browser binding devtools/CDP, or another current official Worker-native route);
- exact project-scoped volatile metadata location (prefer existing ProjectCoordinator DO if it can own this cleanly);
- exact keep-alive interval within current provider limits;
- whether provider guardrails can be preview-host-only without breaking required generated-app subresources, or whether a narrowly derived allowlist is needed;
- whether a public browser_session_id is unnecessary for beta one-session-per-project semantics.
```

## Scope

### Expected to change

```text
apps/platform/src/ide browser service/runtime port
Cloudflare Browser Run adapter/composition
existing ProjectCoordinator volatile state only if needed to track provider session identity safely
protocol schemas/typed tool registration for open/close
focused session authorization/lifecycle tests
provider config/types
```

### Do not change in this task

```text
browser.inspect event model
browser.interact
screenshots
maintenance cleanup beyond exposing closeable/expired state
PostgreSQL durable schema unless research proves browser session state is durable business state (unlikely)
general browser proxy/MCP server
```

## External research questions

Before coding verify against pinned current Browser Run APIs:

```text
1. What Worker-native acquire/connect/close APIs are stable and what does `browser.close()` mean for launched vs connected sessions?
2. What keep-alive/session-expiry guarantees exist and how is a dead session detected?
3. Can session guardrails restrict all HTTP/HTTPS requests to the canonical preview host or a narrow allowlist at session acquisition time?
4. What current account/session limits matter to the one-session-per-project beta model?
5. Which provider APIs return secrets/short-lived debugger URLs that must never enter logs/public results?
```

Record implementation consequences before adding provider dependencies.

## Engineering proof obligations

Prove:

```text
- unauthorized project access performs zero provider session operations;
- repeated/concurrent `browser.open` converges on one logical healthy session for the project;
- if two provider acquisitions race, loser/extra provider state is closed/reconciled rather than leaked;
- stale/dead provider session identity is detected and replaced safely;
- provider reconnect/disconnect semantics preserve the session until VibeEasy explicitly closes it;
- `browser.close` succeeds when session is already provider-expired/absent and clears project-scoped volatile metadata;
- provider IDs/debugger URLs/tokens never appear in public result/error/telemetry;
- browser initial navigation goes through the canonical public preview/bootstrap path;
- configured provider guardrails enforce the intended network boundary and do not rely solely on agent cooperation.
```

# Implementation playbook

## Milestone 1 — browser runtime port + volatile session ownership

### Deliverable

A narrow IDE-owned port models acquire/connect/health/close using product-level project/session concepts while the Cloudflare adapter owns provider identifiers.

### Implementation direction

Prefer one logical session per project. Store only the minimum ephemeral provider coordinate in the existing project-scoped volatile coordination boundary. Do not write provider debugger URLs/tokens into PostgreSQL. Use an atomic project-coordination path so concurrent opens cannot leak multiple sessions silently.

### Validate before continuing

Unit/runtime tests prove provider types do not cross the port and concurrent open convergence/cleanup works under a fake narrow runtime.

**Gate:** no public MCP work until lifecycle ownership is clear.

## Milestone 2 — `browser.open`

### Deliverable

Authorized project open creates or reconnects a healthy provider session, applies network guardrails/policy, and navigates to the canonical preview origin.

### Implementation direction

Resolve/ensure preview through existing IDE service semantics; never build a privileged provider preview URL. Validate reconnect health before reuse. Treat provider session expiry as replaceable infrastructure, not a user-visible provider error.

### Validate before continuing

Focused tests cover authorization, concurrent reuse, dead-session replacement, preview-unavailable failure, and credential redaction.

## Milestone 3 — `browser.close`

### Deliverable

Explicit close converges product/provider state even if provider session already disappeared.

### Implementation direction

Close provider session best-effort with typed outcome handling, then clear only the matching project-scoped session generation/identity so a stale close cannot delete a newly replaced session.

### Validate before continuing

Race test proves close of old generation cannot clear a newer session; repeated close is successful/idempotent.

# Prohibited shortcuts specific to this task

```text
- launch a new browser on every tool call;
- store provider session ID/debugger URL in the public protocol;
- store transient browser provider state in an arbitrary process-global Map;
- rely on provider keep_alive as permanent liveness;
- close/disconnect using generic Playwright semantics without verifying whether it destroys or merely detaches the provider session;
- navigate directly to a privileged Sandbox URL instead of the public preview origin;
- skip provider guardrails/navigation policy because "the agent only gets preview URLs";
- call Browser Run from MCP handlers directly.
```

# Failure / recovery cases to implement

```text
inaccessible project
concurrent open
provider acquire succeeds but local session publication fails
stale/dead provider session on reuse
preview bootstrap/navigation unavailable
provider close returns already gone
old close races with replacement generation
```

# Tests

```text
authorization before provider call
public/provider ID separation
concurrent open convergence
stale-session replacement
preview token not exposed
network guardrail policy applied
close idempotency/generation safety
provider loss normalization
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check:architecture
corepack pnpm check

# explicit real Browser Run open/reconnect/close smoke when configured
```

# Documentation impact

Update architecture/local-development docs for browser-session ownership, provider config, guardrails policy, and ephemeral-state semantics.

# Acceptance criteria

- [x] narrow browser runtime boundary exists and provider types stay below it;
- [x] authorized repeated/concurrent open converges to one healthy logical session;
- [x] stale provider sessions recover without exposing provider state;
- [x] browser network/session policy is enforced server-side/provider-side where supported;
- [x] close is generation-safe and idempotent;
- [x] preview control/provider credentials are absent from public/error/telemetry output;
- [x] focused tests and `corepack pnpm check` are green;
- [x] configured provider smoke is reported accurately.

# Stop condition

Stop when persistent browser session lifecycle is reliable; do not implement inspection/interaction/screenshot features.

# Non-goals

```text
- No raw Playwright/CDP public API.
- No browser inspect events.
- No screenshot product.
- No general internet browsing service.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- provider session ownership:
- concurrent/replacement lifecycle proof:
- network guardrail policy:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```

Implemented:
- Added `apps/platform/src/browser/` for the service, runtime port, Cloudflare adapter, REST and MCP adapters, and ProjectCoordinator client. One logical browser session is owned per Project.
- Added the `BROWSER` binding and `@cloudflare/playwright`. `browser.open` ensures the canonical preview, acquires a guarded Browser Run session, navigates through the signed public bootstrap URL, and reuses a live session. `browser.close` is idempotent.
- Corrected the preview URL issuer boundary: it converts the internal Project UUID to the public Project ID for the per-Project hostname while keeping the internal ID in the signed preview token.

Engineering evidence:
- provider session ownership: only ProjectCoordinator storage contains the ephemeral provider session coordinate; REST/MCP expose only `open`/`closed`.
- concurrent/replacement lifecycle proof: Project lease serializes operations; storage publication is token fenced and clearing is generation conditional. Focused tests cover concurrent open, stale replacement, navigation failure cleanup, publication failure cleanup, expired close, and stale generation safety.
- network guardrail policy: Browser Run acquisition sends `allowedDomains` with exactly the canonical Project preview hostname and disables recording. The adapter checks the final navigation origin.

Research:
- Checked current Cloudflare Browser Run binding, guardrails, Playwright session reuse, and September 2026 guardrails changelog against Wrangler 4.136 and `@cloudflare/playwright` 1.3.x types. Binding `acquire` supports fixed session guardrails; Playwright `connect` followed by `browser.close()` detaches while binding `closeSession()` destroys the session. Keep-alive is an inactivity timeout.

Tests:
- `corepack pnpm check`: passed, including unit, workerd runtime, PostgreSQL integration, AX, architecture, lint, docs, configuration, and Sandbox parity gates.
- Focused Browser Run adapter workerd and ProjectCoordinator runtime tests passed.

Failure/recovery evidence:
- Unauthorized access performs no provider operation; dead sessions are replaced; failed navigation/publication closes newly acquired sessions; already absent or concurrently expired provider sessions close successfully.

Provider/cloud/AX evidence:
- Deterministic AX and public MCP contract tests passed. Real Browser Run smoke was not run because no configured Browser Run cloud fixture/credentials are available in this environment; provider behavior remains an explicit cloud acceptance item.

Docs impact:
- Updated architecture, agent interface, local development, task, and queue documentation.

Deviations from task:
- Browser code is isolated in its own `browser/` domain folder, following the requested review correction.
- Used the current typed Browser binding for acquisition/session management and Cloudflare Playwright only for connect/navigation.

Follow-ups intentionally not done:
- Browser inspection, interaction, screenshots, quota enforcement, and real cloud loop acceptance remain Tasks 72–74 and 80.
