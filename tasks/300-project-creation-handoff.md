# Task 300 — Post-Create Assistant Handoff and Projects/Guide Integration

**Status:** Queued — execute after Task 299.
**Priority:** P0
**Parent:** [296 — Dashboard Project Creation and Human/Agent Boundary Plan](296-dashboard-project-creation-plan.md)
**Depends on:** Task 299 working creation flow.
**Successor:** [301 — Remove Agent Project Creation and Rewrite MCP Operating Contract](301-remove-agent-project-creation.md)

## Goal
Make Project creation end with a clear human-to-assistant handoff and update Projects/Guide entry points to the dashboard-first creation model.

## Success state
After confirmed creation show Project name, starter name, database summary, assistant handoff prompt, Copy prompt, Open Project and Guide.
Do not immediately dump the user into an untouched Overview.

## Prompt owner
Create one typed prompt builder shared by creation success and compatible Guide/start surfaces. Do not duplicate prompt strings.

With idea:
```text
Continue working on my VibeEasy Project "<name>".
The Project already exists.

I want to build <idea>.

Inspect the Project and current starter first.
Ask only the questions needed for the first useful version,
then build it and show me the Working app.
```

Without idea:
```text
Continue working on my VibeEasy Project "<name>".
The Project already exists.

Inspect the Project and current starter first.
Ask me what I want to build, then ask only the questions
needed for the first useful version.
Build it and show me the Working app.
```

The idea remains untrusted text and is not summarized/interpreted by dashboard code.

## Refresh behavior
If transient idea state is gone after refresh, build the generic prompt from durable Project identity. Do not persist idea just to preserve success-page refresh.

## Projects landing
Non-empty account gets a clear New Project action.
Empty account makes creation primary and keeps Guide secondary for assistant connection.
Do not store onboarding-complete state.

## Guide update
Replace assistant-create instructions with:
```text
Start a new Project
→ create it in dashboard
→ copy/paste handoff prompt
→ assistant continues existing Project
```
Keep continue/change/review Working/check Live recipes.

## Copy feedback
Use existing accessible local copy success/failure feedback.

## Testing
Prove exact idea prompt; generic refresh fallback; copy feedback; Open Project/Guide links; New Project CTA in non-empty/empty states; Guide no longer instructs assistant creation; mobile/keyboard/light/dark.

## Acceptance criteria
- [ ] successful creation ends with useful handoff state;
- [ ] one typed prompt builder owns copy;
- [ ] idea is transient and not persisted;
- [ ] refresh falls back safely;
- [ ] Projects page exposes New Project clearly;
- [ ] empty account prioritizes dashboard creation;
- [ ] Guide teaches dashboard-first creation;
- [ ] no onboarding flag added;
- [ ] browser/accessibility/full gate pass.

## Stop condition
Stop when the human creation journey hands off cleanly to an assistant. Task 301 owns agent-surface removal.

## Non-goals
```text
No embedded chat
No PROJECT.md auto-write
No MCP removal
No assistant choice during creation
```

## Completion report
```text
Prompt owner:
Idea prompt:
Generic prompt:
Refresh behavior:
Projects CTA:
Empty state:
Guide changes:
Copy/accessibility proof:
Tests:
Full gate:
Deviations:
```