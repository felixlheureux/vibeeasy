# VibeEasy Remaining Work

This file is the current execution index. Take **one executable task at a time**. Parent plans coordinate their children; acceptance tasks validate the completed scope and do not authorize broad implementation. Read the selected file completely and follow [AGENTS.md](../AGENTS.md), the [documentation contract](../docs/README.md), [task authoring](../docs/task-authoring.md) and [TEMPLATE.md](TEMPLATE.md).

The previous complete queue and all its completion summaries are preserved **byte-for-byte** in [the pre-simplification queue record](queue-record-before-app-auth-simplification.md), from commit `81fb8dac77e4a8c158c74d9ca15acf67b7589483`. That record is historical; its repeated old “next Task 310” and dashboard-enrollment instructions do not override the current order below. Individual completed task files and their actual evidence remain unchanged. This index does not convert historical waived/unverified checks into passes.

The [closed-beta contract](CLOSED_BETA.md) remains applicable except for the explicit App-account scope supersession recorded in [Task 346](346-app-owned-authentication-simplification-plan.md). App-owned authentication implementation, development rollout and revised Task-310 hosted proof are complete; later recipe/starter work remains queued.

## Immediate agent debugging policy — applies to all active tasks

[docs/debugging.md](../docs/debugging.md) is authoritative. Preserve the first failure, actual serving revision and owned-resource evidence. Test one falsifiable hypothesis with the smallest sufficient reproduction; complete required fresh gates once a credible final candidate is ready. Do not rerun the full cloud journey after every speculative edit. Clear debugging residue safely and record intentionally retained or unresolved evidence/resources.

## App-owned authentication cleanup — required before Task 310

Parent: [346 — Simplify beta authentication to an App-owned building block](346-app-owned-authentication-simplification-plan.md), under [278 — App Authentication](278-app-authentication-recipe.md). **Parent 346 is not an executable implementation task.**

The human approved removing VibeEasy-managed App-user creation/reset, while retaining a tested Better Auth authentication starter and all Platform isolation/runtime/persistence responsibilities. Normal signup is enabled for the **new immutable App starter version**; a first registrant is an ordinary user, not an administrator or Project owner. Existing Apps must not silently change source, registration policy, secrets or data. No new setup-code or privileged bootstrap replacement is wanted.

Within the ongoing authentication workstream, **stop starting the obsolete Task-310 dashboard account loop**. Safely settle/cancel or inspect already-admitted work and preserve exact cleanup receipts first. Do not interrupt unrelated agents' work. New test-performance tasks follow the post-Sentry queue below.

1. [x] [`346-app-owned-authentication-simplification-plan.md`](346-app-owned-authentication-simplification-plan.md) — **Parent complete 2026-10-08; not executable.** Children 347–350 and revised 310 prove the App-owned scope, publication, persistence/security and cleanup.
2. [x] [`347-app-owned-better-auth-source.md`](347-app-owned-better-auth-source.md) — **Complete: tested authoring source; published through 350.** Reuse ordinary Better Auth signup/login and per-user Notes; remove custom first-user/recovery source from the new baseline, preserving cookie/origin/hash/rate-limit security.
3. [x] [`348-retire-dashboard-app-account-management.md`](348-retire-dashboard-app-account-management.md) — **Complete: dashboard/BFF retirement; development rollout/proof in 350/310.** App-user UI/status/credential forwarding removed; retained human Account/Security, Database Settings and navigation. Fresh repository gate and focused Chromium passed; broader connected smoke has a separately recorded unchanged menu-focus failure.
4. [x] [`349-retire-platform-app-account-provisioning.md`](349-retire-platform-app-account-provisioning.md) — **Complete: Platform/runtime retirement; development rollout/proof in 350/310.** Removed App-account routes/service/signer and account-only invocation/new-runtime verifier plumbing; retained session-secret continuity and exact read-only historical candidate inspection. Fresh full gate and focused native auth passed.
5. [x] [`350-publish-app-owned-authentication-source.md`](350-publish-app-owned-authentication-source.md) — **Complete 2026-10-08.** App remains v1; old development Projects/resources cleaned, exact simplified artifact/catalog migrated and development rollout/postflight verified. Fresh full gate and native offline proof passed.
6. [x] [`310-app-authentication-acceptance.md`](310-app-authentication-acceptance.md) — **Complete 2026-10-08.** Fresh gate 27/27 tasks (zero cached, 1,776 tests) and full auth cloud file 2/2 passed: ordinary signup/login, two-user isolation, physical source/D1 recovery, independent Live registration, later-release continuity, closed signup and retired routes. Exact owned cleanup verified. **Next auth executable: 311.**

