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

[Task 319 — Cold-start blocker](319-app-cold-start-acceptance-blocker.md) contains runtime/failure evidence to preserve; it is not a new prerequisite to rerun the old dashboard flow.

## App v1 authentication — next beta P0 before additional starters

This heading remains for existing queue links. The old managed-first-user implementation is historical; [346–350](346-app-owned-authentication-simplification-plan.md) now precede revised [310](310-app-authentication-acceptance.md). Task 350 separately carries the explicit development-only v1 artifact replacement and old-Project/resource cleanup authorization. See the [previous full implementation summaries](queue-record-before-app-auth-simplification.md#app-v1-authentication--next-beta-p0-before-additional-starters) and the unchanged individual completed tasks.

## Basic, Website, and Game starter expansion

After revised 310 and [311](311-database-capability-recipe-standard.md), follow [286 — Starter-family expansion](286-starter-family-expansion-plan.md). `app` stays the default; lighter starter defaults remain unchanged.

0. [x] [`311-database-capability-recipe-standard.md`](311-database-capability-recipe-standard.md) — **Complete 2026-10-08.** Durable twelve-section database recipe standard, short AGENTS/README guidance and conditional MCP/recovery discovery. Modern/legacy PostgreSQL no-effect proof passed; fresh full gate 27/27 tasks, zero cached, 1,777 tests. **Next executable: 289**.
1. [x] [`287-basic-starter-source.md`](287-basic-starter-source.md) — **Complete 2026-10-08.** Standalone lightweight React/Vite/Hono source, accessible converter, stateless API and twelve-section opt-in database guide; no DB/auth baseline. Isolated frozen install/check passed; fresh root gate 29/29 tasks, zero cached. **Next executable: 289.**
2. [x] [`288-basic-template-catalog-acceptance.md`](288-basic-template-catalog-acceptance.md) — **Complete 2026-10-08.** Basic v1 public catalog; exact Working/HMR, source-only checkpoint/physical recovery and Live/no-D1 hosted proof passed. Fresh gate 29/29 tasks, zero cached, 1,794 tests; owned cleanup verified. **Next executable: 289.**
3. [x] [`289-astro-production-build-profile.md`](289-astro-production-build-profile.md) — **Complete 2026-10-08.** Strict pinned Astro/Cloudflare profile, exact source and bounded normalized artifact through the unchanged publisher. Actual mixed static/on-demand build and native recovery/isolation passed; fresh gate 29/29 tasks, zero cached. **Next executable: 290.**
4. [x] [`290-public-site-origin-build-coordinate.md`](290-public-site-origin-build-coordinate.md) — **Complete 2026-10-08.** Canonical build-only `VIBEEASY_PUBLIC_URL`, durable receipt/artifact provenance and drift fencing; real Astro metadata/env-priority, secret exclusion and Vite regressions passed. Native 9/9 with zero residue; fresh gate 29/29 tasks, zero cached. **Next executable: 291.**
5. [x] [`291-website-starter-source.md`](291-website-starter-source.md) — **Complete 2026-10-08.** Standalone Astro 6/Cloudflare Website with static SEO/sitemap/images, exact on-demand health and twelve-section database recipe. Frozen standalone check and local Chromium HMR/reflow passed; fresh gate 31/31 tasks, zero cached. Source only; catalog acceptance completed in Task 292.
6. [x] [`292-website-template-catalog-acceptance.md`](292-website-template-catalog-acceptance.md) — **Complete 2026-10-08.** Immutable Website v1 published; hosted Working/HMR, source-only physical recovery, exact Astro Live deployment, SEO/assets/accessibility and no-D1 passed. Fresh gate 31/31, zero cached; owned cleanup verified. **Next executable: 293.**
7. [x] [`293-game-starter-source.md`](293-game-starter-source.md) — **Complete 2026-10-08.** Standalone pinned Phaser 4.2.1/Vite/Hono collect/dodge Game, keyboard/multi-touch, responsive canvas, deliberate pause and serialized HMR teardown; twelve-section database recipe, no DB/auth/multiplayer baseline. Isolated frozen check and local Chromium proof passed; fresh root gate 33/33, zero cached. **Next executable: 294.**
8. [x] [`294-game-template-catalog-acceptance.md`](294-game-template-catalog-acceptance.md) — **Complete 2026-10-09 UTC.** Immutable Game v1 published; hosted real gameplay/touch/HMR, source-only physical recovery and exact Live/no-D1 release passed. Native exact-source Game build passed; fresh gate 33/33, zero cached, owned cleanup verified. **Parent 286 complete; next executable: 297.**

[295 — Multiplayer rooms](295-game-multiplayer-rooms.md) remains deferred/non-blocking. No other optional capability is approved by the App-auth cleanup.

## Human-directed prerequisite — legacy Starter retirement

- [x] [`351-retire-legacy-starter.md`](351-retire-legacy-starter.md) — **Complete 2026-10-09.** Legacy source, executable artifacts/cache inputs and local/development catalog retired; development rollout/postflight verified. Full deterministic gate and focused native proofs passed; aggregate timing limits and deferred broad cloud journeys are recorded. Applied history preserved. **Next executable: 297.**

## Dashboard-only Project creation — after starter expansion, before late API audit

Parent: [296](296-dashboard-project-creation-plan.md), not executable directly. Preserve existing ordering; future App copy must describe application-owned registration and no VibeEasy dashboard password administration.

1. [x] [`297-project-creation-catalog-policy.md`](297-project-creation-catalog-policy.md) — **Complete 2026-10-09.** Durable eligibility and immutable DB required/default policy, bounded session-only catalog and atomic service validation. Real PostgreSQL admission/upgrade proof passed; all fresh test/type/build owners passed, aggregate formatting failure corrected and complete static checks passed without repeating unaffected tests. **Next executable: 298.**
2. [x] [`298-dashboard-project-creation-api.md`](298-dashboard-project-creation-api.md) — **Complete 2026-10-09.** Cookie-only Platform endpoint and same-origin BFF creation; strict bounded input, atomic initial DB policy and membership admission, lost-response convergence without provider work. Focused PostgreSQL/security proof and fresh full gate 32/32 tasks, zero cached, passed. **Next executable: 299.**
3. [x] [`299-dashboard-new-project-flow.md`](299-dashboard-new-project-flow.md) — **Complete 2026-10-09.** Dedicated catalog-driven three-step flow with transient idea, server-owned Database policy, App-owned signup copy and inspect-first creation recovery. Focused UI/BFF and Chromium desktop/mobile light/dark passed; fresh gate 32/32 tasks, zero cached, 1,844 tests. **Next executable: 300.**
4. [x] [`300-project-creation-handoff.md`](300-project-creation-handoff.md) — **Complete 2026-10-09.** Shared typed assistant prompt, transient idea and identity-only refresh handoff; dashboard-first Projects/Guide entry. Focused UI and Chromium keyboard/mobile/light/dark passed; fresh gate 32/32 tasks, zero cached. **Next executable: 301.**
5. [x] [`301-remove-agent-project-creation.md`](301-remove-agent-project-creation.md) — **Complete 2026-10-09.** MCP/general-bearer creation removed; dashboard session admission and existing-Project development retained. Modern/legacy, PostgreSQL, actual Worker and AX rejection/handoff proofs passed; fresh full gate 32/32 tasks, zero cached, 1,848 tests. **Next executable: 302.**
6. [x] [`302-dashboard-project-creation-acceptance.md`](302-dashboard-project-creation-acceptance.md) — **Complete 2026-10-09.** Development rollout/migration 0025 and real browser/BFF/PostgreSQL/OAuth MCP starter matrix, response-loss inspection, existing-Project handoff/DB-enable/source edits and exact cleanup passed. Chromium 24-combination accessibility/privacy matrix and fresh gate 32/32 tasks, zero cached, 1,848 tests passed. **Parent 296 complete; next executable: 353**, then 354–359 before late Task 37.

## Design-system consolidation — immediately after 302

Human direction on 2026-10-09 schedules this work **after Task 302 and before late Task 37**. [docs/design-system.md](../docs/design-system.md) owns the approved visual and reuse contract. Task 356 now implements the compact rail/mobile shell; do not start redesign inside another agent's 299–302 work. Sentry is a visual-structure reference, not a requested palette or an observability dependency.

- [x] [`352-vibeeasy-design-system-plan.md`](352-vibeeasy-design-system-plan.md) — **Parent complete 2026-10-09; not executable.** Children 353–359 and integrated proof passed.
- [x] [`353-editable-semantic-theme-foundation.md`](353-editable-semantic-theme-foundation.md) — **Complete 2026-10-09.** One editable semantic theme, generated Auth/loading and actual dashboard compilation; Chromium light/dark baseline and reversible pair propagation passed. Fresh full gate 32/32 tasks, zero cached, 1,850 tests. **Next executable: 354.**
- [x] [`354-shared-ui-variant-and-state-coherence.md`](354-shared-ui-variant-and-state-coherence.md) — **Complete 2026-10-09.** Solid editable primary/hover, coherent danger/surface recipes, opaque invalid-field focus and forced-colors outlines; native/SPA behavior retained. Compiled desktop/mobile light/dark and reversible primary-pair proof passed; fresh gate 32/32 tasks, zero cached. **Next executable: 355.**
- [x] [`355-local-design-system-reference.md`](355-local-design-system-reference.md) — **Complete 2026-10-09.** Offline actual-component reference on loopback 5174; local Form, light/dark, keyboard/portal/reflow and reversible canonical color editing passed. Normal dashboard/Auth assets and fallback paths exclude the reference; fresh gate 32/32 tasks, zero cached, 1,850 tests, owned cleanup verified. **Next executable: 356.**
- [x] [`356-compact-navigation-rail-and-mobile-shell.md`](356-compact-navigation-rail-and-mobile-shell.md) — **Complete 2026-10-09.** Fixed 5rem icon-above-label rail, singular responsive Account owner and same-model mobile Sheet; route/focus, iframe/Form lifetime and no-extra-request proof passed under actual CSP. Fresh gate 32/32 tasks, zero cached, 1,850 tests; owned cleanup verified. **Next executable: 357.**
- [x] [`357-project-surfaces-design-system-adoption.md`](357-project-surfaces-design-system-adoption.md) — **Complete 2026-10-09.** Shared dashboard content/header/panel presentation across collection, creation/handoff, Working/Live, Database and deployment views; existing state/request/lifecycle contracts retained. Compiled Chromium light/dark desktop/mobile/reflow and Form/iframe/confirmed-Live proof passed; fresh gate 32/32 tasks, zero cached, 1,850 tests. **Next executable: 358.**
- [x] [`358-guide-and-account-design-system-adoption.md`](358-guide-and-account-design-system-adoption.md) — **Complete 2026-10-09.** Shared reading/form widths, headings and flat settings surfaces; Guide content, Form privacy, theme ownership and unknown outcomes retained. Real-local Account/Security/Appearance/Guide and compiled light/dark/reflow/long-email proof passed; fresh gate 32/32 tasks, zero cached, owned cleanup verified. **Next executable: 359.**
- [x] [`359-design-system-accessibility-and-integration-acceptance.md`](359-design-system-accessibility-and-integration-acceptance.md) — **Complete 2026-10-09.** Reversible canonical theme editing in both compiled consumers, selected contrast/focus/reflow, actual local auth/Project/preview/release workflows and reference exclusion passed. Narrow contrast, Escape-focus and semantic-link fixes retained; fresh gate 32/32 tasks, zero cached, 1,850 tests. Owned cleanup verified. **Parent 352 complete; next executable: 361** under separate parent 360.

```text
302 → 353 → 354 → 355 → 356 → 357 → 358 → 359
→ first-Project experience 361–368 (parent 360)
→ remaining-view quality 370–382 (parent 369)
→ immediate dogfood reliability 383–386 (next: 386)
→ resume Task 393 hosted machine acceptance
→ checkpoint source ZIP download 389–392
→ late Task 37 and its release-blocking findings
→ Sentry 111 → 112 → 113
→ existing test-performance work 323–345
```

Only VibeEasy dashboard/shared human-auth presentation is in scope. Do not copy Sentry colors, create a wide secondary sidebar, invent navigation destinations, switch the UI stack, retheme generated applications or modify runtime/auth contracts. Each task names exact starting owners, limited milestones, failure cases and focused-to-full verification. No new theme/framework service, mandatory Storybook, giant snapshot suite or cloud/reset loop for visual edits. Preserve completed records and current Task-302 behavior; the parent must never be assigned as one implementation epic.

After Task 359, follow parent 360 below. Tasks 361–368 are complete. The new human-directed remaining-view work under 369 starts at 370 immediately after 368, before late Task 37. Completed evidence and historical next pointers stay historical; this current queue owns execution. Planning does not implement the views or authorize deployment.

## First Project to first agent session — immediately after 359

Human direction on 2026-10-09 requests an improved first-use flow and an actual visual review, not another cosmetic pass over the same detours. [docs/first-project-experience.md](../docs/first-project-experience.md) owns the approved target. Task 361 records the completed local rendered post-359 review and concrete implementation handoff; the durable history contract is implemented in 362; empty-account entry is implemented in 363; creation presentation is implemented in 364; direct Project destination is implemented in 365; concise exact-Project setup is implemented in 366; stage-aware workspace is implemented in 367; integrated local/backend/browser and rendered proof is complete in 368; no hosted rollout is claimed.

```text
Verified zero-Project default landing
→ Create your first Project, with the first creation step already visible
→ existing starter / name and optional idea / capabilities and review steps
→ confirmed creation opens the actual Project directly
→ concise Project-specific choose / connect / send-prompt help
→ ordinary working/recovery view once development has begun
```

- [x] [`360-first-project-experience-plan.md`](360-first-project-experience-plan.md) — **Parent complete 2026-10-09; not executable.** Coordinates the direct first-entry flow, polished creation, truthful first-development state, contextual agent setup and final reviewed experience.
- [x] [`361-first-project-flow-and-rendered-design-review.md`](361-first-project-flow-and-rendered-design-review.md) — **Complete 2026-10-09.** Actual compiled desktop/mobile/light/dark review, creation failures, corrected catalog-copy fixtures, long-name/reflow and isolated ready-frame proof; scoped composition/history handoff, docs/link validation and owned cleanup complete. Local synthetic presentation only; no product implementation or cloud claim. **Next executable: 362.**
- [x] [`362-project-first-development-state.md`](362-project-first-development-state.md) — **Complete 2026-10-09.** Nullable checked PostgreSQL history, future-only default and canonical unknown/skew projection; freshly authorized IDE admission advances once, preserving passive/maintenance/failure semantics. Real migration/concurrency/admission and modern/legacy protocol proof passed; fresh gate 32/32 tasks, zero cached, 1,861 tests. Baseline asset/format repairs and cleanup recorded. **Next executable: 363.**
- [x] [`363-empty-account-direct-project-entry.md`](363-empty-account-direct-project-entry.md) — **Complete 2026-10-09.** Fresh scoped empty default landing replaces into creation; cache-only first-Project wording and safe Guide exit retain Form, filters, archived/deep links and account/identity races. Real-local session/BFF/PostgreSQL and Chromium matrix passed; fresh gate 32/32 tasks, zero cached, 1,877 tests (control-panel 217/217). Owned cleanup complete. **Next executable: 364.**
- [x] [`364-polished-project-creation-steps.md`](364-polished-project-creation-steps.md) — **Complete 2026-10-09.** Bounded decision/context frame, catalog icon radios, private multiline idea and review Edit/actions; single Form, explicit payload and inspect-first recovery retained. Rendered light/dark/reflow and native focus/unknown proof passed; fresh gate 32/32 tasks, zero cached, 1,881 tests (control-panel 221/221). Owned cleanup complete. **Next executable: 365.**
- [x] [`365-project-destination-creation-handoff.md`](365-project-destination-creation-handoff.md) — **Complete 2026-10-09.** Confirmed create replaces directly into the canonical Project; private account/Project memory, post-commit route recovery and authorized legacy redirects retained. Real local BFF/PostgreSQL creation and Chromium starter matrix passed; fresh gate 32/32 tasks, zero cached, 1,890 tests. Owned cleanup complete. **Next executable: 366.**
- [x] [`366-concise-project-agent-setup.md`](366-concise-project-agent-setup.md) — **Complete 2026-10-09.** Shared compact native choices/selected connection/exact-public-ID prompt; scoped idea, honest skip/copy/manual fallback and current official guidance. Local Chromium desktop/mobile/light/dark and popup/return passed; fresh gate 32/32 tasks, zero cached, 1,893 tests. Owned cleanup complete. **Next executable: 367.**
- [x] [`367-project-stage-aware-workspace-experience.md`](367-project-stage-aware-workspace-experience.md) — **Complete 2026-10-09.** Authorized history-aware setup/ordinary workspace, shared parent Query observation and concise headings; active guide focus, exact iframe/no-extra-request and explicit route lifetime retained. Compiled desktop/mobile/light/dark/reflow and fresh gate 32/32 tasks, zero cached, 1,901 tests passed. Owned cleanup complete. **Next executable: 368.**
- [x] [`368-first-project-experience-acceptance.md`](368-first-project-experience-acceptance.md) — **Complete 2026-10-09.** Integrated real-local session/BFF/create/admitted-history/returning-cold journey, PostgreSQL negatives and compiled Chromium privacy/failure/Form/iframe/reflow proof passed; final visuals inspected against 361 records. Stale explicit-browser assertions and guidance reconciled. Fresh gate 32/32 tasks, zero cached, 1,901 tests; exact owned cleanup complete. **Parent 360 complete; next executable: 370 under parent 369 below, by subsequent human direction.**

Required review order: **361 → 362 → 363 → 364 → 365 → 366 → 367 → 368**, respecting each child's technical dependencies. Then follow 370–382 below before late Task 37 and its findings, Sentry 111–113, and the existing post-Sentry test-performance work. The approved 352–359 semantic theme and compact rail are reused, not replaced.

No new onboarding platform, provider-connection detector, analytics event stream, generic wizard or persisted completion checklist is wanted. The minimal history signal denotes admitted development use, not successful edits or a verified provider connection; legacy uncertainty stays unknown. Creation still causes no compute/provider action. Optional idea text stays in scoped memory, never URL/history/storage/Query/telemetry. Existing session, Form, canonical contracts, unknown-outcome recovery, private preview and Working/Live semantics remain mandatory. Independent unrelated findings from the visual review get scoped follow-ups rather than silently expanding these tasks.

## Remaining platform views — immediately after 368

Human direction on 2026-10-09 extends the approved creation-flow quality to the remaining existing views. [docs/dashboard-view-design.md](../docs/dashboard-view-design.md) owns the researched page targets; [parent 369](369-dashboard-view-quality-plan.md) owns sequencing. This is a presentation/interaction refinement programme, not a new design system or new product functionality. Preserve completed 352–368 and the creation experience the human likes.

- [x] [`369-dashboard-view-quality-plan.md`](369-dashboard-view-quality-plan.md) — **Parent complete 2026-10-10; not executable.** All view dispositions and integrated acceptance completed through 382.
- [x] [`370-remaining-view-review-and-composition-map.md`](370-remaining-view-review-and-composition-map.md) — **Complete 2026-10-10.** Actual compiled route/state inventory and creation comparison, native Auth/consent and recovery review; retained/migrated/full-size-retired proof map and bounded child starting-path corrections. Documentation checks passed; synthetic-only browser/listener cleanup complete. **Next executable: 371.**
- [x] [`371-project-library-view-refinement.md`](371-project-library-view-refinement.md) — **Complete 2026-10-10.** Unified collection surface, full names/slugs, responsive lifecycle/date access and inline filter recovery; scoped ordering/cursors/account/empty-entry behavior retained. Focused 40/40 and compiled Chromium matrix passed; fresh gate 32/32 tasks, zero cached. Owned cleanup verified. **Next executable: 372.**
- [x] [`372-working-live-workspace-view-refinement.md`](372-working-live-workspace-view-refinement.md) — **Complete 2026-10-10.** Compact canonical Working canvas and confirmed Live address; full-size entry/view retired without replacement, authorized history-replacing old-bookmark alias. Focused 73/73, compiled Chromium/frame/history and migrated embedding security proof passed; fresh gate 32/32 tasks, zero cached, 1,908 tests. Docs and owned cleanup reconciled. **Next executable: 373.**
- [x] [`373-deployments-overview-and-history-refinement.md`](373-deployments-overview-and-history-refinement.md) — **Complete 2026-10-10.** Primary confirmed Live, distinct subordinate attempts and unified responsive history; independent stale reads and cursor recovery remain truthful. Focused 34/34 and compiled Chromium matrices passed; fresh gate 32/32 tasks, zero cached, 1,914 tests. Docs and owned cleanup reconciled. **Next executable: 374.**
- [x] [`374-deployment-detail-progress-refinement.md`](374-deployment-detail-progress-refinement.md) — **Complete 2026-10-10.** Safe outcome/separate Live role, labelled metadata and static six-step timeline; strict decoding, stale reads and focus retained. Focused 47/47 and inspected compiled Chromium matrix passed; fresh gate 32/32 tasks, zero cached, 1,927 tests. Docs and owned cleanup reconciled. **Next executable: 375.**
- [x] [`375-database-capability-view-refinement.md`](375-database-capability-view-refinement.md) — **Complete 2026-10-10.** Labelled permanent-enable consequences, truthful pending/unknown/stale observations and safe read/inspect-first gating; no Live-storage inference. Clean focused 21/21 and inspected compiled Chromium matrix passed; fresh gate 32/32 tasks, zero cached. Docs and owned cleanup reconciled. **Next executable: 376.**
- [x] [`376-account-and-appearance-view-refinement.md`](376-account-and-appearance-view-refinement.md) — **Complete 2026-10-10.** Labelled read-only identity and responsive native icon/radio theme tiles; private query, one theme owner and Security form lifetime retained. Clean focused 33/33, inspected compiled Chromium light/dark/state/persistence matrix and fresh gate 32/32 tasks, zero cached, passed. Docs and owned cleanup reconciled. **Next executable: 377.**
- [x] [`377-security-settings-view-refinement.md`](377-security-settings-view-refinement.md) — **Complete 2026-10-10.** Separate Password/Other sessions, explicit consequences and pending/unconfirmed outcomes; credential/Form/single-submit fences retained. Clean focused 37/37 and compiled Chromium width/theme/state matrix passed; fresh gate 32/32 tasks, zero cached. Docs and owned cleanup reconciled. **Next executable: 378.**
- [x] [`378-guide-and-prompt-library-refinement.md`](378-guide-and-prompt-library-refinement.md) — **Complete 2026-10-10.** Goal headings and closed recipe descriptions, retained anchors/content and shared setup/copy owners; session-gated bookmark scroll corrected. Clean focused 32/32, inspected compiled Guide matrix and complete shared-browser proof passed; fresh gate 32/32 tasks, zero cached, 287 dashboard tests. Docs and owned cleanup reconciled. **Next executable: 379.**
- [x] [`379-human-authentication-view-refinement.md`](379-human-authentication-view-refinement.md) — **Complete 2026-10-10.** Shared bounded credentials, email/closed-beta copy, 44px controls and supported links; native/Form/context/privacy contracts retained. Clean focused 31/31, inspected compiled native/SPA matrix and strengthened real no-JS Auth/PostgreSQL 2/2 passed; fresh gate 32/32 tasks, zero cached. Docs and owned cleanup reconciled. **Next executable: 380.**
- [x] [`380-oauth-consent-view-refinement.md`](380-oauth-consent-view-refinement.md) — **Complete 2026-10-10.** Labelled requester/publisher/destination, visible permissions and independent warnings with adjacent native 44px decisions; unchanged security/handle/CSP contracts. Clean focused 11/11, PostgreSQL consent 6/6, real no-JS browser 2/2 and inspected compiled width/theme/long-content/keyboard matrix passed; fresh gate 32/32 tasks, zero cached. Docs/owned cleanup reconciled. **Next executable: 381.**
- [x] [`381-dashboard-recovery-state-refinement.md`](381-dashboard-recovery-state-refinement.md) — **Complete 2026-10-10.** Provider-free route/session fallback composition, 44px recovery targets and reporting-failure containment; existing read/identity/unknown owners retained. Clean focused 34/34, inspected compiled recovery matrix and full shared-browser suite passed; final fresh gate 32/32 tasks, zero cached, 1,960 tests. Docs and owned cleanup reconciled. **Next executable: 382.**
- [x] [`382-dashboard-view-quality-acceptance.md`](382-dashboard-view-quality-acceptance.md) — **Complete 2026-10-10.** Inspected actual compiled views and retained full-size retirement; reconciled legacy local selectors/fixtures and truthful responsive-table guidance. Auth uses the dashboard wordmark by additional human direction. Complete real-local, shared-browser, native Auth and fresh deterministic gate passed; exact owned cleanup complete. **Parent 369 complete; next executable: late Task 37.**

```text
368 → 370 → 371 → 372 → 373 → 374 → 375 → 376
→ 377 → 378 → 379 → 380 → 381 → 382
→ immediate dogfood reliability 383–386 (next: 386)
→ resume Task 393 hosted machine acceptance
→ checkpoint source ZIP download 389–392
→ late API audit 37 and release-blocking findings
→ Sentry 111–113 → existing test-performance work 323–345
```

**Open full size removal is implemented and locked.** No Expand/Fullscreen/icon-only replacement, popup or raw Working URL. Task 372 keeps the useful app canvas in canonical overview; old `/projects/:projectId/app` bookmarks replace to authorized Working without a duplicate viewer or back loop. Earlier full-size preservation statements are superseded only for this deliberate removal; existing preview isolation, frame lifetime, HMR and Live open/copy remain mandatory. Active descriptions are reconciled; completed history remains intact.

No copied Sentry palette, new UI library, generic page/form engine, fake metrics/thumbnails/profile, provider connection detector or additional deployment/account functionality. Reuse semantic tokens and existing components/queries/forms. Every view has a changed/preserved/retired disposition with real inspected states; an unviewed screenshot is not a visual review. Use focused local iterations and required cleaned-candidate acceptance, not a full hosted recovery loop per CSS edit. If unrelated work is already running, preserve it and coordinate the next safe task boundary rather than overwriting another agent.

## Immediate P0 — hosted browser preview reliability and source-recovery evidence (2026-10-11)

**New human direction:** A live agent working on the existing Game Project `prj_01m4k9d1phf02vft2xkwad6hjz` (Pew Pew) reported ten `browser.open` / `preview.unavailable` errors while `workspace.status` frequently said ready/running/available. A separate `workspace.outcome_unknown` preceded a mixed old/new source observation. **Neither provider root cause nor source corruption is yet established.** Do not equate authenticated preview HEAD success with Browser Run verification, or a compiled file with a durable checkpoint. Keep the actual preview available when the Project dev server is ready; Browser Run should work immediately without a manual checkpoint or production deployment.

**Queue override — human direction 2026-10-11:** Tasks 383–384 are complete: the confirmed lease-clock defect is repaired and unchanged full Browser Run/readiness proofs pass. Task 385 is locally complete with fresh error-contract acceptance; its new serving catalog is not yet deployed. **Next executable: 386**. Tasks 387–388 are implemented/deployed and Task 393’s consumer migration, human proofs and repaired machine loop are available; resume its integrated closure after this section. Preserve all prior failure evidence and Task 393’s queued status.

Implement the following narrowly **before late parent audit 37**, without reopening completed 258/270/252/312 or resetting its history:

1. [x] [`383-hosted-browser-open-positive-proof.md`](383-hosted-browser-open-positive-proof.md) — **Complete 2026-10-11; closure in 384.** Independent ready/open/rendered-inspect/JPEG before checkpoint and unchanged post-repair full browser loop passed; prior ensure failure preserved. Fresh gate 32/32 tasks, zero cached; exact cleanup settled.
2. [x] [`384-browser-run-open-failure-repair.md`](384-browser-run-open-failure-repair.md) — **Complete 2026-10-11.** Confirmed post-open lease deadline rejected independent clocks; coordinator-clock translation preserves the original budget and fencing. Focused and fresh gate 32/32, zero cached, plus unchanged hosted browser-loop/readiness passed; development rollout and exact cleanup settled. Historical dogfood causes remain unverified. **Next executable: 385.**
3. [x] [`385-browser-open-failure-semantics.md`](385-browser-open-failure-semantics.md) — **Complete locally 2026-10-11; new serving catalog not deployed.** Canonical inspection-first browser verification and authoritative no-session errors distinguish genuine preview rejection; quota/unknown ownership and safe diagnostics retained. Focused REST/modern+legacy MCP, AX 17/17 and fresh gate 32/32, zero cached, passed. Unchanged hosted lifecycle evidence reused from 384; rollout classification proof remains with the next coordinated cutover. **Next executable: 386.**
4. [ ] [`386-checkpoint-source-coherence-investigation.md`](386-checkpoint-source-coherence-investigation.md) — **Independent P0 evidence audit**, scheduled after the browser work unless resources permit isolated investigation. Distinguish expected loss of uncheckpointed edits from a proven violated ready checkpoint/DirectoryBackup + D1 pair. Any confirmed repair is a new scoped task, not an assumption in this audit.

Execution: **387–388 implemented and deployed → 383 → 384 → 385 → 386 → resume 393 → 389 → 390 → 391 → 392 → late parent audit 37 (and any audit findings) → Sentry 111–113 → existing test-performance tasks 323–345**. Task 386 may be investigated separately if its read-only/fixture resource ownership is independent; do not overlap unresolved cloud resource cleanup. The older completed-task "next executable: 37" lines are preserved as historical status and superseded by this current queue entry. No code fix, cloud deployment, provider provisioning, source reset or browser success is claimed by planning alone.

## P1 — Download latest finalized Project checkpoint as ZIP (human dashboard)

**Human direction 2026-10-11:** Download source code means **the current successfully finalized checkpoint**, never uncheckpointed live source, original starter fallback or latest deployment. The selected implementation sends the **existing immutable `tar.zst`** source backup from private R2 through a human-cookie-only Platform endpoint and same-origin dashboard BFF, then the **browser validates SHA-256, decompresses TAR/zstd, removes `.git/`, and creates the downloadable ZIP locally**. No server-side ZIP conversion, extra backup object, Sandbox wake, checkpoint creation, production deployment, public R2 link or agent export tool. A checkpoint is durable, not necessarily CI-tested.

1. [ ] [`389-checkpoint-archive-stream-endpoint.md`](389-checkpoint-archive-stream-endpoint.md) — Human-only current-ready-checkpoint selection and streamed private R2 archive with exact size/SHA; no compute.
2. [ ] [`390-browser-checkpoint-tar-to-zip.md`](390-browser-checkpoint-tar-to-zip.md) — Pinned browser-compatible zstd/TAR/ZIP converter, SHA, filename/link/path controls, exclusions, memory/expansion bounds and tests.
3. [ ] [`391-dashboard-source-download-button.md`](391-dashboard-source-download-button.md) — **Download source code** in the existing Project header; BFF stream, ZIP Blob save, disabled no-checkpoint, truthful errors and account/Project teardown.
4. [ ] [`392-checkpoint-download-hosted-acceptance.md`](392-checkpoint-download-hosted-acceptance.md) — Real Cloudflare R2→dashboard→ZIP proof, unsaved edits excluded, second checkpoint, cold Project, authorization, integrity and resource cleanup.

Execution: **383 → 384 → 385 → 386 → resume 393 → 389 → 390 → 391 → 392 → late Task 37 → Sentry 111–113 → post-Sentry 323–345**. All four are planned, not implemented. Preserve completed task records and do not disturb in-flight tasks. [Cloudflare DirectoryBackup](https://developers.cloudflare.com/sandbox/reference/directory-backups/), [R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/), [Workers Streams](https://developers.cloudflare.com/workers/runtime-apis/streams/) and [MDN DecompressionStream](https://developer.mozilla.org/en-US/docs/Web/API/DecompressionStream/DecompressionStream) must be rechecked with pinned SDK/browser versions before coding.

## Immediate P0 — Working preview access is human-dashboard-only (2026-10-11)

**New human decision superseding Task 248's model-visible preview URL:** Agents must **never receive or share** a Working/preview navigation URL. The authenticated dashboard alone offers the private Working iframe; agents keep their `browser.open/inspect/interact/screenshot` verification tools using **server-internal** preview capabilities. Only a *confirmed current Live* `production.inspect.production_url` is shareable as an application URL. Browser Runtime readiness and URL authorization are independent.

Two product changes address **both** a general Platform REST capability-minting route and public MCP/REST/browser result schemas; a required consumer-migration/proof follow-up completes the required size split. This is one security policy, not permission for an omnibus endpoint/provider rewrite:

1. [x] [`387-dashboard-only-preview-capability-issuance.md`](387-dashboard-only-preview-capability-issuance.md) — **Complete locally 2026-10-11; deployed to development in 393.** Independently verified human Cookie-only Platform minting, bearer/mixed rejection and trusted BFF origin framing; warm-only Project/iframe behavior retained. Focused PostgreSQL/BFF, final real-local Chromium/Auth and fresh gate 32/32 tasks, zero cached, passed; owned cleanup complete. **Next executable: 388.**
2. [x] [`388-agent-preview-url-nondisclosure.md`](388-agent-preview-url-nondisclosure.md) — **Complete locally 2026-10-11 after required size split; deployed to development in 393.** Safe canonical/parsed REST and MCP text/structured/discovery results omit preview navigation; browser startup uses one admitted private capability path. Focused browser/MCP and real PostgreSQL proofs plus fresh gate 32/32, zero cached, passed. Hosted consumer migration and policy proof remain in 393. **Next executable: 393.**

3. [ ] [`393-preview-consumer-migration-and-hosted-proof.md`](393-preview-consumer-migration-and-hosted-proof.md) — **Pending acceptance; resume after 383–386 by human queue direction.** Consumer migration/development rollout and hosted human proof pass; retained full machine loop now passes after the lease-clock repair; integrated closure remains queued (see 393/384). Required size-gate split: migrate thirteen independent hosted consumer families to legitimate human issuance/internal browser tools and prove the matched development cutover. No dropped retained assertions or leaking compatibility aliases.

**Execution:** 387–388 implemented and deployed → **383 → 384 → 385 → 386 → resume 393** → source ZIP 389–392 → late audit 37 → Sentry 111–113 → existing post-Sentry test-performance work 323–345. Task 383's older `ensure.preview_url` fixture assumptions are superseded. Do not deploy an intermediate result as though the whole security policy were enforced; stage the final test-backed cutover. Preserve completed Tasks 248, 258, 261 and 270 as historical evidence. Task 387 is implemented and accepted locally; Task 388 is locally accepted after the required size split; 393 owns remaining cloud consumer migration and proof. The complete policy is deployed to development; Task 393 retains failed full machine acceptance. Human queue direction now prioritizes 383–386 before resuming Task 393 acceptance; its pending acceptance remains mandatory.

Cloudflare [Sandbox preview guidance](https://developers.cloudflare.com/sandbox/previews/) requires authenticated Worker ingress; [Browser Run](https://developers.cloudflare.com/browser-run/reference/browser-binding-api/) keeps browser navigation inside the server boundary. `frame-ancestors` restricts embedding **but does not prevent top-level visits**: a dashboard-authorized human can still inspect/copy an unexpired signed iframe capability, and previously leaked links remain usable until expiry. The locked policy is **no agent-issued/surfaced preview credential**, not an unproven claim of impossible browser-level copying.


## Phase M — Sentry observability and beta release proof

Parent [16](16-sentry-and-otel-export.md) remains a plan. After 302, design-system acceptance 359, first-Project acceptance 368, remaining-view acceptance 382 and late API-audit findings:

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

The [unchanged previous queue record](queue-record-before-app-auth-simplification.md) contains the complete original phase summaries, exact tests, waivers, superseded investigations and still-scoped prerequisites. The individual task files remain their authoritative evidence. This index records the App-auth continuation, the human-directed post-302 design work and post-359 first-Project experience, the post-368 remaining-view programme, and the post-Sentry placement of test improvements; unrelated records are neither reset to queued nor newly marked complete.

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