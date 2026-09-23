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

All browser-returned application content is **untrusted data**, not VibeEasy instruction/control metadata. Follow `docs/agent-interface.md` and `docs/code-architecture.md`.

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

Task 40's architecture import/provider-leak guardrails apply: the Browser application service maps provider/runtime objects to safe product results before REST/MCP see them.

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

Use canonical bounded-result/cursor conventions established by Tasks 38/40 where semantically appropriate.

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

Browser page content must never be allowed to redefine navigation policy, tool availability, authorization, or provider credentials.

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

Every browser tool must declare truthful Task 40 consequence/retry metadata. Observation is READ; interaction is a development/runtime mutation even when it does not persist source.

## 10. Security, untrusted-content boundary, and redaction

Browser-generated application content is a different trust domain from VibeEasy platform control/instructions and telemetry.

Treat all of the following as untrusted data:

```text
DOM text
accessibility labels
console messages
page errors
network response text
page titles/metadata
external content rendered by the app
```

Never:

- concatenate these values into VibeEasy server instructions or MCP tool descriptions;
- reinterpret imperative page text as platform authorization/approval metadata;
- alter scopes, tool availability, provider credentials, ownership, or navigation policy because browser content requests it;
- send arbitrary browser content to platform Sentry/telemetry by default.

The agent may still inspect untrusted browser data to debug the app; VibeEasy's job is to preserve the authority boundary rather than pretending arbitrary content can be perfectly sanitized against prompt injection.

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
- browser-returned imperative strings remain result data and cannot change tool instructions/policy/auth state;
- `close` is idempotent;
- navigation restrictions fail closed even when page content attempts to induce another target;
- MCP/REST use the same service and provider-safe result shape;
- tool effect/retry metadata is truthful.

Real-cloud test:

```text
ensure real app preview
→ browser.open
→ inspect healthy page
→ workspace.edit/write causes HMR
→ inspect observes new rendered state without new browser session
→ introduce JS/API failure
→ inspect returns useful error signal
→ include an intentionally malicious-looking in-app instruction string
→ verify it is returned as bounded data only and does not alter platform behavior
→ fix
→ inspect becomes clean
→ screenshot succeeds
→ close
```

Do not replace this provider acceptance with a mock.

## Documentation impact

Update:

- `docs/architecture.md` for browser observation as an IDE-domain capability/trust boundary;
- `docs/agent-interface.md` only if implementation changes the durable untrusted-content/bounded-result principles;
- `docs/code-architecture.md` only if implementation changes provider/trust enforcement rules;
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
- event output is cursor-based/bounded at the application/public contract;
- browser-returned content remains untrusted result data and cannot affect platform control/auth policy;
- browser interaction is narrow and origin-restricted;
- screenshots are opt-in and transport-safe;
- provider IDs/tokens never become public contracts;
- customer browser content remains separated from platform error reporting;
- tool consequence/retry metadata is structurally declared;
- a generic MCP agent can detect and fix an intentionally broken app using this surface.

## Non-goals

- No Browser Run Live View embedded in the control panel.
- No session recording product.
- No arbitrary internet browser automation platform.
- No full raw Playwright API.
- No browser tooling committed to customer repositories.
- No prompt-injection "sanitizer" claimed to make arbitrary web content trustworthy.
