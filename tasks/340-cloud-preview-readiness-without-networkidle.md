# Task 340 — Cloud Preview Readiness Without Network-Idle Gating

**Status:** Queued
**Priority:** P0
**Parent:** [338](338-cloud-e2e-performance-plan.md)
**Depends on:** [339 — Cloud baseline](339-cloud-e2e-baseline-and-proof-inventory.md)
**Successor:** [341](341-cloud-oauth-fixture-ownership.md); Task 342 must preserve this readiness behavior.

## Task-size gate / goal

One outcome: `PreviewBrowser.open()` waits for the rendered application evidence it actually needs rather than general network inactivity. Two implementation milestones, one existing browser helper plus narrow tests. Do not combine this with browser-process sharing, product readiness redesign, unrelated page waits or deadline tuning.

## Required context and current starting map

Read parent 338, current test/timeout guidance and the exact installed Playwright package/Chromium pin.

Expected to change:

```text
tests/cloud/browser.ts       # PreviewBrowser.open; preserve assertHmr and context lifecycle
```

May add narrow deterministic policy tests in `tests/cloud/browser.test.ts` and, only if necessary to prove real event ordering, an explicit local Chromium fixture such as `tests/local/cloud-preview-readiness.ts`. Reuse existing local-browser fixture conventions first. A real Chromium helper check must stay out of the ordinary root selector that requires no installed browser; classify its runner/tsconfig explicitly.

At `6a4284c`, direct `open()` consumers are `golden.cloud.test.ts`, `preview-hmr.cloud.test.ts`, `development-db-recovery.cloud.test.ts` and `development-process-lifecycle.cloud.test.ts`. Recheck them after 434. `control-panel-preview` and `container-verification` use their own dashboard/iframe paths: this helper change does not certify those flows. The two separate network-idle reloads in preview-hmr remain outside this narrow change unless separately justified at their owner; do not turn this into a repository-wide wait replacement. No scenario body/loop or application source mutation is expected.

## Engineering-quality gate

**A/B:** actual Playwright `page.goto` → real rendered marker → existing scenario assertions is the owner. Keep HTTP navigation validation, error listeners and no-reload HMR proof. Reuse locator/web assertions and existing bounded diagnostics, not a new universal readiness flag or fake page response.

**C:** a page with active background requests may be ready; a page returning HTTP 200 but unable to execute its required JavaScript is not ready. Listener/context ownership must remain correct on navigation, assertion failure and close. Do not add blind reload/retry or share pages between independent worlds.

**D:** preview URLs/cookies are capabilities. Do not expand diagnostic output with raw URLs, response bodies, headers or page text; keep safe failure counts/resource types/statuses and existing secret handling. No Auth cookie/header forwarding to the generated app. Preserve the actionable cause/phase and targeted redaction contract accepted through 448 in any changed error path; neither a new blanket wrapper nor an unredacted credential-bearing Playwright cause is acceptable.

**E:** official Playwright `page.goto` documents `networkidle` as discouraged for test readiness; this supports replacing the condition, not a guarantee that `domcontentloaded` means the app works. Verify the pinned API's navigation and assertion semantics against https://playwright.dev/docs/api/class-page#page-goto and installed source. Record the chosen milestone and why the separate marker assertion proves readiness.

**F:** existing navigation 120-second, marker/HMR 60-second and caller test bounds stay unchanged. Do not convert their sum into a larger new budget or increase a clock to mask failure. New test barriers/fixtures are local details, not runtime configuration.

**G:** readiness → actual browser/rendered marker; no reload → unchanged URL and browser-global sentinel; failure diagnostics → retained event observers; frame/context isolation → existing owner. No Form, DTO, deployment or public runtime behavior changes.

## Locked assertion map

Retain:

```text
navigation produces an actual response with status 200
expected #e2e-marker is produced by the running application
missing/wrong marker cannot pass even with a 200 document
failed-response/request/pageerror evidence is available on failed loads
all listeners installed by open are detached through finally
assertHmr writes through actual MCP workspace.write
expected changed marker is observed
page URL is unchanged
browser-global HMR sentinel is unchanged (not a full reload)
closeContext/open still creates the currently required clean preview context
```

