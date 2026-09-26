# Task 72 — Browser Inspect and Bounded Event Capture

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add compact incremental browser observation over the Task-71 persistent session.

```text
- browser observer/event buffer + inspect result contract
- <=3 milestones
- one bounded-observation/lifecycle failure model
- no interaction/screenshot work
```

## Goal

Make `browser.inspect` return bounded semantic page state plus incremental console/page/network failure events that were actually observed while the browser session was alive, without leaking credentials, raw CDP state, request bodies, or giant DOM/HTML.

## Why now / dependency

Depends on Task 71. Task 73 uses this observation layer to verify interactions.

## Required context

Read:

```text
tasks/28-browser-observation.md
tasks/71-browser-session-and-open-close.md
tasks/TEMPLATE.md engineering-quality gate
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
current Task-71 BrowserRuntime/provider adapter/session ownership
current ProjectCoordinator/Durable Object patterns
```

## Current implementation / starting map

Reuse Task-71 logical session/provider ownership. Treat all page-derived content as untrusted result data.

Do not assume browser events can be reconstructed later: console/network/page-error events are push events and are lost if no observer is attached when they occur unless the chosen provider/library explicitly buffers them.

## Current upstream research — revalidate before implementation

Current Browser Run/CDP + Durable Object behavior establishes:

```text
- persistent Browser Run sessions can be reconnected to, but reconnecting later does not retroactively reconstruct prior CDP events;
- Cloudflare recommends Durable Objects for stateful browser-session management;
- an outbound WebSocket/CDP connection from a Durable Object cannot use WebSocket hibernation;
- active outbound WebSockets keep a Durable Object resident only under current bounded lifecycle rules and incur duration cost;
- therefore a promise of `events since last inspect` requires either a real continuously attached observer/buffer or a narrower contract that admits gaps.
```

Authoritative references to re-check:

```text
https://developers.cloudflare.com/browser-run/cdp/
https://developers.cloudflare.com/browser-run/features/reuse-sessions/
https://developers.cloudflare.com/browser-run/how-to/browser-run-with-do/
https://developers.cloudflare.com/durable-objects/best-practices/websockets/
https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/
current Playwright/CDP event APIs
```

## Locked decisions / invariants

```text
- `browser.inspect` is the cheap/default browser validation tool;
- event history claims must be truthful: do not say "since last inspect" if listeners were attached only during inspect;
- capture normalized console error/warn, uncaught page errors, request failures, HTTP 4xx/5xx, and navigation changes;
- no arbitrary request/response bodies by default;
- no Cookie/Authorization headers, browser storage, form values, provider tokens, or CDP payload dumps;
- event history uses a stable opaque cursor/sequence with explicit truncation/gap semantics;
- memory/storage is bounded by count + per-field byte/string limits before retention;
- semantic/accessibility/text summary is preferred over full DOM/HTML;
- all page-derived strings are untrusted data and never become platform instructions/tool metadata;
- provider target/session/request IDs remain internal unless an internal short-lived correlation key is necessary and never public;
- observer lifecycle/cost must not create an unbounded always-on DO connection accidentally.
```

## Implementation decisions still open

```text
- exact observer lifecycle: continuously attached project-scoped observer versus an explicitly narrower event window, based on current Browser Run/DO cost/lifecycle evidence;
- exact project-scoped storage owner for bounded event ring (prefer existing browser/session coordination boundary, not PostgreSQL);
- exact cursor representation/generation;
- exact default/max event/text byte bounds;
- exact semantic page summary mechanism supported by pinned Playwright/CDP stack.
```

## Scope

### Expected to change

```text
browser runtime adapter observer/event capture
IDE browser service
project-scoped volatile browser/session coordination state if required
protocol schemas/typed MCP tool for browser.inspect
focused bounded-event/lifecycle/trust tests
```

### Do not change in this task

```text
browser.interact
browser.screenshot
Task-71 public session semantics
navigation policy beyond observation
PostgreSQL durable schema for transient events
```

## External research questions

Before coding answer explicitly:

```text
1. What exact Browser Run/Playwright/CDP connection must remain attached to observe events continuously?
2. Can the chosen project-scoped runtime boundary keep that observer alive within acceptable DO/provider cost/lifecycle limits?
3. If not, what narrower truthful event-window contract should replace "since last inspect"?
4. Which Playwright/CDP events expose URL/status/error text without requiring sensitive bodies/headers?
5. What accessibility/snapshot API is stable and bounded enough for semantic page state?
```

**Split gate:** if a new long-lived browser-observer Durable Object is required and cannot be a small extension of Task-71 session ownership, stop and split observer lifecycle from the public inspect task rather than hiding new infrastructure inside this task.

## Engineering proof obligations

Prove:

```text
- an event fired between two inspect calls is returned on the second call when the contract promises continuous capture;
- if an observer disconnect/restart creates a gap, inspect reports a gap/truncation condition rather than pretending history is complete;
- cursor replay/next-cursor behavior is deterministic and bounded;
- noisy pages cannot grow memory/storage without bound;
- network/console fields are normalized/redacted before retention, not after full raw payload storage;
- current page state is observed from the project's existing session/target, not by opening a second hidden page;
- page text containing imperative/prompt-like content stays only inside untrusted result fields;
- inspect does not wake/create a new browser session if the public contract says session must already be open.
```

# Implementation playbook

## Milestone 1 — truthful bounded observer/event buffer

### Deliverable

A session-owned event buffer captures the promised event window with monotonic cursor/generation, strict bounds, redaction, and explicit gap behavior.

### Implementation direction

