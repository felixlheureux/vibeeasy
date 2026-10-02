# Task 182 — Polish Start-a-Project onboarding UI and UX

**Priority:** P1 — next control-panel UX polish task. Presentation-only; it may be scheduled independently of the pending MCP contract corrections.

## Task-size gate — must pass before implementation

One outcome: turn the existing functional but visually raw Start a Project / Getting started flow into a polished, beginner-first guided experience without changing its product/auth/project semantics.

```text
- one frontend feature boundary: Getting started / zero-Project onboarding;
- 1–3 tightly coupled presentation milestones;
- no backend/auth/MCP contract changes;
- no dashboard-side Project creation;
- no persistent onboarding state;
- one reviewable UI-focused diff.
```

If implementation uncovers a product capability gap such as authoritative assistant-connection status or direct client installation, do not invent it in this task. Keep the UI truthful and record the capability gap separately.

---

# Investigation result / why this task exists

The user remembers a small visual refactor of the Start a Project steps that is no longer visible on `main`.

Repository investigation on 2026-10-02 found:

```text
main                          e8262fcb...
fix-gemini-mcp-auth           e8262fcb...
```

Both branches point to the same commit.

The current GettingStarted blob is also identical on every surviving branch that contains it:

```text
main
fix-gemini-mcp-auth
99-control-panel-authenticated-shell
```

GitHub reachable history for:

```text
apps/control-panel/src/features/getting-started/getting-started.tsx
```

shows only its original implementation commit (`3b3777c0...`) and no later committed visual refactor. No open/recent PR containing a Getting started refactor was found.

Conclusion:

```text
- this is not a forgotten merge between the surviving branches;
- there is no reachable committed version to restore faithfully;
- the remembered polish was most likely local/uncommitted work or work on an unpushed/deleted branch;
- do not guess at or attempt to reconstruct a nonexistent historical diff;
- design the current experience properly from the present product contract.
```

This task owns that fresh polish.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Re-read the current branch before editing. At task authoring, the relevant path is:

```text
ProjectsPage
  successful true account-empty result
  → <GettingStarted welcome />

/getting-started
  → <GettingStarted />

GettingStarted
  → transient selected assistant
  → assistantGuides typed static content
  → assistantConnectionUrl from browser-safe environment config
  → copy-to-clipboard side effects only

assistantGuides
  → client-specific intro / availability / ordered steps / official source / review date

entryPrompt
  → Task-158 conversational playbook-aligned plain text
```

Project creation remains external to the dashboard:

```text
user connects an AI assistant
→ user tells assistant what to build
→ assistant calls VibeEasy tools
→ Project becomes server truth
→ dashboard observes Projects query
```

Do not add a hidden direct Project-create mutation to make the onboarding feel more interactive.

## B. Current problem

The existing flow is functionally correct but visually under-designed:

```text
- one plain <ol> with browser-style numbering;
- assistant choices are small generic outline buttons;
- selected-client instructions are a dense prose block;
- connection URL and starter prompt are plain text followed by detached Copy buttons;
- hierarchy between "primary next action" and maintenance/technical information is weak;
- Advanced details use minimally styled native disclosure;
- zero-Project onboarding and the dedicated route are usable but do not feel like a polished product surface;
- the dedicated route begins with an ordinary underlined "All Projects" link instead of a deliberate back/action treatment;
- long client availability/instruction copy creates a wall of text, especially on narrow screens.
```

Do not solve this by adding decoration everywhere. The goal is stronger hierarchy, scanability, focus and action clarity.

## C. Existing product invariants to preserve

```text
Projects existence
→ authoritative TanStack Query / server truth.

Selected assistant
→ transient React UI state only.

Connection status
→ never infer "connected" from selection, copying, opening a client or OAuth page.

Guide content
→ one typed owner in features/getting-started/guides.ts.

Connection URL
→ show only after a client is selected.

Entry prompt
→ plain text guidance; copying does not execute it.

Existing Projects
→ Projects remain primary; Getting started remains one click away.

Zero Projects
→ onboarding replaces the empty table; loading/error/search-empty are not onboarding.

Auth/session switch
→ transient onboarding state disappears with private rendering.

MCP/OAuth
→ no changes.
```

## D. Applicable frontend rules

Follow the current `docs/control-panel-frontend.md`:

```text
shadcn/Vega
→ use canonical owned primitives and CLI-acquired missing primitives.

Data-driven repeated UI
→ assistant choices and repeated onboarding steps should be driven by typed data/composition when homogeneous.

Accessibility
→ semantic headings, ordered task sequence, keyboard operation, visible focus, non-colour selected state, useful status announcements.

Responsive design
→ inspect desktop and narrow mobile; no horizontal clipping or tiny controls.

State ownership
→ React state only for transient assistant choice/copy feedback; no new Zustand/localStorage.

Testing
→ behavior/accessibility assertions, not giant CSS/DOM snapshots.
```

---

## UX research / design principles

Revalidate at implementation time if upstream sources materially changed.

### Intentional empty state

Nielsen Norman Group's empty-state guidance emphasizes that empty states should communicate system status, increase learnability and provide direct pathways to key tasks:

- https://www.nngroup.com/articles/empty-state-interface-design/

Implementation consequence:

```text
The zero-Project state must feel like the intentional beginning of the product, not documentation dropped into an empty content area.
```

### Contextual help + progressive disclosure

NN/g's onboarding/contextual-help guidance recommends presenting help in context and progressively disclosing secondary detail rather than front-loading everything:

- https://www.nngroup.com/articles/onboarding-tutorials/
- https://www.nngroup.com/articles/progressive-disclosure/

Implementation consequence:

```text
Keep the next action and selected assistant instructions obvious.
Move technical/source/review details to a secondary disclosure.
Do not make beginners read every client's instructions.
```

### Sequential task presentation

GOV.UK step-by-step navigation guidance says steps should be ordered according to the order users need to complete them and the step sequence must remain understandable to assistive technology:

- https://design-system.service.gov.uk/patterns/step-by-step-navigation/

Implementation consequence:

```text
Keep the existing four-step mental model visibly sequential.
Use real list/heading semantics or equivalent accessible structure even when adding custom visual step markers.
```

### shadcn ownership

Use current shadcn source as a design-system starting point rather than hand-building competing primitives:

- https://ui.shadcn.com/
- current Base UI Tabs: https://ui.shadcn.com/docs/components/base/tabs
- current Base UI Accordion if useful: inspect current official component before adding

Tabs/Accordion are options, not mandated architecture. Add a primitive only when it improves this flow.

---

# Goal

Make Start a Project feel like a polished VibeEasy product flow: visually clear, welcoming, easy to scan, obvious about the next action, and comfortable on desktop/mobile while preserving the existing AI-first behavior and truthful state model.

---

# Desired product experience

The page should read conceptually like:

```text
Start a Project
Build with the AI assistant you already use.
Four simple steps — no coding setup required.

  1   Choose your AI assistant
      ┌──────────┐ ┌──────────┐
      │ ChatGPT  │ │ Claude   │
      └──────────┘ └──────────┘
      ┌──────────┐ ┌──────────┐
      │ Gemini   │ │ Other    │
      └──────────┘ └──────────┘

  2   Connect VibeEasy
      ┌────────────────────────────────────┐
      │ ChatGPT                            │
      │ Add VibeEasy to the tools...       │
      │                                    │
      │ 1. ...                             │
      │ 2. ...                             │
      │                                    │
      │ Connection URL                     │
      │ [ https://...             ][Copy]  │
      │                                    │
      │ [Open ChatGPT]                     │
      │ Advanced setup details ▾           │
      └────────────────────────────────────┘

  3   Tell it what to build
      ┌────────────────────────────────────┐
      │ starter prompt...          [Copy]  │
      └────────────────────────────────────┘
      Example: Build an app to track ...

  4   Your Project appears here
      Return to Projects when your assistant starts building.
      [View Projects]
```

This is conceptual hierarchy, not exact pixels or mandatory component nesting.

## Important: this is not a completion wizard

Do not show:

```text
✓ Connected
✓ Complete
50% complete
Step 2 complete
```

unless VibeEasy has authoritative product state proving it.

Numbered steps describe sequence, not completion.

Selecting a client may show **Selected** because that is local UI truth. It may not show **Connected**.

---

# Visual direction

Use the existing Vega/neutral dashboard design.

Prefer:

```text
- generous but not huge vertical spacing;
- clear title/subtitle;
- readable max width;
- numbered step markers with a quiet connecting rail or equally clear task-list treatment;
- cards/surfaces only where grouping meaningfully improves scanning;
- assistant choices that look like substantial selectable options, not tiny utility buttons;
- selected state using border/background/icon/text plus aria-pressed, not colour alone;
- compact inline copy controls for connection URL and prompt;
- muted explanatory text for secondary information;
- one strong action per section;
- small external-link treatment for official/client destinations;
- advanced technical/source metadata behind progressive disclosure;
- consistent radii/spacing with current dashboard;
- mobile layout that becomes one column naturally.
```

