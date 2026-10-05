# Task 248 — Warm-Only Dashboard Preview Capability

**Priority:** P0
**Parent:** [247 — Preview Availability and Semantic Status UX](247-preview-availability-status-ux.md)
**Depends on:** [246 — Durable Object Post-Disconnect Lifetime and Tracing](246-durable-object-post-disconnect-lifetime.md)
**Successor:** [249 — Shared Semantic Status System](249-semantic-status-system.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: dashboard preview can open only an already-ready workspace and never starts compute
[x] one public-contract addition at the existing workspace boundary
[x] one backend application-service capability + one dashboard affordance
[x] existing agent workspace.ensure remains unchanged in responsibility
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Current agent path:

~~~text
MCP workspace.ensure
→ HeadlessIdeService.ensure
→ serialized Project operation
→ WorkspaceRuntime.ensure
→ starts/prepares compute/dev server
→ PreviewUrlIssuer.issuePreviewUrl
→ WorkspaceEnsureResult { status, preview_url }
~~~

Current dashboard path incorrectly reuses the same mutation:

~~~text
PreviewOpen
→ preparePreview()
→ POST /api/projects/:id/workspace/ensure
→ can wake cold compute
~~~

Desired dashboard path:

~~~text
workspace status query
→ presentation decides whether preview affordance is enabled

user clicks Open Preview
→ dedicated warm-only preview endpoint
→ HeadlessIdeService warm-preview method
→ authorize active Project
→ WorkspaceRuntime.inspect only
→ require status === ready
→ issue fresh preview URL
→ never call ensure
~~~

## B. Known-good repository pattern

Reuse:

~~~text
@vibeeasy/contracts workspace schemas
HeadlessIdeService authorization
WorkspaceRuntime.inspect
PreviewUrlIssuer
dashboard BFF explicit route mapping
TanStack Query status observation
current popup-isolation/loading-tab handling
~~~

Do not put readiness/business rules only in React.

## C. State, race, and retry model

Browser status may be stale.

Therefore server authority is:

~~~text
preview request arrives
→ inspect current runtime state

ready
→ issue short-lived/fresh preview capability

cold/stopped
→ fail safely
→ do not ensure/start compute
~~~

Race after URL issuance:

~~~text
workspace stops after ready check
→ preview may fail naturally
→ dashboard refreshes status
→ never compensates by waking compute
~~~

No retry may convert a warm-only preview request into `workspace.ensure`.

## D. Trust and data-boundary model

Preview URL is a navigation capability and must remain:

~~~text
short-lived / freshly issued
not stored in Query cache
not persisted in localStorage
not logged
not included in Project list/resource state
~~~

Public browser receives only the canonical preview URL after active-Project authorization and current ready inspection.

## E. External guarantees vs observations

No new external provider guarantee is required.

`WorkspaceRuntime.inspect()` is already the non-waking observation seam. Verify current implementation still does not start compute before coding.

## F. Configuration and constant ownership

No new timeout or polling constant is expected.

Do not add dashboard polling merely to make readiness appear more live.

Current focus/reconnect/manual refresh remains sufficient for this task.

## G. Applicable contract/frontend/developer rules

~~~text
public input/output
→ canonical schemas in @vibeeasy/contracts
→ dashboard client + Platform independently validate

application semantics
→ HeadlessIdeService
→ no business rule in dashboard adapter

preview capability
→ PreviewUrlIssuer
→ no browser persistence/cache

browser UX
→ existing popup isolation + loading/error cleanup
→ truthful disabled/unavailable state

testing
→ application-service/runtime proof + control-panel rendered behavior
~~~

## Goal

Separate dashboard preview navigation from workspace preparation so the dashboard can never wake a cold/stopped development environment.

## Why now / dependency

The current dashboard's Open Preview action directly calls `workspace/ensure`, contradicting the intended model that development compute is started by the agent.

Task 246 first hardens Project lifecycle behavior. This task then makes the human-facing preview affordance match that lifecycle.

## Required context

~~~text
AGENTS.md
docs/control-panel-frontend.md
docs/code-architecture.md
docs/testing.md
tasks/247-preview-availability-status-ux.md
apps/platform/src/ide/service.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/ide/http.ts
apps/platform/src/http/api.ts
packages/contracts/src/workspace.ts
packages/contracts/src/index.ts
apps/control-panel/src/features/projects/api.ts
apps/control-panel/src/features/projects/queries.ts
apps/control-panel/src/features/projects/components/project-selection.tsx
apps/control-panel/src/features/projects/components/preview-open.tsx
apps/platform/src/ide/mcp.ts
~~~

## Current implementation / starting map

Dashboard `preparePreview()` posts `WorkspaceEnsureInputSchema` to `/workspace/ensure`. `PreviewOpen` always renders an enabled Open Preview button unless its own request is busy/unknown.

Cold/stopped copy explicitly tells users that Open Preview will start the workspace.

Agent `workspace.ensure` already returns and model-renders the preview URL.

## Locked decisions / invariants

~~~text
- dashboard never invokes workspace.ensure
- ready is the dashboard preview-availability signal
- warm-only preview issuance is server-enforced
- warm-only preview issuance never acquires a path that starts compute
- workspace.ensure remains agent-facing and may start compute
- workspace.ensure keeps preview_url in structured/model-visible output
- no agent-presence model
- no cached/persisted preview URL
- no automatic polling added
~~~

## Implementation decisions still open

~~~text
- exact public operation name/path, e.g. workspace/preview or workspace/preview-url
- whether warm-preview result reuses a narrow subset of WorkspaceEnsureResult or gets a dedicated result schema
- exact disabled-button copy/layout within the existing Development card
~~~

Prefer a dedicated contract whose name reflects non-mutating warm-only capability issuance; do not call it `ensure`.

## Scope

### Expected to change

~~~text
packages/contracts/src/workspace.ts + index export
apps/platform/src/ide/service.ts
apps/platform/src/ide/http.ts
apps/control-panel/src/features/projects/api.ts
apps/control-panel/src/features/projects/components/preview-open.tsx
apps/control-panel/src/features/projects/components/project-selection.tsx
focused Platform/control-panel tests
~~~

### May change if required

~~~text
apps/platform/src/http/api.ts route composition
dashboard Worker explicit BFF route mapping/tests
docs/control-panel-frontend.md
docs/agent-interface.md
~~~

### Do not change in this task

~~~text
workspace.ensure startup semantics
WorkspaceStatusSchema values
preview token format
automatic checkpoint/idle-retirement logic
status color system (Task 249)
dashboard shell/layout
~~~

## External research questions

No new external provider research is required.

Before coding, re-verify:

1. `WorkspaceRuntime.inspect()` is non-waking in the current runtime.
2. Dashboard BFF mapping must explicitly expose the new route and forward only required session credentials.
3. `workspace.ensure` model output still exposes `preview_url` clearly enough for the agent to share it.

# Engineering proof obligations

~~~text
workspace ready
→ dashboard shows enabled Open Preview
→ click requests warm-only capability
→ fresh preview URL issued
→ new tab navigates

workspace cold
→ Open Preview unavailable/disabled
→ explanatory text directs user to assistant
→ no Platform ensure call
→ no compute startup

workspace stopped
→ same no-start behavior

browser says ready but server has become cold
→ server rejects warm-preview request
→ no ensure fallback
→ UI returns to truthful unavailable state after refresh

agent calls workspace.ensure on cold workspace
→ workspace starts as before
→ result/model text includes preview URL
~~~

# Implementation playbook

## Milestone 1 — canonical warm-preview contract + service

Add one dedicated workspace preview-capability operation at the existing contracts/application-service boundary using `runtime.inspect()` + `PreviewUrlIssuer` only.

**Gate:** service test proves cold/stopped cannot call `ensure` or issue URL.

## Milestone 2 — dashboard affordance cutover

Replace `preparePreview()`'s ensure call with the warm-only operation. Pass current workspace status into the preview presentation and make unavailable states visibly non-actionable with useful assistant-oriented copy.

Keep the existing popup safety behavior for ready state.

## Milestone 3 — regression and UX proof

Prove ready/cold/stopped/error states, stale-ready race, keyboard/disabled semantics, narrow-screen layout, and unchanged MCP ensure result.

# Cross-cutting implementation rules

~~~text
- no dashboard-side start/ensure fallback
- no optimistic ready state
- no preview URL caching
- no new polling loop
- no duplicated schemas
- no mutation hidden behind a GET
~~~

# Failure / recovery cases to implement

~~~text
status query error
warm-preview server observes cold after browser observed ready
preview capability request fails
popup blocked
user leaves page while preview request is pending
account scope changes during request
~~~

# Tests

Use:

~~~text
Platform unit/integration test proving warm-only route never invokes runtime.ensure
control-panel Testing Library tests for affordance states
existing popup/navigation helper tests
existing MCP workspace.ensure result/summary regression
~~~

A mocked dashboard status alone is not proof that the server cannot wake compute.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update control-panel/agent-interface docs to state:

~~~text
agent workspace.ensure starts/prepares development and returns preview URL
dashboard preview is available only while workspace is already ready
dashboard never wakes cold compute
~~~

# Acceptance criteria

- [ ] canonical warm-only preview operation exists;
- [ ] server authorizes Project and re-inspects current readiness before URL issuance;
- [ ] cold/stopped warm-preview request cannot start compute;
- [ ] dashboard no longer calls `/workspace/ensure` for Open Preview;
- [ ] Open Preview is enabled only for ready state;
- [ ] cold/stopped copy directs the user to the assistant rather than offering a start action;
- [ ] stale-ready race fails safely without ensure fallback;
- [ ] preview URL remains uncached/unpersisted;
- [ ] MCP `workspace.ensure` still exposes preview URL;
- [ ] focused/full gates pass.

# Stop condition

Stop when dashboard preview is navigation-only for already-ready development.

Do not implement semantic status colors; Task 249 owns that.

# Non-goals

~~~text
- No agent presence
- No dashboard workspace start
- No status color redesign
- No auto polling
- No preview persistence
- No checkpoint changes
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Warm-preview contract:
Ready/cold/stopped behavior:
Agent workspace.ensure regression:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
