# Task 96 — Production Deployment Observation Surface

**Priority:** P0
**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)
**Depends on:** [95 — Production Candidate Health and Desired-Gated Activation](95-production-health-and-activation.md)
**Successor:** [97 — Deployment Retry and Cancellation Semantics](97-deployment-cancellation-semantics.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: expose bounded current/history/step state for automatic production releases
[x] read-only production/deployment observation only
[x] no manual Deploy mutation
[x] no retry/cancel controls yet
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
PostgreSQL deployments + deployment steps
projects.desired_deployment_id
projects.active_deployment_id (control-plane-confirmed active deployment)
→ DeploymentService queries/mappers
→ shared REST/MCP contracts
→ agent/dashboard observation
~~~

Workflow/provider status is not queried to build ordinary public state.

## B. Known-good repository pattern

Reuse Projects authorization, bounded keyset pagination, canonical safe errors, shared contracts, compact MCP model-visible summaries and Task-249 semantic status presentation on the dashboard.

## C. State, race, and retry model

Reads are safe/retryable. History may change while paginating; use stable keyset `(created_at,id)` and first-seen/next-cursor semantics.

## D. Trust and data-boundary model

Public resource may expose VibeEasy deployment ID, high-level status, fixed steps, timestamps, current/desired indicators, production URL and safe error code/retryability. It omits Workflow IDs, WfP script names, D1 IDs, source-backup IDs, raw build/provider errors and customer SQL/source.

## E. External guarantees vs observations

No external provider guarantee is needed for ordinary reads. Product state comes from PostgreSQL.

## F. Configuration and constant ownership

History page/result bounds use existing quota/result policy. No polling interval belongs here.

## G. Applicable contract/developer rules

~~~text
public schemas → @vibeeasy/contracts
authorization/business query → DeploymentService
REST/MCP → same mapper/service
result bounds → application/public contract
~~~

## Goal

Let agents and humans observe automatic production release progress, per-step status, current production and bounded history without exposing internal orchestration/provider details.

## Why now / dependency

Production releases are automatic, so the primary public need is observation rather than a manual deploy action.

## Required context

~~~text
AGENTS.md
docs/agent-interface.md
docs/control-panel-frontend.md
tasks/91-production-source-transition-and-deployment-intent.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/95-production-health-and-activation.md
packages/contracts/src/**
deployment schema/service
~~~

## Current implementation / starting map

Old task assumes a public `production.deploy` mutation. Remove that as the normal surface. `workspace.checkpoint` already creates the deployment intent under Task 91.

## Locked decisions / invariants

~~~text
- no manual production.deploy as normal public operation
- explicit checkpoint result may identify queued deployment
- provide current production, desired/latest release, deployment inspect and bounded history
- include fixed per-step statuses suitable for UI/agent reasoning
- public `queued/running/succeeded/failed/superseded/cancel_requested/cancelled/reconciling` only as actually implemented
- current/live derives from active pointer, not latest timestamp
- desired derives from desired pointer
- provider/Workflow/source internals omitted
- reads safe to retry
- history keyset bounded
~~~

## Implementation decisions still open

~~~text
- exact MCP names: e.g. production.inspect + deployments.list/inspect
- compact public step status fields
- whether desired/current are embedded in Project inspect or production resource
- safe error/retryability fields consumed later by Task 97/UI
~~~

## Scope

### Expected to change

~~~text
deployment public schemas/mappers
DeploymentService current/inspect/history queries
REST adapters
MCP read tools/model summaries
authorization/pagination/result tests
~~~

### May change if required

~~~text
Project inspect production summary
control-panel API/query types
~~~

### Do not change in this task

~~~text
manual deploy mutation
Workflow/provider logic
retry/cancel control
dashboard implementation (Task 102)
~~~

## External research questions

No material provider research required. Re-check current MCP tool-result conventions and current public status vocabulary before coding.

# Engineering proof obligations

~~~text
current != latest scenario → active pointer wins
desired != current scenario → both represented truthfully
failed/superseded new release → prior current remains visible
fixed step statuses → bounded/ordered
history pagination stable under new deployment insertion
authorization enforced for every read
no provider/source/internal IDs in output
~~~

# Implementation playbook

## Milestone 1 — canonical public deployment + step resources

Define bounded provider-neutral schemas and mapper from durable state.

## Milestone 2 — current/inspect/history service + REST/MCP

Implement one service path and compact MCP summaries with keyset history.

## Milestone 3 — contract/privacy/regression audit

Verify every field/status/retry hint against actual state machine and absence of old deploy mutation.

# Cross-cutting implementation rules

~~~text
- no manual deploy action
- no Workflow live lookup in ordinary reads
- no provider IDs/logs
- no OFFSET pagination
- no latest==current heuristic
~~~

# Failure / recovery cases to implement

~~~text
no production yet
queued desired first release
failed first release
current A + desired B
superseded deployment
reconciling deployment
history continuation under concurrent insert
~~~

# Tests

Real PostgreSQL integration plus REST/MCP contract tests; no provider network.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update agent interface/product docs: checkpoint queues release; production tools are observation/control, not deploy trigger.

# Acceptance criteria

- [ ] no normal public deploy mutation remains;
- [ ] current/desired/inspect/history reads exist through one service;
- [ ] fixed step status is exposed compactly;
- [ ] current production follows active pointer;
- [ ] history is bounded/keyset stable;
- [ ] no provider/source internals leak;
- [ ] full gates pass.

# Stop condition

Stop when automatic releases are fully observable. Task 97 adds control/retry semantics.

# Non-goals

~~~text
- No deploy button/tool
- No provider diagnostics console
- No retry/cancel yet
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- public state mapping:
- current/desired/history:
- bounds/privacy:
Tests:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