Keep failure-response collection bounded at the existing count and do not turn every optional resource 404 into a new product failure. Conversely, do not remove diagnostic listeners merely because the new navigation condition returns earlier. Existing post-load scenario/network assertions continue to execute.

## Scope and open choices

Choose `domcontentloaded` or another supported navigation milestone after examining the helper's consumers. Keep the explicit marker assertion regardless. Exact local fixture/test names are open. No Chromium-process ownership change (342), production readiness changes, global timeout increase, fixture credential changes, new network idle shim or scenario consolidation.

## Milestone 1 — Replace only the incidental navigation condition

Capture Task 339's before timing/assertion map. Change `goto`'s completion condition and retain HTTP status, explicit marker polling, safe diagnostics and listener cleanup. Check all consumers still receive the same ready `Page` result and error propagation. Add the smallest helper tests through a narrow test-owned browser/page seam, rather than testing only that the literal string changed.

**Validate:** a mocked policy check alone is not browser readiness evidence; it may verify argument/listener ownership but must be complemented below.

## Milestone 2 — Real event-order and hosted confirmation

Use actual local Chromium against a disposable local HTTP fixture, or an existing equivalent fixture. The successful page must execute script to render the marker while an unrelated HTTP request is deliberately held by a controllable barrier. `open()` must finish from rendered evidence while that request is still open; use no arbitrary sleep. Close/release the held request in finally.

Also prove a 200 document whose required script returns 503 does not pass; a wrong/missing marker fails; a non-200 navigation fails; an intentional full reload cannot masquerade as no-reload HMR. Use the existing owned HMR-capable fixture or hosted golden journey for genuine Vite HMR rather than inventing a fake reload proof. Do not wait the entire production-size timeout repeatedly for negative unit fixtures; use the existing supported narrow fixture clock/input seam, preserving actual configured bounds.

Then run focused real cloud golden/HMR consumers with the unchanged actions/repetitions and actual deployment. Include existing direct recovery/lifecycle consumers in the assertion map and final 345 run; do not repeat every expensive suite per patch. Preserve the separate `container-verification` human-click/no-wake proof. `DashboardPreview.url()` only obtains a navigation capability; do not make `open()` or that helper prepare a workspace or start the dev server. Record before/after readiness phase time, not a claimed overall suite speedup from removing a wait. Local fixture pass and hosted pass are separate rows.

## Failure/recovery and tests

Held irrelevant request with rendered marker → success based on actual app; required JS failure → marker failure plus bounded diagnostic evidence; failed navigation/assertion → listeners/context remain owned and are eventually closed; HMR reload → sentinel assertion fails. No force-completing a marker, route fulfillment against hosted product requests, automatic reload or prewarmed page.

```bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/cloud/browser.test.ts tests/cloud/fixtures.test.ts
corepack pnpm check:architecture
corepack pnpm check
# Actual browser-local fixture command, when introduced, must be documented explicitly.
# Explicit real-cloud confirmations, with existing test config/preflight:
corepack pnpm test:cloud tests/cloud/golden.cloud.test.ts
corepack pnpm test:cloud tests/cloud/preview-hmr.cloud.test.ts
```

Run the new file only once it exists; do not report an empty match as a pass. After Task 332 exists use its verified forced-fresh deterministic command. No cloud filtering of inner recovery loops. Task 345 owns full cloud acceptance; unavailable focused hosted proof is explicitly pending.

## Documentation impact / acceptance criteria

Update current helper/readiness guidance only for implemented behavior and record phase samples here. Leave completed product acceptance unchanged.

- [ ] general network inactivity is no longer a readiness prerequisite;
- [ ] actual 200 response plus executed-app marker is still required, including real-browser negative script-load proof;
- [ ] bounded failure diagnostics, listeners and cleanup remain correct;
- [ ] genuine HMR retains URL/global-sentinel no-reload assertions;
- [ ] all consumer scenarios/repetitions are unchanged and selected/local/fresh deterministic checks pass;
- [ ] focused hosted result and measured readiness cost are reported separately from local evidence.

## Stop condition / non-goals

Stop at readiness wait removal with coverage retained. No browser pool, larger clocks/retries, product rendering changes, simulated hosted responses or cached cloud result.

## Completion report

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
