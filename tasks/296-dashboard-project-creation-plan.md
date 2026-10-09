# Task 296 — Dashboard Project Creation and Human/Agent Boundary Plan

**Type:** Parent Plan / Product Architecture + Acceptance — assign children, not this file.

**Status:** Complete — 2026-10-09; children 297–302 implemented and integrated development acceptance passed.

**Priority:** P0 — execute after Task 294 starter-family acceptance and before the late Task 37 API audit.

## Outcome

Move top-level Project creation entirely to the authenticated VibeEasy dashboard while preserving agents as powerful developers of existing Projects.

Locked product boundary:

~~~text
Human
→ creates Project
→ chooses starter
→ chooses initial supported capabilities

Agent
→ discovers/selects an existing Project
→ reads/edits/runs/tests/browser-checks it
→ enables supported capabilities when requested work needs them
→ checkpoints/releases through existing semantics
~~~

Agents must no longer create Projects.

Removing the MCP tool is insufficient by itself. Project creation must move off the general agent/OAuth REST surface and onto a control-panel session-only path.

## Children

1. [297 — Project creation catalog and template capability policy](297-project-creation-catalog-policy.md)
2. [298 — Dashboard-session-only atomic Project creation API](298-dashboard-project-creation-api.md)
3. [299 — Dashboard New Project flow](299-dashboard-new-project-flow.md)
4. [300 — Post-create assistant handoff and Projects/Guide integration](300-project-creation-handoff.md)
5. [301 — Remove agent Project creation and rewrite MCP operating contract](301-remove-agent-project-creation.md)
6. [302 — Dashboard-only Project creation integrated acceptance](302-dashboard-project-creation-acceptance.md)

## Locked creation experience

Use a dedicated route:

~~~text
/projects/new
~~~

not a crowded modal.

Creation is three compact steps plus success:

~~~text
1. Choose a starter
2. Name Project + optional "What do you want to build?"
3. Capabilities + concise summary + Create Project

success
→ Project ready
→ copy assistant handoff prompt
→ Open Project
→ Guide
~~~

Do not add a separate review step unless browser testing proves the three-step page is confusing.

## Starter choices

After Task 294, dashboard creation exposes exactly:

~~~text
App
Basic
Website
Game
~~~

Product copy explains the user's problem, not framework jargon first.

Suggested intent:

~~~text
App
Full application
Best for business tools, shared data, forms and larger interactive products.

Basic
Lightweight app
Best for calculators, utilities, demos and small interactive tools.

Website
Public website
Best for portfolios, marketing/content sites and SEO-focused pages.

Game
2D browser game
Best for arcade, platformer, top-down and puzzle games.
~~~

A secondary Technical details disclosure may name React/Astro/Phaser and relevant baseline libraries.

Task 351 retires legacy Starter before 297; only App, Basic, Website and Game remain selectable/resolvable.

## Initial capabilities

Creation may affect only real implemented capabilities.

First version:

~~~text
Database
Accounts (App only, required/included)
~~~

Expected policy:

~~~text
App
  Database required/on
  Accounts required/on
  Public signup open by default in App source; not a dashboard toggle

Basic
  Database optional/off by default
  Accounts unavailable

Website
  Database optional/off by default
  Accounts unavailable

Game
  Database optional/off by default
  Accounts unavailable
~~~

The selected initial database value is part of the atomic Project creation intent. Do not create the Project and then call database.enable as a second mutation.

## Coming-later presentation

The UI may visibly show roadmap capabilities with a clear Coming later badge, but they are presentation-only and must not be submitted or persisted.

Approved initial roadmap example:

~~~text
Game
→ Multiplayer — Coming later
  backed by deferred Task 295 direction
~~~

App User accounts is no longer roadmap copy. It is an included required App capability implemented by Tasks 278/303–310.

For App creation, show:

~~~text
✓ Database
  Included with App

✓ User accounts
  Included with App

Users register and sign in through the application.
Registration policy is application-owned; baseline signup is open.
~~~

For Basic/Website, do not invent named future capabilities merely to fill the UI. A quiet generic message is sufficient.

Coming-later entries are disabled/non-interactive, have no request field, have no backend capability row, and cannot be enabled by modifying browser payload.

Do not build a generic capability framework for roadmap copy.

## Optional idea field

The creation flow may collect:

~~~text
What do you want to build?  (optional)
~~~

This is handoff context, not durable Project metadata.

Locked behavior:

~~~text
idea stays in client creation-flow state
idea is NOT sent to Platform creation API
idea is NOT stored in projects table
idea is NOT written automatically to PROJECT.md
idea is NOT placed in URL/search params
idea is used only to generate the immediate assistant handoff prompt
~~~

If the success page is refreshed and transient idea state is gone, fall back to a generic Project prompt.

PROJECT.md remains the durable assistant-maintained development brief after work begins.

## Dashboard-only server boundary

Target path:

~~~text
browser human session
→ control-panel BFF
→ control-panel session-only Platform endpoint
→ ProjectsService.create()
~~~

General machine/agent path:

~~~text
OAuth/MCP/Bearer
→ list/search/inspect existing Projects
→ no creation operation
~~~

Control-panel creation must require the dashboard session-cookie path, reject Authorization/Bearer as creation authority, reuse ProjectsService business logic, and never trust a caller-type boolean/header supplied by the browser.

Do not fork a second ProjectsService.

## Agent behavior after removal

MCP keeps existing-Project operations and capability operations such as projects.database.enable, but removes projects.create.

When no Project matches:

~~~text
agent
→ tells user to create one in the VibeEasy dashboard
→ does not invent a replacement
→ after user creates it, list/search/select it and continue
~~~

Explicit new-app intent does not authorize Project creation because the agent has no Project-creation capability.

Agents remain allowed to add supported capabilities to an existing Project when requested work genuinely needs them.

## Project creation remains cheap

Creating a Project does NOT:

~~~text
wake/start Sandbox
install dependencies
create development DB
create production D1
checkpoint
deploy
publish
create Live candidate
~~~

It creates durable Project/template/capability intent only.

## Creation success prompt

Success must make the boundary obvious:

~~~text
Continue working on my VibeEasy Project "<name>".
The Project already exists.

I want to build <idea>.

Inspect the Project and current starter first.
Ask only the questions needed for the first useful version,
then build it and show me the Working app.
~~~

Without an idea:

~~~text
Continue working on my VibeEasy Project "<name>".
The Project already exists.

Inspect the Project and current starter first.
Ask me what I want to build, then ask only the questions
needed for the first useful version.
Build it and show me the Working app.
~~~

Do not tell the assistant to create another Project.

## Projects landing UX

Existing account:

~~~text
Projects                         [New Project]
search/filter...
~~~

Empty account:

~~~text
Build something new
Choose a starting point, then continue with your AI assistant.

[New Project]

Need to connect an assistant first?
[Open Guide]
~~~

No onboarding-complete flag.

## Guide direction

Guide must stop teaching "ask the assistant to create a Project."

New model:

~~~text
Start a new Project
→ create it in dashboard
→ copy/paste handoff prompt
→ assistant continues existing Project
~~~

Existing continue/change/Working/Live recipes remain.

## Required sequence

~~~text
294
→ 297
→ 298
→ 299
→ 300
→ 301
→ 302
→ 353–359 design-system implementation/acceptance under parent 352
→ Task 37 late API audit
→ Sentry
~~~

Task 296 is a parent and is not assigned directly.

## Parent acceptance

Done means:

~~~text
human dashboard session
→ New Project
→ starter/name/initial capability
→ atomic Project created
→ no compute/provider side effect
→ success handoff prompt

agent
→ can discover/select the Project
→ cannot create Projects
→ can enable supported capabilities on existing Projects
→ can build normally
~~~

## Non-goals

~~~text
No embedded AI chat in dashboard
No LLM-based starter recommender
No assistant selection during Project creation
No new auth/multiplayer implementation
No generic capability plugin framework
No template marketplace
No auto-start Sandbox after creation
No auto-write PROJECT.md from dashboard idea
No user-facing idempotency controls
~~~

## Completion report

Close only after Tasks 297–302 complete.

Report:

~~~text
Children completed:
Creation catalog:
Atomic capability selection:
Dashboard-only server boundary:
New Project UX:
Coming-later presentation:
Post-create prompt:
Empty/list entry points:
Guide update:
MCP create removal:
General REST create removal:
Agent empty-list behavior:
No-compute/provider proof:
Integrated browser/AX proof:
Design-system / Task 37 handoff:
~~~

## Account initialization clarification (2026-10-07)

Creating an App Project includes authentication but creates no application user. Users register and sign in through the App itself after Working readiness or a confirmed Live release. Working and Live users remain separate. Registration policy is source-owned; baseline signup is open. No dashboard enrollment, agent-issued setup code or MCP credential tool.


## Completion — 2026-10-09

Children 297–302 complete. Humans create through the session-only dashboard
Form/BFF/ProjectsService path with atomic immutable starter and supported Database
policy; App Accounts/open signup is source-owned. Creation has no compute/provider
effects. The success prompt preserves only transient idea context and guides the
assistant to an existing Project. MCP/general bearer creation is unavailable;
OAuth discovery, source development and Database enable remain functional.

[Task 302](302-dashboard-project-creation-acceptance.md) records the fresh full
gate (32/32 tasks, zero cached), real hosted four-starter matrix, committed-response
loss inspection, existing-Project MCP continuation, Chromium accessibility/privacy
matrix, development rollout/migration and verified exact cleanup. Its scripted
agent proof does not claim inference-model behavior. Earlier rollout/schema
failures remain preserved there.

Next executable: Task 353 under parent 352, followed by 354–359; Task 37 follows
design acceptance 359. No design implementation is included in this parent closure.
