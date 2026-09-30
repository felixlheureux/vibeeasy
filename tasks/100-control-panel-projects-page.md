# Task 100 — Control Panel Projects Page

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add the minimal Projects list/search/create/open surface to the authenticated Task-99 control panel using Task-61/62 public REST semantics as the only business authority.

```text
- frontend projects page + typed platform REST client/cache
- <=3 milestones
- one async data/create recovery model
- no overview/deployment/settings UI
```

## Goal

Let an authenticated user find recent projects, search by name, create a project, and open it without duplicating AppsService rules, leaking internal identifiers, or creating client-only state that can diverge from durable project truth.

## Why now / dependency

Depends on Tasks 61–62 and Task 99. Task 157 owns the beginner zero-Project onboarding and AI-first start-another-Project journey that sits on top of this page's authoritative Projects state.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/33-control-panel-mvp.md
tasks/61-project-list-search-and-activity.md
tasks/62-convergent-project-create-recovery.md
tasks/99-control-panel-authenticated-shell.md
packages/contracts/src/apps.ts or current app schemas
current control-panel REST/data-client conventions after Task 99
current platform Apps HTTP endpoints
```

## Current implementation / starting map

Reuse the Task-99 authenticated request/session boundary and whatever small server-state/query abstraction Task 99 established. Do not scatter direct `fetch()`/auth/error parsing across components.

If no request/cache abstraction exists yet, add one narrow control-panel platform client that:

```text
- sends credentials only through the Task-99 supported mechanism;
- parses canonical success/error envelopes;
- validates public response payloads with shared @vibeeasy/contracts Zod schemas where practical;
- maps 401/403/auth-unavailable into the shell's central session/error handling;
- supports AbortSignal for stale requests.
```

Do not create a generic frontend SDK package.

## Locked decisions / invariants

```text
- platform REST/Application services own project authorization/business semantics;
- ordinary UI list/search/create inputs contain no workspace_id/user_id/repository/provider identity;
- public project_id is the only stable route selector after project selection;
- list/search remain bounded/keyset-paginated according to Task 61;
- no hidden "current project" session state;
- create sends natural name intent only and relies on Task-62 convergence;
- client does not manufacture idempotency keys;
- create response loss/timeout does not lead to blind repeated POST loops or optimistic duplicate cards;
- server responses/errors are runtime-validated or handled fail-closed before becoming UI state;
- search request races cannot render stale results over newer query input;
- logout/user change clears user-scoped project cache/state;
- archived state/filter appears only if the final Task-61/63 public contract supports it;
- a successful empty list must remain distinguishable from loading/error so Task 157 can safely use it as the onboarding trigger;
- the primary novice Start a Project affordance is owned by Task 157 and teaches the AI-first flow; a direct create form, if retained, is secondary/advanced rather than the default beginner experience.
```

## Implementation decisions still open

```text
- exact Task-99 data-fetch/cache mechanism;
- search debounce interval and UX, provided network requests are abortable/race-safe;
- exact cursor UX (load more/infinite list) using server cursor rather than client offsets.
```

## Scope

### Expected to change

```text
control-panel project route/page/components
narrow authenticated platform REST client/query hooks
focused frontend/component/request-race tests
```

### May change if required

```text
small missing REST adapter/mapping only when the service contract already exists and is genuinely not exposed
```

### Do not change in this task

```text
AppsService/create/search business rules
project overview
deployment/settings behavior
new idempotency framework
provider APIs
```

# Engineering proof obligations

Prove:

```text
- only authorized REST data is rendered; frontend filtering is never the authorization boundary;
- search responses are associated with the current query/request generation and stale responses are ignored/aborted;
- pagination uses server cursor and cannot duplicate/skip due to client OFFSET math;
- create timeout/lost response leads to bounded server-state refresh/recovery, not duplicate optimistic project creation;
- same canonical create conflict/archived-conflict error is shown whether REST response is immediate or recovered;
- public response parse failure becomes safe UI error instead of trusting malformed data;
- app cards/routes render no workspace/internal/provider IDs;
- cache is cleared/re-keyed when authenticated principal changes.
```

## Prohibited shortcuts for this task

```text
- direct DB/provider calls from frontend;
- client-generated workspace_id/repository/idempotency key;
- optimistic project card before durable create success when lost-response semantics are unresolved;
- OFFSET-based client pagination;
- `setTimeout` race hacks instead of abort/request identity;
- trusting TypeScript casts for network JSON without the established runtime schema path;
- per-component ad hoc 401/session handling;
- storing project lists across logout without user-scoped invalidation.
```

# Implementation playbook

## Milestone 1 — bounded recent list/search with race-safe data loading

### Deliverable

Projects page renders recent projects and lexical search from Task-61 REST responses using shared typed schemas/client conventions.

### Implementation direction

Use server cursor. Search may debounce to reduce requests, but correctness comes from abort/request-key semantics, not timing. Render explicit loading/empty/error/partial pagination states.

### Validate before continuing

Tests cover:

```text
successful empty list distinct from loading/error
multiple pages/equal timestamps via server cursor
rapid A→AB→ABC search where old response arrives last
401/session expiry delegated to shell
malformed/unexpected response fails safely
```

## Milestone 2 — convergent create capability / advanced UI path

### Deliverable

If the control panel exposes a direct create capability, it sends `{ name }`, consumes canonical Task-62 result/error, and refreshes authoritative project state. This is not the primary novice onboarding path; Task 157 owns the AI-first start flow.

### Implementation direction

Disable/serialize the same form submission while one request is in flight as a UX guard, but do not treat that as correctness. If transport outcome is unknown, use Task-62 recovery/discovery semantics to refresh/reconcile before offering another create attempt.

### Validate before continuing

Network-failure/lost-response fixture proves UI does not invent a duplicate project/idempotency token.

## Milestone 3 — stable open/select route

### Deliverable

Clicking/opening a project navigates to a route keyed only by public `project_id`; browser reload/deep-link preserves selection without hidden session state.

### Validate before continuing

Rename does not invalidate route identity and no internal identifier appears in URL.

# Failure / recovery cases to implement

```text
list/search unavailable
stale search response race
invalid cursor/server result
empty results
create validation/conflict/archived conflict
create response outcome unknown
expired session/principal change
```

# Tests

Required focused coverage:

```text
list/search/create/open
server cursor pagination
stale request cancellation/ignore
lost-response create reconciliation UX
no workspace/idempotency/provider fields sent/rendered
runtime response validation
cache isolation across user/session change
```

# Verification ladder

```bash
# control-panel typecheck/unit/component tests
corepack pnpm check
# configured deployed projects-page browser smoke
```

# Documentation impact

No durable architecture change expected unless a new public REST route is required. Update control-panel developer docs only for established data-client conventions if they become reusable across Tasks 101–103.

# Acceptance criteria

- [ ] recent list/search is bounded, cursor-driven, and race-safe;
- [ ] create uses natural name intent and Task-62 server-owned convergence;
- [ ] unknown create outcome cannot create an optimistic duplicate;
- [ ] open route uses stable public project_id only;
- [ ] network responses/errors follow canonical typed runtime contracts;
- [ ] auth/user cache isolation is correct;
- [ ] no business/provider/internal logic is duplicated into UI;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when project discovery/create/open works as a safe projection of platform state. Do not build overview/deployment/settings UI.

# Non-goals

```text
- No project overview.
- No deployments/settings.
- No IDE/chat.
- No generic frontend SDK framework.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- server-state authority:
- request race/recovery handling:
- public/internal data boundary:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
