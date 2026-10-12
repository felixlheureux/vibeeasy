# Task 397 — Plain-Language Dashboard Project Handoff and Guide

**Status:** Complete locally — 2026-10-11; compiled and real-local acceptance passed. **Priority:** P1. **Parent:** 394. **Successor:** 398.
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
- [x] **New AI-create (no ID)** and **manual existing-ID** prompts both ask product questions, preserve entitlement/no-charge rules and never spur unintended duplicate creation.
- [x] Direct Working link isn't exposed; unverified code/queued Live not misrepresented.
- [x] UI stays accessible/responsive and uses current Guide/copy owners.
- [x] No backend calls, wizard or persistent state from copy action.
- [x] Relevant local browser and deterministic checks passed and documented.

## Stop condition / report
Stop after copy/handoff improvement; no client-install SDK work. Report changed prompts/Guide text, exact identity/escape/unknown-state tests, browser evidence and no-technical-interview measure, cleanup, and Task 398 handoff.


## Execution record — 2026-10-11

- Initial worktree clean (`core.fsmonitor=false` avoids the unavailable local
  fsmonitor socket). Task397 is the next executable after completed 395–396;
  accepted 407–409 dual-path owners and human autonomous-checkpoint direction
  retained. No backend/provider/schema/state change.
- Authoritative path: project-prompt.ts builders → shared AssistantHandoff/CopyBlock;
  guides.ts recipes → existing Guide. Reuse current Router/Query/session ownership.
  PostgreSQL/authenticated Project reads remain truth. Copying has no atomic
  mutation, retry or external outcome; existing account/route/Project teardown
  fences clipboard feedback. Name/idea remain JSON-escaped untrusted context.
- Audit: Guide incorrectly required dashboard-only creation; both “first app”
  and “new Project” recipes actually continued an existing name. Existing-ID
  copy lacked routine-technology, browser evidence and release-state guidance.
  Correct copy in these owners; retain provider setup/eligibility, manual Form,
  all recipe IDs and existing navigation/copy controls.
- Docs impact: control-panel-frontend.md + first-project-experience.md + testing.md
  for actual copy/measurement boundaries. Agent-interface.md already owns the
  unchanged semantics from 396; no tool/contract/configuration change.
- Research: reviewed NN/G progressive-disclosure and empty-state guidance
  (task-linked official UX articles). Retain existing disclosure and contextual
  next steps. No host menu paths, SDK/protocol or provider behavior changed;
  Task400 verified provider steps/links/eligibility remain single-owned.
- Validation question: does the actual compiled copy preserve both identity
  paths, keyboard/focus, clipboard denial and narrow reflow without side effects?
  New evidence: narrow prompt/Guide mismatch audit and coherent copy correction.
  Focused component tests first; build and selected existing Guide/creation/Project
  Chromium owners under actual asset CSP then real-local first-Project and
  Account/Guide session/BFF/PostgreSQL journeys. jsdom cannot prove layout or
  real auth/DB; no cloud deployment, image build, physical reset or inference
  spend is needed. Owned browsers/preview processes and exact fixture rows use
  finally cleanup; temporary runner/captures/logs removed after bounded evidence.
- First focused run: **46/48**; actual prompt rendering/copy succeeded. First
  failing boundaries were assertions: jsdom expected multiline text without
  disabling default whitespace normalization; an unanchored “verified” query
  matched the required “unverified” guidance. Corrected exact text/status queries,
  preserving copy/no-fabricated-status checks; no product or timing correction.
  Initial production dashboard build and docs/diff checks passed.
- Focused rerun **48/48** passed. Compiled Guide and creation owners passed
  all retained desktop/mobile/reflow light/dark/copy/provider assertions. Broader
  Project-surfaces owner stopped at a preexisting stale creation fixture expecting
  no description key, while the real manual Form already sends description.
  Reconciled fixture to current shared request and preserve returned description;
  initial long-Unicode Project now includes synthetic idea for context reflow.
  No production change or assertion removal. Re-run that owner only.
- Sandbox preflight could not open local sockets (EPERM); permitted normal-access
  runs own the loopback preview and dev:local listeners. Existing launcher also
  prepared its normal local container images before readiness; no physical reset
  or customer runtime operation requested. The persistent local PostgreSQL service
  already existed and remains user-owned; fixture rows/browsers/listeners are owned.
