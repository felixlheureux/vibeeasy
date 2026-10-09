# Task 299 — Dashboard New Project Flow

**Status:** Queued — execute after Task 298.
**Priority:** P0
**Parent:** [296 — Dashboard Project Creation and Human/Agent Boundary Plan](296-dashboard-project-creation-plan.md)
**Depends on:** Tasks 297–298.
**Successor:** [300 — Post-Create Assistant Handoff and Projects/Guide Integration](300-project-creation-handoff.md)

## Goal
Implement the dedicated `/projects/new` human creation experience using the server-owned catalog and atomic creation API.

## UX structure — locked
Use a dedicated page, not a modal.
Three compact steps:
```text
1 Choose a starter
2 Name your Project + optional idea
3 Capabilities + summary + Create Project
```

## Step 1 — starter
Render exactly the selectable catalog returned by Task 297.
Cards show name, short description, best-for copy, and optional Technical details disclosure.
Primary copy is non-technical. Legacy Starter is retired by Task 351 and must never render.

## Step 2 — name + idea
`name` uses canonical shared validation through TanStack Form.
Add browser-local optional field `What do you want to build?`.

Idea constraints:
```text
bounded length
not persisted
not sent in creation request
not URL/search state
not analytics/telemetry payload
not written to PROJECT.md
```

## Step 3 — capabilities
For v1, Database is the only user-configurable capability at creation.

```text
App
  Database on + required/locked
  Accounts on + included/locked
  Public signup closed by default; explain that an assistant can change this later

Basic
  Database off by default, may enable
  Accounts unavailable

Website
  Database off by default, may enable
  Accounts unavailable

Game
  Database off by default, may enable
  Accounts unavailable
  Multiplayer — Coming later
```

Accounts and Multiplayer are not form fields. App Accounts is included truth from the catalog; Game Multiplayer is disabled presentation-only roadmap copy. Neither enters the creation mutation payload.

## Summary/Create
Show Project name, Starter, Database on/off, and for App a read-only "Accounts included" summary. One Create Project button sends exactly one atomic mutation.
Pending prevents duplicate submission. Server errors preserve user input.
Unknown/lost response must inspect authoritative Projects before retry.

## State ownership
```text
form values → TanStack Form
catalog → TanStack Query
creation mutation → TanStack Query mutation
idea → local/form state only
no Zustand
```

## Visual/accessibility
Use current compact Vega/shadcn dashboard direction. No huge cards/whitespace. Clear selected state, keyboard operation, focus visibility, mobile reflow, light/dark.

## Testing
Prove catalog loading/error; starter selection; invalid name no request; idea excluded from API body; App DB locked; optional DB toggles; coming-later absent from payload; single submission; server error preservation; mobile/reflow/light/dark.

## Acceptance criteria
- [ ] `/projects/new` exists as a dedicated flow;
- [ ] options come from server catalog;
- [ ] three-step flow is concise and accessible;
- [ ] idea is transient and never sent/persisted;
- [ ] DB behavior follows server policy;
- [ ] coming-later capabilities are impossible to submit;
- [ ] create sends one atomic request;
- [ ] responsive/browser/accessibility proof passes;
- [ ] full deterministic gate passes.

## Stop condition
Stop when creation reaches confirmed server success. Task 300 owns post-create success/handoff and Guide/landing integration.

## Non-goals
```text
No assistant selector
No embedded chat
No LLM starter recommendation
No auto-start Sandbox
No Guide rewrite
No MCP removal
```

## Completion report
```text
Route:
Catalog consumption:
Form/state ownership:
Starter cards:
Capabilities UI:
Coming-later UI:
Idea privacy:
Mutation behavior:
Accessibility/mobile:
Tests:
Full gate:
Deviations:
```
## Account creation is not part of this wizard

App Accounts means authentication is included; users register in the App itself, independently in Working and Live. Baseline public signup is open and its policy is source-owned. The wizard creates no application user, password, Working runtime or Live D1. Preserve the atomic Project creation intent; no dashboard enrollment copy.
