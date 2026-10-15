# Task 342 — Own Surviving Cloud Browser Processes Without Shared Session State

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [341](341-cloud-oauth-fixture-ownership.md), [339](339-cloud-e2e-baseline-and-proof-inventory.md)
**Open questions:** none

## Goal

One lifetime outcome, at most three milestones: avoid duplicate local test-runner Chromium launches only when real surviving same-world consumers can safely share a process. If no beneficial compatible multi-consumer world remains, record source/measurement evidence, leave the simpler implementation unchanged and stop. No generic pool or speculative capability.

## Scope

Follow the exact queue position and named prerequisites. This formatting update does not execute or advance the task.

Own only the stated outcome and the named implementation/verification boundaries. Adjacent exports, tests and docs may change only to deliver it. Preserve unrelated work, exact fixture ownership and the exclusions in the decisions below.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued; applicability determined by 339's post-removal inventory. **Priority context:** P0 within 338.
**Parent:** [338](338-cloud-e2e-performance-plan.md). **Dependency context:** 339 and 341. **Successor:** 343.
**Scope update:** 505/512 remove PreviewBrowser and DashboardPreview; 340 is canceled. Never recreate those consumers to justify this optimization.

### Required context and current starting map

Read TEMPLATE.md, AGENTS.md, docs/{testing,debugging,configuration,local-development}.md, 338/339's actual inventory and 512's removal ledger. Inspect tests/cloud/fixtures.ts, oauth.ts, oauth-ownership.test.ts and actual retained dashboard/Live runner-browser helpers and manual finalizers. Never depend on removed browser.ts solely because an older task named it.

Known-good pattern: existing world-owned PostgreSQL/provider cleanup and explicitly owned fresh Playwright contexts. Container Playwright launched through workspace.exec remains a different process/resource owner.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Engineering-quality gate

- Authority → actual world/acquire/dispose owner and surviving callers → measured launches and controlled lifetime tests.
- State/race → one shared in-flight launch per world, disposal during launch and repeated joined close → no orphan late process or post-disposal acquisition.
- Trust → distinct fresh Auth/dashboard/Live contexts → real cookie/storage isolation; process sharing must not share authentication state.
- Config → existing launch options/timeouts and explicit browser fixture tier → no product quotas, env flags or ordinary-check browser-install dependency.
- Protocol → all real OAuth/signup/DCR/PKCE/Enter/consent/state/issuer/token assertions remain; no cached-token shortcut.

### Locked decisions and scope

Only measured compatible surviving test-runner consumers may borrow a world process. Independent worlds, fresh identities, incompatible browser options and deliberate fresh-process cases retain separate ownership. Native Project Chromium never borrows it. Standalone ownership is retained only for actual standalone callers, not a backward-compatibility abstraction.

Each consumer owns/closes its context; the world owns process disposal. Preserve current manual release reconciliation, provider receipts and SQL cleanup order. No automatic replacement browser/session after crash. Keep original errors plus cleanup failures.

Expected changes are the existing world lifetime helper and few real consumers, with directly coupled tests/docs. No application code, remote browser, public API, generic fixture framework, global worker pool or performance-driven removal of cases.

### External research

Verify installed Playwright Browser/BrowserContext closure and isolation semantics using official https://playwright.dev/docs/api/class-browser and https://playwright.dev/docs/api/class-browsercontext plus exact package source/types. Record pins, documented guarantees, observed behavior and consequence. No dependency upgrades.

## Behavior and acceptance

- [ ] AC1: Applicability is evidenced; no sharing abstraction is added without a real surviving benefit.
- [ ] AC2: If changed, world process and consumer context ownership handle delayed/failing/repeated disposal correctly.
- [ ] AC3: Real fresh-context isolation and unchanged OAuth actions are proven.
- [ ] AC4: Separate worlds and native Project browsers remain independent with exact cleanup.
- [ ] AC5: Focused/fresh and selected hosted outcomes/counts are honest, including unavailable proof or unchanged disposition.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery cases

Launch failure → visible failed fixture, no fallback success. Disposed during launch → late process closed before disposal settles. Context/auth failure → original error and owned cleanup. Browser crash → fail world, no cached session replacement. Cleanup rejection → preserve primary plus cleanup failure and safe independent teardown. None of these cases authorizes provider/SQL deletion before its remaining owner settles.

## Implementation plan

### Milestone 1 — Establish applicability and owned launch

Use 339's counts to identify an actual same-world duplicate launch. If absent, complete with evidence and no added sharing code. Otherwise implement the smallest explicit owner at the existing fixture boundary. Prove delayed launch/disposal, launch failure and repeated disposal with controlled promises before caller changes.

### Milestone 2 — Migrate only compatible surviving consumers

Pass the owned process through the existing OAuth/dashboard/Live caller composition. Keep fresh contexts and real protocol steps. Audit every close/finalizer for who owns what; incompatible callers stay independent with reason. Prove a borrower cannot close another context or the world process.

### Milestone 3 — Verify actual contexts and hosted counts

In the explicit local-browser tier, prove same-origin cookies/storage/routes stay isolated and closing one context leaves another usable. Run the smallest real hosted journey exercising the chosen consumers and record actual launches/contexts/timing/cleanup. No guaranteed percentage or assumed two-to-one reduction. 345 owns full hosted acceptance.

## Removal and documentation

### Documentation impact and acceptance

Update cloud fixture lifetime guidance only for the implemented mechanism and preserve 512's deleted-feature scope.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests and verification ladder

~~~bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/cloud/oauth-ownership.test.ts tests/cloud/fixtures.test.ts
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
~~~
Add the actual narrow owner test to its existing runner when needed, with nonzero discovery. Run explicit real local context-isolation proof and exact current hosted selectors chosen from 339; no nonexistent preview test command. Keep focused debugging separate from final fresh gate. If unchanged after the applicability audit, report exactly which current evidence supports that decision without claiming a performance improvement.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`342-cloud-browser-process-ownership`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Stop after measured ownership improvement or justified unchanged outcome. No preview resurrection, global pool, shared session, new timeout, deployment or generic framework. Use all TEMPLATE.md completion fields plus exact current consumers/counts and debug-residue status.