- Compiled Chromium proof: Guide **1440/375/320/640px × light/dark** and
  two-method creation **1440/375/320/720px × light/dark** passed original owner
  assertions. Corrected Project-surfaces owner **1440/800/375/320/640px ×
  light/dark** passed, including exact-ID copy, long Unicode name/idea, provider
  restrictions, focus/clipboard denial and Working/Live state negatives.
  Inspected actual Guide desktop/mobile, AI 320px and real existing-Project
  320px captures: same disclosure/control hierarchy, readable wrapped identity
  and selectable prompt, no clipped controls or private links. Captures removed.
- Real-local first-Project journey passed: ordinary signup/login → AI copy →
  independent empty list → manual one-create → actual BFF/PostgreSQL exact-ID
  destination, reload/legacy/history/privacy and development-history proof.
  Real-local Account/Security/Appearance/Guide journey also passed, retaining
  password/session/identity isolation, mobile/reflow and literal prompt copy.
  Existing finally teardown removed exact admitted identities/Workspaces/Projects
  and closed DB clients/browser contexts. No real assistant creation, external
  installation, cloud preview/checkpoint/release or inference is claimed here.
- No-technical-interview measure: both authored prompts now request missing
  goals/users/features/appearance and delegate routine technical details; **zero
  named framework/database/hosting-choice questions** in these prompts. This is
  static copy evidence, not observed model question counts or improved usefulness.
  Task399 owns actual user-outcome/host evaluation; Task398 is next.

### Final gate preflight

Question: does the cleaned copy/fixture/docs candidate integrate across the full
retained deterministic graph? New evidence: 48/48 affected tests, actual compiled
three-owner browser passes and two real-local session/BFF/DB passes. Cheaper checks
cannot certify the repository’s type/build/DB/runtime/static dependencies. Target
fresh `corepack pnpm check`, normal-access uncached local owners and existing
disposable PostgreSQL/workerd/Live-D1 fixtures with their finally teardown. Stop
owned dev:local before this run; no deployment/provider reset/inference. Remove
temporary runner/logs/captures, inspect diff and rerun affected tests on clean code
first; gate log stays private under /tmp until bounded results are recorded.

### Completion and cleanup

- Fresh `corepack pnpm check`: **32/32 successful, zero cached, 6m26.299s**.
  Dashboard **386/386**, PostgreSQL integration **505/505**, Platform unit
  **612/612**, direct Worker **71/71**, root **337/337**; all retained Auth,
  starter, type/build/static and local App Live-D1 owners passed. Clean-candidate
  affected rerun **48/48** passed before the gate. No timeout, retry, coverage,
  concurrency, security or provider-test policy changed.
- Changed prompts: ID-free explicit one-Project creation and inspect-first
  uncertainty; exact existing-ID continuation and no replacement on read failure;
  shared missing product/appearance questions, routine technical decisions,
  source/interaction checks, unverified reporting, dashboard-only Working review
  and autonomous save/queued/confirmed-Live distinctions. Names/ideas retain
  JSON escaping. Guide creation recipes now actually create via the same builder;
  continuation reuses its builder, and reconnect/resting/release help is truthful.
- Docs impact: updated control-panel-frontend.md, first-project-experience.md and
  testing.md for these actual copy/evidence boundaries; README indices and task
  closure reconciled. Research retained the task-linked NN/G disclosure/empty-state
  guidance; provider setup/links/eligibility and dependencies unchanged.
- Debug residues: removed temporary runner, edit scripts, screenshots, private
  task logs and exact owned dev-log directory. Owned Chromium and local launcher
  stopped, listeners closed; real-local fixtures completed exact row/client
  cleanup. Reviewed tracked/untracked diff, with no temporary probes, bypasses,
  debug configuration, credentials or unresolved owned resources. Normal ignored
  build/cache/image/Wrangler outputs and preexisting PostgreSQL remain ordinary
  workflow artifacts. Earlier tasks’ resources are untouched.
- No publication, new hosted/client-installation, real model conversation or
  production/checkpoint/provider journey performed or claimed. This task’s local
  acceptance is complete; named-host adoption, actual technical-question counts
  and user-outcome comparison remain Task399/35. **Next executable: 398**;
  parent394 stays open.
