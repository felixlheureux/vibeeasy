# Task 407 — New-Project AI Setup Handoff and Copyable Prompt

**Status:** Complete locally — 2026-10-11. Route integration remains Task 408.
**Priority:** P0 pre-beta, **after Task 406**.
**Depends on:** [406 — hosted agent Project creation and capability acceptance](406-agent-creation-capability-hosted-acceptance.md); don't advertise new creation until its actual OAuth/catalog/create behavior is available.
**Successor:** [408 — two-method entry](408-project-creation-method-choice.md); [409 — integrated UI acceptance](409-dual-path-project-creation-ux-acceptance.md).

## Task-size gate — must pass before implementation

[x] **One mergeable outcome:** a new-Project-specific, copy-only AI assistant connection handoff, with a prompt that asks the AI to configure and create a **new** Project rather than continue one that already exists.
[x] One shared getting-started prompt and small component boundary, existing provider and CopyBlock controls, two milestones, one copy/connection-truth failure model.
[x] No new UI route, backend Project write, connection detector, Skill requirement, AI chat integration or provider wrapper.
[x] If factoring the existing setup component becomes a general onboarding rewrite, stop and split; do not create a second provider registry.

## Engineering-quality gate

### A. Current authoritative path

`apps/control-panel/src/features/getting-started/project-prompt.ts` owns `buildProjectPrompt`, which **currently assumes an existing Project**, says not to create another, and uses verified public Project ID. Do not pass empty or invented ID to this builder. `ProjectAgentSetup` in `project-agent-setup.tsx` already composes `AssistantChoices`, `AssistantInstructions`, `CopyBlock` and an **Already connected** action. `guides.ts` owns ChatGPT Plugins, Claude, Gemini Spark and Other connection/eligibility instructions (completed Task 400). `projects.create`/catalog/DB enable permissions come from completed Tasks 402–406, **not** from copied text or the dashboard.

### B. Reuse

Reuse the above shared components/Guide URLs, current shadcn buttons and `bIkeymG`/Vega tokens. A small `buildNewProjectPrompt` in the existing prompt module is appropriate; preserve `buildProjectPrompt({projectId,...})` exactly for existing Project continuation. One small `NewProjectAgentSetup` component can reuse/factor the relevant "Already connected" explanation and prompt focus, without duplicating provider-specific steps, clipboard logic, or project-creation backend code.

### C. State/race/retry

There is **no Project ID** when this handoff is first rendered. Selecting an assistant, copying the MCP URL or prompt, clicking Already connected or opening an external provider **does not** connect/authenticate, create a Project, start Working, checkpoint, publish or charge money. Account/route changes must discard the local provider selection and fence delayed clipboard-success feedback. The provider may fail to install, deny OAuth, or encounter quota/entitlement errors after the user sends the prompt; copy UI does not claim otherwise.

### D. Trust

Prompt text is low-trust copy, never permission or purchase authority. A user asking to build a new app gives creation intent, but exploration/brainstorming alone does not. AI should ask about goals, users, desired features and appearance **only when needed**, choose routine technical details from current **included** server catalog, check for an existing match, create one Project after clear intent and then build/verify source. Agent cannot upgrade plans, incur charges, accept paid options or collect passwords/payment tokens. Working is reviewed only through VibeEasy dashboard; no private preview URL. Manual checkpoint may publish and cannot be silently implied by this first prompt.

### E. Relevant official research and provider assumptions

