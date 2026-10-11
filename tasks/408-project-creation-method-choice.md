# Task 408 — Two-Path Project Creation Entry: AI Setup or Manual Setup

**Status:** Queued 2026-10-11. **Priority:** P0, after [407](407-new-project-ai-handoff.md), before [409](409-dual-path-project-creation-ux-acceptance.md). Prerequisite: Task406's real agent creation must be usable, not merely planned.

## Task-size gate — must pass before implementation

[x] **One outcome:** `/projects/new` offers two actionable setup methods, retaining the **existing manual three-step form unchanged** and mounting Task407's AI handoff for the other route.
[x] One route/creation composition owner, two implementation milestones plus focused visual review, one route/fetch-state failure model; no new service, Project API, form framework, or provider SDK.
[ ] If the existing form cannot be composed without a large refactor, split a consumer migration task first, preserving all manual assertions.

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

- [ ] Two accessible, actionable choices on `/projects/new` before any manual starter/DB selection, both understood to lead to AI-built apps.
- [ ] AI route uses correct Task407 handoff and does no manual catalog/Project POST, no fake connection/creation.
- [ ] Manual route fully retains three steps, capabilities, real catalog, identity/unknown-result protection, normal confirmed Project handoff.
- [ ] Reload/Back/legacy selector/account isolation, focus/keyboard, mobile/light/dark and actual visual review pass.
- [ ] No new backend, provider, billing or auth framework; focused and fresh full gates, cleanup recorded.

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