Normalize events at ingestion. Store only fields needed for debugging. Use a fixed-size ring/sequence range or equivalent bounded structure. When old entries are evicted, make stale cursors return a deterministic `truncated/gap` indication rather than silently starting from newest.

### Validate before continuing

Deterministic tests fire events before/after inspect calls, overflow the ring, restart/disconnect the observer, and assert cursor/gap semantics plus redaction.

**Gate:** do not expose `browser.inspect` until the event-history promise is real.

## Milestone 2 — semantic page observation

### Deliverable

Current page URL/title plus bounded semantic/accessibility/text state is returned without full HTML/DOM dumps.

### Implementation direction

Use provider-supported semantic snapshot/accessibility/locator-derived data. Bound node count/depth/text bytes before returning. Include enough locator/role/name context for Task 73 interaction without exposing raw provider node IDs as stable public selectors.

### Validate before continuing

Fixture page with large/repetitive/malicious content produces bounded deterministic product-level summary.

## Milestone 3 — public `browser.inspect`

### Deliverable

Typed MCP/service surface accepts cursor/max-event/bounded page options and returns provider-neutral observation with truncation/gap metadata.

### Validate before continuing

Actual service/runner tests prove schema, bounds, trust boundary, and session-lost canonical error behavior.

# Prohibited shortcuts specific to this task

```text
- attach console/network listeners only while `browser.inspect` runs and call that incremental history;
- keep an unbounded in-memory array of raw CDP events;
- store entire request/response headers/bodies then redact on output;
- return `page.content()`/whole DOM as the normal observation;
- expose CDP target/request/node IDs as durable public selectors;
- persist transient browser events in PostgreSQL by default;
- use arbitrary sleeps to "let events accumulate" in tests.
```

# Failure / recovery cases to implement

```text
cursor too old/invalid
observer gap/reconnect
session closed/lost
very noisy console/network stream
malicious-looking page text
oversized page summary
provider event with malformed/huge error fields
```

# Tests

```text
between-call event capture or explicitly narrowed event-window semantics
stable cursor progression
stale-cursor gap/truncation
bounded ring under noise
redaction before retention
console/page/network/navigation normalization
no cookie/header/body leakage
bounded semantic page state
malicious imperative page text remains result data only
MCP result provider-neutral
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check

# real Browser Run inspect/event smoke when configured
```

# Documentation impact

Update browser observation/trust-boundary docs with the exact event-window/cursor/gap semantics actually implemented.

# Acceptance criteria

- [x] `browser.inspect` returns compact semantic page state;
- [x] event-history semantics are truthful across separate calls;
- [x] console/page/network/navigation events are normalized, incremental, bounded, and gap-aware;
- [x] sensitive headers/cookies/bodies are never retained/exposed;
- [x] page content remains untrusted result data;
- [x] provider/CDP identifiers remain internal;
- [x] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when agents can cheaply observe rendered/runtime failures with truthful bounded history; do not add interaction or screenshots.

# Non-goals

```text
- No raw DOM dump.
- No interaction DSL.
- No screenshots.
- No unbounded long-term browser telemetry archive.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- observer lifecycle/event-window guarantee:
- cursor/gap/bound enforcement:
- redaction/trust boundary:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```

Implemented:
- Added `browser.inspect` through the canonical protocol, REST/MCP adapters, BrowserService, and ProjectCoordinator. It reads the existing page and returns a compact semantic summary plus a cursor-paged event window.
- ProjectCoordinator keeps a connected observer for at most ten minutes. A volatile 64-event ring records normalized console warnings/errors, page errors, request failures, HTTP errors, and main-frame navigation.

Engineering evidence:
- observer lifecycle/event-window guarantee: listeners attach after `browser.open` navigation and remain attached while the DO connection is alive. Initial navigation, connection loss, object restart, and timed detach cause an explicit cursor gap.
- cursor/gap/bound enforcement: epoch and sequence cursors detect restart, invalid/future cursors, and ring eviction. Results cap events at 50, semantic elements at 60, and scan depth at 300 elements.
- redaction/trust boundary: event details are deliberately generic; raw console text, request URLs, error text, headers, bodies, and provider IDs never enter the ring. Page title and element names are untrusted output fields.

Research:
- Checked current Cloudflare Browser Run/Playwright docs and pinned `@cloudflare/playwright` types; reconnect accesses the existing page through `contexts()[0].pages()[0]`. Playwright separates `requestfailed` from HTTP 4xx/5xx responses.
- Checked Cloudflare DO lifecycle docs: outbound WebSockets prevent hibernation and incur duration charges, with a maximum fifteen-minute keep-alive effect. The observer detaches at ten minutes and reconnects with gap reporting.

Tests:
- `corepack pnpm check` passed, including unit, workerd runtime, PostgreSQL integration, AX, architecture, lint, docs, and configuration gates.
- Focused ring tests cover between-read events, replay, overflow, invalid/restarted cursors, and field limits. Service tests cover no-session inspect without waking the IDE.

Failure/recovery evidence:
- A disconnected or restarted observer creates a new epoch; stale cursors report a gap. A failed observer attachment prevents opening a falsely observable session and closes the acquired provider session.

Provider/cloud/AX evidence:
- Deterministic AX and public MCP contract tests passed. Real Browser Run smoke was not run because no configured cloud fixture/credentials were available.

Docs impact:
- Updated architecture, agent-interface, code-architecture, task, and queue docs for lifecycle and cursor semantics.

Deviations from task:
- Event details are generic classifications instead of raw error messages to avoid retaining arbitrary page-printed credentials. The first inspect reports a gap because attachment follows initial navigation.

Follow-ups intentionally not done:
- Browser interaction, screenshot, quota enforcement, and real cloud loop acceptance remain Tasks 73–74 and 80.
