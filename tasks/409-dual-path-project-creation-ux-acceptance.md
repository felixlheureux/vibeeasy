# Task 409 — Integrated AI-vs-Manual Project Creation UX Acceptance

**Status:** Queued 2026-10-11. **Priority:** P0 product/UI acceptance after [407](407-new-project-ai-handoff.md) and [408](408-project-creation-method-choice.md).
**Type:** **Acceptance/audit**, not permission for broad feature implementation. Task406 separately owns agent create/entitlement real cloud and OAuth proof.

## Task-size gate

[x] One acceptance outcome: a nontechnical human can choose **Let my AI set it up** or **Choose the setup myself**, then progress toward a real Project without false Connected/Created/Published states.
[x] Reuse existing control-panel local compiled Chromium, real local Auth/Platform/PostgreSQL first-Project tests, Task406 matching hosted MCP result, current AX and task-owned cleanup. Up to three audit milestones.
[x] A discovered backend/UI bug becomes a separately scoped implementation task; do not refactor Project admission, author a generic wizard, or add another E2E framework here.

## Engineering-quality gate

### A. Current authoritative path

`ProjectsPage` confirmed account-wide empty/normal **New Project** → `/projects/new` method selection (Task408); manual branch uses existing `NewProjectPage` form + server-authorized human cookie-only BFF/`ProjectsService.create`; AI branch uses Task407 new-Project prompt and provider instructions **without a Project record**. Real external agent with authorized OAuth later calls Task406's actual `projects.catalog`/`projects.create`, receives public Project ID, then user sees it through authenticated Projects list/query. This last result is actual server truth, not the clipboard or a navigation timestamp. On Project selection, human views Working privately and agent may test via Browser Run; no raw preview URL shared.

### B. Reuse existing proof

`apps/control-panel/src/features/project-creation/new-project-page.test.tsx`; `apps/control-panel/src/features/getting-started/{project-agent-setup,guide}.test.tsx`; `tests/local/project-creation-ui.ts`; `tests/local/first-project-experience.ts`; `apps/control-panel/scripts/project-creation-browser.ts`; `tests/cloud/dashboard-project-creation.cloud.test.ts` and Task406's verified host proof. Do not replace existing 4-starter manual matrix with one synthetic AI screenshot.

### C. State/races/retry

Choice/AI copy/navigation creates nothing and needs no manual starter catalog or Sandbox startup. Manual create submits once and preserves inspect-first response-loss handling. AI may create elsewhere with a delayed effect; browser cannot assume any Project existed until a fresh **authorized** list finds it. Current zero-Project re-entry may return to chooser, but errors/unknown/stale cache are not empty catalog. Account identity switch removes private handoff and form data; legacy `?project_id` resolves only authorized existing Project. No auto-retry of possibly committed create or duplicate Project on return.

### D. Trust, nontechnical user and entitlements

Both choices still use AI to *build* the application; only setup ownership differs. User does not have to understand React, database or hosting in AI path. Paid/unincluded starter and capability are denied by actual Project service, not copy or MCP annotations. No agent card payment/upgrade/publish, and no fake "connected" status when the user presses Already connected. Maintain provider-specific eligibility and official links from Task400 (Gemini Spark restrictions and ChatGPT Plugins), avoid inventing unsupported host direct links or browser media. No signed Working preview URL, secrets, public auth cookies, hidden context/query.

### E. Research and pinned UI behavior

