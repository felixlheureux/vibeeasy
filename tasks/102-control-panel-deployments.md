# Task 102 — Control Panel Deployments

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add bounded deployment history/status and the minimal deploy action to the Task-101 project overview using Task-96 public deployment semantics.

```text
- frontend deployment panel + existing deployment REST API
- <=3 milestones
- one async-deployment/status failure model
- no project lifecycle/settings work
```

## Goal

Let a human start production deployment, inspect bounded deployment history/status, and understand which deployment is currently live without seeing Workflow/Cloudflare internals.

## Why now / dependency

Depends on Tasks 96–98 and Task 101.

## Required context

Read:

```text
tasks/33-control-panel-mvp.md
tasks/96-production-deployment-public-surface.md
tasks/98-production-deployment-cloud-acceptance.md
tasks/101-control-panel-project-overview-and-preview.md
current deployment REST endpoints
```

## Locked decisions / invariants

```text
- UI uses provider-neutral deployment resources;
- deployment history is bounded/paginated;
- deploy action uses app-level intent, not Git/SHA/provider fields;
- asynchronous status is polled/refreshed through public durable deployment state;
- previous active production remains identified truthfully when a newer deploy fails;
- raw Workflow/provider IDs/log payloads are not shown.
```

## Scope

Expected: deployment panel/components/data client/focused tests. Do not alter deployment orchestration or add raw provider logs.

# Implementation playbook

## Milestone 1 — bounded deployment history/status

Render status, timestamps/duration, current/live indicator, production URL, and safe failure summary from Task-96 resources.

**Gate:** no provider/internal field rendered.

## Milestone 2 — deploy action

Trigger app-level production deploy, then track durable status without requiring source/provider details or fake approval booleans.

**Gate:** failed pre-activation deploy leaves previous production visibly live when true.

## Milestone 3 — asynchronous failure/recovery UX

Handle queued/building/deploying/reconciling/failed/succeeded/cancel states supported by the final public model with bounded refresh behavior.

# Failure / recovery cases to implement

```text
deploy request rejected
long-running queued/building state
failed deployment
reconciling/unknown provider outcome
production URL unavailable
```

# Tests

```text
bounded history
start deploy
status refresh
previous-production-preserved messaging
no Workflow/provider IDs/log payloads
```

# Verification ladder

```bash
# focused frontend tests
corepack pnpm check
```

Run deployed control-panel deployment smoke when configured.

# Documentation impact

No durable architecture change expected unless UI requires a missing public deployment endpoint.

# Acceptance criteria

- [ ] bounded deployment history/status renders correctly;
- [ ] deploy action uses app-level intent;
- [ ] current/live production is clear;
- [ ] failed/reconciling states are truthful;
- [ ] no provider/Workflow IDs or raw logs are exposed;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when humans can deploy/observe production safely; do not add project lifecycle/settings actions.

# Non-goals

```text
- No raw provider logs.
- No deployment orchestration changes.
- No project settings/lifecycle UI.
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
