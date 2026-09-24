# Task 102 — Control Panel Deployments

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add bounded deployment history/status and the minimal deploy action to the Task-101 project overview using Task-96 public deployment semantics as the sole execution/state authority.

```text
- frontend deployment panel + existing public deployment REST API
- <=3 milestones
- one async deployment/status-refresh failure model
- no project lifecycle/settings work
```

## Goal

Let a human start production deployment, inspect bounded durable deployment history/status, and understand which deployment is currently live without duplicating the deployment state machine, exposing provider internals, or creating polling/retry behavior that can trigger duplicate work.

## Why now / dependency

Depends on Tasks 96–98 and Task 101.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/33-control-panel-mvp.md
tasks/96-production-deployment-public-surface.md
tasks/97-deployment-cancellation-semantics.md
tasks/98-production-deployment-cloud-acceptance.md
tasks/101-control-panel-project-overview-and-preview.md
current control-panel typed request/query conventions
current deployment REST schemas/endpoints
```

## Current implementation / starting map

Reuse Task-99/100 request/session/query infrastructure and Task-96 public deployment schemas. The UI must not know Workflow instance IDs, WfP candidate script names, Git source SHA, D1 provider identity, or internal deployment phases not present in the public contract.

## Locked decisions / invariants

```text
- UI uses provider-neutral Task-96 deployment resources only;
- deploy sends app-level intent only;
- no client-generated idempotency token/source SHA/repository/provider field;
- initial deploy response is durable intent/status, not proof production changed;
- UI never marks a deployment/live release successful optimistically;
- current/live deployment comes from canonical `current`/active production state, never latest timestamp;
- history is server-bounded/keyset-paginated;
- async refresh observes durable deployment status only and stops/backs off appropriately;
- status refresh GETs cannot create/retry deployment side effects;
- an uncertain/reconciling state is shown truthfully rather than converted to failed or retried automatically;
- previous active production remains identified only when the public resource proves it;
- cancellation UI appears only if Task 97 public operation/state supports it;
- raw Workflow/provider IDs/log payloads/build source are not shown;
- switching project/user invalidates deployment queries/pollers.
```

## Implementation decisions still open

```text
- exact refresh cadence/backoff using Task-99 chosen query layer;
- whether focused tab/visibility awareness pauses polling when appropriate;
- exact small history page UX;
- exact confirmation UX for PRODUCTION_WRITE action (human clarity only; no fake backend `confirm` boolean).
```

## Scope

### Expected to change

```text
control-panel deployment panel/components
public deployment queries/mutations
focused async polling/history/action tests
```

### Do not change in this task

```text
deployment orchestration/provider logic
public deployment schemas unless a real Task-96 contract bug exists
raw provider log access
project lifecycle/settings
```

# Engineering proof obligations

Prove:

```text
- a deploy button click issues at most one mutation request per explicit user action despite rerenders/double-click UX;
- transport timeout/unknown response does not trigger automatic repeated POST; UI refreshes/discovers durable deployment state instead;
- GET status/history refreshes are safe and side-effect free;
- polling has one active timer/query per selected deployment/app and is cancelled on navigation/session change;
- polling uses bounded cadence/backoff and stops on terminal stable states; no tight retry loop under provider/reconciling state;
- current/live badge follows active production state, not latest history item;
- failed/reconciling later deployment never hides the still-active previous release;
- history continuation uses server cursor and avoids duplicate rows when new deployments arrive;
- cancellation action, if present, maps exactly to Task-97 semantics and never says rollback;
- no provider/internal data appears in DOM, analytics, error boundary, or query keys that become user-visible.
```

## Prohibited shortcuts for this task

```text
- optimistic `succeeded`/`live` immediately after deploy POST;
- automatic retry of production.deploy mutation after network error;
- setInterval polling that survives route/logout changes;
- one-second infinite polling regardless of terminal state/page visibility;
- latest deployment == current production heuristic;
- OFFSET pagination/client sorting over partially loaded history;
- displaying raw server/provider error JSON;
- frontend reconstruction of deployment state machine from timestamps/provider info.
```

# Implementation playbook

## Milestone 1 — bounded deployment history/status projection

### Deliverable

Render canonical deployment resources with status, high-level phase, timestamps/duration, active/current indicator, production URL, and safe failure summary.

### Implementation direction

Use server keyset cursor and query keys scoped by authenticated user/app. Unknown future state values degrade to neutral "needs attention" presentation rather than false terminal status.

### Validate before continuing

Fixtures cover empty history, pagination, equal/new timestamps, succeeded/current vs succeeded/not-current, failed/reconciling, and safe errors.

## Milestone 2 — explicit deploy action + lost-response UX

### Deliverable

Human can initiate Task-96 app-level deployment exactly once per explicit action and then observe durable state.

### Implementation direction

Disable duplicate submit while the request is in flight as UX only. On timeout/lost response:

```text
DO NOT auto-POST again
→ refresh public deployment history/status
→ use Task-91/96 durable intent recovery to find/resume product state
→ offer explicit retry only when canonical error/next_action says a new action is safe/required
```

### Validate before continuing

Failure injection proves transport loss cannot generate a client retry storm or duplicate optimistic deployment row.

## Milestone 3 — bounded status refresh + optional cancellation

### Deliverable

Queued/running/reconciling deployments refresh with bounded adaptive behavior and terminal states settle. If Task 97 exposes cancellation, the panel offers truthful stop-request UX.

### Implementation direction

Use the chosen query library's cancellation/refetch controls or one well-owned timer abstraction. Prefer slower backoff for long-running/reconciling phases; refresh immediately after known mutations/events. Pause unnecessary polling when route/user changes.

### Validate before continuing

Test unmount/navigation, auth expiry, long-running deployment, reconciling state, terminal state, and cancel request.

# Failure / recovery cases to implement

```text
deploy request validation/rejection
deploy response lost/timeout
long-running queued/building/publishing state
failed deployment
reconciling/unknown outcome
history/status endpoint transient error
production URL unavailable
expired auth/session during polling
```

# Tests

Required focused coverage:

```text
bounded keyset history
single deploy mutation per user action
lost-response refresh/recovery without automatic mutation retry
poll cancellation/backoff/terminal stop
previous-production-preserved messaging
current != latest correctness
optional truthful cancellation UX
no provider/Workflow IDs/raw logs
```

# Verification ladder

```bash
# control-panel typecheck/unit/component tests
corepack pnpm check
# configured deployed control-panel deployment smoke
```

# Documentation impact

No durable architecture change expected. Document a shared control-panel mutation/polling convention only if Tasks 100–103 need it and it is not already clear from code.

# Acceptance criteria

- [ ] bounded deployment history/status renders from Task-96 public truth;
- [ ] deploy action sends only app-level intent and is not automatically replayed after unknown response;
- [ ] current/live production is derived from canonical active state;
- [ ] polling is bounded/cancellable and stops appropriately;
- [ ] failed/reconciling states preserve truthful prior-production UX;
- [ ] optional cancellation matches Task-97 semantics exactly;
- [ ] no provider/Workflow IDs/raw logs/business state machine are duplicated in UI;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when humans can deploy and observe production safely as a projection of durable server state. Do not add lifecycle/settings actions or provider diagnostics console.

# Non-goals

```text
- No raw provider logs.
- No deployment orchestration changes.
- No custom rollback UI.
- No project settings/lifecycle UI.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- mutation retry/lost-response behavior:
- polling lifecycle/bounds:
- durable/current-state mapping:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