Avoid:

```text
- giant marketing hero;
- gradients everywhere;
- glassmorphism;
- fake illustrations;
- oversized cards inside cards;
- four equally loud CTA buttons;
- technical jargon in the default flow;
- tiny grey text for required instructions;
- over-animating step changes;
- hidden content that makes keyboard/screen-reader order confusing.
```

The existing primary VibeEasy button/brand treatment may be reused for the actual primary action; do not invent a second visual brand language.

---

# Scope

## Expected to change

```text
apps/control-panel/src/features/getting-started/getting-started.tsx
apps/control-panel/src/features/getting-started/guides.ts
  only if small presentation metadata is genuinely needed, not to rewrite verified client instructions

apps/control-panel/src/routes/_dashboard.getting-started.tsx

apps/control-panel/src/features/projects/projects.test.tsx
apps/control-panel/src/app/app.test.tsx
  only focused affected expectations

apps/control-panel/src/components/ui/*
  only if a missing shadcn primitive is intentionally acquired via the CLI

docs/control-panel-frontend.md
  only if a durable new onboarding presentation rule emerges
```

## May add small feature-local components

For clarity, it is acceptable to split `getting-started.tsx` into small feature-local presentation components such as:

```text
onboarding-step.tsx
assistant-picker.tsx
assistant-guide.tsx
copy-block.tsx
```

Only split when it improves ownership/readability. Do not create a mini design system under the feature.

## Do not change

```text
Projects APIs/queries
Project creation semantics
MCP tools/scopes
Auth/OAuth/session behavior
assistantConnectionUrl derivation
Task-158 conversational server behavior
dashboard shell architecture
global theme/preset
production deployment
assistant connection-status backend
```

---

# Implementation playbook

## Milestone 1 — Establish the polished onboarding structure

### Header / framing

For dedicated `/getting-started`:

- replace the plain underlined `All Projects` link with a deliberate secondary/back navigation treatment using existing components;
- make the page heading and supporting copy visually intentional;
- preserve the dashboard header's "Getting started" context without creating redundant competing h1 headings.

For zero-Project welcome:

- reuse the same core onboarding presentation;
- the welcome variant may use warmer first-run copy but must not fork into a second markup implementation;
- it should fit naturally in the Projects content canvas.

### Four-step composition

Create one reusable homogeneous step presentation:

```text
number
title
optional short description
content
```

Use semantic ordered-list/heading structure or another accessibility-equivalent composition.

The step visual treatment should make scanning easy without implying completion.

**Gate:** the whole flow can be understood by scanning only headings/step titles/actions.

---

## Milestone 2 — Improve assistant selection and action surfaces

### Step 1 — assistant picker

Turn the current small outline-button row into a responsive choice surface.

Requirements:

```text
- uses assistantGuides as the canonical data source;
- responsive: useful 2-column/4-column or similar desktop arrangement and comfortable mobile stacking;
- each choice has a large enough click/tap target;
- selected state is obvious without relying only on colour;
- aria-pressed or equivalent selection semantics remain correct;
- no fabricated Connected/Available badge;
- "Other" is visually coherent with first-party client choices.
```

Do not add third-party logo packages merely for this task. If simple brand marks are already canonical assets, they may be reused; otherwise polished text/icon-neutral choices are preferable to new dependency/asset complexity.

### Step 2 — selected guide

Before selection:

```text
show a quiet intentional placeholder/instruction:
"Choose an assistant above to see the connection steps."
```

After selection:

Present the selected guide in a focused panel with:

```text
assistant name
short intro
availability/eligibility note styled as secondary context
ordered client-specific steps
connection URL copy control
Open <assistant> action when openUrl exists
short account/auth clarification
advanced/source/review metadata progressively disclosed
```

Do not show all four guides at once.

### Copy controls

Replace the detached raw-text + Copy button presentation with one cohesive copyable surface.

Connection URL:

```text
label
readable/truncated-or-wrapped URL
copy action adjacent to the value
inline success/failure feedback
```

Prompt:

```text
readable prompt surface
copy action in/adjacent to the surface
inline success/failure feedback
```

Use a readonly Input/InputGroup/code-like surface only if it remains readable and accessible. Long values must still be obtainable without horizontal-page overflow.