Required authentication sequence:

```text
settle existing owned Task-310 operations
→ 347 → 348 → 349 → 350
→ revised 310
→ 311 and the existing recipe/starter queue
```

The human subsequently authorized Task 350 to remove old development Projects and their resources and keep App at v1. Exact ownership and terminal-operation checks remain required; unrelated human identities and applied migration history stay intact. Do not delete/rotate `VIBEEASY_APP_AUTH_ROOT_SECRET`: normal App sessions still require it. Do not roll back the cache, cookie, D1 import, deployment-control or candidate-inspection fixes found during the previous acceptance.

Completed 303–306, 309 and 314–318 retain their evidence. The managed-enrollment direction of [313](313-dashboard-managed-app-accounts-plan.md) is superseded for the new product by 346, not retroactively marked a failed implementation. The prior complete Task-310 specification and run history are in [managed-authentication acceptance history](app-authentication-managed-acceptance-history.md).

There are two existing Task-319 filenames. Use the full path: [cold-start blocker](319-app-cold-start-acceptance-blocker.md) contains runtime/failure evidence to preserve; [optional authentication recipe plan](319-optional-authentication-recipe-plan.md) is a separate proposed feature plan. Neither is a new prerequisite to blindly rerun the old dashboard flow. Their current records are not renumbered or rewritten here.

## App v1 authentication — next beta P0 before additional starters

