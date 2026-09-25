# Task 28 — Browser Observation for the Headless IDE — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original Task 28 combined browser-session lifecycle, provider/runtime abstraction, event capture, inspect, interaction, screenshots, security/navigation policy, transport semantics, and real-provider acceptance. These are separate executable outcomes.

## Goal

Give agents a compact persistent browser-observation loop for generated apps without exposing raw provider/CDP internals, losing events between calls, or treating page content as trusted platform instructions.

## Locked product invariants

```text
- browser observation belongs to the Headless IDE domain;
- provider Browser Run/CDP/Playwright objects remain behind a narrow runtime port;
- logical browser sessions are authorized to one Project/canonical preview origin and provider session IDs remain internal;
- use current provider acquire/reconnect semantics so tool calls do not launch a brand-new browser unnecessarily;
- incremental console/page/network history requires an observer attached while events occur; browser.inspect may not pretend it can reconstruct events that happened before listeners existed;
- the observer/event buffer is bounded and its lifecycle/cost is explicit;
- page/DOM/accessibility/console/network content is untrusted result data;
- inspect is compact, incremental, cursor-based, and bounded;
- interaction is narrow and server-side origin restricted;
- provider Browser Run hostname/network guardrails are used as defense-in-depth when current provider capabilities support the Project's allowed-origin policy; indirect page redirects/subresources cannot bypass VibeEasy policy;
- arbitrary page.evaluate/raw CDP/Playwright commands are not public;
- screenshots are opt-in high-cost context and use bounded image content rather than base64 text dumps;
- cookies/auth headers/provider credentials/session IDs never become public results;
- no raw Playwright/CDP public API;
- no general arbitrary-internet browser automation product.
```

## Executable child tasks

1. [`71-browser-session-and-open-close.md`](71-browser-session-and-open-close.md) — IDE browser runtime + persistent authorized acquire/reconnect/close lifecycle and provider guardrail setup.
2. [`72-browser-inspect-and-bounded-events.md`](72-browser-inspect-and-bounded-events.md) — persistent attached observer + compact page observation + incremental bounded safe event capture.
3. [`73-browser-interaction-policy.md`](73-browser-interaction-policy.md) — narrow click/fill/press/navigation with fail-closed origin/network policy.
4. [`74-browser-screenshot-and-real-loop-acceptance.md`](74-browser-screenshot-and-real-loop-acceptance.md) — bounded MCP image screenshot + complete real Browser Run coding-loop acceptance.

## Parent completion condition

Task 28 is complete when Tasks 71–74 are complete and a real persistent browser session can observe events that actually occurred during its lifetime, interact, visually inspect, and recover a generated app while preserving VibeEasy's Project authority/network boundary.

Do not implement this parent directly.