Copy status should be local to that copy control and announced with `role=status`/aria-live as appropriate.

### Step 3 — starter prompt

Make the purpose of the prompt immediately clear.

Preserve the canonical `entryPrompt` content unless Task-158/product semantics require a coordinated change.

The friendly example:

```text
Build a new VibeEasy app to track my reading list.
```

may remain as a secondary example, visually distinct from the canonical copied prompt.

### Step 4 — return/observe

Give the final step an obvious navigation action back to Projects.

Copy must explain:

```text
Your assistant creates the Project.
The dashboard shows it after it exists on the server.
Refresh/focus behavior may reveal it.
```

Do not promise real-time creation or background polling that does not exist.

**Gate:** one selected assistant can be followed start-to-finish without reading unrelated technical details.

---

## Milestone 3 — Progressive disclosure, responsiveness and polish

### Advanced details

Move maintenance/technical context behind a clear secondary disclosure:

```text
official client setup guide
review date
remote MCP explanation
technical connection notes
```

Use the current native `details` if it can be styled coherently.

If an owned shadcn Accordion/Collapsible materially improves the experience:

```bash
cd apps/control-panel
pnpm dlx shadcn@latest add <component>
```

Review generated Base UI source and use the canonical local component. Do not hand-build a competing disclosure primitive.

### "How VibeEasy works"

Keep it discoverable but visually secondary to the four actionable steps.

A concise diagram-like text treatment is fine:

```text
Describe → Build → Preview → Review → Publish later
```

Do not turn it into a large marketing section.

### Desktop / mobile review

Manually inspect at minimum:

```text
1280 × 720
375 × 812
200% browser zoom or equivalent constrained layout
```

Check:

```text
assistant choice wrapping
copy controls
long URLs
long Gemini/Claude availability copy
ordered client steps
advanced disclosure
focus indicators
back/View Projects actions
zero-Project embedding
dedicated /getting-started route
```

No horizontal page overflow.

---

# State / interaction rules

```text
selected assistant
→ transient component state.

switch assistant
→ replaces selected guide cleanly; no stale copy status from another client.

copy status
→ local to the copied block; no global toast requirement.

welcome vs dedicated route
→ same presentation component with small framing differences.

client source/review metadata
→ maintenance information, not primary user task.

Open assistant
→ ordinary external link; preserve new-tab security attributes.

Project appears
→ only server query truth changes Projects UI.

connection
→ never inferred from selection/open/copy.
```

If selection changes, move focus only when it improves keyboard UX and does not unexpectedly steal focus. Do not auto-scroll aggressively.

---

# Data-driven composition requirement

Apply the frontend rule added before this task.

Good candidates:

```text
assistant option rendering
step shell rendering where structure is genuinely homogeneous
client instruction rendering
small "How VibeEasy works" sequence if represented as repeated items
```

Do not force every step's actual body through a giant configuration object. The four step bodies have materially different content; one shared Step shell plus explicit body composition is preferable to a schema containing JSX/callbacks/special flags.

---

# Accessibility proof obligations

Prove:

```text
- the four steps have an understandable semantic order;
- step numbers/titles are announced meaningfully;
- assistant choices are keyboard operable;
- selected assistant has a non-colour semantic state;
- focus ring is visible;
- copy controls have specific accessible names ("Copy connection URL", "Copy starter prompt");
- copy success/failure is announced without stealing focus;
- external links identify their purpose from link text;
- advanced details are keyboard operable;
- heading hierarchy remains valid in both embedded welcome and dedicated route;
- narrow-screen layout preserves reading/focus order;
- no fake completion status is exposed to assistive technology.
```

Do not add ARIA where native semantics already suffice.

---

# Tests

Update focused behavior tests, not pixel snapshots.

Required coverage:

```text
zero Projects still renders the welcome onboarding;
existing Projects do not render the welcome onboarding;
dedicated Getting started route remains reachable;
all assistant choices render from assistantGuides;
selecting each assistant renders only its guide;
selected state is semantically observable;
connection URL remains hidden until selection;
copy connection URL success;
copy prompt success;
clipboard failure remains inline/recoverable;
switching assistants preserves correct content and does not fabricate connection state;
Open <assistant> exists only where openUrl exists;
advanced details/source remain reachable;
View/All Projects navigation works;
auth/account change behavior remains covered by existing SessionView tests.
```

