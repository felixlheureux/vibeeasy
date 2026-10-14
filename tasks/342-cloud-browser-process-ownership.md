# Task 342 — Own Surviving Cloud Browser Processes Without Shared Session State

**Status:** Queued; applicability determined by 339's post-removal inventory. **Priority:** P0 within 338.
**Parent:** [338](338-cloud-e2e-performance-plan.md). **Depends on:** 339 and 341. **Successor:** 343.
**Scope update:** 505/512 remove PreviewBrowser and DashboardPreview; 340 is canceled. Never recreate those consumers to justify this optimization.

## Task-size gate and goal

One lifetime outcome, at most three milestones: avoid duplicate local test-runner Chromium launches only when real surviving same-world consumers can safely share a process. If no beneficial compatible multi-consumer world remains, record source/measurement evidence, leave the simpler implementation unchanged and stop. No generic pool or speculative capability.

## Required context and current starting map

Read TEMPLATE.md, AGENTS.md, docs/{testing,debugging,configuration,local-development}.md, 338/339's actual inventory and 512's removal ledger. Inspect tests/cloud/fixtures.ts, oauth.ts, oauth-ownership.test.ts and actual retained dashboard/Live runner-browser helpers and manual finalizers. Never depend on removed browser.ts solely because an older task named it.

Known-good pattern: existing world-owned PostgreSQL/provider cleanup and explicitly owned fresh Playwright contexts. Container Playwright launched through workspace.exec remains a different process/resource owner.

## Engineering-quality gate

- Authority → actual world/acquire/dispose owner and surviving callers → measured launches and controlled lifetime tests.
- State/race → one shared in-flight launch per world, disposal during launch and repeated joined close → no orphan late process or post-disposal acquisition.
- Trust → distinct fresh Auth/dashboard/Live contexts → real cookie/storage isolation; process sharing must not share authentication state.
- Config → existing launch options/timeouts and explicit browser fixture tier → no product quotas, env flags or ordinary-check browser-install dependency.
- Protocol → all real OAuth/signup/DCR/PKCE/Enter/consent/state/issuer/token assertions remain; no cached-token shortcut.

## Locked decisions and scope

Only measured compatible surviving test-runner consumers may borrow a world process. Independent worlds, fresh identities, incompatible browser options and deliberate fresh-process cases retain separate ownership. Native Project Chromium never borrows it. Standalone ownership is retained only for actual standalone callers, not a backward-compatibility abstraction.

Each consumer owns/closes its context; the world owns process disposal. Preserve current manual release reconciliation, provider receipts and SQL cleanup order. No automatic replacement browser/session after crash. Keep original errors plus cleanup failures.

Expected changes are the existing world lifetime helper and few real consumers, with directly coupled tests/docs. No application code, remote browser, public API, generic fixture framework, global worker pool or performance-driven removal of cases.

## External research

Verify installed Playwright Browser/BrowserContext closure and isolation semantics using official https://playwright.dev/docs/api/class-browser and https://playwright.dev/docs/api/class-browsercontext plus exact package source/types. Record pins, documented guarantees, observed behavior and consequence. No dependency upgrades.

## Implementation playbook

### Milestone 1 — Establish applicability and owned launch

Use 339's counts to identify an actual same-world duplicate launch. If absent, complete with evidence and no added sharing code. Otherwise implement the smallest explicit owner at the existing fixture boundary. Prove delayed launch/disposal, launch failure and repeated disposal with controlled promises before caller changes.

### Milestone 2 — Migrate only compatible surviving consumers

Pass the owned process through the existing OAuth/dashboard/Live caller composition. Keep fresh contexts and real protocol steps. Audit every close/finalizer for who owns what; incompatible callers stay independent with reason. Prove a borrower cannot close another context or the world process.

### Milestone 3 — Verify actual contexts and hosted counts

In the explicit local-browser tier, prove same-origin cookies/storage/routes stay isolated and closing one context leaves another usable. Run the smallest real hosted journey exercising the chosen consumers and record actual launches/contexts/timing/cleanup. No guaranteed percentage or assumed two-to-one reduction. 345 owns full hosted acceptance.

## Failure / recovery cases

Launch failure → visible failed fixture, no fallback success. Disposed during launch → late process closed before disposal settles. Context/auth failure → original error and owned cleanup. Browser crash → fail world, no cached session replacement. Cleanup rejection → preserve primary plus cleanup failure and safe independent teardown. None of these cases authorizes provider/SQL deletion before its remaining owner settles.

## Tests and verification ladder

~~~bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/cloud/oauth-ownership.test.ts tests/cloud/fixtures.test.ts
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
~~~
Add the actual narrow owner test to its existing runner when needed, with nonzero discovery. Run explicit real local context-isolation proof and exact current hosted selectors chosen from 339; no nonexistent preview test command. Keep focused debugging separate from final fresh gate. If unchanged after the applicability audit, report exactly which current evidence supports that decision without claiming a performance improvement.

## Documentation impact and acceptance

Update cloud fixture lifetime guidance only for the implemented mechanism and preserve 512's deleted-feature scope.

- [ ] Applicability is evidenced; no sharing abstraction is added without a real surviving benefit.
- [ ] If changed, world process and consumer context ownership handle delayed/failing/repeated disposal correctly.
- [ ] Real fresh-context isolation and unchanged OAuth actions are proven.
- [ ] Separate worlds and native Project browsers remain independent with exact cleanup.
- [ ] Focused/fresh and selected hosted outcomes/counts are honest, including unavailable proof or unchanged disposition.

## Stop / completion report

Stop after measured ownership improvement or justified unchanged outcome. No preview resurrection, global pool, shared session, new timeout, deployment or generic framework. Use all TEMPLATE.md completion fields plus exact current consumers/counts and debug-residue status.
