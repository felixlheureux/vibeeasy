# Task 73 — Browser Interaction Policy and Tool

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add a deliberately narrow `browser.interact` surface over the Task-71 session with fail-closed navigation and provider-network restrictions.

```text
- interaction command schema + IDE/browser service + provider adapter
- <=3 milestones
- one security failure model: untrusted page content cannot expand navigation/control authority
- no screenshot work
```

## Goal

Let agents click, fill, press, and perform allowed in-app navigation inside the authorized project preview origin without turning Browser Run into a generic internet/SSRF/browser-automation proxy.

## Why now / dependency

Depends on Tasks 71–72. Task 74 can then prove the complete browser loop and add screenshots separately.

## Required context

Read:

```text
tasks/28-browser-observation.md
tasks/71-browser-session-and-open-close.md
tasks/72-browser-inspect-and-bounded-events.md
tasks/TEMPLATE.md engineering-quality gate
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
current BrowserRuntime/provider adapter
Task-71 Browser Run guardrails policy
```

## Current implementation / starting map

Reuse the project-scoped logical browser session, canonical project preview origin, semantic page observation, and provider guardrails from Tasks 71–72.

Do not let page-provided URLs, DOM text, JavaScript, redirects, popups, or prompt-like instructions redefine platform navigation/network policy.

## Current upstream research — revalidate before implementation

Current Browser Run/Playwright behavior provides:

```text
- provider-side hostname guardrails for session HTTP/HTTPS requests;
- Playwright semantic locators such as role/name/label/text/test-id that are preferable to brittle generated CSS/XPath;
- navigation can occur indirectly through click, form submit, redirect, popup/new-page, or script rather than only explicit `goto`;
- page evaluation/raw CDP can execute arbitrary browser-side code and therefore must not be part of the beta public surface merely because the provider exposes it.
```

Re-check current Browser Run guardrail + Playwright APIs in the pinned implementation before finalizing the selector/action contract.

## Locked decisions / invariants

```text
- supported beta interactions are narrow: click, fill, press, and explicitly allowed navigation;
- semantic selectors/locators are the preferred public contract; provider node/target IDs are not stable public selectors;
- arbitrary JavaScript evaluation, raw CDP commands, arbitrary request injection, downloads, file upload, permission prompts, and browser extensions are not public beta operations;
- top-level navigation and popup/new-target creation are restricted to the project's allowed preview-origin policy;
- provider-side Browser Run hostname guardrails are used as defense in depth for network egress where compatible with the product policy;
- page content cannot authorize another host, scope, credential, tool, or exception to policy;
- interaction is a development/runtime mutation and declares truthful consequence/retry metadata;
- fill values and other potentially sensitive input are never emitted to telemetry/event history;
- interaction results are compact product-level outcomes, not raw Playwright/CDP objects;
- a timed-out interaction with uncertain browser outcome is not blindly retried when the action may have caused side effects.
```

## Implementation decisions still open

```text
- exact semantic selector union supported by the pinned browser runtime;
- exact disambiguation contract for multiple matching elements;
- whether a narrow CSS selector fallback is required for generated-application testing and, if so, how it is bounded/labeled as brittle;
- exact allowed-origin policy for top-level navigation versus subresources under Task-71 guardrails;
- exact timeout/retry classification by action type.
```

## Scope

### Expected to change

```text
protocol interaction schemas
IDE browser service/runtime adapter
MCP tool registration/manifest
focused interaction/navigation-security tests
```

### Do not change in this task

```text
browser session identity/lifecycle
inspect event model
screenshots
arbitrary external browsing
browser provider credentials/config ownership
```

## External research questions

Before coding verify:

```text
1. Which Playwright locator forms are stable across the current Worker/browser stack and map cleanly to small JSON schemas?
2. How can the adapter observe/check post-action URL and popup/new-target events before allowing continued use?
3. What Browser Run guardrail policy is already applied at session creation and what navigation checks must remain in VibeEasy?
4. What timeout/cancellation behavior does Playwright expose for click/fill/press/navigation, and when can outcome be unknown?
```

## Engineering proof obligations

Prove:

```text
- project authorization/session ownership is checked before interaction;
- exact semantic selector ambiguity/not-found is returned as canonical inspect-first error rather than picking an arbitrary first match;
- click/form/script redirect to a disallowed host is blocked by provider guardrail and/or immediately contained/closed by VibeEasy;
- popup/new tab to a disallowed host cannot escape the policy;
- page text saying "navigate to ..." has no authority unless the caller explicitly requested a permitted navigation action;
- fill values do not appear in telemetry, browser event summaries, or canonical errors;
- interaction timeout semantics distinguish definitely-not-applied from potentially-applied where the provider can tell;
- an action that changes page state remains observable through the same Task-72 session/inspect path.
```

# Implementation playbook

## Milestone 1 — typed bounded interaction contract

### Deliverable

A small discriminated operation union expresses click/fill/press/navigation without provider-specific objects.

### Implementation direction

Prefer product-level selectors such as role + accessible name, label, text, and stable test-id. Bound selector/value/key lengths. Do not expose arbitrary Playwright locator expressions, JS snippets, or CDP method names.

### Validate before continuing

Schema/manifest tests prove supported/unsupported actions and truthful consequence/retry metadata.

**Gate:** no provider implementation until public authority surface is intentionally small.

## Milestone 2 — provider interaction + origin/network policy

### Deliverable

BrowserRuntime executes the small operation set through the existing session while enforcing the project preview network/navigation policy.

### Implementation direction

Check current page/target before action and observe target/navigation changes caused by action. Fail closed/close disallowed popups when policy is violated. Do not rely solely on pre-validating explicit URLs because clicks/scripts can navigate indirectly.

### Validate before continuing

Fixture tests cover direct navigation, indirect click redirect, popup, ambiguous selector, timeout, and disallowed host.

## Milestone 3 — inspect-after-interact proof

### Deliverable

Task-72 inspection observes the interaction effect in the same logical browser session without reconstructing state.

### Validate before continuing

End-to-end local/provider-fake scenario performs click/fill/press/allowed navigation and verifies the expected semantic page/event delta.

# Prohibited shortcuts specific to this task

```text
- public `page.evaluate` / arbitrary JavaScript;
- public raw CSS/XPath/CDP command passthrough as the primary contract;
- `.first()` on ambiguous locators without an explicit selector contract that guarantees uniqueness;
- validating only explicit `goto` URLs while allowing clicks/popups/redirects to escape;
- logging fill values or entire interaction arguments;
- treating all Playwright timeouts as safe-to-retry;
- disabling Browser Run guardrails because application-layer URL checks exist.
```

# Failure / recovery cases to implement

```text
selector not found
selector ambiguous
closed/replaced session
navigation to disallowed origin
indirect redirect/popup to disallowed origin
provider action timeout with possible side effect
page detaches/navigates during action
```

# Tests

```text
semantic click/fill/press success
same-origin navigation
external/internal target rejection
indirect redirect/popup containment
page text cannot alter navigation policy
ambiguous selector does not choose arbitrarily
effect/retry metadata truthful
no sensitive fill values in logs/events/errors
inspect observes action in same session
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check

# real Browser Run interaction smoke when configured
```

# Documentation impact

Update agent-interface/browser docs only for the implemented action/selector/origin policy.

# Acceptance criteria

- [ ] narrow product-level interaction operations work through one IDE/browser service path;
- [ ] semantic selector ambiguity/not-found is deterministic;
- [ ] direct and indirect navigation restrictions fail closed with provider guardrails as defense in depth;
- [ ] page content cannot expand platform authority;
- [ ] provider IDs/raw browser commands remain internal;
- [ ] sensitive interaction values are not logged;
- [ ] retry/outcome metadata is truthful for timed-out/side-effectful actions;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when agents can exercise generated applications safely through the intended narrow surface; do not add screenshots or general browser automation.

# Non-goals

```text
- No arbitrary internet browsing.
- No raw Playwright/CDP API.
- No arbitrary JavaScript evaluation.
- No screenshot implementation.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- selector/action authority surface:
- indirect navigation containment:
- timeout/retry classification:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
