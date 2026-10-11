# Task 397 — Plain-Language Dashboard Project Handoff and Guide

**Status:** Queued after 396 and Sentry. **Priority:** P1. **Parent:** 394. **Successor:** 398.
**Prerequisite:** Tasks 407–409 already own the dual-method setup and distinct new/continue prompts. Task 397 is a **later copy-quality pass** on these existing interfaces; it must not implement the choice again.

## Task-size gate
One outcome: existing Project handoff and Guide communicate the right first/next action to nontechnical users. One frontend content/composition boundary and local browser test; two milestones. No new wizard, auth state, onboarding service or page.

## Engineering-quality gate
**A — authoritative path:** `apps/control-panel/src/features/getting-started/project-prompt.ts` owns distinct **new-Project (no ID)** and **continue existing exact-ID** prompt builders after Task407, `features/project-creation` owns the **Let my AI set it up / Choose the setup myself** route from Task408, `guides.ts` owns provider connection details and `guide.tsx` / current shared controls render. Actual `ProjectsService`/authenticated Project read alone proves whether the agent later created a Project; copying a prompt proves nothing.
**B — reuse:** Completed Tasks 157/158, 266, 360–368, 378, 400 and 407–409; preserve current two-branch UI, manual Form, shared provider guides and both prompt builders. No second prompt registry, framework-specific prompts, third-party onboarding package or new wizard.
**C — state/races:** Copying **either** prompt doesn't create/connect/start/save/deploy. Later authorized MCP may create one Project, confirmed only by real Project list/ID; manual already-created Project must never be recreated by an agent. Current account/route switches fence copy feedback; failed/stale reads are not empty and can't authorize new Project.
**D — trust/privacy:** Escape Project name/idea as untrusted user data, never treat idea as API instructions; no credentials, raw preview URL or direct client URL in prompt. Working is viewed by human in dashboard, agent tests via browser. Agents may decide when to checkpoint without extra confirmation; manual checkpoints save and queue production, while queued is not Live.
**E — UX research:** Progressive disclosure and contextual next actions suit novice users better than forced technical setup. Use existing Guide and selected Project panel; host-specific menu paths only after current official validation. https://www.nngroup.com/articles/progressive-disclosure/ ; https://www.nngroup.com/articles/empty-state-interface-design/ ; https://developers.openai.com/plugins/deploy/connect-chatgpt .
**F — ownership:** Reuse frontend design tokens, `@vibeeasy/config/browser` host URLs, present Query/Router/CopyBlock. No stored progress, new polling, timeouts or flags.
**G — tests:** prompt identity/escaping and copy, no false connected status; real compiled Chromium desktop/mobile width, keyboard and focus, existing BFF/Auth/Project flow. No backend changes.

## Goal
A nontechnical user can either **let the AI configure/create** the Project or **configure it manually then have AI build it**; both paths give a clear next action and Working review, without unneeded technical questions, fabricated connections/creations or release approval.

## Required context / map
Read `AGENTS.md`, `apps/control-panel/AGENTS.md`, `docs/README.md`, `docs/first-project-experience.md`, `docs/control-panel-frontend.md`, `docs/design-system.md`, `docs/agent-interface.md`, `docs/testing.md`, `docs/debugging.md`, Tasks 395–396 and implemented 407–409. Inspect both actual prompt builders, method selector, Guide and CopyBlock before editing.

## Locked scope
Short user-first copy for **both** methods: AI setup asks explicitly to create **one included Project** without invented preexisting public ID; manual route supplies the exact already-created ID and forbids a duplicate. Both ask necessary product/appearance questions, make routine technical decisions, inspect source, build/verify, direct human to private Working in dashboard and distinguish confirmed Live from unverified or queued. Preserve Task400 verified provider links and eligibility. Do not reimplement Task407/408 or add another surface.

## Implementation playbook
**Milestone 1:** Audit current Task407/408/409 prompt/Guide against Task395 novice findings; refine only misleading/duplicated copy, keep new prompt ID-free and manual continuation exact-ID, preserve escaped idea and no connection/prepaid-approval claims. Focused tests.
**Milestone 2:** Inspect both live existing routes in compiled dashboard local Chromium at 320/375px and desktop for keyboard/copy/focus, long Unicode names, provider eligibility and empty return after AI prompt. Don't change manual Form or duplicate Task409 acceptance; run selected and fresh full tests.

## Failure cases and verification
Unconnected host, copied AI prompt but no Project, full quota/unentitled starter, manual existing ID, changed ID, preview failure, draft-save versus publish, new chat/mobile and clipboard denial. Keep errors truthful; component tests don't claim real MCP creation proof.

## Acceptance
- [ ] **New AI-create (no ID)** and **manual existing-ID** prompts both ask product questions, preserve entitlement/no-charge rules and never spur unintended duplicate creation.
- [ ] Direct Working link isn't exposed; unverified code/queued Live not misrepresented.
- [ ] UI stays accessible/responsive and uses current Guide/copy owners.
- [ ] No backend calls, wizard or persistent state from copy action.
- [ ] Relevant local browser and deterministic checks passed and documented.

## Stop condition / report
Stop after copy/handoff improvement; no client-install SDK work. Report changed prompts/Guide text, exact identity/escape/unknown-state tests, browser evidence and no-technical-interview measure, cleanup, and Task 398 handoff.