This heading remains for existing queue links. The old managed-first-user implementation is historical; [346–350](346-app-owned-authentication-simplification-plan.md) now precede revised [310](310-app-authentication-acceptance.md). Task 350 separately carries the explicit development-only v1 artifact replacement and old-Project/resource cleanup authorization. See the [previous full implementation summaries](queue-record-before-app-auth-simplification.md#app-v1-authentication--next-beta-p0-before-additional-starters) and the unchanged individual completed tasks.

## Basic, Website, and Game starter expansion

After revised 310 and [311](311-database-capability-recipe-standard.md), follow [286 — Starter-family expansion](286-starter-family-expansion-plan.md). `app` stays the default; lighter starter defaults remain unchanged. The queued optional-auth standard must be reconciled to App-owned auth before implementation; it must not reintroduce dashboard first-user protocols.

0. [x] [`311-database-capability-recipe-standard.md`](311-database-capability-recipe-standard.md) — **Complete 2026-10-08.** Durable twelve-section database recipe standard, short AGENTS/README guidance and conditional MCP/recovery discovery. Modern/legacy PostgreSQL no-effect proof passed; fresh full gate 27/27 tasks, zero cached, 1,777 tests. **Next executable: 289**; optional Accounts enablement remains separately blocked.
1. [x] [`287-basic-starter-source.md`](287-basic-starter-source.md) — **Complete 2026-10-08.** Standalone lightweight React/Vite/Hono source, accessible converter, stateless API and twelve-section opt-in database guide; no DB/auth baseline. Isolated frozen install/check passed; fresh root gate 29/29 tasks, zero cached. **Next executable: 289.**
2. [x] [`288-basic-template-catalog-acceptance.md`](288-basic-template-catalog-acceptance.md) — **Complete 2026-10-08.** Basic v1 public catalog; exact Working/HMR, source-only checkpoint/physical recovery and Live/no-D1 hosted proof passed. Fresh gate 29/29 tasks, zero cached, 1,794 tests; owned cleanup verified. **Next executable: 289.**
3. [x] [`289-astro-production-build-profile.md`](289-astro-production-build-profile.md) — **Complete 2026-10-08.** Strict pinned Astro/Cloudflare profile, exact source and bounded normalized artifact through the unchanged publisher. Actual mixed static/on-demand build and native recovery/isolation passed; fresh gate 29/29 tasks, zero cached. **Next executable: 290.**
4. [x] [`290-public-site-origin-build-coordinate.md`](290-public-site-origin-build-coordinate.md) — **Complete 2026-10-08.** Canonical build-only `VIBEEASY_PUBLIC_URL`, durable receipt/artifact provenance and drift fencing; real Astro metadata/env-priority, secret exclusion and Vite regressions passed. Native 9/9 with zero residue; fresh gate 29/29 tasks, zero cached. **Next executable: 291.**
5. [x] [`291-website-starter-source.md`](291-website-starter-source.md) — **Complete 2026-10-08.** Standalone Astro 6/Cloudflare Website with static SEO/sitemap/images, exact on-demand health and twelve-section database recipe. Frozen standalone check and local Chromium HMR/reflow passed; fresh gate 31/31 tasks, zero cached. Source only; catalog acceptance completed in Task 292.
6. [x] [`292-website-template-catalog-acceptance.md`](292-website-template-catalog-acceptance.md) — **Complete 2026-10-08.** Immutable Website v1 published; hosted Working/HMR, source-only physical recovery, exact Astro Live deployment, SEO/assets/accessibility and no-D1 passed. Fresh gate 31/31, zero cached; owned cleanup verified. **Next executable: 293.**
7. [x] [`293-game-starter-source.md`](293-game-starter-source.md) — **Complete 2026-10-08.** Standalone pinned Phaser 4.2.1/Vite/Hono collect/dodge Game, keyboard/multi-touch, responsive canvas, deliberate pause and serialized HMR teardown; twelve-section database recipe, no DB/auth/multiplayer baseline. Isolated frozen check and local Chromium proof passed; fresh root gate 33/33, zero cached. **Next executable: 294.**
8. [x] [`294-game-template-catalog-acceptance.md`](294-game-template-catalog-acceptance.md) — **Complete 2026-10-09 UTC.** Immutable Game v1 published; hosted real gameplay/touch/HMR, source-only physical recovery and exact Live/no-D1 release passed. Native exact-source Game build passed; fresh gate 33/33, zero cached, owned cleanup verified. **Parent 286 complete; next executable: 297.**

[295 — Multiplayer rooms](295-game-multiplayer-rooms.md) remains deferred/non-blocking. No other optional capability is approved by the App-auth cleanup.

## Proposed optional authentication capability and recipe

[319 — Optional Authentication Recipe Plan](319-optional-authentication-recipe-plan.md) remains separate from the identically numbered cold-start blocker. Its future recipe target must follow 346's ordinary App-owned auth instead of the superseded dashboard protocol.

1. [ ] [`320-project-accounts-enable-api.md`](320-project-accounts-enable-api.md) — **Blocked on its separate human policy decision.** Provider-free Project capability opt-in is not approved by retiring account administration.
2. [ ] [`321-authentication-capability-recipe-standard.md`](321-authentication-capability-recipe-standard.md) — After 311; reconcile the recipe to the implemented simplified App model before starter authoring. No phantom enable tool or default auth dependencies in lighter starters.
3. [ ] [`322-optional-starter-authentication-acceptance.md`](322-optional-starter-authentication-acceptance.md) — Conditional on approved/implemented 320 and shipped starter families; real optional-auth proof, not a bundled implementation.

When approved, preserve the existing sequence **311 → 320 → 321 → starter source/catalog tasks → 322**. Without approval, do not advertise non-App Accounts support. The new user-registration policy in the App starter is not the same decision as exposing this capability API.

## Dashboard-only Project creation — after starter expansion, before late API audit

Parent: [296](296-dashboard-project-creation-plan.md), not executable directly. Preserve existing ordering; future App copy must describe application-owned registration and no VibeEasy dashboard password administration.

1. [ ] [`297-project-creation-catalog-policy.md`](297-project-creation-catalog-policy.md) — Server-owned selectable-template/default/capability policy.
2. [ ] [`298-dashboard-project-creation-api.md`](298-dashboard-project-creation-api.md) — Session-only atomic Project creation.
3. [ ] [`299-dashboard-new-project-flow.md`](299-dashboard-new-project-flow.md) — Starter/name/capability flow; reconcile App signup copy to 346 rather than old closed-signup/dashboard enrollment.
4. [ ] [`300-project-creation-handoff.md`](300-project-creation-handoff.md) — Dashboard-first success/handoff/Guide.
5. [ ] [`301-remove-agent-project-creation.md`](301-remove-agent-project-creation.md) — Remove agent/general-bearer creation while retaining existing-Project development.
6. [ ] [`302-dashboard-project-creation-acceptance.md`](302-dashboard-project-creation-acceptance.md) — Browser/MCP/AX acceptance of those changes; no managed App-user ceremony.

Continue to the existing late Task 37 API audit and its release-blocking findings, then Sentry Tasks 111–113, then test improvements Tasks 323–345. This task-authoring change does not implement or approve an early Project-creation cutover.

## Phase M — Sentry observability and beta release proof

Parent [16](16-sentry-and-otel-export.md) remains a plan. After 302 and late API-audit findings:

1. [ ] [`111-sentry-defect-capture-and-source-maps.md`](111-sentry-defect-capture-and-source-maps.md) — Auth/Platform defects and source maps with strict privacy.
2. [ ] [`112-control-panel-observability-and-privacy.md`](112-control-panel-observability-and-privacy.md) — Existing frontend reporting seam and source maps.
3. [ ] [`113-beta-observability-alerts-and-runbook.md`](113-beta-observability-alerts-and-runbook.md) — Minimal alerts and operator runbook.

Generic maintenance/reconciliation Tasks 34/104–109 and Task110 OTLP export remain cancelled. Do not revive them during cleanup. Cloudflare native diagnostics remain the current server observation layer.

## Post-Sentry — test performance with no coverage loss

Start both test-improvement workstreams **after Sentry integration Tasks 111–113 are complete**, per human queue direction on 2026-10-08. **324** starts local/deterministic work and **339** starts cloud work; neither depends on all of the other track finishing. Their existing technical dependencies and coverage obligations remain unchanged.

Coverage for retained behavior remains mandatory. The deliberate feature retirement in 346 is different from dropping tests for a still-exposed feature: each affected task must map retained / removed-with-feature / migrated proofs and confirm retired privileged endpoints are unreachable. No numerical test-count target overrides the approved product scope. Preserve full validation for retained behavior and all unrelated cloud freshness/repetition requirements.

### Local/deterministic test execution — Task 323, children 324–337

- [ ] [`323-test-performance-without-coverage-loss-plan.md`](323-test-performance-without-coverage-loss-plan.md) — **Parent plan; not executable.** Owns scoped local/deterministic optimizations and final acceptance.
- [ ] [`324-test-performance-baseline-and-proof-inventory.md`](324-test-performance-baseline-and-proof-inventory.md) — **First local executable after Sentry.** Baseline timings, discovered test owners and assertion/path-preservation ledger.
- [ ] [`325-reuse-immutable-workflow-test-bundles.md`](325-reuse-immutable-workflow-test-bundles.md) — Compile unchanged Workflow fixture bytes once per file; retain fresh mutable state.
- [ ] [`326-single-execution-ax-baseline-results.md`](326-single-execution-ax-baseline-results.md) — Reuse actual baseline results without losing detailed assertions or fault-injected executions.
- [ ] [`327-static-checker-positive-fixture-isolation.md`](327-static-checker-positive-fixture-isolation.md) — Controlled positive fixtures plus one real-checkout scan per checker/full gate; retain negative cases.
- [ ] [`328-mcp-instruction-and-discovery-test-consolidation.md`](328-mcp-instruction-and-discovery-test-consolidation.md) — Retain instruction union and modern/legacy wire proof with less duplicate setup.
- [ ] [`329-workflow-recovery-proof-consolidation.md`](329-workflow-recovery-proof-consolidation.md) — Consolidate only proven-equivalent safe/unknown recovery paths; preserve unique assertions.
- [ ] [`330-independently-selectable-project-integration-tests.md`](330-independently-selectable-project-integration-tests.md) — Explicit per-case PostgreSQL prerequisites, no earlier-test dependency.
- [ ] [`331-focused-test-graph-and-complete-gate.md`](331-focused-test-graph-and-complete-gate.md) — Focus leaf execution without dropping required complete-gate owners/prerequisites.
- [ ] [`332-content-correct-local-validation-cache.md`](332-content-correct-local-validation-cache.md) — Narrow pure-task allowlist, real invalidation/output evidence and verified fresh execution.
- [ ] [`333-notes-authenticated-fixture-cost-reduction.md`](333-notes-authenticated-fixture-cost-reduction.md) — Reduce legitimate Notes fixture cost; re-read 347's source changes rather than restoring retired bootstrap code.
- [ ] [`334-bounded-wrangler-d1-fixture-invocations.md`](334-bounded-wrangler-d1-fixture-invocations.md) — Fewer real CLI starts, unchanged export/import/persistence-root/Project-isolation guarantees.
- [ ] [`335-postgres-migration-proof-query-consolidation.md`](335-postgres-migration-proof-query-consolidation.md) — Bounded catalog-query consolidation without losing schema, migration or constraint enforcement evidence.
- [ ] [`336-measured-validation-concurrency-policy.md`](336-measured-validation-concurrency-policy.md) — Adopt only a measured safe scheduling policy; no timeout/retry/isolation shortcut.
- [ ] [`337-test-performance-and-coverage-preservation-acceptance.md`](337-test-performance-and-coverage-preservation-acceptance.md) — **Integrated local acceptance.** Reconcile retained scope and execute the complete fresh deterministic gate.

Default review order: **324 → 325 → 326 → 327 → 328 → 329 → 330 → 331 → 332 → 333 → 334 → 335 → 336 → 337**, subject to each file's technical dependencies. These tasks are not prerequisites to the earlier product, API-audit or Sentry work.

### Cloud E2E execution — Task 338, children 339–345

- [ ] [`338-cloud-e2e-performance-plan.md`](338-cloud-e2e-performance-plan.md) — **Cloud parent plan; not executable.** Owns cloud-harness efficiency and acceptance.
- [ ] [`339-cloud-e2e-baseline-and-proof-inventory.md`](339-cloud-e2e-baseline-and-proof-inventory.md) — **First cloud executable after Sentry.** Full current scenario/repetition/owner/phase inventory; classify 346's retired feature explicitly.
- [ ] [`340-cloud-preview-readiness-without-networkidle.md`](340-cloud-preview-readiness-without-networkidle.md) — Real rendered readiness instead of incidental network-idle gating; preserve load/HMR failure evidence.
- [ ] [`341-cloud-oauth-fixture-ownership.md`](341-cloud-oauth-fixture-ownership.md) — Reuse world-owned PostgreSQL fixture and own identities before signup/admission effects.
- [ ] [`342-cloud-browser-process-ownership.md`](342-cloud-browser-process-ownership.md) — World-owned Chromium reuse with isolated contexts and real OAuth, not shared sessions.
- [ ] [`343-cloud-diagnostic-cancellation-and-settlement.md`](343-cloud-diagnostic-cancellation-and-settlement.md) — Settle diagnostic work/timers before dependent cleanup, preserving primary evidence.
- [ ] [`344-cloud-focused-selection-and-complete-suite.md`](344-cloud-focused-selection-and-complete-suite.md) — Correct file/title forwarding, preflight and nonempty selection; full command remains complete.
- [ ] [`345-cloud-e2e-performance-and-coverage-acceptance.md`](345-cloud-e2e-performance-and-coverage-acceptance.md) — **Integrated hosted acceptance.** Complete uncached real-cloud proof, resource cleanup and comparable measurements.

Default cloud order: **339 → 340 → 341 → 342 → 343 → 344 → 345**. Preserve three fresh cold-ensure Projects × three physical resets, distinct golden recovery states, actual OAuth/HMR/DB/release boundaries, serial uncached execution and exact cleanup. Focused runs are partial; new reduced App-account product scope does not waive unrelated cold/reliability coverage. Missing cloud prerequisites are blockers, not passes, and do not block useful independent local work.

## Post-Sentry runtime investigation

[260 — Python development Sandbox investigation](260-python-development-sandbox-investigation.md) remains evidence-only and later; no Dockerfile/runtime change is authorized by this queue update. [35 — Closed-beta product acceptance](35-closed-beta-product-golden-e2e.md) remains a separate final release specification, with its original prerequisites and historical development-only acceptance distinction.

## Launch assistant installation gate

Parent [164 — Launch integrations and installation](164-launch-assistant-integrations-and-installation.md) and its prerequisites remain independent:

1. [ ] [165 — ChatGPT installable plugin package](165-chatgpt-installable-plugin-package.md).
2. [ ] [166 — Claude launch installation](166-claude-launch-installation.md).
3. [ ] [167 — Gemini launch installation](167-gemini-launch-installation.md).
4. [ ] [168 — Launch assistant onboarding](168-launch-assistant-onboarding.md), after verified host installation paths exist.

Completed 157–158 remain closed. Publication and observed interoperability are distinct from preparation. [184 — Reference MCP OAuth host acceptance](184-reference-mcp-oauth-host-acceptance.md) retains its existing tagged-release prerequisite; verify current upstream status when resuming, rather than assuming historical Inspector observations are current.

## Preserved completed phases and prior queue evidence

The [unchanged previous queue record](queue-record-before-app-auth-simplification.md) contains the complete original phase summaries, exact tests, waivers, superseded investigations and still-scoped prerequisites. The individual task files remain their authoritative evidence. This index records the App-auth continuation and the human-directed post-Sentry placement of test improvements; unrelated records are neither reset to queued nor newly marked complete.

| Existing phase/history                                            | Preserved entry point                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sandbox migration, DirectoryBackup, OAuth and lifecycle hardening | [Immediate migration record](queue-record-before-app-auth-simplification.md#immediate-p0--clean-sandbox-10-migration)                                                                                                                                                                                    |
| Hosted auth recovery and MCP usability                            | [Recovery](queue-record-before-app-auth-simplification.md#asap--hosted-mcp-authentication-recovery), [MCP](queue-record-before-app-auth-simplification.md#mcp-usability-corrections--after-task-175)                                                                                                     |
| Dashboard adaptation                                              | [Dashboard record](queue-record-before-app-auth-simplification.md#dashboard-ui-adaptation--next-control-panel-work)                                                                                                                                                                                      |
| Foundation and closed-beta phases A–H                             | [Closed-beta queue record](queue-record-before-app-auth-simplification.md#p0--closed-beta-executable-queue)                                                                                                                                                                                              |
| Production D1/deployment and human control panel                  | [Phase I](queue-record-before-app-auth-simplification.md#phase-i--production-d1--complete), [Phase J](queue-record-before-app-auth-simplification.md#phase-j--automatic-production-releases--complete), [Phase K](queue-record-before-app-auth-simplification.md#phase-k--human-control-panel--complete) |
| Dogfood/Working-app redesign and App foundation                   | [Dogfood](queue-record-before-app-auth-simplification.md#p0-dogfood-corrections-and-working-app-redesign--before-sentry), [App foundation](queue-record-before-app-auth-simplification.md#post-dogfood-app-starter-foundation--before-late-api-audit-and-sentry)                                         |
| Optional database capability                                      | [Completed DB record](queue-record-before-app-auth-simplification.md#optional-application-database--complete)                                                                                                                                                                                            |

Do not implement old architecture from a historical record because a paragraph still says “next” or “hard gate.” Current human direction, AGENTS, active docs and the selected task determine the supported design. New independent work belongs in a scoped task and this index; completed evidence stays intact.
