# Task 408 — Two-Path Project Creation Entry: AI Setup or Manual Setup

**Status:** Complete locally 2026-10-11. **Priority:** P0, after [407](407-new-project-ai-handoff.md), before [409](409-dual-path-project-creation-ux-acceptance.md). Prerequisite: Task406's real agent creation must be usable, not merely planned.

## Task-size gate — must pass before implementation

[x] **One outcome:** `/projects/new` offers two actionable setup methods, retaining the **existing manual three-step form unchanged** and mounting Task407's AI handoff for the other route.
[x] One route/creation composition owner, two implementation milestones plus focused visual review, one route/fetch-state failure model; no new service, Project API, form framework, or provider SDK.
[x] Existing Form composed without a large refactor; no consumer migration needed. If the existing form cannot be composed without a large refactor, split a consumer migration task first, preserving all manual assertions.

## Engineering-quality gate

### A. Authoritative path

`apps/control-panel/src/routes/_dashboard.projects.new.tsx` currently validates optional legacy `project_id` and renders `NewProjectPage`. `features/project-creation/new-project-page.tsx` owns `creationCatalogQuery`, TanStack Form, 3 steps (starter, name/idea, capability/review), create/unknown-response reconciliation and canonical Project navigation. `features/projects/components/projects-page.tsx` directs confirmed empty accounts and New Project links to the same route. Task407 owns `NewProjectAgentSetup`; Tasks402–406 own real MCP creation and server-side entitlements. The dashboard AI branch **never creates** a Project.

### B. Reuse

TanStack Router owns validated method navigation, Query owns authorized catalog/Projects observations, existing TanStack Form owns manual validation/submission, React owns transient local selection. Reuse `SectionHeader`, `panelVariants`, current shadcn Button/Link/icon semantics and `bIkeymG`/Vega. Preserve current manual form component rather than copying it. No duplicate Guide/provider records or Project-create endpoint.

### C. State/race/retry

Default `/projects/new` shows **the method choice first**, with no starter catalog request, create request or preview/ensure operation. **Manual** path mounts the current three-step form and only then loads catalog; unavailable/retired/premium options remain server-owned. **AI** path mounts Task407's connection and copy-only prompt; no Project ID or mutation until assistant performs authorized MCP elsewhere. Router may use validated `method=ai|manual` to support reload/back/deep-link without browser storage; legacy `?project_id=...` keeps precedence and its authorized existing-Project redirect. Account/route transition drops transient state; no fabricated success, connected flag or agent activity polling. Existing manual lost acknowledgement remains inspect-first, not a retry from browser Back.

### D. Trust

User chooses *who configures* the Project, not whether AI builds the app: **both options use the AI for development**. AI chooses only included entitlements and never buys/charges/publishes; method selection isn't financial authorization. Copying/opening host does not mean installed/connected/project-created. Source of truth after returning is authenticated Projects list. Never put idea, secrets, token or preview capability URL into route search or telemetry. If zero Projects, returning through Projects may lead back to the chooser legitimately.

### E. UI research

