# Task 256 — Control Panel Deployment Controls and Live Release UX

**Status:** Live-refresh implementation complete; retry/cancel controls deferred by the user on 2026-10-06.

> Current authorized scope: Milestone 1 and its polling/browser proof only. The
> user explicitly chose “defer controls” after inspection found no public
> server-owned cancel/retry eligibility field. Do not infer eligibility in the
> browser or expand public schemas as part of this task. The control/mutation
> requirements below are preserved as deferred follow-up, not passed acceptance.
> Task 103 is superseded; Task 257 follows the completed refresh scope.
**Priority:** P0
**Parent:** [33 — Closed-Beta Human Control Panel](33-control-panel-mvp.md)
**Depends on:** [102 — Control Panel Production Overview and Deployment History](102-control-panel-deployments.md), [97 — Deployment Retry and Cancellation Semantics](97-deployment-cancellation-semantics.md), and [98 — Automatic Production Release Cloud Acceptance](98-production-deployment-cloud-acceptance.md).
**Successor:** [257 — Phase K Project Workspace UX Coherence](257-phase-k-project-workspace-ux-coherence.md).

## Task-size gate — must pass before implementation

~~~text
[x] one outcome: add truthful live release progress plus server-authorized retry/cancel controls
[x] one mutation/reconciliation failure model
[x] one frontend refresh-policy owner
[x] <=3 milestones
[x] no backend deployment redesign
~~~

---

# Engineering-quality gate

## A. Current authoritative path

Task 102 owns read-only production/deployment presentation.

This task adds controls only through Task 97:

~~~text
Deployments UI
→ Task-96 observation
→ Task-97 retry/cancel eligibility
→ control-panel mutation
→ same-origin BFF/REST
→ DeploymentService
→ authoritative refetch
~~~

The browser never selects Workflow IDs, provider resources, arbitrary restart steps, rollback targets, or provider identities.

## B. Known-good repository pattern

Reuse authenticated scoped TanStack Query, canonical contracts, feature api/queries/mutations ownership, Task-249 StatusBadge, Task-102 deployment detail/timeline, current safe API errors, and Vega Button / Alert / AlertDialog.

## C. State, race, retry and refresh model

Only unstable releases refresh automatically:

~~~text
queued / running / building / deploying / reconciling / cancel_requested-in-progress
→ active refresh

stable terminal/current history
→ no timer
→ normal focus/manual refresh only
~~~

Use one browser-safe owner for a 5-second active-release refresh policy unless an equivalent canonical owner already exists at implementation time. Do not scatter timing literals.

Use TanStack Query refetchInterval as a function that returns false for stable state. Keep background polling disabled. Query functions must consume AbortSignal.

Mutation model:

~~~text
retry/cancel click
→ one request
→ duplicate action disabled while pending

known success
→ invalidate/refetch exact production + deployment keys

transport timeout / outcome unknown
→ do NOT replay
→ authoritative refetch
→ show neutral checking/reconciliation feedback
→ next action comes only from refreshed server eligibility
~~~

Cancellation copy must say it stops future work where safe; it never claims rollback.

Race model:

~~~text
deployment succeeds while cancel UI is open
→ server truth wins

new desired deployment supersedes selected release
→ stale retry/cancel eligibility disappears

route/account changes
→ old reads/actions are cancelled or discarded
~~~

## D. Trust boundary

Render only public Task-96/97 state.

Never show Workflow IDs, WfP scripts, D1 IDs, source/checkpoint internals, customer SQL/source, raw provider errors, or raw build output.

## E. Framework facts to verify

Re-check pinned/current TanStack Query polling, visibility refetch, AbortSignal cancellation and mutation retry behavior.

Official references:
- https://tanstack.com/query/latest/docs/framework/react/guides/polling
- https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation
- https://tanstack.com/query/latest/docs/framework/react/guides/window-focus-refetching

## F. Frontend ownership

~~~text
server state → TanStack Query
mutations → feature mutations.ts
route state → TanStack Router
dialog open state → local React state
status visuals → Task-249 StatusBadge
interruptive cancel confirmation → shadcn AlertDialog
~~~

