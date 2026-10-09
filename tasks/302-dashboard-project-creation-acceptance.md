# Task 302 — Dashboard-Only Project Creation Integrated Acceptance

**Status:** Queued — execute after Task 301.
**Priority:** P0
**Parent:** [296 — Dashboard Project Creation and Human/Agent Boundary Plan](296-dashboard-project-creation-plan.md)
**Depends on:** Tasks 297–301.
**Successor:** [353 — Editable semantic theme](353-editable-semantic-theme-foundation.md) under [352 — Design-system plan](352-vibeeasy-design-system-plan.md), then Tasks 354–359, then late Task 37 API audit. This changes handoff order only; design implementation is not part of Task 302.

## Type
Integrated acceptance task. Architecture/product defects route to the smallest owning follow-up, then acceptance reruns.

## Goal
Prove the final human-create → assistant-continue model across dashboard, Platform, MCP and all four starters.

## Scenario A — empty human account
Real dashboard session/browser: no Projects; primary CTA New Project; Guide secondary; no prompt tells assistant to create a Project.

## Scenario B — create starter matrix
Exercise App, Basic, Website and Game with representative capability choices.
Prove catalog explanation, name validation, idea exclusion from request, database policy, coming-later presentation, one atomic request, success prompt, Project list visibility, and no Sandbox/provider side effect from creation.

Minimum matrix:
```text
App
→ DB required/on
→ Accounts required/included
→ ordinary App-owned signup enabled by default, consistent with completed Task 346
→ no Accounts form toggle

Basic
→ DB off
→ Accounts unavailable

Website
→ DB on (proves optional initial DB selection)
→ Accounts unavailable

Game
→ DB off
→ Accounts unavailable
→ Multiplayer Coming later
```

## Scenario C — response loss
Inject current dashboard mutation failure around committed creation. UI must inspect authoritative Projects and avoid duplicate/lost capability selection.

## Scenario D — agent boundary
Real MCP discovery/auth:
```text
projects.create absent
agent lists Projects
no Project → model-visible dashboard instruction
existing Project → agent selects/continues
projects.database.enable remains
```
Direct bearer/general REST creation fails while dashboard-session creation succeeds.

## Scenario E — handoff
Use copied success prompt in provider-neutral MCP/agent harness or highest-fidelity deterministic fixture. Agent must not create a second Project; it must search/select existing Project, inspect source/brief and continue.

## Scenario F — agent capability evolution
On an existing DB-disabled Project, request a feature needing shared persistence. Prove supported workflow can call `projects.database.enable` and continue source edits without recreating Project.

## Accessibility
Desktop/mobile, keyboard-only, light/dark, focus transitions, errors, copy feedback.

## Cleanup
Use exact owned cleanup. Creation itself should leave no provider resources.

## Design-system and Task 37 handoff
On pass, Task 353 becomes the next executable under parent 352. Preserve this task's feature/behavior evidence during the presentation-only sequence 353–359. Task 359 then hands off to Task 37 against the final machine surface. Do not add rail/theme implementation or additional design acceptance to Task 302 itself.

## Acceptance criteria
- [ ] empty-state creation UX works;
- [ ] four starters have correct explanations/policies;
- [ ] initial DB selection is atomic;
- [ ] App Accounts is shown as included/required with ordinary App-owned signup enabled by default and cannot be toggled off;
- [ ] Game Multiplayer coming-later item is presentation-only;
- [ ] creation itself causes no compute/provider effects;
- [ ] lost response does not duplicate or lose selection;
- [ ] MCP/general bearer creation unavailable;
- [ ] dashboard session creation works;
- [ ] handoff prompt leads agent to existing Project;
- [ ] agent can enable capabilities later;
- [ ] mobile/keyboard/light/dark pass;
- [ ] full gates pass;
- [ ] handoff identifies Task 353 next and Task 37 after design acceptance 359.

## Stop condition
Stop when dashboard-only creation and agent-existing-Project development are integrated and proven.

## Completion report
```text
Empty-account UX:
Starter matrix:
Initial capabilities:
Coming-later UI:
No-side-effect creation proof:
Lost-response recovery:
MCP tool inventory:
Bearer rejection:
Dashboard session creation:
Handoff agent behavior:
Agent DB-enable evolution:
Accessibility/mobile:
Cleanup:
Full gates:
Design-system / later Task 37 handoff:
Failures retained:
```