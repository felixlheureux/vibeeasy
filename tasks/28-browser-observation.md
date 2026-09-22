# Task 28 — Browser Observation for the Headless IDE

**Priority: P0 — core headless-IDE capability**

## Goal

Give agents a compact, persistent browser-observation loop so they can verify what their code actually renders and fix browser/runtime failures without human intervention.

Use Cloudflare Browser Run / CDP / Playwright behind the IDE domain. Browser automation is a VibeEasy platform capability, not code or tooling injected into customer repositories.

## Product contract

The beta browser surface is intentionally small:

```text
browser.open
browser.inspect
browser.interact
browser.screenshot
browser.close
```

The ordinary loop should be:

```text
workspace.ensure
→ browser.open(app)
→ edit
→ HMR updates the persistent browser session
→ browser.inspect
→ fix if needed
→ inspect again
→ checkpoint
```

Do not expose raw Playwright/CDP as the primary agent API.

## 1. Domain boundary

Browser observation belongs to the Headless IDE product domain.

Create a narrow consumer-owned browser runtime port under the IDE domain, for example:

```ts
interface BrowserRuntime {
  open(...): Promise<...>
  inspect(...): Promise<...>
  interact(...): Promise<...>
  screenshot(...): Promise<...>
  close(...): Promise<...>
}
```

The Cloudflare Browser Run adapter stays behind that port.

Do not let REST/MCP instantiate provider browser SDK/CDP clients directly.

Do not create a new microservice unless the Worker/runtime constraints actually require one; prefer the current modular-monolith boundary.

## 2. Session identity and ownership

Introduce a public browser session ID only if a session must be referenced across calls. Use the canonical VibeEasy public-ID format/prefix and store enough durable/control-plane state to authorize it.

A browser session must be scoped to:

```text
actor-accessible app
current preview origin
one logical browser session
```

Provider browser/session identifiers remain internal.

Decide deliberately whether session metadata belongs in PostgreSQL or a native runtime object. PostgreSQL must retain the VibeEasy business representation if the session is externally addressable. Do not persist high-volume browser events in PostgreSQL merely because session metadata is there.

## 3. `browser.open`

Input should normally be only the app identity.

Behavior:

```text
authorize app
→ ensure/resolve current live preview
→ create/reuse browser session according to explicit semantics
→ navigate to preview
→ begin event capture
→ return public browser session + current page metadata
```

Do not require agents to copy signed preview tokens into a browser provider call manually if the platform can establish access safely.

Opening a browser must not expose the preview routing token in normal agent-visible diagnostics after session establishment.

## 4. Persistent session + event capture

Keep the page/session alive across ordinary edits so Vite HMR can update it naturally.

Capture bounded, structured events:

```text
console error/warn (optionally info on request)
uncaught page errors
request failures
HTTP 4xx/5xx responses
navigation changes
```

Do not record arbitrary request/response bodies, auth headers, cookies, or user-entered secrets by default.

Use an incremental sequence/cursor model so repeated inspect calls do not resend the whole history.

## 5. `browser.inspect`

This is the workhorse operation.

Default result should be compact and structured, e.g. conceptually:

```json
{
  "url": "/dashboard",
  "title": "Dashboard",
  "document": {
    "text_summary": "...",
    "interactive_elements": 7
  },
  "console": { "errors": 0, "warnings": 1 },
  "network": { "failed": 0, "http_errors": 0 },
  "page_errors": [],
  "events": [...],
  "next_cursor": "...",
  "truncated": false
}
```

Do not dump the complete DOM/HTML by default.

Provide explicit options for bounded detail when needed, such as:

```text
cursor
max_events
include_warnings
text limit
```

If DOM extraction is used, prefer accessibility/semantic information over giant serialized HTML.

## 6. `browser.interact`

Keep interaction deliberately narrow for beta.

Support only the operations required to exercise generated web apps reliably, such as:

```text
click
fill
press
navigate within allowed preview/app origin
```

Prefer resilient semantic selectors where practical. If CSS selectors are supported, clearly document their behavior.

Do not build a general browser-agent DSL.

Prevent navigation to arbitrary internal/provider/control-plane URLs. Define an allow policy so browser interaction cannot be abused as a generic SSRF/scanning proxy through platform infrastructure.

## 7. `browser.screenshot`

Screenshots are opt-in high-cost visual context.

Return them in the transport-supported way without base64-dumping giant images into ordinary text results.

Support reasonable viewport/full-page options only if the provider/runtime path supports them cleanly.

Screenshot failures must not crash or destroy an otherwise healthy browser session.

## 8. `browser.close`

Close the provider session idempotently and mark/remove VibeEasy session state consistently.

Task 34 will add abandoned-session cleanup as a backstop.

## 9. MCP / REST

Expose the browser surface through the same IDE application service/domain path.

MCP is the primary machine interface. REST parity should exist where it is useful for testing/future control-panel diagnostics, but do not build two browser implementations.

Descriptions must teach that:

```text
browser.inspect = cheap/default validation
browser.screenshot = use when visual reasoning matters
session remains alive across HMR edits
```

## 10. Security and redaction

Browser-generated application content is a different trust domain from VibeEasy platform telemetry.

Do not forward browser console contents, DOM text, screenshots, or network bodies to platform Sentry by default.

Bound every event string/result.

Never return:

```text
cookies
preview control tokens
authorization headers
provider credentials
raw CDP session tokens
```

## 11. Tests

Local/provider-boundary tests should prove:

- app/session authorization;
- browser public ID validation if introduced;
- event cursors are stable/bounded;
- console/page/network failures normalize correctly;
- secret/header/cookie fields are redacted/absent;
- `close` is idempotent;
- navigation restrictions fail closed;
- MCP/REST use the same service.

Real-cloud test:

```text
ensure real app preview
→ browser.open
→ inspect healthy page
→ workspace.write causes HMR
→ inspect observes new rendered state without new browser session
→ introduce JS/API failure
→ inspect returns useful error signal
→ fix
→ inspect becomes clean
→ screenshot succeeds
→ close
```

Do not replace this provider acceptance with a mock.

## Documentation impact

Update:

- `docs/architecture.md` for browser observation as an IDE-domain capability/trust boundary;
- `docs/local-development.md` for provider config/test requirements;
- `docs/platform-infrastructure.md` if a long-lived Browser Run binding/resource is introduced;
- Worker generated types/config as required.

## Verification

Run focused tests plus:

```bash
corepack pnpm --filter @vibeeasy/platform types
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

Then run the configured real Browser Run acceptance and record it explicitly.

## Acceptance criteria

- persistent browser session works across live edits/HMR;
- compact inspect exposes DOM/render, console, page, and network failure signals;
- event output is cursor-based/bounded;
- browser interaction is narrow and origin-restricted;
- screenshots are opt-in and transport-safe;
- provider IDs/tokens never become public contracts;
- customer browser content remains separated from platform error reporting;
- a generic MCP agent can detect and fix an intentionally broken app using this surface.

## Non-goals

- No Browser Run Live View embedded in the control panel.
- No session recording product.
- No arbitrary internet browser automation platform.
- No full raw Playwright API.
- No browser tooling committed to customer repositories.
