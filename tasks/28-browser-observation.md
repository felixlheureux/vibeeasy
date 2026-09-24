# Task 28 — Browser Observation for the Headless IDE — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original Task 28 combined browser-session lifecycle, provider/runtime abstraction, event capture, inspect, interaction, screenshots, security/navigation policy, transport semantics, and real-provider acceptance. These are separate executable outcomes.

## Goal

Give agents a compact persistent browser-observation loop for generated apps without exposing raw provider/CDP internals or treating page content as trusted platform instructions.

## Locked product invariants

```text
- browser observation belongs to the Headless IDE domain;
- provider Browser Run/CDP objects remain behind a narrow runtime port;
- browser sessions are authorized to one app/preview origin;
- page/DOM/console/network content is untrusted result data;
- inspect is compact, incremental, cursor-based, and bounded;
- interaction is narrow and origin-restricted;
- screenshots are opt-in high-cost context;
- cookies/auth headers/provider credentials/session IDs never become public results;
- no raw Playwright/CDP public API;
- no general arbitrary-internet browser automation product.
```

## Executable child tasks

1. [`71-browser-session-and-open-close.md`](71-browser-session-and-open-close.md) — IDE browser runtime + persistent authorized session lifecycle.
2. [`72-browser-inspect-and-bounded-events.md`](72-browser-inspect-and-bounded-events.md) — compact page observation + incremental safe event capture.
3. [`73-browser-interaction-policy.md`](73-browser-interaction-policy.md) — narrow click/fill/press/navigation with fail-closed origin policy.
4. [`74-browser-screenshot-and-real-loop-acceptance.md`](74-browser-screenshot-and-real-loop-acceptance.md) — bounded screenshot + complete real Browser Run coding-loop acceptance.

## Parent completion condition

Task 28 is complete when Tasks 71–74 are complete and a real persistent browser session can observe, interact with, visually inspect, and recover a generated app while preserving VibeEasy's authority boundary.

Do not implement this parent directly.