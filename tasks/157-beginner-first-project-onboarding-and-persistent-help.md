# Task 157 — Beginner First-Project Onboarding and Persistent Help

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: make the control panel teach a nontechnical first-time user how to start building with VibeEasy through their AI assistant, then keep that guidance easy to find after Projects exist.

~~~text
- zero-Project onboarding + persistent getting-started/help surface
- client-specific connection guidance
- <=3 milestones
- no technical docs portal
- no browser IDE/chat
~~~

## Goal

A brand-new user who lands on https://dash.vibeeasy.dev with zero Projects should immediately understand, in plain language:

~~~text
1. choose the AI assistant they want to use;
2. connect that assistant to VibeEasy;
3. tell the assistant what they want to build;
4. return to the dashboard and see the Project appear.
~~~

After the first Project exists, Projects become the primary dashboard content, but Getting started / How to use VibeEasy remains permanently discoverable so the user can reconnect another AI client or remember the workflow later.

The control panel is for beginners first. Product language should explain outcomes and actions, not platform internals.

## Why now / dependency

Depends on Task 99 authenticated shell and Task 100 authoritative Projects list/empty-state data.

Execute before the real-LLM development-loop testing gate so the first end-to-end product test exercises the same onboarding a beta user will see.

Task 101 may land before or after this task mechanically, but the post-Phase-H real-LLM testing gate requires Task 157 to be complete.

## Required context

Read:

~~~text
tasks/TEMPLATE.md engineering-quality gate
tasks/33-control-panel-mvp.md
tasks/99-control-panel-authenticated-shell.md
tasks/100-control-panel-projects-page.md
tasks/101-control-panel-project-overview-and-preview.md
docs/control-panel-frontend.md
docs/agent-interface.md
docs/testing.md
docs/external-dependency-research.md

current MCP resource URL / OAuth discovery contract
current hosted-client interoperability evidence/tasks
current public Projects REST/query contracts
current control-panel shell/navigation conventions
~~~

## UX research to revalidate before implementation

The design should follow current evidence-based onboarding principles:

~~~text
- intentionally designed empty states explain system status, teach the immediate task, and provide direct pathways to the next action;
- contextual/in-place learning is preferred over a forced up-front product tour;
- progressive disclosure keeps advanced/rare details out of the primary beginner flow;
- ordered task lists help when a small number of actions must happen in sequence;
- task labels are short, action-oriented, and understandable without product jargon;
- completion/progress state is useful only when VibeEasy can observe it truthfully.
~~~

Reference/revalidate:

~~~text
Nielsen Norman Group — empty states / progressive disclosure / onboarding
GOV.UK Design System — task list / complete multiple tasks
current official ChatGPT MCP/app connection instructions
current official Claude MCP/connector instructions
current official Gemini MCP/tool connection instructions
MCP specification only for underlying behavior, not user-facing copy
~~~

Client setup UIs change frequently. Never copy stale menu paths from an old task or blog post without checking current official client documentation.

## Product-language contract

Primary beginner copy should prefer:

~~~text
AI assistant
Connect
Project
Build
Preview
Open
Try this prompt
Getting started
How VibeEasy works
~~~

Avoid in the default beginner path:

~~~text
MCP client
MCP endpoint
OAuth client
resource server
runtime
Sandbox
binding
provider
workspace generation
checkpoint
tool schema
transport
~~~

"MCP" may appear in a secondary explanation, but the user should not need to understand MCP to complete onboarding.

Technical values such as endpoint URLs appear only at the exact step where the selected client requires the user to copy them.

## Locked product flow

### Zero Projects

When the authoritative Projects query returns a successful empty list, the main Projects area becomes a focused onboarding experience rather than an empty table/card grid.

Conceptual flow:

~~~text
Welcome to VibeEasy

Build your first app with the AI assistant you already use.

Step 1 — Choose your AI
  [ChatGPT] [Claude] [Gemini] [Other]

Step 2 — Connect VibeEasy
  client-specific, current instructions
  one obvious action at a time
  copy connection value only if needed

Step 3 — Tell it what to build
  short example prompt
  copy prompt / open assistant when a reliable deep link exists

Step 4 — Your Project appears here
  explain that the AI creates/manages the Project through VibeEasy
  dashboard observes the authoritative Projects list
~~~

Do not show a blank Projects table above or below this onboarding merely because the list component exists.

### One or more Projects

Once Projects exist:

~~~text
Projects
  Project cards/list are primary
  Start a new Project / How to start remains available

persistent navigation/help
  Getting started
  Connect an AI assistant
  How VibeEasy works
~~~

Do not keep a giant onboarding wizard permanently expanded above existing Projects.

### Starting another Project

The primary beginner New Project / Start a Project experience should teach:

