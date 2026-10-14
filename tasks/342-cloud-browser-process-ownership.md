# Task 342 — World-Owned Cloud Browser Process With Isolated Contexts

**Status:** Queued
**Priority:** P0
**Parent:** [338](338-cloud-e2e-performance-plan.md)
**Depends on:** [339](339-cloud-e2e-baseline-and-proof-inventory.md), [340](340-cloud-preview-readiness-without-networkidle.md), [341](341-cloud-oauth-fixture-ownership.md)
**Successor:** [343](343-cloud-diagnostic-cancellation-and-settlement.md).

## Task-size gate / goal

One lifecycle outcome: compatible OAuth and preview work in the same CloudAcceptanceWorld borrow one lazily owned local Chromium process while retaining separate fresh contexts and all real auth steps. At most three milestones across the existing browser/OAuth/world boundary. No global pool, persistent browser/profile, process reuse across independent worlds or change to Chromium running inside Project compute.

## Current path and scope

Read parent 338, current helper tests and installed Playwright pin. Expected owners:

```text
tests/cloud/browser.ts     # PreviewBrowser private browser/context; getContext/open/closeContext/close
tests/cloud/oauth.ts       # CloudOAuthFlow.completeAuthorization; construction/injection seam
tests/cloud/fixtures.ts    # CloudAcceptanceWorld.browser and dependency-safe disposal
```

Inspect `tests/cloud/mcp.ts` because `authorize()` calls `flow.completeAuthorization()`; adapt only the smallest test-helper capability passing if required. Inspect Task 339's full call sites, including standalone PreviewBrowser/local consumers and custom world construction, before changing constructor defaults. Include `release-acceptance.ts`, manual teardown in production-release/development-process-lifecycle, and mid-scenario `world.browser.close()` in development-process-lifecycle/development-db-recovery. A change to world.dispose alone does not close browsers in those paths. Add focused lifetime tests under the existing root helper test selector; optional new owner implementation should remain specific to this fixture, not a package or generic pool.

At `6a4284c`, OAuth launches/closes its own test-runner Chromium; preview launches another later. The separate `DashboardPreview` owns an APIRequestContext and login/logout lifetime, not a Chromium process. Native verification launches Chromium inside Project compute through finite exec and must never borrow this local process. Preview already keeps its process while replacing contexts. The proposed improvement does not assume every suite starts two browsers: a cold-ensure world without preview may have no process-start saving. Measure actual counts.

## Engineering-quality gate

**A/B — Authority:** an explicitly world-owned process capability is borrowed by two helpers. Keep Playwright launch/context APIs and existing world cleanup. Prefer a tiny typed acquisition/close owner over adding shared mutable state to `globalThis`, suite-level singletons or an auth-context cache.

**C — Race/lifetime:** a lazy in-flight launch promise may coalesce simultaneous acquires within one world. Register ownership before an awaited launch can complete. Dispose racing with launch must either await then close the returned process or reject acquisition; it must never orphan a late-created process. A failed launch is a visible fixture failure, not an automatic fallback/relaunch loop. Contexts have independent owners and close in finally; a borrower never closes a process owned by the world. Concurrent/repeated dispose joins the same settlement promise where necessary rather than returning success while the first close is pending.

**D — Trust:** Auth, dashboard and generated-preview origins never share context/storageState/cookies/localStorage/routes through this optimization. Preserve any intentional session injection already required by a dashboard journey only in its own explicit context. Never inject the platform session into preview, log storage state, or merge first/second user identities. Sharing an executable process is not sharing authentication state or a security principal.

**E — External facts:** verify installed Playwright `browser.newContext`, `context.close` and `browser.close` behavior using https://playwright.dev/docs/api/class-browser#browser-new-context and https://playwright.dev/docs/api/class-browsercontext#browser-context-close plus pinned source/types. Browser contexts isolate storage, but correctness of the fixture's ownership and cleanup is still our responsibility. Do not pretend Vitest supplies Playwright Test's worker fixtures automatically; this cloud runner is Vitest.

**F — Constants:** no retry, timeout, context count policy, headless flag, executable pin or cloud concurrency change. Tests must still run under `maxWorkers:1`/serial files. Do not add a persistent user-data directory or global browser-port setting.

**G — Rule → proof:** one compatible world process → counted actual launches; isolated contexts → real Chromium same-origin storage/cookie separation; full auth → unchanged consent/PKCE/callback assertions; lifecycle → delayed launch/disposal/failure tests; preview → unchanged readiness and HMR assertions. No production UI/schema/provider changes.

## Locked ownership and behavior

