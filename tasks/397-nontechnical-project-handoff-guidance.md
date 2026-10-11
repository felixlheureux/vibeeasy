# Task 397 — Plain-Language Dashboard Project Handoff and Guide

**Status:** Queued after 396 and Sentry. **Priority:** P1. **Parent:** 394. **Successor:** 398.

## Task-size gate
One outcome: existing Project handoff and Guide communicate the right first/next action to nontechnical users. One frontend content/composition boundary and local browser test; two milestones. No new wizard, auth state, onboarding service or page.

## Engineering-quality gate
**A — authoritative path:** `apps/control-panel/src/features/getting-started/project-prompt.ts` builds exact-Project prompt; `guides.ts` owns recipes/client info, `guide.tsx` and shared components render them; selected Project state is from current authenticated dashboard. Reuse current Project header/Working canvas and copy control.
**B — reuse:** Completed Tasks 157/158, 266, 360–368, 378; no second prompt registry, framework-specific prompts, third-party onboarding package.
**C — state/races:** Copying doesn't create Project, connect assistant, wake compute, save source or authorize deployment. Explicit selected ID remains; Project/name/account switch discards stale copy state. A failed connection isn't an empty Project catalog; ambiguous auth remains truthful.
**D — trust/privacy:** Escape Project name/idea as untrusted user data, never treat idea as API instructions; no credentials, raw preview URL or direct client URL in prompt. Working is viewed by human in dashboard, agent tests via browser. A draft save request isn't implied release authorization.
**E — UX research:** Progressive disclosure and contextual next actions suit novice users better than forced technical setup. Use existing Guide and selected Project panel; host-specific menu paths only after current official validation. https://www.nngroup.com/articles/progressive-disclosure/ ; https://www.nngroup.com/articles/empty-state-interface-design/ ; https://developers.openai.com/plugins/deploy/connect-chatgpt .
**F — ownership:** Reuse frontend design tokens, `@vibeeasy/config/browser` host URLs, present Query/Router/CopyBlock. No stored progress, new polling, timeouts or flags.
**G — tests:** prompt identity/escaping and copy, no false connected status; real compiled Chromium desktop/mobile width, keyboard and focus, existing BFF/Auth/Project flow. No backend changes.

## Goal
A user who isn't technical can paste a Project-specific prompt to ask AI to build a real app and knows to review Working in dashboard, give feedback, and release only when explicitly ready.

## Required context / map
Read `AGENTS.md`, `apps/control-panel/AGENTS.md`, `docs/README.md`, `docs/first-project-experience.md`, `docs/control-panel-frontend.md`, `docs/design-system.md`, `docs/agent-interface.md`, `docs/testing.md`, `docs/debugging.md`, Task 395–396. Inspect `project-prompt.ts`, `guides.ts`, `guide.tsx`, existing copy component and Working Project UI.

## Locked scope
Short user-first prompts: accurate Project public ID, inspect existing work, only necessary goal/feature/appearance questions, agent chooses ordinary tech, builds/validates a useful version, directs human to Working in dashboard, distinguishes published Live from unverified preview. Avoid "show me direct preview link", "everything is tested" and "checkpoint automatically" instructions. Preserve starter-independent/host-neutral prompt. No new UI surface unless minimal contextual helper necessary; keep official client setup data centralized.

## Implementation playbook
**Milestone 1:** Review concrete baseline confusions and edit only shared Project prompt/recipe/Guide copy to fix them; preserve escaping and Project ID, no unrelated visual changes. Focused tests.
**Milestone 2:** Use current actual rendered dashboard local Chromium to check novice flow, 320/375px, desktop, keyboard/copy, long Unicode names, inactive/unknown Working; compare source and screenshots. Run final focused/full gate after cleanup.

## Failure cases and verification
Unconnected host, no Project, changed Project ID, source preview failing, draft-save vs publish, fresh chat on mobile, copied misleading prompt. Focused control-panel tests/typecheck, current `test:dashboard:local` prerequisite, `corepack pnpm check:architecture`, fresh `corepack pnpm check` and exact fixture cleanup.

## Acceptance
- [ ] Nontechnical prompt asks product questions, not architecture questions, and respects current Project.
- [ ] Direct Working link isn't exposed; unverified code/queued Live not misrepresented.
- [ ] UI stays accessible/responsive and uses current Guide/copy owners.
- [ ] No backend calls, wizard or persistent state from copy action.
- [ ] Relevant local browser and deterministic checks passed and documented.

## Stop condition / report
Stop after copy/handoff improvement; no client-install SDK work. Report changed prompts/Guide text, exact identity/escape/unknown-state tests, browser evidence and no-technical-interview measure, cleanup, and Task 398 handoff.