~~~text
open/select connected AI assistant
→ tell it what to build
→ AI calls VibeEasy Projects tools
→ dashboard refreshes from server truth
~~~

Do not make framework, database, region, repository, runtime, or infrastructure selection part of the novice create flow.

If a direct dashboard Project-create form remains for beta/operations, it must be secondary/advanced and must not replace the AI-first path or introduce a second business rule. Platform remains authoritative either way.

## Entry prompt alignment with Task 158

Consume the existing [MCP playbook](../docs/agent-interface.md#conversational-start-save-and-handoff). A plain-text entry prompt can say:

> Help me use VibeEasy. If I have not named a Project or asked for a new app, check my Projects and help me choose whether to continue or start one. Ask only missing questions that matter to the first useful version. Read PROJECT.md and relevant source when continuing; build and verify a useful increment, update the brief, save it, and show the actual preview.

Explicit existing/new requests should preserve that intent instead of forcing the same menu. Do not treat connection as creation intent or dashboard login as assistant authorization. Prompt text is guidance/data, never an executed dashboard action or a guarantee that a host consumes MCP server instructions. Keep preview, saved development, and publication distinct; do not imply chat/app closure saves work.

## Client-specific guides

Provide small first-party guide definitions/content for at least:

~~~text
ChatGPT
Claude
Gemini
Other MCP-compatible client
~~~

Each guide should contain only:

~~~text
display name
short plain-language intro
currently supported/available status when known
small ordered steps
exact VibeEasy values that must be copied, if any
one next action
optional Advanced details disclosure
last-reviewed/source metadata for maintainers
~~~

Do not put client setup prose independently into multiple React components.

Prefer one typed content/model boundary that presentation components render.

Do not make client capability/plan availability claims without current official evidence. If a client cannot support the required VibeEasy write-capable flow for a user's current plan/surface, say that plainly and offer another supported client rather than presenting a broken path.

## Connection status

Only show Connected, Complete, or similar status when VibeEasy has an authoritative signal that proves it.

Acceptable truthful signals may include:

~~~text
authenticated MCP authorization/grant known to the Auth boundary
recent successfully authenticated client/tool interaction if product state supports it
explicit user-completed local guide step only when labeled user-confirmed, not server-verified
~~~

Do not infer:

~~~text
client selected → connected
connection URL copied → connected
OAuth page opened → connected
Project exists → this particular client is connected
~~~

If no safe authoritative connection-status API exists for MVP, use neutral guidance without fake completion badges.

## In-context waiting state

After the user reaches "Tell your AI what to build":

~~~text
- explain that the new Project will appear automatically;
- keep Projects query/refetch behavior bounded and cancellable;
- allow an explicit Refresh action;
- do not create a high-frequency polling loop merely to make onboarding feel live;
- prefer normal focus/refetch semantics when sufficient;
- if bounded polling is justified, stop when a Project appears, user navigates away, session changes, or a reasonable window expires.
~~~

Never manufacture a local optimistic Project card.

## How VibeEasy works

Provide a tiny, persistent conceptual explanation, not a docs dump:

~~~text
You describe what you want
        ↓
Your AI builds it with VibeEasy
        ↓
VibeEasy runs a live preview
        ↓
You review it here
        ↓
Later, you can publish it
~~~

Advanced technical documentation can be linked separately.

## Architecture / state ownership

Use existing control-panel architecture:

~~~text
Projects existence         → TanStack Query / server truth
selected onboarding client → URL state if useful/shareable, otherwise small UI state
guide content              → typed static/product content boundary
session/auth               → Task 99
client connection truth    → server/auth state only when such a contract exists
~~~

Do not create:

~~~text
onboarding database state solely to remember the current step
long-lived localStorage onboarding-completion product truth
a second Project-create state machine
client-specific API/business logic in React components
~~~

Purely cosmetic preferences such as a dismissed help callout may be client-local if they do not alter product truth or hide required onboarding forever.

## Engineering proof obligations

Prove:

~~~text
- successful empty Projects response renders onboarding, not an ambiguous blank state;
- loading/error Projects states are visually distinct from true zero-Project state;
- existing Projects remain primary once at least one exists;
- Getting started remains discoverable after Projects exist;
- one user can revisit and switch client guides without corrupting Project/server state;
- client-specific setup text comes from one maintained typed content boundary;
- current official client instructions were verified at implementation time;
- no provider/internal identifiers or auth secrets are exposed;
- connection status is never fabricated from UI actions;
- example prompts are plain text/data and never executed by the control panel;
- New Project AI-first UX does not perform a hidden dashboard-side Project create unless the user explicitly chooses a secondary direct-create path;
- Projects created by the AI appear only from authoritative server query results;
- user/session change clears any user-sensitive onboarding/query state;
- keyboard/screen-reader users can understand step order, choices, status, copy actions, and help navigation.
~~~

## Prohibited shortcuts

~~~text
- generic "No projects" empty card with no path forward;
- forced modal/product tour that blocks the application on every first visit;
- wall of MCP/OAuth technical instructions as the first screen;
- stale hard-coded screenshots/menu paths without official revalidation;
- fake Connected/Completed badges;
- local optimistic Project creation;
- localStorage token/session/MCP credential storage;
- one giant guide that mixes ChatGPT/Claude/Gemini instructions together;
- framework/database/region questions in novice onboarding;
- hiding help permanently after the first Project appears;
- high-frequency unbounded polling for Project creation;
- analytics collection of copied MCP URLs, auth tokens, prompts, or Project-sensitive content.
~~~

# Implementation playbook

## Milestone 1 — intentional zero-Project onboarding

### Deliverable

The Projects route distinguishes:

~~~text
loading
error
successful empty
successful non-empty
~~~

Successful empty renders the beginner onboarding journey with a clear first action.

### Validate before continuing

Component/browser tests cover all four states and prove a network error is never misrepresented as "you have no Projects."

## Milestone 2 — client-specific connect/start guidance

### Deliverable

User can choose a supported AI assistant and receive concise, officially verified setup instructions plus a simple example prompt.

### Implementation direction

Use progressive disclosure:

~~~text
default
  human instructions

Advanced
  MCP terminology
  raw endpoint/resource details only when useful
~~~

Prefer one action per step and short copy.

### Validate before continuing

Tests cover each client content path, keyboard operation, copy action, unsupported/unavailable client messaging, and no fake connection state.

## Milestone 3 — persistent help + existing-Project UX

### Deliverable

When Projects exist:

~~~text
Projects remain primary
Start a Project / Getting started remains one click away
How VibeEasy works remains easy to find
~~~

A user can repeat the client setup flow without affecting existing Projects.

### Validate before completion

Browser test:

~~~text
zero Projects
→ choose client
→ follow guide
→ simulate authoritative Project appearing
→ dashboard switches to Projects-primary state
→ reopen Getting started
→ switch to another client guide
~~~

## Failure / recovery cases

~~~text
Projects query loading
Projects query unavailable
zero Projects
client guide temporarily unsupported/stale
copy-to-clipboard failure
auth expires during onboarding
user returns before Project appears
Project appears while onboarding page is open
multiple Projects appear
client setup UI changed upstream
~~~

## Tests

Required:

~~~text
empty-state status correctness
Projects-primary transition
persistent Getting started access
client guide rendering
keyboard/focus semantics
copy failure
no false Connected state
bounded refresh/poll behavior
auth/user cache isolation
authoritative Project appearance
~~~

Use Playwright for the actual dash.vibeeasy.dev onboarding smoke when the control panel is deployed.

## Verification ladder

~~~bash
# control-panel focused typecheck/unit/component tests
# control-panel Playwright onboarding flow
corepack pnpm check

# configured deployed dash.vibeeasy.dev onboarding smoke
~~~

## Documentation impact

Update docs/control-panel-frontend.md with durable onboarding/content ownership rules if implementation refines them.

Do not put volatile client menu paths into broad architecture docs; keep them in maintained client-guide content and task research evidence.

## Acceptance criteria

- [ ] zero-Project dashboard is a clear beginner onboarding journey rather than an empty list;
- [ ] onboarding uses plain outcome-oriented language and progressive disclosure;
- [ ] ChatGPT, Claude, Gemini, and Other client guides are independently maintained and current at implementation time;
- [ ] connection/completion state is never fabricated;
- [ ] example prompt makes the first useful action obvious;
- [ ] new Projects appear from authoritative Platform state only;
- [ ] Projects become primary after creation while Getting started remains persistent;
- [ ] starting another Project keeps the AI-first workflow prominent;
- [ ] accessibility and browser tests cover the journey;
- [ ] repository gate is green.

## Stop condition

Stop when a nontechnical beta user can understand and repeat the AI→VibeEasy→Project workflow without needing external technical documentation.

Do not add a browser chat, IDE, technical docs portal, or production-deployment onboarding.

## Non-goals

~~~text
- No embedded LLM chat.
- No browser IDE/terminal.
- No production deployment tutorial.
- No generalized documentation CMS.
- No client connection analytics.
- No provider-specific business logic.
~~~

## Completion report

Report exactly:

~~~text
Implemented:
UX research:
Client-guide research:
Zero-Project experience:
Persistent help experience:
Connection-status truth:
Authoritative Project transition:
Accessibility evidence:
Tests:
Docs impact:
Deviations:
Follow-ups intentionally not done:
~~~
