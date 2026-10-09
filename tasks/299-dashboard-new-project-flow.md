# Task 299 — Dashboard New Project Flow

**Status:** Complete 2026-10-09 — dedicated flow, focused/browser proof and fresh full gate passed. Next executable: Task 300.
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
  Public signup open by default in application source; an assistant can change the source-owned policy later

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
- [x] `/projects/new` exists as a dedicated flow;
- [x] options come from server catalog;
- [x] three-step flow is concise and accessible;
- [x] idea is transient and never sent/persisted;
- [x] DB behavior follows server policy;
- [x] coming-later capabilities are impossible to submit;
- [x] create sends one atomic request;
- [x] responsive/browser/accessibility proof passes;
- [x] full deterministic gate passes.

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


## Implementation and validation evidence

Docs impact: control-panel-frontend.md and testing.md for the dedicated flow and
its explicit fixture/browser proof. No capability/service/provider architecture
change; the existing session-only ProjectsService remains authoritative.

Research: pinned TanStack Form/Query with shared Zod Standard Schema validation
and explicit no-retry mutation; current official [Form validation](https://tanstack.com/form/latest/docs/framework/react/guides/validation)
and [Query mutation reference](https://tanstack.com/query/latest/docs/framework/react/reference/useMutation)
reviewed against installed types. Cloudflare [HTTP service binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/http/)
and [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/)
reviewed; retained generated Env, local compatibility date/bindings and streamed
bounded Platform responses. No package/config/provider upgrade.

First focused failure: seven flow cases passed; four fixture assertions failed.
Loading was checked before async Router/auth startup, and inspection list fixtures
omitted the canonical object/url envelope. Corrected those fixtures; unchanged
product recovery then passed. Architecture check caught a helper outside browser
src and an ad hoc invalidation key; moved the fixture under the feature and added
a canonical scoped list-prefix key. Typecheck caught Headers.keys in a new test;
reused forEach supported by the configured Worker types. No clocks/retries changed.

Chromium evidence: four starters × 1280/375/320px × light/dark passed keyboard
radio/focus visibility, step/error focus, validation, summaries, required/optional
Database, one exact request and no idea fields/storage/search. HTTP fixtures only;
real BFF/PostgreSQL admission is independently covered by deterministic owners.
Owned browser/context closed in finally. No real Project/provider resource created.

Final-gate checkpoint: question is whether the clean UI/catalog mapping preserves
all deterministic owners and production builds. Focused Form/BFF and actual
Chromium proof supply new evidence; a cheaper focused run cannot establish the
required full gate. Target: exact corepack pnpm check --summarize, fresh repository
graph with local Docker/Testcontainers. No cloud deployment/reset. Stop the owned
Vite server first; test owners clean isolated DB/runtime fixtures. Retain standard
ignored Turbo summaries as evidence; remove any temporary transcript/probes.


## Completion report

- Route: dedicated authenticated `/projects/new`; shell labels New Project and
  retains Projects navigation. Stops at confirmed server success.
- Catalog consumption: scoped Query reads exact cookie-only `/api/project-creation`
  BFF → existing `/v1/control-panel/project-creation`; renders only returned entries.
  Loading, error/retry, empty and expired-session states remain distinct.
- Form/state ownership: TanStack Form 1.33.5 owns values/validation/submission with
  canonical shared Zod name/create schemas; Query 5.104.0 owns catalog/mutation.
  Local React owns step/outcome presentation; no Zustand or persistent flow state.
- Starter cards: compact two-column/one-column radio cards with keyboard selected
  state, server description/best-for and native Technical details disclosures.
- Capabilities UI: Database is the only capability field. Server defaults apply
  on selection and required policy locks On; App Accounts is read-only included
  truth with application-owned open registration. No application user is created.
- Coming-later UI: only returned catalog roadmap copy; Game Multiplayer has no
  control or mutation field. No invented optional capabilities.
- Idea privacy: bounded 2,000-character UI-only Form field, explicit exclusion
  from mutation variables/body, URL/storage/reporting/source. Cleared on confirmed
  creation or route/account teardown; safe server failures retain it.
- Mutation behavior: one canonical name/template/database_enabled request, Form
  pending plus synchronous admission block duplicate sends. Confirmed resource
  validates public identity/name/DB state, updates scoped cache and invalidates lists.
  Unknown/mismatched acknowledgements block replay until explicit name inspection.
  Failed/incomplete searches remain unknown; a match links to inspection without
  fabricating success. A complete absence permits an explicit later attempt.
  Abort/account fencing discards late UI/cache writes and does not claim rollback.
- Accessibility/mobile: real Chromium passed all four starters at 1280/375/320px
  in light/dark; radio keyboard/focus visibility, step/error focus, mobile reflow,
  invalid-name rejection, summary, exact submission and idea privacy. HTTP fixtures
  are UI evidence only; actual backend admission retains separate integration proof.
- Tests: focused UI 16/16 and BFF 42/42 passed; dashboard typecheck, architecture,
  conventions, docs and formatting passed. Full dashboard suite passed 200/200.
- Full gate: exact `corepack pnpm check --summarize` passed 32/32 tasks, zero cached,
  1,844 reported tests, 3m8.693s. Standard ignored Turbo evidence:
  `.turbo/runs/3KShdXMlkBlzUtQphEe7OwzYTMw.json`.
- Docs impact: updated control-panel-frontend.md and testing.md for the implemented
  flow, state/privacy/recovery ownership and explicit local browser proof.
- Provider tests: no hosted/provider execution or deployment; fresh local
  PostgreSQL/Worker/runtime deterministic owners passed. Task 302 owns later
  integrated hosted/browser/MCP acceptance after the creation cutover.
- Debug residues: removed temporary gate transcript; owned Vite server and browser
  contexts stopped/closed. Standard ignored Turbo summaries/logs retained as normal
  validation evidence. No Project/provider resources created; normal test-owner
  teardown completed. Tracked/untracked diff contains intentional changes only.
- Deviations: stale closed-signup line reconciled to the explicit Task-346 App-owned
  open-signup baseline. No scope expansion; success handoff, Projects/Guide entry
  points and agent/general REST removal remain Tasks 300–301. Next executable: 300.