- [Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/): users shouldn't be required to choose technical details before speaking with an assistant.
- [Start a service](https://design-system.service.gov.uk/patterns/start-using-a-service/): immediately understandable task and next action, plus fallback.
- [MCP tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools): hints/host UI don't enforce plan/payment authority; actual Platform services do.
- Provider setup links are **current Task 400-owned guide data**; do not rewrite them from outdated memory. Recheck current official host documentation only when changing that copy.
No new provider SDK or Cloudflare capability is needed.

### F. Configuration and constant ownership

Existing `assistantConnectionUrl` remains the sole VibeEasy host endpoint; `guides.ts` owns source/review dates and eligibility. Prompt copy belongs in `project-prompt.ts`. Existing CopyBlock owns visible and failed copy states. No Plan price/feature flag, unbounded optional idea field, browser storage, query key, timer, or new environment variable.

### G. Rules → exact owner → proof

- Product/agent semantics → `docs/agent-interface.md` + Task406 actual tool name/contract → correct new-project/entitlement/release wording, no fake creation.
- Host instructions → `AssistantChoices`/`AssistantInstructions` → current provider links, including ChatGPT Plugins and Gemini Spark restrictions, remain single-owned.
- Accessibility → `docs/design-system.md`/`apps/control-panel/AGENTS.md` → semantic headings, keyboard focus, copy feedback and 44px buttons.
- Existing-Project safety → `buildProjectPrompt` tests → exact ID/no duplicate rule is unchanged.
- New intent → `buildNewProjectPrompt` tests → no fabricated Project name/ID and no "Project already exists" language.
- Negative states → selected provider, Already connected, failed clipboard, unmount/account change → no success/Connected badge.
- Form/Query/backend: not applicable, because this task creates only a **copy-only pre-Project handoff**; don't manufacture network tests to claim server behavior.

## Goal / why now

A nontechnical person choosing **Let my AI set it up** can select a supported assistant or skip connection explanations, copy a short prompt and ask the AI to decide an included starter and supported capabilities **in conversation**. They don't need to know a database, starter or Project name first. The existing human-created Project handoff remains intact.

## Required context / starting map

Read `AGENTS.md`, `apps/control-panel/AGENTS.md`, `docs/README.md`, `docs/agent-interface.md`, `docs/first-project-experience.md`, `docs/control-panel-frontend.md`, `docs/design-system.md`, `docs/testing.md`, `docs/debugging.md`, `docs/external-dependency-research.md`, `tasks/TEMPLATE.md`, Task 406 and this task. Inspect:
- `apps/control-panel/src/features/getting-started/{project-prompt,project-agent-setup,getting-started,guides,copy-block}.ts/tsx` by **real exact filenames**;
- `project-agent-setup.test.tsx` and `guide.test.tsx`;
- actual Task406 MCP catalog/create/entitlement outcome before writing the prompt.

## Locked scope / implementation decisions

Suggested short user prompt (use actually accepted MCP tool names only if needed; it must remain natural-language):
> "I want to build a new application with VibeEasy. Help me decide what it should do and ask only important questions about my needs. Choose an available starting point and included features, create one new Project when I'm ready to build, then build and test it. Tell me where to review Working in the VibeEasy dashboard. Don't purchase upgrades or publish without my permission."

Keep it **separate** from the existing Project-specific "continue" prompt. User may describe the idea directly in their chat; **no mandatory idea/name/database/framework Form field**. Prompt is copyable without picking a provider. **Already connected** hides setup explanations only; Show connection steps restores them. Explain copy is a manual handoff: opening a host doesn't send the prompt or verify OAuth. Don't add an AI chat box, create button, Project status indicator or new route before Task 408.

## Implementation playbook

### Milestone 1 — correct distinct new-project prompt

Create `buildNewProjectPrompt` (or equivalent smallest shared text builder) and bounded tests proving explicit **new** intent, sensible product questions, available entitlement, no release/payment authorization, no fake Project ID and existing builder unchanged.

**Gate:** new prompt clearly differs from `buildProjectPrompt`, and existing exact-ID/escaping tests stay intact.

### Milestone 2 — reusable assistant connection/handoff component

Compose `NewProjectAgentSetup` using existing provider/CopyBlock controls and truthful Already connected/Show steps UI. Preserve current provider guide availability, accessible headings/focus, copy fallback and account/route teardown. Avoid a second provider list or copied vendor setup text.

**Gate:** focused component tests pass for provider selection, no selection, already connected, denied clipboard, URL and prompt copy, changing identity/unmount; no backend mutation.

## Failure/recovery/tests

Unsupported Gemini plan/region, missing plugin tools, denied clipboard, external link blocked, changed account during copy, an existing Project found by the agent, quota full and paid restriction produce **truthful guidance** rather than fabricated success. Use focused current component/Guide tests, control-panel typecheck/test/build, `corepack pnpm check:architecture`/`docs:check` and fresh root `corepack pnpm check` on final candidate. Task409 owns integrated rendered UX/cloud evidence, not this copy-only component.

## Documentation impact / acceptance criteria

Update active frontend doc only if a durable shared component contract changes, without prematurely claiming route availability. Task408 updates `docs/first-project-experience.md` when new branch actually renders.

- [x] One short new-Project prompt does not assume a preexisting Project ID/name or technical user.
- [x] Existing continuation prompt remains correct/fully tested.
- [x] One small handoff reuses provider/setup/CopyBlock, including Already connected, Copy failure and eligible-host guidance.
- [x] Copy/open/setup can't falsely claim connection, creation, payment or publication.
- [x] Focused tests and final fresh deterministic gate are accurately recorded with cleanup.

## Stop condition / non-goals

Stop at reusable **new-Project** prompt/handoff. No route/selection UX (408), Project REST/MCP changes, billing, connection status backend, new wrapper framework or standalone Guide.

## Completion report

`Implemented:` actual prompt/component and existing owners reused
`Engineering evidence:` intent, permissions, no new Project identity, privacy/focus/copy
`Official research:` verified UX/host links, current dated sources
`Tests:` focused/frontend/fresh repository gate and exact cleanup
`Deferred:` entry choice (408), integrated acceptance (409).

## Implementation and validation record

- Authoritative path: `project-prompt.ts` owns distinct new/continuation copy;
  `AssistantHandoff` factors only existing provider/disclosure/focus/CopyBlock
  composition. Project continuation builder is unchanged. New setup has no
  Project identity, input form, network call or route integration.
- State authority: local React disclosure/selection, scoped by consumer session
  and route teardown. CopyBlock owns pending/failed/copied feedback; unmount and
  prompt/guide keys fence delayed results. No durable mutation, retry or provider
  side effect; prompt copy is low-trust text, not authorization. Fixed text bounds
  output; no storage, timers, credentials or resources added.
- Docs impact: `docs/control-panel-frontend.md` documents the shared component and
  lifetime contract without claiming route availability. First-Project route
  documentation remains Task 408-owned.
- Research reviewed 2026-10-11: task-linked NN/g progressive disclosure, GOV.UK
  Start using a service and MCP 2025-11-25 tools sources support optional setup
  detail, clear next action and server-owned enforcement. Design application is
  judgment, not measured usability. Provider copy/links remain unchanged from
  dated Task 400 guide data; Task 406 records actual hosted included creation.
- Focused tests: new/continuation/Guide **12/12 passed** (three files). New prompt
  intent/entitlement/payment/release limits, provider-independent copying, all
  provider restrictions/URL copy, safe fixed external links, Already connected
  focus/reversal, denied/absent clipboard and keyed account/route/unmount fencing
  pass. Existing continuation escaping/public-ID tests remain intact. jsdom
  reports its existing unimplemented scrollTo diagnostic in Guide tests.
- Final gate preflight: question is integration with all retained repository
  owners after this copy-only factor. Focused behavior passed and reviewed diff
  preserves the existing presenter. Full graph cannot be certified by focused
  tests. Target is fresh local `corepack pnpm check`, all tasks uncached; no
  deploy, cloud reset, paid provider or new image. Existing test teardown owns
  disposable fixtures. Temporary log `/tmp/vibeeasy-task-407-check.log` is removed
  after recording evidence. Task 409 owns integrated rendered UX/cloud proof.
- First gate failed before relevant tests: **8 successful / 16 admitted tasks,
  zero cached, 13.667s**. Base revision `ea89efbc795bbd4ed542fe6d785977beef3adefe`
  plus this diff. Last successful boundary: frontend typecheck/build and focused
  tests; first failing owner: unchanged Website `astro check`, Cloudflare Vite
  available-port probe `listen EPERM 0.0.0.0:9229`. Wrangler also reports denied
  default log-directory writes. Hypothesis: execution sandbox filesystem/listen
  restrictions, not product code. Falsifier: same Website check fails with normal
  execution access. Smallest experiment: unchanged isolated Website typecheck
  with execution escalation. No source/config/timeout/coverage correction.
- Isolated unchanged Website check passed with normal execution access: 13 files,
  zero errors/warnings/hints. Sandbox hypothesis confirmed. Next final experiment
  is the same fresh complete gate with execution access for real local fixtures;
  cheaper focused tests cannot establish the remaining full graph. Same exact
  scope/cleanup as above; no dependency download, deployment or remote mutation.

## Completion evidence

- Implemented: distinct `buildNewProjectPrompt`, `NewProjectAgentSetup` and small
  shared `AssistantHandoff` composition. Existing continuation builder unchanged;
  Guide/provider registry and clipboard implementation reused without duplication.
- Fresh full `corepack pnpm check` passed **32/32 tasks, zero cached, 3m16.707s**
  with normal execution access. Frontend full suite **379/379** passed; frontend
  build/typecheck and all retained architecture/docs/static owners passed.
  First sandbox failure is preserved above, not counted as a pass.
- Cleanup: no cloud deployment, Project/resource write, browser process or custom
  listener was created by this task. Ordinary gate fixtures use their existing
  teardown. Temporary task gate logs removed after redacted evidence recording;
  tracked/untracked diff reviewed, no debug probes, overrides or scratch scripts.
  Focused three-file regression and docs/diff checks rerun on the clean candidate.
  Debug residues: removed; none unresolved.
- Deferred: method-choice route integration (408), real compiled integrated UI
  and hosted acceptance (409). Provider interoperability remains Task 406's actual
  SDK/host evidence and explicit named-host limitations; copy UI verifies none.
  Next executable: **408**.
