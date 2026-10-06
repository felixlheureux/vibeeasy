# Task 266 — Ongoing Guide and Prompt Recipes

**Status:** Queued — execute after Task 265.

**Priority:** P0 — closed-beta usability.

**Basis:** [Dashboard UI/UX Foundation discussion](../discussions/dashboard-ui-ux-foundation.md)

**Depends on:** [265 — Compact Top Navigation Dashboard Shell](265-compact-top-navigation-dashboard-shell.md), completed onboarding Tasks 157–158, and the current MCP operating contract.

**Successor:** [267 — Account and Appearance Foundation](267-dashboard-account-and-appearance.md).

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome:
    evolve Getting started into a persistent non-technical Guide that teaches
    first-time setup and repeat VibeEasy workflows with copyable prompts
[x] one dashboard content/navigation feature
[x] one typed guide/prompt catalog
[x] no new backend capability
[x] <=3 milestones
[x] one reviewable frontend PR
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Current route/content:

~~~text
/_dashboard/getting-started
→ GettingStarted component
→ assistantGuides typed catalog
→ connection URL
→ starter prompt
→ four-step onboarding
~~~

Current Guide is primarily installation-oriented.

Primary files:

~~~text
apps/control-panel/src/routes/_dashboard.getting-started.tsx
apps/control-panel/src/features/getting-started/getting-started.tsx
apps/control-panel/src/features/getting-started/guides.ts
docs/agent-interface.md
Task 158 completion evidence
~~~

Task 265 changes the global navigation label to Guide. This task owns actual Guide content/route behavior.

## B. Product model — locked

Guide is an ongoing usage surface, not only first-run onboarding.

Target information architecture:

~~~text
Guide

Start
→ Connect your AI assistant
→ Start your first app

Build
→ Start a new Project
→ Continue an existing Project
→ Ask for a change
→ Review your Working app

Live
→ Understand Working vs Live
→ Check whether an update is live

Help
→ I cannot find my Project
→ My Working app is resting
→ My app did not update
→ I changed chats/computers
~~~

Content is written for a non-technical user.

Do not teach internal architecture/tool names.

## C. Route/navigation decision

Prefer canonical route:

~~~text
/guide
~~~

The old /getting-started route may internally redirect to /guide if preserving existing bookmarks/links is useful and consistent with Router conventions.

Do not keep two independent content routes.

Task 265 global Guide link targets the canonical route.

## D. Prompt recipe model

Add one typed readonly recipe catalog with semantic IDs and categories.

At minimum:

### Find/continue

~~~text
Show me my VibeEasy Projects and help me choose which one to continue.
~~~

### Continue known Project

~~~text
Continue working on my VibeEasy Project "<name>".
Read the Project brief and current app first, then ask me what I want to change.
~~~

### Start new Project

~~~text
Create a new VibeEasy app for <idea>.
Ask only the questions you need for the first useful version, then build it and show me the Working app.
~~~

### Make a change

~~~text
Open my VibeEasy Project "<name>" and change <what I want changed>.
Keep the Working app usable while you work and tell me when the change is ready to review.
~~~

### Check Live state

~~~text
Check whether the latest version of "<name>" is live.
If it is still updating or failed, explain that in plain language.
~~~

These are product-copy recipes, not hidden system instructions.

Keep them aligned with docs/agent-interface.md and MCP server instructions. If the operating contract differs, fix the Guide copy to match truth; do not invent a dashboard-only workflow.

## E. How VibeEasy works mental model

Use one compact explanation:

~~~text
1. Talk to your AI assistant
2. Watch the Working app change
3. VibeEasy saves/releases stable work
4. Share the Live app
~~~

Exact wording must remain truthful to current checkpoint/release behavior.

Do not explain MCP, workspace.ensure, workspace.checkpoint, Sandbox, Vite, HMR or Cloudflare.

## F. Assistant connection guidance

Preserve the existing typed assistant guide catalog and official source links.

Requirements:

~~~text
ChatGPT / Claude / Gemini / Other remain explicit
availability wording remains truthful
connection URL remains copyable only in the relevant setup section
setup source/review date remains secondary
connection is not Project creation
dashboard sign-in is not assistant authorization
~~~

Do not claim live interoperability solely because a vendor documents remote connectors.

## G. UX / visual design

Guide should look like compact product help, not a long documentation page.

Prefer:

~~~text
clear section headings
small description text
compact cards/disclosures only where useful
copy buttons beside prompts/URLs
short examples
progressive disclosure for advanced setup details
~~~

Avoid giant onboarding hero treatment, one enormous numbered timeline for every visit, dense technical prose, nested cards or a wall of prompts.

Suggested desktop structure:

~~~text
Guide title + short intro
Start / Build / Live / Help local navigation when useful
section content
~~~