---

# Prohibited shortcuts

Do not add a Deploy button, auto-retry production mutations, optimistically mark product state, let the browser select restart steps, infer eligibility from status alone, poll forever/background by default, use setInterval, copy Query data into Zustand, parse raw error messages, call Workflow controls directly, or describe cancellation as rollback.

---

## Goal

Let a human follow an active automatic release and use only server-authorized retry/cancel controls without the dashboard inventing deployment truth.

## Why now

Task 102 deliberately keeps production visibility read-only. Task 97 owns control semantics and Task 98 proves the real lifecycle. This task adds human intervention only after those contracts are stable.

## Required context

~~~text
AGENTS.md
docs/control-panel-frontend.md
docs/testing.md
tasks/97-deployment-cancellation-semantics.md
tasks/98-production-deployment-cloud-acceptance.md
tasks/102-control-panel-deployments.md
tasks/249-semantic-status-system.md
current deployment feature files created by Task 102
apps/control-panel/src/lib/query/keys.ts
current API/error helpers
~~~

## Locked decisions

~~~text
- no manual Deploy
- active releases refresh only while unstable
- active refresh policy is single-owned and defaults to 5 seconds
- no automatic mutation replay
- uncertain mutation requires authoritative refetch
- retry/cancel appear only from Task-97 server eligibility
- cancellation copy never claims rollback
- succeeded/current truth wins over stale actions
- superseded releases cannot be resurrected
- no provider/runtime internals
~~~

## Scope

Expected:

~~~text
deployment mutations.ts
active-refresh Query options
deployment detail action area
mutation/reconciliation feedback
focused mutation/polling tests
real browser control convergence
~~~

May change one browser-safe timing owner or small shared Alert composition.

Do not change backend retry/cancel semantics, deployment provider phases, rollback behavior, or public schemas unless Task 98/97 actually changed before implementation.

# Engineering proof obligations

Prove:

~~~text
active release refreshes
terminal release stops polling
route/account teardown stops old polling
retry eligible/ineligible follows server
cancel eligible/ineligible follows server
duplicate click produces one request
unknown mutation produces refetch, not replay
cancel racing success converges to success/current
superseded release loses controls
old-account result never appears after account replacement
~~~

# Implementation playbook

## Milestone 1 — active release freshness
Add adaptive Query refresh with one timing owner and proper cancellation/focus behavior.

## Milestone 2 — safe retry/cancel controls
Wire Task-97 controls. Use AlertDialog for cancellation; Retry can be a normal explicit button when server-authorized.

## Milestone 3 — reconciliation UX + browser proof
Handle unknown outcomes through inspection/refetch and prove an active-to-terminal flow plus one control race against the real dashboard/backend journey.

# Verification

~~~bash
corepack pnpm --filter @vibeeasy/control-panel typecheck
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm --filter @vibeeasy/control-panel build
corepack pnpm test:dashboard:local
corepack pnpm check
git diff --check
~~~

Task 257 owns the final combined visual/accessibility acceptance.

# Acceptance criteria

- [x] automatic refresh runs only while deployment state is unstable and stops when stable;
- [ ] retry/cancel exactly match server eligibility;
- [ ] production mutations are single-send and never automatically replayed after uncertainty;
- [ ] cancellation wording never claims rollback;
- [ ] races converge to server truth;
- [x] account/route teardown removes old polling; action presentation is deferred;
- [x] no provider/internal details appear;
- [x] focused/browser/full gates pass for live refresh; control proof is deferred.

# Stop condition

Stop when human deployment intervention is truthful and bounded. Do not add rollback, raw logs, provider controls, or a release trigger.

# Non-goals

~~~text
No Deploy button
No rollback
No provider console
No raw build/runtime logs
No arbitrary Workflow restart UI
~~~

# Completion report

Append:
~~~text
Implemented:
Engineering evidence:
- polling lifecycle:
- retry/cancel eligibility:
- unknown mutation reconciliation:
- race/account isolation:
Tests:
Browser evidence:
Docs impact:
Deviations:
Follow-ups intentionally not done:
~~~


