# Task 33 — Closed-Beta Human Control Panel MVP

**Priority:** P0

## Goal

Add the smallest human control panel needed to own, observe, deploy, and recover VibeEasy projects during the closed beta.

The control panel is **not** a browser IDE and is **not** where VibeEasy provides an AI chat.

Its job is:

```text
find projects
understand project state
open live preview
understand whether work is durable
see production/deployment state
perform safe lifecycle actions
recover when something needs attention
```

## Why now / dependency

This task runs after Task 46. Preserve the separated service boundary:

```text
auth Worker     → Better Auth, sign-in, human session, OAuth authorization server
platform Worker → REST/MCP control plane + project/workspace/deployment services
```

The control panel must consume that boundary; it must not move Better Auth routes/session ownership back into `apps/platform` merely because the UI is served from or calls the platform service.

## Required context

Read:

```text
- tasks/46-separate-auth-worker.md + completion report
- tasks/24-closed-beta-access-and-personal-workspace.md
- tasks/25-natural-project-discovery-and-lifecycle.md
- tasks/32-production-deployment-workflow.md
- docs/architecture.md
- docs/code-architecture.md
- docs/testing.md
- current auth/platform REST/session implementation
```

## Current implementation / starting map

Inspect the post-Task-46 tree. Likely relevant areas:

```text
- apps/auth/**                 # human sign-in/session owner
- apps/platform/**             # product REST APIs
- control-panel/frontend package if already introduced
- Task 46 REST identity/session boundary
```

Do not assume the old same-Worker `createAuth(...).api.getSession()` pattern still exists.

## Locked decisions / invariants

```text
- Better Auth human identity/session ownership remains in the auth Worker.
- product authorization and project/workspace/deployment semantics remain in platform services.
- the control panel uses the Task 46 supported cross-origin/session identity mechanism for platform REST calls.
- do not assume an auth-origin cookie is automatically valid on the platform origin.
- no second identity/session system.
- no provider credentials or provider/internal IDs exposed to the browser.
- no business logic duplicated into UI handlers.
- control panel is human oversight, not an IDE/chat surface.
```

## Scope

This task includes:

```text
- authenticated human entry flow
- Projects list/search/create/open
- project Overview
- live preview action
- deployment history/status
- safe project lifecycle/settings actions
- human-readable errors/recovery states
```

### Expected to change

```text
- control-panel frontend/app package or UI served by the chosen deployment unit
- platform REST adapters needed by the UI when public human endpoints are missing
- auth redirect/session integration using Task 46's supported mechanism
- focused UI + REST/session tests
```

### Do not change in this task

```text
- Better Auth server ownership
- MCP auth contract
- provider/runtime public IDs
- browser IDE/terminal/Monaco
- AI chat
- team/org administration
```

# Implementation playbook

## Milestone 1 — Authenticate the human through the dedicated auth Worker

### Deliverable

A signed-in beta user can enter the control panel without a second identity system and platform REST receives a trustworthy principal through Task 46's supported identity/session boundary.

### Implementation direction

```text
1. Reuse auth Worker sign-in/session behavior.
2. Follow Task 46's documented cross-origin redirect/session/token mechanism.
3. Keep product authorization in platform application services.
4. Do not expose access/session tokens to application UI state beyond the minimum secure browser mechanism required.
5. Unauthenticated users are routed to the canonical auth sign-in path.
```

### Validate before continuing

Prove:

```text
- unauthenticated UI cannot read project data
- authenticated human reaches platform REST successfully
- wrong/expired session is rejected safely
- browser never receives GitHub/Cloudflare credentials
```

**Gate:** do not build project UI on an ad hoc same-origin auth shortcut.

## Milestone 2 — Projects page

### Deliverable

Users can:

```text
list recent projects
search by name
create project
open project
see archived state/filter where useful
```

Use Task 25 REST/application semantics. Do not duplicate SQL/project rules in frontend loaders.

Each project row/card shows product concepts only, such as:

```text
name
last activity
Development: Ready / Sleeping / Needs attention / Not started
Production: Live / Not deployed / Deployment failed
```

