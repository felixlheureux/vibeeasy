# Task 423 — Observe the First Project Browser Navigation

**Status:** Complete locally — 2026-10-12. **Priority:** P1. **Depends on:** [422](422-browser-reuse-page-validation.md), after source-integrity acceptance 416. **Next:** [424](424-browser-navigation-event-history.md). **Hosted acceptance:** [426](426-browser-reliability-hosted-acceptance.md).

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

- [x] Guards and bounded listeners are active before initial bootstrap navigation; startup page/network failures appear in subsequent inspection.
- [x] One observer survives the handoff without duplicate listeners/events or a new unreported blind window.
- [x] Setup/navigation failures, lost replies, disconnect/restart and stale generations retain honest readiness, gap and cleanup behavior.
- [x] Healthy reuse stays non-navigating; exact-origin, popup, quota, privacy and all output/time bounds remain enforced.
- [x] Focused/DO where applicable and fresh deterministic gates pass; docs, pending provider proof and residues are reported.

## Stop condition / completion report

Stop at the corrected observation lifecycle; no event-history redesign, persistent logs, tracing product or new provider framework. Report all [template completion fields](TEMPLATE.md#completion-report), including actual listener ordering/cleanup evidence, exact SDK facts, real versus substituted boundaries and deferred 426 proof. Finish the debug-residue audit and explicit removed/retained/unresolved report.

## Implementation / validation record — 2026-10-12

Authoritative path: BrowserService → lease-owned opening record → runtime target preparation → awaited coordinator observer attachment → guarded bootstrap navigation → page/cookie validation → ready record. Existing event ring, origin routes, quota generations and inspect schemas remain authoritative. State is ephemeral coordinator truth, with PostgreSQL unchanged. Lease/generation plus observer identity fence async replacement; unknown provider closure retains recorded ownership/capacity and detaches only the matching observer. Untrusted events remain normalized before bounded retention. Docs impact: architecture.md + agent-interface.md + code-architecture.md; operational constants/test tiers unchanged.

Research: pinned @cloudflare/playwright 1.3.6 / Playwright core 1.63.0 inspected, including lib/index.js persistent connect/CDP and launch-only destruction override. Current official Cloudflare Playwright, reuse/changelog and Playwright Page/Request docs checked: concurrent connections supported since 1.3.0; connect close detaches, explicit session closure destroys; HTTP 4xx/5xx emits response, separately from requestfailed. One selected default-context target is rechecked after awaited attachment; blank is accepted only in the private opening handoff. Listener ordering is locally proved with fake provider emitters, not actual hosted DOM timing; Task426 owns that provider proof. Dependencies unchanged.

First focused expansion: 79/80 passed; foreign-origin regression exposed wrapping navigation_blocked with a cause forbidden by its canonical catalog (error_cause_forbidden). Hypothesis: preserving that existing cause-free semantic error fixes the boundary without changing taxonomy; targeted re-run follows. First DO attempt ran zero tests: sandbox refused loopback listen and Wrangler log write, before any test/provider effect. Re-run the same selected coordinator file with local-runtime permissions, no product timeout/config changes.

Final acceptance question: does the clean candidate preserve all repository invariants after the new pre-navigation handoff? Focused event/order, repair and origin regressions precede one fresh full gate (`corepack pnpm check --force`); narrow tests cannot prove other owners/types/builds/static integration. Target: local repository/native test fixtures only, no deployment or customer Project. Gate owns its normal fixture cleanup; inspect tracked/untracked changes and remove only task-owned scratch data afterward. No hosted run:426 owns integrated matching-revision acceptance.

Focused correction passed 80/80. First permitted DO run had 38 assertions pass but failed on two unhandled rejections: Chai array `toContain` formatted BrowserObserver by calling its async `inspect` method. Replaced only that test assertion with explicit boolean object identity comparison; product behavior unchanged. Re-run selected DO file before the fresh gate.

## Completion report

Implemented: one bounded observer begins before initial/repair bootstrap navigation and survives the runtime connection detach through inspection. The opening/ready record keeps partial or uncertain state honest; normal reuse remains non-navigating.

Engineering evidence:
- authoritative path reused: BrowserService, CloudflareBrowserRuntime, existing coordinator RPC/lease and BrowserObserver/event ring; REST/MCP contracts unchanged.
- invariants/atomicity/concurrency model: lease-owned generation publication; target recheck after attachment; coordinator checks both generation and observer identity before retaining/clearing asynchronous attachments. Inspection/actions reject opening records. Confirmed closure clears only its generation; uncertain closure retains ownership/quota.
- config/constant ownership: existing RuntimeConfig.browser, QuotaPolicy.observation and BROWSER_INSPECT_LIMITS unchanged; no new clock, retention or retry setting.
- applicable contract/frontend/developer rules and proof: canonical error taxonomy and bounded sanitized events preserved; affected typecheck, architecture and docs checks pass. No frontend work.
- shortcuts explicitly avoided: no second collector, event replay, provider logger, browser pool, dependency change, timeout increase or source-integrity change.

Research: exact pinned Cloudflare fork source/types plus official [Playwright integration](https://developers.cloudflare.com/browser-run/playwright/), [reuse](https://developers.cloudflare.com/browser-run/features/reuse-sessions/), [changelog](https://developers.cloudflare.com/browser-run/changelog/), [Page events](https://playwright.dev/docs/api/class-page), [request lifecycle](https://playwright.dev/docs/api/class-request) and [Durable Object state/concurrency](https://developers.cloudflare.com/durable-objects/api/state/) checked. Persistent concurrent connections support the runtime-to-observer handoff without a new session; generation/object identity rechecks address interleaved external awaits. Actual provider timing remains unverified here.

Tests: selected observer/runtime/service 80/80; actual coordinator DO selector 38/38 with zero unhandled errors; affected Platform typecheck, architecture, docs and diff checks passed; fresh `corepack pnpm check --force` 32/32, zero cached, 3m50.482s. The initial cause-wrapping regression and assertion-induced unhandled rejections are corrected as recorded above, not counted as passes. Initial sandbox-denied DO execution ran zero tests; the permitted exact selector passed.

Failure/recovery evidence: fake provider emitter through actual runtime/observer/service proves inline page error, early failed script request and HTTP503 retained once before goto completes; repeat open/next cursor has no duplicate event/navigation. Blank/foreign target, off-origin request, popup and partial-listener failure tests prove guarded attachment/cleanup locally. Lost navigation reply plus uncertain closure preserves opening generation/quota and subsequent validated open does not replay navigation. Workerd DO test with only the provider observer attachment substituted proves opening inspection refusal and a late failed old attachment cannot close/clear the successor. Existing cursor/overflow/attachment-expiry and repair tests remain green.

Provider/cloud/AX evidence: no deployment/cloud/customer-Project mutation. Real provider DOM/event ordering, matching revision rollout and integrated Browser Run proof remain426. Shared schemas/model text unchanged; repository modern/legacy MCP/AX suites passed within the full gate, no new model-host claim.

Docs impact: updated architecture.md, agent-interface.md and code-architecture.md for the implemented observed window, readiness and ownership handoff. Rechecked configuration/testing; their bounds and test tier conventions are unchanged.

Deviations from task: none; internal readiness representation added as expressly allowed.

Follow-ups intentionally not done:424 event/document attribution,425 safe failure phases,426 hosted proof; no broader browser/source/UI work.

Debug residues: removed task-owned context scratch and full-gate log after recording safe evidence; no temporary product probes, bypasses, traces, credentials or debug routes added. Standard ignored build/type/Turbo outputs and normal local test-runner logs remain as routine tooling artifacts. Owned local fixtures completed normal teardown; no owned cloud resources. Tracked/untracked diff audit contains only this task's code/tests/docs/queue changes. Unresolved task-owned residues: none. Clean-candidate focused regression and docs validation rerun after cleanup.
