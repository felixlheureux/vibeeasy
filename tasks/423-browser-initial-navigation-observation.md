# Task 423 — Observe the First Project Browser Navigation

**Status:** Queued — 2026-10-12. **Priority:** P1. **Depends on:** [422](422-browser-reuse-page-validation.md), after source-integrity acceptance 416. **Next:** [424](424-browser-navigation-event-history.md). **Hosted acceptance:** [426](426-browser-reliability-hosted-acceptance.md).

## Task-size gate

One outcome: the existing bounded observer captures diagnostics emitted during initial preview navigation. Three coupled lifecycle owners: BrowserService/runtime navigation, ProjectCoordinator browser attachment, BrowserObserver. One milestone, one recovery model and one reviewable diff. Event attribution/schema evolution belongs to 424; failure-stage projection belongs to 425.

## Engineering-quality gate

**A/B — authoritative path and pattern:** authorized `BrowserService.open` → Project browser lease/record → `CloudflareBrowserRuntime.openPreview` → `ProjectCoordinator.startBrowserObserver`/`BrowserObserver.attach` → `browser.inspect`. Reuse the single existing Project observer/event ring and generation-checked coordinator methods, not a second logger or browser connection manager.

**C — lifecycle/race:** Today `openPreview` completes `goto(... domcontentloaded)` before the session record and observer are attached. `attach` itself requires a page already at the preview origin. Moving one call earlier is insufficient. Establish guarded target ownership, install listeners before the first bootstrap navigation, and keep that same stream available after open. Record presence must not imply completed readiness. Concurrent/stale attach, failed navigation, lost open response and observer replacement must preserve exact generation/cleanup ownership. DO recreation still exposes a history gap; it cannot reconstruct missed events.

**D — trust:** Guard the exact authorized Project origin before any untrusted navigation. An initial blank page is permissible only as a server-owned transitional target. Never allow arbitrary blank/cross-origin pages to satisfy ordinary reuse/inspect. Preserve provider allowed-host guardrails, same-origin request routing, popup rejection, private bootstrap credentials and generic bounded event detail. No raw console, stack, URL, request body or token in telemetry.

**E — external facts:** Event subscription ordering is the gap established by current code, not historical RCA. Verify concurrent connection and target ownership behavior against the exact Cloudflare fork. Do not assume the latest upstream Playwright lifecycle applies unchanged.

**F — constants:** Existing `RuntimeConfig.browser`, `QuotaPolicy.observation` and `BROWSER_INSPECT_LIMITS` remain the owners. No longer observer lifetime, bigger ring, new polling interval or timeout increase. An unknown timing cause is not a reason to raise a bound; use the existing timeout investigation policy.

**G — owner → proof:** `BrowserObserver`/coordinator generation → initial events reach subsequent actual inspection once, with stale cleanup unable to detach a successor; current public schemas/renderers → unchanged bounded/sanitized output; exact-origin guards → negative initial navigation/popup tests. No dashboard, Form or Query work.

## Goal / why now

The first load must have the same diagnostic visibility as later interactions. A listener attached after navigation cannot recover already-emitted JavaScript or network events.

## Required context / starting map

Read `AGENTS.md`, [documentation contract](../docs/README.md), [architecture](../docs/architecture.md), [agent interface](../docs/agent-interface.md), [code architecture](../docs/code-architecture.md), [configuration](../docs/configuration.md), [testing](../docs/testing.md), [debugging](../docs/debugging.md), [external research](../docs/external-dependency-research.md), [template](TEMPLATE.md) and 422's final implementation.

Inspect `apps/platform/src/browser/{service,runtime,cloudflare-runtime,observer,coordinator-client,connection}.ts`, the browser-only methods of `apps/platform/src/sandbox/coordinator.ts`, and their current tests. Preserve newer working code and completed Task384's connection/clock repair.

## Locked scope / open local choices

**Expected to change:** existing browser open/navigation and observer attachment lifecycle, their narrow port/coordinator methods and focused tests. **May change:** the internal browser record's readiness representation only if necessary for honest partial-state recovery. **Do not change:** Project lease recovery, source/checkpoints, browser quotas, public event schema/history semantics, failure taxonomy, dashboard or SDK pins.

The exact small prepare/attach/navigate split is open. Prefer the smallest existing-owner handoff supported by the pinned SDK; do not create two independent collectors and merge streams after the fact. Never report open success before navigation/access and required observer setup succeed. Preserve 422's non-navigating healthy reuse.

## External research questions

Official starting sources checked 2026-10-12: [Cloudflare Playwright](https://developers.cloudflare.com/browser-run/playwright/), [session reuse](https://developers.cloudflare.com/browser-run/features/reuse-sessions/), [Playwright Page events](https://playwright.dev/docs/api/class-page), [request lifecycle](https://playwright.dev/docs/api/class-request).

Inspect exact lockfile/runtime/types and record source, supported mechanism, guarantees versus assumptions and consequence: can the observer attach to the selected target before navigation without losing guardrails; which connection owns listeners through detach/reconnect; how are main-document HTTP errors distinct from failed network requests? Do not require unsupported provider event replay or change dependencies.

## Implementation playbook

### Milestone 1 — one observer from before navigation through inspection

Establish the owned target and routing guards, attach the existing normalized listeners, then navigate with the current bounded mechanism. Retain the same observer for subsequent inspection and interaction. Close partial attachments/listeners on failure without closing another generation/session; unknown provider closure remains reconcilable under current quota rules.

Focused proof must emit a synthetic inline page error, an early failed request and an HTTP error response before navigation resolves, then read them through the real production observer/service seam. Verify one listener/event stream across repeated open, failed setup/navigation, detachment and generation replacement. Exercise real DOM/event timing in existing browser acceptance in 426; a fake emitter proves ordering only.

## Verification / documentation impact

Run selected `corepack pnpm --filter @vibeeasy/platform test:unit src/browser/observer.test.ts src/browser/cloudflare-runtime.test.ts src/browser/service.test.ts`, then the actual existing coordinator DO test selector if that protocol changed; record discovered counts. Follow with affected typecheck, `corepack pnpm check:architecture`, `corepack pnpm docs:check` and fresh final `corepack pnpm check`. Broader failures return to focused diagnosis; no repeated speculative hosted runs.

Update `docs/architecture.md`'s explicit current “initial navigation is outside the observed window” statement when implemented; update `docs/agent-interface.md` for observation limits and `docs/testing.md` only if a durable test convention changes. 426 owns matching hosted proof; no claim of a completed rollout here.

## Acceptance criteria

- [ ] Guards and bounded listeners are active before initial bootstrap navigation; startup page/network failures appear in subsequent inspection.
- [ ] One observer survives the handoff without duplicate listeners/events or a new unreported blind window.
- [ ] Setup/navigation failures, lost replies, disconnect/restart and stale generations retain honest readiness, gap and cleanup behavior.
- [ ] Healthy reuse stays non-navigating; exact-origin, popup, quota, privacy and all output/time bounds remain enforced.
- [ ] Focused/DO where applicable and fresh deterministic gates pass; docs, pending provider proof and residues are reported.

## Stop condition / completion report

Stop at the corrected observation lifecycle; no event-history redesign, persistent logs, tracing product or new provider framework. Report all [template completion fields](TEMPLATE.md#completion-report), including actual listener ordering/cleanup evidence, exact SDK facts, real versus substituted boundaries and deferred 426 proof. Finish the debug-residue audit and explicit removed/retained/unresolved report.
