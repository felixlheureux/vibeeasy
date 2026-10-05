# Task 102 — Control Panel Automatic Production Releases

**Priority:** P0
**Depends on:** [96 — Production Deployment Observation Surface](96-production-deployment-public-surface.md), [97 — Deployment Retry and Cancellation Semantics](97-deployment-cancellation-semantics.md), [101 — Control Panel Project Overview and Preview](101-control-panel-project-overview-and-preview.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: show automatic production release/current/history/step state and safe controls on the Project page
[x] no Deploy button/mutation
[x] one async observation/control failure model
[x] uses Task-249 semantic status system
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
explicit workspace.checkpoint by agent/user
→ automatic server-side deployment intent

control panel
→ Task-96 current/desired/history/inspect reads
→ Task-97 retry/cancel controls when offered
~~~

The dashboard observes and controls an existing automatic release. It does not create one.

## B. Known-good repository pattern

Reuse authenticated scoped TanStack Query infrastructure, canonical shared contracts, Task-249 semantic StatusBadge/tokens, existing bounded polling/refetch conventions, and current Project overview composition.

## C. State, race, and retry model

Reads are safe. Retry/cancel mutations are not automatically replayed after transport uncertainty; the UI refetches deployment truth before offering another control.

Polling/refetch watches queued/running/reconciling releases only, is cancelled on navigation/account change, backs off, and stops on stable terminal state. Current production always comes from server `current`, not history ordering.

## D. Trust and data-boundary model

UI displays only public VibeEasy deployment/step state. Never show Workflow IDs, WfP script names, D1 IDs, checkpoint/source backup IDs, build logs, raw provider errors or customer SQL/source.

## E. External guarantees vs observations

No provider APIs are consumed by the browser. All truth comes through Platform public contracts.

## F. Configuration and constant ownership

Polling cadence/backoff is frontend query policy, not deployment product timeout. Reuse existing dashboard query conventions; no one-second permanent interval.

## G. Applicable contract/frontend/developer rules

~~~text
server state → Task-96 contracts
status visual → Task-249 semantic status primitive
controls → Task-97 only
navigation/cache → existing account-scoped Query conventions
testing → Testing Library + MSW + real browser journey
~~~

## Goal

Let a human understand what production is serving, what automatic release is desired/in progress, each release step, failure/retry/cancel state, and deployment history—without a manual Deploy button.

## Why now / dependency

Phase J changes production from an explicit deploy action to checkpoint-driven automatic releases. The old Task 102 Deploy button would contradict the product model.

## Required context

~~~text
AGENTS.md
docs/control-panel-frontend.md
docs/testing.md
tasks/96-production-deployment-public-surface.md
tasks/97-deployment-cancellation-semantics.md
tasks/249-semantic-status-system.md
apps/control-panel/src/features/projects/**
current scoped query/API/error conventions
~~~

## Current implementation / starting map

The Project page currently has development/preview UI and production placeholder text. Old Task 102 expected a manual Deploy button; that assumption is removed.

## Locked decisions / invariants

~~~text
- no Deploy button
- checkpoint/release explanation is concise: production updates automatically after an explicit checkpoint
- show current production separately from latest desired/in-progress release
- current/live never inferred from newest history row
- fixed release steps use shared semantic statuses
- queued/running/reconciling state refresh is bounded/cancellable
- retry appears only when server marks the deployment retryable
- cancel appears only when server semantics allow it
- retry/cancel uncertain response triggers authoritative refetch, not automatic replay
- failed/superseded next release does not hide current production
- raw provider/Workflow/source details stay absent
~~~

## Implementation decisions still open

~~~text
- exact card/table composition within Project overview
- compact step timeline/list presentation
- exact adaptive refetch cadence using existing Query features
- whether current and desired release are one card or clearly separated sub-sections
~~~

## Scope

### Expected to change

~~~text
Project production/deployment panel components
deployment read/control API helpers
TanStack Query options
status/step presentation
focused UI tests
real browser journey
~~~

### May change if required

~~~text
small shared status mapping definitions
Project overview layout
docs/control-panel-frontend.md
~~~

### Do not change in this task

~~~text
deployment orchestration
public deployment schemas
workspace.checkpoint semantics
provider diagnostics/log APIs
manual Deploy backend action
~~~

## External research questions

No new provider research. Before coding, review the final Task-96/97 contracts and the current Task-249 semantic-tone vocabulary.

# Engineering proof obligations

~~~text
no production yet → explanatory neutral state
current A + desired B running → A shown live; B shown releasing
B fails → A remains live; B failed/retry if allowed
B superseded by C → B superseded; C desired
release succeeds → current changes only when server reports active
retry mutation response lost → refetch before another retry
cancel response lost → refetch before another cancel
navigation/logout → stop release polling and clear user-scoped state
~~~

# Implementation playbook

## Milestone 1 — current/desired release + step projection

Render current production and latest desired release using Task-96 queries and Task-249 status tones. Include compact fixed-step progress.

## Milestone 2 — safe retry/cancel controls

Add only server-authorized Task-97 controls with no automatic mutation retry and clear non-rollback wording for cancellation.

## Milestone 3 — bounded observation + real browser journey

Add cancellable/refocus-aware refresh for unstable releases and prove checkpoint in agent/API causes dashboard-observed automatic release without a dashboard Deploy request.

# Cross-cutting implementation rules

~~~text
- no Deploy button
- no optimistic succeeded/current
- no latest==current heuristic
- no perpetual setInterval
- no automatic retry of production controls
- no provider/internal data in DOM/query keys
~~~

# Failure / recovery cases to implement

~~~text
no deployment
queued release
long-running release
failed/reconciling
superseded release
retry/cancel unavailable
retry/cancel response unknown
history continuation failure
auth/session change
~~~

# Tests

Use focused Testing Library/MSW for all product states and one real local/deployed browser journey through dashboard → server state. No mocked Deploy click because no such operation exists.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm test:dashboard:local
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update control-panel docs: explicit checkpoint triggers automatic release; dashboard observes production and offers only safe retry/cancel controls.

# Acceptance criteria

- [ ] dashboard has no manual Deploy action;
- [ ] current and desired/in-progress production states are distinct;
- [ ] fixed deployment steps use shared semantic statuses;
- [ ] failed/superseded release preserves visible current production;
- [ ] retry/cancel exactly match Task-97 server eligibility;
- [ ] unknown mutation response refetches before replay;
- [ ] polling/refetch is bounded/cancellable;
- [ ] no provider/Workflow/source internals appear;
- [ ] focused/browser/full gates pass.

# Stop condition

Stop when humans can observe and safely control automatic releases. Do not add provider console/rollback/custom-domain UI.

# Non-goals

~~~text
- No Deploy button
- No raw build/provider logs
- No rollback UI
- No provider-management console
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- current/desired mapping:
- status/step presentation:
- retry/cancel/lost-response behavior:
- polling lifecycle:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