Avoid giant class-name snapshots. A small class assertion is acceptable only for a critical state that cannot be proven semantically.

---

# Browser / visual acceptance

Run the actual dashboard with real or repository-standard backend fixtures.

Inspect both contexts:

```text
1. successful account with zero Projects → onboarding embedded in Projects page;
2. /getting-started while Projects exist.
```

Verify:

```text
desktop hierarchy feels deliberate;
mobile is easy to use one-handed;
primary next action is obvious;
instructions do not appear as a wall of text;
assistant switching feels immediate;
copy interactions are clear;
advanced technical detail stays secondary;
return to Projects is obvious;
the UI looks like the same product as the dashboard shell/table/auth pages.
```

If the repository's browser test harness can capture screenshots privately, inspect them at desktop and mobile. Do not add a visual-regression framework solely for this task.

---

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build

corepack pnpm test:dashboard:local

corepack pnpm check:architecture
corepack pnpm docs:check
git diff --check

corepack pnpm check
```

If a missing shadcn primitive is added, inspect production CSP/build output and ensure no demo dependency/source leaked in.

Task 175 is complete on current main, so the default full repository gate is expected to run in its normal parallel configuration. Do not reintroduce the serial workaround as the default.

---

# Acceptance criteria

- [x] current Start a Project / Getting started UI is visually redesigned rather than merely receiving spacing tweaks;
- [x] zero-Project state feels like an intentional first-run product surface;
- [x] dedicated Getting started route uses the same polished core experience;
- [x] four-step sequence is immediately scannable and semantically ordered;
- [x] assistant selection is a substantial responsive choice UI with clear selected state;
- [x] only the selected assistant's instructions are prominent;
- [x] connection URL and prompt use cohesive copy surfaces with adjacent actions;
- [x] copy success/failure remains inline and accessible;
- [x] advanced technical/source/review details use progressive disclosure;
- [x] final step has an obvious path back to Projects without claiming fake live progress;
- [x] no Connected/Complete/progress state is fabricated;
- [x] assistantGuides remains the single client-guide content owner;
- [x] no new Project-create business path is added;
- [x] no auth/MCP/backend contract changes are included;
- [x] layout works at desktop/mobile/zoom with no horizontal page overflow;
- [x] keyboard/focus/screen-reader semantics remain correct;
- [x] current shadcn/Vega design language is preserved;
- [x] focused tests, real dashboard browser journey, build and repository gate pass;
- [x] completion report records visual/browser evidence and any intentionally deferred capability.

---

# Stop condition

Stop when the existing onboarding behavior has a polished, coherent VibeEasy presentation and the beginner can clearly see what to do next at every stage.

Do not continue into:

```text
direct dashboard Project creation
connection-status backend
assistant installation automation
MCP protocol changes
auth changes
general dashboard redesign
marketing site design
production publishing tutorial
```

---

# Non-goals

```text
- No fake wizard completion state.
- No onboarding database/localStorage state.
- No embedded LLM chat.
- No browser IDE.
- No direct Project-create form.
- No third-party logo dependency merely for decoration.
- No new general-purpose stepper framework.
- No new design-system package.
- No client guide rewrite without current official source verification.
```

---

# Completion report

Report exactly:

```text
Implemented:
UX/design rationale:
Historical investigation:
Assistant picker:
Step/guide presentation:
Copy interactions:
Progressive disclosure:
Responsive/accessibility evidence:
Browser/visual evidence:
Tests:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```


## Completion evidence — 2026-10-02

Implemented:
- Shared welcome/dedicated onboarding redesigned with a semantic four-step rail, assistant choice surfaces, one selected-guide panel, integrated copy blocks, native disclosures and explicit View Projects navigation. Dedicated route has a secondary All Projects back action.
- Reused GettingStarted → assistantGuides/entryPrompt/browser-safe assistantConnectionUrl; existing Projects Query remains the sole existence authority. No service, API, auth, MCP, persistent-state or guide-content changes.

UX/design rationale:
- Keep required instructions and eligibility visible; put maintenance/technical details behind disclosure. Quiet numbering describes sequence, never completion. Existing Vega/neutral surfaces and canonical button variants preserve the dashboard design.

Historical investigation:
- Preserved the task's recorded reachable-history investigation; implemented fresh polish rather than attempting to restore a missing historical diff. No additional branch-history claim is made.

Assistant picker:
- Choices derive from assistantGuides; desktop uses four columns, intermediate widths two, mobile one. Buttons retain focus during keyboard selection and expose aria-pressed plus visible Selected text/checkmark. Other uses the same composition.

Step/guide presentation:
- One local OnboardingStep shell with explicit heterogeneous bodies, ordered list semantics and h2/h3/h4 hierarchy. Only the selected guide renders; existing eligibility and official instructions remain unchanged. Guide identity keys its presentation; selection remains component state and disappears with private rendering.

Copy interactions:
- Feature-local CopyBlock wraps readable/selectable text and an adjacent specifically labelled action. Status is inline and announced; pending copies disable duplicate clicks, denial permits retry/manual copy, and late clipboard results from a removed guide cannot mark its successor. Starter prompt remains exactly entryPrompt; no copied content executes.

Progressive disclosure:
- Shared feature-local native-details styling for official setup/technical/review information and How VibeEasy works. Keyboard Enter opens/closes the disclosure; external links retain noopener/noreferrer.

Responsive/accessibility evidence:
- Semantic four-step order, all four keyboard-operable assistant choices, selected/unselected states, retained focus/visible focus ring, specific clipboard labels, selected-only links, disclosures and return navigation verified.
- Chromium exercised both entry points at 1280×720, 375×812 and 640×360 (200% zoom-equivalent CSS reflow). Every assistant guide fits without page overflow. A temporary synthetic long URL verified wrapping within its value surface and page bounds, then restored the configured URL. This is layout fixture evidence, not a real endpoint or native-mobile interoperability claim.

Browser/visual evidence:
- Existing local dashboard runner passed twice, including its final long-URL checks, through actual local dashboard Worker/BFF → Platform → Auth → migrated PostgreSQL. Project fixture rows are owned read fixtures; no GitHub/Sandbox/provider provisioning occurs. Actual clipboard writes were verified in Chromium. Existing account isolation, lost-login/logout response inspection and navigation proofs also passed; fixture users, admissions, Workspaces and Projects were cleaned by the runner.
- Privately inspected presentation-only screenshots at desktop and mobile. Temporary capture instrumentation was removed; no screenshot/trace dependency or visual-regression framework was added. Browser acceptance used the repository's Vite local dashboard profile; the production assets were separately built successfully, not deployed. Owned local development services were stopped after acceptance.

Research:
- Inspected installed/shared Base UI button composition and pinned frontend setup (Base UI 1.8.0, shadcn 4.21.0 configuration). Checked official shadcn Base UI Button guidance: https://ui.shadcn.com/docs/components/base/button . Reused canonical Button/buttonVariants and native details; no new primitive/dependency or framework behavior adopted.
- Checked NN/g progressive disclosure: https://www.nngroup.com/articles/progressive-disclosure/ and GOV.UK ordered step navigation: https://design-system.service.gov.uk/patterns/step-by-step-navigation/ . Consequence: preserve ordered actions with required context visible and secondary details disclosed on request.

Tests:
- Passed: control-panel typecheck; control-panel test (64 tests); production build; real local Chromium dashboard journey; check:architecture; docs:check; focused Biome; git diff --check; full unprefixed/default-parallel corepack pnpm check (exit 0).
- Initial sandboxed check failed because Docker was inaccessible; escalated retry exposed the local Auth port collision at 8788. Stopped only the owned local launcher, then the unchanged normal parallel gate passed. No timeout/test weakening or serial workaround.
- Ordinary TSX regression extends the existing Projects journey, including inline copy denial/retry and delayed clipboard completion across guide replacement. Existing loading/error/search-empty/account-switch regressions remain green.
- CI was not run; .github/workflows/ci.yml remains workflow_dispatch-only. No automatic push/PR enforcement is claimed.

Docs impact:
- Updated docs/control-panel-frontend.md for shared four-step/selection/copy presentation ownership and docs/testing.md for extended onboarding browser proof. Preserved all pre-existing Task-185 workspace changes, including its documentation and queue completion record.

Deviations from task:
- No added shadcn primitive was needed. Small feature-local Step/disclosure composition stays in getting-started.tsx; CopyBlock is split for local feedback ownership. Zoom was verified with the permitted constrained-layout equivalent, not browser chrome zoom. No hosted rollout/cloud acceptance performed.

Follow-ups intentionally not done:
- Task 35 development-only hosted-assistant/mobile acceptance, Tasks 164–168 assistant installation, authoritative connection status, direct dashboard creation, auth/MCP changes and production publishing remain separate. No fake connected/completed state or polling was added.