Do not introduce a second global navigation system.

## H. Discoverability / feedback

Every copy action provides local visible feedback:

~~~text
Copy prompt
→ Copied
~~~

Copy failure remains inline.

Help answers end with an actionable next step.

Example:

~~~text
Working app is resting
→ Continue building in your AI assistant. It will start the Working app when needed.
~~~

## I. State ownership

~~~text
Guide section selection if URL-worthy → Router search state
selected assistant → local React state
copy feedback → local React state
guide/prompt content → typed readonly catalog
no server/product state in Zustand
~~~

No persisted onboarding-complete truth.

---

# Prohibited shortcuts

Do not:

~~~text
create separate Help and Guide destinations
duplicate MCP server instructions verbatim
tell users to call MCP tool names
claim connector support not backed by current docs/acceptance
store onboarding-complete flags
add AI chat to dashboard
add Project creation form
add technical architecture diagrams
duplicate prompt copy across components
~~~

---

## Goal

Turn Getting started into a persistent Guide that helps beta users connect an assistant, start/continue Projects, understand Working vs Live, and recover from common confusion using clear copyable prompts.

## Why now

The closed beta should test the product without Félix manually teaching every tester how to phrase requests or resume work. The dashboard already has installation guidance; this task turns it into an ongoing non-technical usage aid.

## Required context

Read:

~~~text
AGENTS.md
docs/control-panel-frontend.md
docs/agent-interface.md
docs/testing.md
discussions/dashboard-ui-ux-foundation.md
tasks/CLOSED_BETA.md
Task 158 completion evidence
tasks/265-compact-top-navigation-dashboard-shell.md
apps/control-panel/src/features/getting-started/**
apps/control-panel/src/routes/_dashboard.getting-started.tsx
current MCP server instructions/playbook
~~~

## Locked decisions

~~~text
Guide replaces Getting started as global product label
one canonical Guide content source
prompt recipes are goal-oriented, not tool-oriented
Working/Live vocabulary matches Tasks 261–264
connection guidance remains vendor-specific but business logic remains shared
no dashboard chat/create workflow
~~~

## Scope

### Expected to change

~~~text
Guide route
GettingStarted component refactor/rename
typed assistant/prompt guide catalog
copy feedback/presentation
focused Guide tests
~~~

### May change if required

~~~text
old route redirect
small in-page navigation composition
docs/control-panel-frontend.md
~~~

### Do not change

~~~text
MCP business/tool semantics
OAuth/auth flows
Projects creation backend
Working/Live implementation
global shell beyond Task-265 integration
~~~

# Engineering proof obligations

Prove:

~~~text
new user
→ can find connection setup
→ can copy connection URL and starter prompt

existing user
→ can find continue/start/change/live-check recipes without setup dominating page

prompt copy
→ exact catalog content
→ local Copied feedback
→ no tool names/internal IDs

Working vs Live help
→ matches actual Project UX

assistant selection
→ documented availability/source remains visible
→ changing selection clears stale feedback

mobile
→ Guide readable and copy actions reachable

keyboard
→ all sections/copy/disclosures accessible
~~~

## Implementation playbook

### Milestone 1 — route/catalog

Establish canonical Guide route and typed guide/recipe content aligned with the agent-interface contract.

### Milestone 2 — compact ongoing-help UI

Restructure first-run onboarding into Start/Build/Live/Help sections with reusable copy affordances.

### Milestone 3 — browser/accessibility proof

Verify first-time and returning-user paths, copy feedback, vendor selection, Working/Live help and mobile/keyboard use.

# Verification

~~~bash
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm test:dashboard:local
corepack pnpm docs:check
corepack pnpm check
git diff --check
~~~

# Acceptance criteria

- [ ] Guide is the canonical global help/onboarding destination;
- [ ] first-time connection guidance remains complete and truthful;
- [ ] recurring start/continue/change/live-check workflows have copyable prompt recipes;
- [ ] Working/Live explanations match the current product;
- [ ] normal Guide copy contains no MCP/tool/provider jargon;
- [ ] copy/error feedback is local and accessible;
- [ ] desktop/mobile/keyboard browser proof passes;
- [ ] full deterministic gate passes.

# Stop condition

Stop when a beta tester can learn how to use VibeEasy repeatedly without a separate technical manual. Do not add AI chat, Project creation forms or support-ticket infrastructure.

# Non-goals

~~~text
No embedded AI chat
No technical API docs replacement
No support ticket system
No user onboarding analytics
No Project creation form
~~~

# Completion report

Append:

~~~text
Implemented:
Route/navigation:
Guide information architecture:
Prompt catalog:
Assistant setup preservation:
Working/Live guidance:
Accessibility/mobile evidence:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
~~~
