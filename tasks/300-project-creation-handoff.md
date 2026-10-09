# Task 300 — Post-Create Assistant Handoff and Projects/Guide Integration

**Status:** Complete — 2026-10-09.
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
- [x] successful creation ends with useful handoff state;
- [x] one typed prompt builder owns copy;
- [x] idea is transient and not persisted;
- [x] refresh falls back safely;
- [x] Projects page exposes New Project clearly;
- [x] empty account prioritizes dashboard creation;
- [x] Guide teaches dashboard-first creation;
- [x] no onboarding flag added;
- [x] browser/accessibility/full gate pass.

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

## Execution notes (2026-10-09)

Authoritative path: dashboard creation acknowledgement → local handoff; refresh →
existing account-scoped Project read. PostgreSQL remains durable identity/capability
truth. Reuses CopyBlock, Router and scoped Query; no provider or source mutation.
Idea is untrusted verbatim component state, excluded from transport/cache/storage/
URL; canonical Project ID alone identifies refresh. No automatic mutation retry,
onboarding flag or agent API removal. Docs impact: control-panel-frontend.md +
testing.md. No material external API/dependency behavior changed.

First focused command accidentally forwarded `--` and ran the full dashboard
owner: 198/200 passed; obsolete heading/empty-URL expectations failed. Typecheck
caught required search/optional-prop framing and a ReadError label; corrected
using the existing optional typed Router search and resource vocabulary.
Next focused run: 32/33 passed; new DOM assertion searched the whole document and
found the existing theme script. Scoped assertion to the actual prompt element;
this proves untrusted idea cannot create markup without disputing owned scripts.
No product clock, trust rule or coverage reduction. All fixtures local and owned.

Browser acceptance question: does real Chromium preserve keyboard focus/copy,
refresh privacy and 320px reflow in light/dark? Focused component/type checks
establish state contracts; they cannot establish actual browser layout/clipboard.
Run extended tests/local/project-creation-ui.ts against owned dev:dashboard, four
starters × three widths × two themes; HTTP fixtures only, no provider resources.
Cleanup: finally closes contexts/browser; stop owned Vite before the full gate.

Focused final UI proof passed 33/33; dashboard typecheck, docs and architecture
passed. Initial browser/runtime attempts were denied by the sandbox (local port
binding and Chromium Mach bootstrap), before product assertions. Repeated the same
commands with reviewed local-execution access; Chromium passed the matrix. Final
browser refinement reapplies dark appearance after refresh and adds actual empty/
populated Projects and Guide CTA assertions; no product change or extra resources.

Full-gate checkpoint: question is whether the clean UI/Router change preserves all
deterministic owners. Affected proofs are green; no provider behavior changed.
Run corepack pnpm check --summarize freshly against local Docker/Testcontainers,
with no external SaaS effects. Cheaper focused checks cannot prove required full
coverage. Stop owned dashboard first to release its port; fixtures own teardown.
Retain standard ignored Turbo summaries as evidence; remove temporary transcripts.


## Completion evidence

- Prompt owner: typed `features/getting-started/project-prompt.ts`, reused by
  creation handoff and compatible Guide/start recipes. Exact idea and generic copy
  are tested; idea is preserved verbatim and rendered as text.
- Success: Project name, selected server-catalog starter name, returned Database
  state, Copy prompt, Open Project and Guide. Heading receives focus; copy feedback
  reuses the accessible local CopyBlock with manual-copy fallback.
- Refresh: canonical Project ID alone enters validated Router search. Authorized
  account-scoped Project read reconstructs a generic prompt; no creation replay.
  Idea and selected starter presentation are transient, never persisted. Refresh
  delegates current-starter inspection to the assistant rather than guessing it.
- Projects/Guide: New Project in populated/empty states; empty accounts place it
  ahead of setup with Guide secondary. Guide teaches dashboard creation → handoff
  → existing-Project continuation; continue/change/review/Live recipes retained.
  No onboarding flag, source write, embedded chat or agent API removal.
- Focused tests: 33/33 across creation, Guide and Projects; dashboard typechecks,
  docs and architecture checks passed. New regression proves exact raw idea,
  copy failure/success, Open Project/Guide links, fresh-mount generic fallback and
  one creation write, with no browser storage.
- Chromium: four starters × desktop/375px/320px × light/dark passed; real keyboard
  selection/validation/focus/copy, summary, refresh privacy/no replay and reflow.
  Additional empty/populated Projects and Guide entry checks passed. HTTP fixtures
  only; no backend/provider acceptance claim. Context/browser closed in finally;
  owned dashboard Vite stopped before the gate.
- Fresh full gate: `corepack pnpm check --summarize` passed 32/32 tasks, zero
  cached, 1,845 reported Vitest tests, 3m8.51s. Standard ignored summary:
  `.turbo/runs/3KSjkYMxdfWHAb4oszaOiJ7g0bM.json`.
- Docs impact: updated control-panel-frontend.md and testing.md for handoff,
  identity-only refresh, dashboard-first entry and presentation proof.
- Debug residues: removed the exact temporary focused/browser/gate transcripts
  after recording bounded evidence. Normal ignored Turbo logs/summaries retained
  as validation evidence. Tracked/untracked diff reviewed; no temporary probes,
  bypasses, secrets, changed clocks or owned cloud resources. Local test fixtures
  use normal teardown; owned browser and server stopped.
- Deviations: none. Task 301 owns agent/general-bearer creation removal; Task 302
  owns integrated hosted browser/MCP/AX cutover acceptance. Next executable: 301.