## Implementation — 2026-10-06

Implemented:
- Adaptive refresh for production summaries, loaded deployment history and detail
  through existing scoped TanStack Query options and cancellable feature APIs.
- One browser-safe `dashboardQueryPolicy.activeReleaseRefreshMs` owner (5 seconds).
  Queued/running/reconciling/cancel-requested observations enable the interval;
  terminal/empty views disable it. Background polling is disabled. Read failure
  stops the interval after existing bounded read retries; normal focus/manual
  inspection can recover it.

Engineering evidence:
- PostgreSQL/DeploymentService/public schemas retain observation truth. No backend,
  BFF, schema, mutation, provider or runtime change.
- Query observers own timers; consumed AbortSignal, observer teardown and existing
  private-cache disposal prevent route/account results from leaking forward.
- Seven focused observer tests prove each unstable state, hidden-tab pause,
  terminal stop, disposal, cancelled late reads, account replacement and recovery
  from malformed responses without interval retries.
- Retry/cancel eligibility, mutation reconciliation and control races are deferred
  by direct user instruction. Public error retry guidance already exists, but the
  public response does not expose a complete controls eligibility contract.

Research:
- Checked installed TanStack Query 5.104.0, official
  [cancellation](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation),
  [focus refetching](https://tanstack.com/query/latest/docs/framework/react/guides/window-focus-refetching)
  and [mutations](https://tanstack.com/query/latest/docs/framework/react/guides/mutations)
  documentation. Pinned queryObserver source confirms functional intervals,
  visible-tab gating and timer disposal; Node/server observers do not schedule
  timers, so browser polling tests use the existing jsdom lane.
- The task's polling reference could not be retrieved; pinned authoritative source
  establishes the mechanism. No framework upgrade was needed.

Browser evidence:
- The local Chromium journey uses real dashboard/BFF/Platform/Auth/PostgreSQL
  reads and owned release metadata fixtures, without Workflow/provider effects.
  It observes history running→failed and detail running→succeeded/current without
  manual refresh. Existing desktop/mobile/auth/privacy assertions remain intact.
- First browser assertion incorrectly expected the production-summary label Live
  in release detail. Its captured snapshot already showed Succeeded/current and
  six succeeded steps. Corrected the assertion to the existing detail label;
  no timeout or product behavior changed. Existing fixture cleanup runs in finally.

Docs impact: updated control-panel-frontend.md, configuration.md and testing.md
for adaptive refresh ownership, lifecycle/error policy and proof classification.

Deviations: controls explicitly deferred by the user. No Deploy button, rollback,
control eligibility inference, new public schemas or deployment mutations.

Follow-ups intentionally not done: retry/cancel UI and associated mutation/race
proof, pending a separately authorized server-owned eligibility contract;
Task 257 combined visual/accessibility acceptance. Task 103 Settings is superseded.


Verification:
- `corepack pnpm --filter @vibeeasy/control-panel typecheck`: passed.
- `corepack pnpm --filter @vibeeasy/control-panel test`: 111 passed (seven new
  polling/cancellation/account/error tests).
- `corepack pnpm --filter @vibeeasy/control-panel build`: passed; existing bundle
  size warning remains.
- `DATABASE_URL=<canonical local database> corepack pnpm test:dashboard:local`:
  passed after the label correction above, including real active-to-terminal
  history/detail convergence and owned fixture cleanup.
- Stopped the owned local launcher and verified ports 5173/8787/8788 were free
  before the full gate; local PostgreSQL retains its normal developer lifetime.
- `corepack pnpm check`: passed, all 26 Turbo tasks and 1,552 deterministic tests,
  including PostgreSQL/workerd, builds, typechecks, live-D1 and static gates.
- `corepack pnpm docs:check` and `git diff --check`: passed.
- No cloud/provider acceptance, deployment, schema change, database reset or AX
  run; this is dashboard read freshness with no agent-facing contract change.

Live-refresh scope is complete. Controls remain deferred, not accepted as passed.
The successor is Task 257; Task 103 is superseded.