[NN/g progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) and [GOV.UK start-service](https://design-system.service.gov.uk/patterns/start-using-a-service/) support a short choice before optional technical setup. [WAI radio pattern](https://www.w3.org/WAI/ARIA/apg/patterns/radio/) only applies if actual radio selection, whereas two direct navigation cards need semantic links/buttons. [WCAG 2.2 target-size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum) and current design-system ownership govern focus/touch/reflow. Official MCP tools/entitlement policy belongs to Task406, not a frontend card; verify exact deployed revision and client before claiming external client behavior.

### F. Ownership/config

Use current TanStack Router validated search, existing account-scoped Query/identity lifetime, existing TanStack Form, current feature API, provider Guide and CopyBlock. No new Project metadata, backend "agent is working" poll, token, WebSocket, stored onboarding/connected preference, pricing flag, timer or extra UI library. All browser/cloud fixture resources owned and cleaned per `docs/testing.md`.

### G. Rule → owner → proof

- `_dashboard.projects.new.tsx` and ProjectsPage → chooser on confirmed empty and explicit new, deep link/manual/AI/back/reload, invalid search and legacy Project selector.
- Task407 `NewProjectAgentSetup` → one prompt copied without ID, no creation; Already connected, provider choice, clipboard failure, correct availability.
- Current `NewProjectPage` → all four starters, user input/DB/Accounts, keyboard Enter/Back, unknown outcome, one POST, canonical destination and existing ID handoff.
- Existing authorized Projects Query → real agent-created Project appears after a normal refresh and can be opened; no app source/Working/Live claim from copy alone.
- Real compiled Chrome local UI review → 1440/375/320, light/dark, keyboard focus, long text, zoom and no reflow or false completion. Task406 proof remains distinct from local mocked browser.
- Current docs → `docs/first-project-experience.md`/`docs/control-panel-frontend.md` reflect implemented 2-path UX only; historical 301/302/360–368 preserved.

## Goal

Certify a coherent beginner experience where an ordinary nontechnical user can let an AI choose the Project setup or pick the setup personally, while the AI builds the application in either case. Neither browser choice nor copied prompt equals completed Project creation; true Project existence is server-verified.

## Required context / starting map

Read `AGENTS.md`, `apps/control-panel/AGENTS.md`, `docs/README.md`, `docs/first-project-experience.md`, `docs/control-panel-frontend.md`, `docs/design-system.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, Task400 and Tasks402–408. Inspect current `new-project-page.test.tsx`/current route, `project-agent-setup.test.tsx`, `tests/local/project-creation-ui.ts`, `tests/local/first-project-experience.ts`, `apps/control-panel/scripts/project-creation-browser.ts` and Task406's exact deployed OAuth/Project evidence.

## Locked scenarios

**A — AI path:** first user or existing account → New Project → AI method → select supported host or Already connected → copy new-app prompt (no existing ID), launch official host, no dashboard POST/status success. If real hosted Task406 OAuth creates a Project for this account, refreshed Projects list/Project overview confirms it exactly once. If not, list correctly remains empty and human can restart; never fabricate waiting/progress.

**B — manual path:** New Project → manual choice → original 3 steps, real catalog, App DB+Accounts, Basic/Website/Game optional DB, description/idea and one controlled authorized POST; receipt/unknown conflicts and canonical navigation remain. No extra mandatory technical method step inside form. Preserve the original large manual matrix in existing tests.

**C — negative/boundary:** ineligible Gemini or restricted host, denied clipboard, auth 401, missing Project, empty/stale/error Project list, hidden existing Project, direct legacy `project_id`, method switch/back/reload, changing identity, archived Project, restricted future plan without checkout, cold Working and Browser Run failure. Human receives truthful simple next action; no source deletion and no unauthorized new Project.

## Implementation playbook (acceptance only)

### Milestone 1 — objective regression inventory and selected component tests

Record retained current manual assertions from existing full fixture, then update selectors to open manual method first without dropping authorization, multi-starter, keyboard, unknown-result or review proof. Add smallest nonduplicate AI choice/copy/no-effect/URL scope assertions.

**Gate:** selected React tests prove branches and forbid missing/silent extra manual API calls; no form behaviour waived.

### Milestone 2 — real local browser and identity

Use existing local compiled dashboard harness with real Auth/Platform/PostgreSQL where required, plus synthetic fixture only for isolated visual tests. Inspect actual screenshot results at 1440/375/320px, light/dark and focus/error states; do not claim a Playwright viewport is a native mobile AI client. Verify exact selected Project, authorized post-create list, no false status. Preserve existing account isolation and resource cleanup.

**Gate:** actual visual hierarchy, copy/keyboard/flow and backend states agree.

### Milestone 3 — hosted evidence, gate, cleanup

Reuse Task406 matching development MCP create → human dashboard Project visibility evidence if exactly applicable; run one narrow additional hosted cross-surface check if entry route requires it, not the whole cloud suite automatically. Run final selected unchanged tests and fresh `corepack pnpm check` on clean code, with exact owned cleanup and debug-residue review. If hosted access unavailable, label **pending** (not pass) and route defect to narrow task.

## Failure, recovery and verification

Wrong account, no OAuth install, unauthorized new Project, retry after lost agent creation, full quota, backend restricted plan, manual POST ack lost, validation error, stale catalog, source no longer available, insufficient browser/mobile surface. Evidence must distinguish scripted AX, local Chromium with stub requests, true PostgreSQL and real hosted client/Cloudflare. Focused component and browser tests → control-panel typecheck/build/test → architecture/docs → fresh full check → targeted real host only when needed and authorized.

## Documentation impact / acceptance criteria

- [ ] Default New Project shows precisely **two actionable choices** with clear distinction but both still AI-built.
- [ ] AI branch uses Task407's new-creation prompt and current provider setup/Already connected without dashboard mutation, premature source claims or technical questionnaire.
- [ ] Manual branch retains all current creation/auth/Starter/capability/review/recovery behaviours with one eventual real Project write.
- [ ] Account/deep-link/reload/back/error and 320/375/1440 light/dark keyboard/touch accessibility observed in actual compiled UI.
- [ ] Human can find real agent-created Project after authenticated list refresh, based on true Task406 provider proof rather than copy/connected fiction.
- [ ] Focused, full and scoped hosted validation truthfully recorded, all owned cloud/DB/browser resources and debug artifacts settled.

## Stop condition / non-goals

Stop at **accepted dual-path experience**. Do not add backend Project create, generic wizard, payment UI, a waiting spinner checking AI status, new MCP tool, Skill, full onboarding redesign, or unrelated infrastructure repair.

## Completion report

`Implemented/verified paths and revisions:`
`Manual test inventory/unchanged behaviour:`
`AI prompt/provider/clipboard/no-effect findings:`
`Real local browser/accessibility/identity evidence:`
`True MCP/Cloudflare Project creation evidence reused or selected:`
`Focused/fresh full tests, unrun/failed cases, cleanup:`
`Docs and follow-up bug task if needed:`