- Each independent CloudAcceptanceWorld owns its own process. Do not keep one process/account/Project across all tests or the three fresh cold worlds.
- OAuth obtains a fresh context, observes real sign-in and consent, closes that context on success/failure, and leaves a borrowed process open for its world. Current callback interception and secret-safe failure phases remain.
- Preview `open` retains its existing fresh-context behavior; `closeContext` cannot close Auth/dashboard contexts or the world process. On world teardown, all remaining contexts and the process are closed before dependent provider/SQL cleanup.
- Standalone OAuth/PreviewBrowser consumers remain self-contained owners unless explicitly injected a borrowed process. They must not leak or accidentally acquire a second process after injection. Preserve existing return types/real auth semantics at public helper call sites where possible.
- All OAuth checks remain: unauthenticated MCP challenge, signup, DCR, SDK PKCE S256, native Enter-key login, expected consent client/scopes, secure HttpOnly consent cookie, exact callback state/issuer/code, consumed consent binding and final authenticated client. Do not use cached tokens to prove these.
- Browser Run and MCP `browser.*` are retired. Keep modern/legacy discovery absence and the current native exec/read_image interaction/HMR/failure/recovery evidence. Native browser/profile/image cleanup remains inside its existing Project-owned path; never substitute a local test-runner browser for that product proof.
- Classify each PreviewBrowser.close call as mid-journey context/process retirement or final owner disposal. Reuse must not leave an orphaned world process in manual cleanup, unexpectedly kill another borrowed context, or remove a deliberately fresh-process assertion. Keep incompatible consumers independently owned with an explicit reason rather than forcing every caller into sharing. Adapt only necessary lifetime calls; preserve release reconciliation and receipt-retention order.

## Implementation decisions / exclusions

Exact typed acquisition interface and file split are open. Keep borrowed-versus-owned lifetime explicit in code, not a boolean inferred from whether a browser happens to exist. Restrict caller migration to passing the correct world capability; do not rewrite independent dashboard login helpers or persistent-session tests to force reuse. A consumer needing genuinely separate process behavior keeps it and is listed in completion evidence.

No application code, global Vitest fixtures, auth storage import/export, parallel suite admission, product quotas, native compute pooling, OAuth protocol redesign or changed repetition counts.

## Milestone 1 — Own launch and teardown explicitly

Add the smallest world-local process owner or adapt existing PreviewBrowser ownership coherently. Prove simultaneous acquisition launches once, disposal during a delayed launch closes a late process, failed creation does not leave an unowned child, and repeated close is safely joined. Test the narrow Playwright launch boundary with controlled deferred results, not sleeps. Do not allocate a real browser for every ordinary unit-test branch.

**Gate:** lifecycle failure tests pass before migrating borrowed consumers.

## Milestone 2 — Migrate OAuth/preview without state sharing

Pass the process capability through the existing flow construction/authorization path. OAuth still creates/closes its own context; PreviewBrowser still creates/closes only its contexts. Preserve standalone ownership fallback only for actual standalone callers. Review every call from Task 339 for correct close responsibilities, especially early failure before `world.client` is assigned. Fix only this process/context boundary; an unrelated MCP transport leak receives a narrow follow-up.

**Gate:** policy/lifetime tests prove borrowers cannot close the world process and one world's disposal cannot affect another. All prior OAuth and preview assertions still exist.

## Milestone 3 — Real context isolation and hosted counts

Use real local Chromium in the existing explicit browser fixture tier to create contexts against the same disposable local origin. Set cookies/storage in one and prove the other starts empty; prove routes/pages and context teardown stay isolated; close one context and verify another remains usable. Do not add a Chromium installation requirement to ordinary `check`.

Run a real hosted golden journey and one relevant Auth/dashboard boundary journey selected from the actual consumer map. Record process launches/context creation and cleanup before/after. Golden may go from two local Chromium processes to one if both are actually world-compatible; no unmeasured numeric guarantee. Repeat selected local tests/fault cases and preserve every cold/recovery step. Task 345 runs the complete cloud suite.

## Failure/recovery cases

Launch rejects → visible fixture failure, no empty browser/fallback success. World disposed before launch settles → close eventual process and reject new work. Context creation or OAuth consent fails → close context, keep primary failure and exact world ownership. Browser crash → fail current world; no cached replacement session. `close()` rejects → report cleanup failure and continue safe remaining world cleanup without losing primary error. Repeated/disposal races → one close settlement, no late acquisition.

## Verification ladder

```bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/cloud/browser.test.ts tests/cloud/oauth-ownership.test.ts tests/cloud/fixtures.test.ts
corepack pnpm check:architecture
corepack pnpm check
# Run the explicit real local context-isolation command documented by this task.
# Existing real-cloud commands after approved target/preflight:
corepack pnpm test:cloud tests/cloud/golden.cloud.test.ts
corepack pnpm test:cloud tests/cloud/auth-boundary.cloud.test.ts
```

Use actual introduced test names and supported commands. Local fake launch assertions are harness-only; local Chromium is context evidence; hosted signup/consent/preview is separate. Required hosted checks may be pending on prerequisites, never labelled passed. Keep serial cloud and fresh deterministic execution.

## Documentation / acceptance

Document the local world process, each browser/API context, independent in-container native verification and standalone callers. Include every custom finalizer and mid-journey close decision. Record migrated/retained consumers, real launch counts, failure-settlement and hosted evidence.

- [ ] one process per compatible world with explicit borrowed/owned lifetime and delayed-launch cleanup;
- [ ] fresh Auth/preview/dashboard contexts remain isolated in real Chromium, with no credential transfer introduced;
- [ ] all real OAuth/PKCE/consent and preview/HMR actions/assertions remain;
- [ ] standalone and separate-world behavior remains valid; failures/cancellation/repeated disposal cannot leak processes;
- [ ] local tests and fresh deterministic gate pass without adding a browser dependency to ordinary validation;
- [ ] selected hosted proof and measured launch/time changes are accurately recorded.

## Stop condition / non-goals

Stop at local browser-process lifecycle reuse. No global pool/shared identity, state cache, new test framework, remote browser substitution, revised timeouts or deployment.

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