[NN/g progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) favours showing setup choices before advanced starter/database decisions. [GOV.UK start a service](https://design-system.service.gov.uk/patterns/start-using-a-service/) requires a clear next step/alternative. [WAI radio pattern](https://www.w3.org/WAI/ARIA/apg/patterns/radio/) applies only to selection groups; prefer true **Link/button** cards when selecting a method immediately navigates. [WCAG 2.2 target-size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum) requires usable targets/spacing and visible focus. No new Cloudflare/MCP API involved.

### F. Config/ownership

Search validation stays in `_dashboard.projects.new.tsx`, optional route method isn't persisted in Query/localStorage; source accounts via `useAccountScope`, catalog `ProjectCreationCatalogSchema`, eligibility Task402. No timer, connected preference, added global storage, pricing flag or generic wizard. Returning Project identity takes priority over method choice.

### G. Contract/frontend ownership → proof

- Route/search → Router and legacy project_id: direct AI/manual deep-link, Back/reload, unknown value rejection, current account lifetime.
- Manual form → unchanged `NewProjectPage` + `creationCatalogQuery`: same four starter cases, keyboard/Enter, three steps, DB/accounts/review, POST exactly once, unknown-result and canonical handoff.
- AI handoff → Task407 `NewProjectAgentSetup` and current provider choices: no extra catalog/API writes, correct nontechnical create prompt, Already connected, denied clipboard/eligibility.
- UI → `docs/design-system.md`/`apps/control-panel/AGENTS.md`: two clearly labelled action cards, 44px touch, keyboard/focus, 320/375/1440px and light/dark, no badge-as-heading/decorative inert controls.
- First-Project → existing authenticated Projects Query/redirect semantics, including archived and unknown/error states; no fake "completed" account state.
- Tests → `new-project-page.test.tsx`, `tests/local/project-creation-ui.ts` and current compiled visual browser script, no duplicate harness.

## Goal and visible copy

The initial heading is **How would you like to get started?**

**Let my AI set it up** (recommended in unobtrusive helper copy): "Describe what you want to build. Your assistant chooses an included starting point and available features, then creates your Project."

**Choose the setup myself:** "Select the starting point and available features yourself. Your AI assistant will still build the application with you."

The choice is **not step 1 of a four-step manual wizard**; manual selection starts its original three-step indicator. No mandatory name/idea/database form for AI route.

## Required context / starting map

Read `AGENTS.md`, `apps/control-panel/AGENTS.md`, `docs/README.md`, `docs/first-project-experience.md`, `docs/control-panel-frontend.md`, `docs/design-system.md`, `docs/testing.md`, `docs/debugging.md`, Task407/406 and this task. Inspect exact `_dashboard.projects.new.tsx`, `new-project-page.tsx`, `creation-presentation.tsx` (verify actual filename), `projects-page.tsx`, Task407 new component, current `new-project-page.test.tsx` and local browser fixtures.

## Locked decisions and scope

Keep a **small initial choice** and both options clearly AI-assisted. Do not hide manual under a subtle Advanced link or force AI users through the starter form. Implement choice using two semantic navigation controls (Link/button) with readable independent descriptions and understated recommended text. No new page or standalone route beyond current validated optional method search. Include Back to setup choice in both methods; preserve manual step Back and draft fields wherever feasible, and warn before abandoning nonempty manual progress rather than silently resetting due to route remount. Legacy existing Project handoff still works before chooser.

## Implementation playbook

### Milestone 1 — gate mounting by method

Change only existing route/composition to render method selector by default, existing form for manual and Task407 component for AI; optional validated `method` in Router-owned search. Ensure catalog Query is not mounted/fetched for choice or AI. Existing Project redirect and manual POST service remain exact.

**Gate:** focused route tests prove each branch, zero API writes while choosing, no catalog on AI route, valid deep-link/reload and legacy ID priority.

### Milestone 2 — accessible reviewed layout and navigation

Apply existing shadcn semantic tokens/variants, visible action labels, responsive card layout and focus management. Preserve text contrast, no horizontal overflow, mobile keyboard interaction, error copy, manual form's three steps and loading/unknown semantics. Add real compiled Chromium screenshots/inspection at 1440/375/320 and light/dark; manually inspect relevant screenshots rather than auto-assert appearance from source.

**Gate:** original manual starter/DB/form tests retain all meaningful assertions and new AI branch tests pass.

## Failure/recovery and tests

No Project/first-account, existing Project, active vs archived, catalog error (manual only), no provider chosen, provider unavailable/region limited, clipboard denied, browser Back/reload, account switch, manual response lost, entitlement/plan changed after form loads, direct `?project_id=`. All must preserve authorized result truth and avoid phantom creation. Run selected frontend/route tests, control-panel typecheck/build/test, current compiled local browser visual run, `corepack pnpm check:architecture`/docs and fresh `corepack pnpm check` on cleaned candidate. Task409 owns integrated cross-boundary acceptance.

## Documentation impact and acceptance criteria

Update `docs/first-project-experience.md` and `docs/control-panel-frontend.md` for the actual implemented two-branch UX; don't rewrite completed 360–368 or 301–302 evidence.

- [x] Two accessible, actionable choices on `/projects/new` before any manual starter/DB selection, both understood to lead to AI-built apps.
- [x] AI route uses correct Task407 handoff and does no manual catalog/Project POST, no fake connection/creation.
- [x] Manual route fully retains three steps, capabilities, real catalog, identity/unknown-result protection, normal confirmed Project handoff.
- [x] Reload/Back/legacy selector/account isolation, focus/keyboard, mobile/light/dark and actual visual review pass.
- [x] No new backend, provider, billing or auth framework; focused and fresh full gates, cleanup recorded.

## Stop condition / non-goals

Stop after method choice route and both branches are usable. No MCP create changes, embedded AI chat, polling for agent activity, extra wizard, another Project list or paid checkout.

## Completion report

`Implemented:` route choice and component reuse
`Data/state:` Query/Form/Router/auth truth and zero effects
`UX:` actual inspected screenshots, responsive/focus/keyboard
`Tests:` focused/manual matrix/compiled browser/fresh full gate
`Docs:` current first-project contract
`Cleanup:` resources and debug residue
`Successor:` Task409 integrated acceptance.

## Implementation record

- Docs impact: first-project-experience.md + control-panel-frontend.md; implemented
  Router method choice, scoped branch mounting and draft/recovery navigation.
- Authoritative path: route validates method and legacy identity; entry composes
  existing NewProjectPage/Task407 handoff. Query/Form/service creation are retained.
  Server owns entitlements and Project truth; no backend/provider/config change.
- Research: official TanStack navigation-blocking guide and pinned react-router
  1.170.41/history source support shouldBlockFn and conditional beforeunload.
  Pinned memory history does not block Back (only push/replace); component tests
  prove Link navigation and real Chromium owns browser Back proof. GOV.UK Start
  using a service and WAI WCAG 2.5.8 reviewed: clear alternative navigation and
  generous visible-focus targets. Provider connection guidance unchanged.
- Focused first failure: base 4e6c7bad8d22d9233d75869e4a1321444ba9949c + task diff;
  manual tests expected no confirmation and empty-entry radios. Corrected fixtures
  preserve original manual assertions with explicit method=manual; cancellation
  and draft preservation are newly asserted. Memory-history Back limitation above
  required actual browser proof, not product correction or timeout increase.
- Focused route/manual/empty-account regression: 51/51 passed. Initial frontend
  typecheck and compiled build passed. No provider or Project mutation performed.
- Browser preflight: question is actual compiled choice/AI/manual navigation,
  browser Back blocker/focus and 1440/375/320 light/dark reflow. New evidence is
  passing route tests and compiled build. jsdom cannot prove browser history,
  layout or compiled tokens. Reuse reviewProjectCreation with synthetic HTTP,
  compiled SPA under actual asset CSP, receipt-owned loopback preview/browser and
  temporary screenshots in /tmp. All resources settle in finally; no cloud/reset.

- Compiled Chromium passed under actual CSP: 1440/375/320/720px × light/dark,
  choice → AI/Already connected → reload/Back → manual, zero chooser/AI catalog
  reads or writes, one manual submit, unknown-response Back admission block,
  retained steps/edit/policy/loading/conflict and reflow. Screenshots inspected
  at desktop/mobile for choice/AI/manual; tightened card spacing and made reused
  handoff heading page-level to avoid repeated titles. Final compiled review
  repeated after those specific corrections, passed; screenshots removed.
- Browser first failure was sandbox listen EPERM on owned 127.0.0.1 before any
  browser/resource creation. Same run with normal execution access passed; no
  code/timeout correction. A concurrent typecheck included the temporary runner
  and identified its unguarded server union closeAllConnections; runner removed
  after browser finally settled. Required final typecheck runs on clean source.
- Final gate preflight: question is integration with all retained repository
  owners. New evidence: 383/383 frontend tests, focused 51/51, compiled build and
  final Chromium review passed. A focused suite cannot certify the repository
  graph. Target: fresh local corepack pnpm check with normal execution access
  for real local fixtures (sandbox listen restriction already established);
  no cloud/deploy/reset/paid resource. Ordinary test owners teardown disposable
  DB/runtime fixtures. Scratch runner/screenshots removed, diff audited; temporary
  gate logs removed after bounded redacted completion record.

## Completion evidence

- Implemented: two actionable method cards and validated optional search at the
  existing route. Choice/AI mount no catalog/Form; AI reuses current connection
  handoff with optional page-level heading. Manual retains all three steps,
  server policies, four starters, single POST, canonical destination and inspection.
  Legacy identity authorization takes precedence even over an invalid method.
- Data/state: Router method, Query catalog/authorized Project truth, Form draft
  and existing scoped session lifetime. Native warning retains nonempty progress
  when cancelled; explicit abandonment discards it. Real browser Back during
  unknown creation stays in inspection without another POST. A confirmed receipt
  bypasses draft protection before canonical navigation, including blocked/failed
  destination tests. No storage, timers, configuration, provider or backend added.
- UX: final compiled Chromium review passed at 1440/375/320/720 × light/dark under
  actual asset CSP. Choice and AI headings focused on method navigation; cards
  are full semantic links with visible focus and generous targets. Inspected
  final desktop choice, 320px dark choice, 320px light AI and desktop dark manual
  screenshots show distinct readable actions, compact spacing, one AI title and
  retained three-step/manual context. No horizontal overflow. This is synthetic
  HTTP presentation proof, not a real Auth/Platform/Project creation claim.
- Tests: focused route/manual/empty-account **51/51 passed**; clean final creation
  and new/existing handoff **41/41 passed**. Frontend full suite **383/383 passed**,
  frontend typecheck/build passed. Fresh **corepack pnpm check passed 32/32 tasks,
  zero cached, 3m21.745s**, including architecture/docs/static checks and real
  PostgreSQL/runtime owners. Browser review ran via the existing
  reviewProjectCreation with a temporary receipt-owned compiled-preview runner.
  Original manual assertions remain, now explicitly selecting method=manual;
  shell/surface/manual visual fixtures retain their intended Form branch.
- Docs impact: updated first-project-experience.md and control-panel-frontend.md
  for the actual chooser, branch mounting, shared heading and draft/unknown lifetime.
  No design tokens, public API/auth/billing/runtime contract changed.
- Cleanup: owned loopback preview and Chromium settled in finally. Temporary
  runner/screenshots and /tmp task logs removed after bounded evidence recording.
  Tracked/untracked diff reviewed; no probes, overrides, secrets, cloud resources
  or debug configuration introduced. Ordinary gate fixtures use existing teardown.
  Debug residues: removed; none unresolved.
- Deviations: native confirmation implements deliberate draft abandonment instead
  of keeping a hidden manual Form mounted (which would retain the catalog on AI).
  Cancel preserves all fields/step; allowed abandonment resets them transparently.
- Deferred/unrun: no hosted rollout, named assistant-host/native mobile or paid
  proof. Task 409 owns integrated real local/backend and hosted UX acceptance,
  including its existing milestone to migrate old direct-manual/first-heading
  selectors in first-project-experience, project-destination, control-panel-smoke,
  account-security and hosted dashboard fixtures. Their prior evidence is retained;
  these journeys were not rerun or claimed passed here. Next executable: **409**.