## Milestone 3 — Project overview

### Deliverable

Show development + production state coherently.

Development may include:

```text
logical workspace state
Open Live Preview
checkpoint/durability status when authoritative
needs-attention state
```

Production may include:

```text
current production state
production URL when deployed
latest deployment status
Deploy action where appropriate
```

A failed deployment must state that the previous active production remains live when that invariant is true.

Translate canonical states into human language; never expose Sandbox/container/provider IDs.

## Milestone 4 — Live preview

### Deliverable

`Open Live Preview` opens the same signed preview path used by the agent.

Do not create a dashboard-only preview environment. New-tab is sufficient for beta. Embedded preview is optional only when Task 27 origin/security behavior supports it cleanly.

## Milestone 5 — Deployments

### Deliverable

Show bounded deployment history with:

```text
status
timestamps/duration
current/live indication
safe failure summary
production URL where relevant
```

Semantic phases may be shown only if Task 32 records them authoritatively.

No raw Workflow/provider IDs or provider-log streaming unless already exposed by a safe product diagnostic surface.

## Milestone 6 — Settings and lifecycle

### Deliverable

Provide only useful beta lifecycle actions supported by product services, for example rename/archive/reopen and safe recovery actions.

Do not add provider management controls or team/org administration.

## Milestone 7 — Human-safe error/recovery UX

### Deliverable

Canonical errors/states map to clear human messages and the smallest useful action.

Example:

```text
Development needs attention
The development server could not start.
[Retry development]
```

Never display raw internal state enums, provider payloads, secrets, or stack traces to normal users.

## Milestone 8 — Final auth/session + product smoke

### Deliverable

Against a deployed beta-like environment, prove:

```text
browser → auth Worker sign-in
→ control panel
→ authenticated platform REST
→ list/open project
→ open preview
→ inspect deployment state
→ perform one safe lifecycle action
```

# Cross-cutting implementation rules

```text
- auth owns identity/session; platform owns product authorization
- no same-origin cookie assumption unless Task 46 explicitly implemented one through a documented gateway/proxy
- no provider IDs/credentials in browser state
- UI uses application services, not duplicate business logic
- bounded data loading
- no generic frontend framework rewrite
```

# Failure / recovery cases to implement

```text
- unauthenticated access
- expired/invalid human session
- platform REST authorization failure
- workspace needs attention
- failed deployment while previous production remains live
- archived project
- unavailable preview
```

# Tests

Required focused coverage:

```text
- auth redirect/session flow through Task 46 boundary
- unauthorized project data blocked
- project list/search/create/open
- safe overview state rendering
- deployment failure messaging
- no provider/internal IDs rendered
```

Follow `docs/testing.md`.

# Verification ladder

Run focused frontend/auth/REST tests, then:

```bash
corepack pnpm check
```

Run the deployed control-panel smoke required by Task 35 when configured.

# Documentation impact

Update active architecture/local-development docs only if the UI deployment/routing or durable human-session contract changes.

# Acceptance criteria

- [ ] Better Auth remains owned by the auth Worker;
- [ ] authenticated control-panel requests reach platform REST through Task 46's supported identity/session boundary;
- [ ] no second auth/session system exists;
- [ ] unauthenticated users cannot access project data;
- [ ] Projects list/search/create/open works;
- [ ] project overview shows useful development/production state;
- [ ] live preview uses the canonical preview path;
- [ ] deployment history/status is bounded and provider-neutral;
- [ ] safe lifecycle/recovery actions work;
- [ ] provider credentials/internal IDs are not exposed;
- [ ] focused validation is green;
- [ ] `corepack pnpm check` is green;
- [ ] docs impact is handled;
- [ ] no unrelated IDE/chat/admin work is included.

# Stop condition

Stop when the minimum closed-beta human oversight surface works. Do not expand into a browser IDE, chat product, or admin suite.

# Non-goals

```text
- No moving Better Auth back into platform.
- No browser IDE/Monaco/terminal.
- No VibeEasy AI chat.
- No generic Activity product without a real model.
- No raw provider logs/IDs.
- No team/org administration.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```