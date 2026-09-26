# Task 96 — Production Deployment Public Surface

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: expose the durable production deployment model through one bounded provider-neutral REST/MCP surface.

```text
- protocol schemas + DeploymentService adapters/history queries
- <=3 milestones
- one authorization/bounded-result failure model
- no provider orchestration changes
```

## Goal

Expose Project-level deploy/status/history semantics that reflect durable product state truthfully, require no Git/SHA/Workflow/Cloudflare plumbing, and remain useful during queued/running/failed/reconciling/cancel-related states.

## Why now / dependency

Depends on Tasks 91–95. Task 97 adds cancellation behavior without changing the rest of the public deployment resource.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/32-production-deployment-workflow.md
tasks/91-production-source-transition-and-deployment-intent.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/95-production-health-and-activation.md
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
Task-40 typed tool registry/manifest
current deployment protocol/http/mcp files
packages/db/src/schema/deployments.ts
```

## Current implementation / starting map

Reuse one `DeploymentService` application path. Public resources map PostgreSQL product state, not Workflow/provider status.

Current pre-Task-91 deployment APIs may still expose caller SHA/idempotency details. Remove obsolete public plumbing only when the Task-91 Project-level intent path has replaced it.

## Locked decisions / invariants

```text
- normal deploy input is `{ project_id }` plus only genuine product intent; no repository/branch/SHA/provider IDs;
- no caller-generated opaque idempotency key is required for ordinary MCP deploy;
- deploy is asynchronous/durable and returns deployment identity + durable product status;
- deployment ID is the stable selector after creation;
- deploy consequence is PRODUCTION_WRITE and is not declared blindly idempotent;
- status/history are READ and safe to retry;
- PostgreSQL state/phase is authoritative; Workflow/provider statuses are diagnostic only;
- `reconciling`/outcome-unknown product state is represented explicitly rather than collapsed into failed;
- failed pre-activation deployment exposes that previous Project production remains active where useful, without leaking provider details;
- provider/Workflow/account/script/resource IDs remain internal;
- source SHA is internal provenance and not required in ordinary agent result; expose only if there is a clearly justified human diagnostic field owned by docs/contracts;
- no fake `confirm`/`approved` boolean represents human approval;
- history is stable keyset pagination, not OFFSET pagination hidden behind an opaque cursor;
- safe errors use canonical error codes/details/next_action from the hardened error layer.
```

## Implementation decisions still open

```text
- final public tool names consistent with current manifest vocabulary;
- exact compact phase/status enum exposed publicly;
- exact production URL/current-deployment fields;
- exact keyset cursor tuple (for example created_at + deployment id);
- exact deploy retry metadata derived from Task-91 lost-response semantics.
```

## Scope

### Expected to change

```text
packages/contracts deployment schemas/manifest
apps/platform deployment HTTP/MCP adapters
DeploymentService public queries/mappers
bounded history/status query tests
normalized contract/AX fixtures as needed
```

### Do not change in this task

```text
Workflow/build/publisher/activation internals
cancellation behavior
maintenance reconciliation
provider adapters
```

# Engineering proof obligations

Prove:

```text
- REST and MCP use the same DeploymentService functions/mappers;
- Project authorization is rechecked server-side for deploy/status/history;
- callers cannot select repository, source SHA, WfP candidate, Workflow instance, D1 ID, or active pointer;
- same durable deployment is returned after Task-91 lost-response retry semantics;
- public `reconciling` is distinguishable from terminal failure;
- history ordering is deterministic when timestamps collide;
- cursor cannot cross Project/authorization scope silently;
- page-size bounds are enforced by query/schema before unbounded collection;
- safe deployment errors never include provider response bodies, build logs, customer source, or secrets;
- MCP text summaries do not duplicate large structured result payloads.
```

## Prohibited shortcuts for this task

```text
- direct DB queries duplicated separately in REST and MCP handlers;
- exposing internal SHA/workerName/workflowId because they are convenient debugging fields;
- OFFSET pagination;
- deriving product status from live Workflow status on every request;
- treating a skipped/failed provider diagnostic lookup as product failure;
- returning raw build/provider error text;
- requiring a new caller idempotency key even though Task 91 owns durable intent;
- giant prose descriptions compensating for weak structured schemas.
```

# Implementation playbook

## Milestone 1 — canonical public deployment resource + keyset query

### Deliverable

Define one compact provider-neutral deployment resource, status/phase representation, and bounded history cursor.

### Implementation direction

Useful product fields may include:

```text
id
project_id
status
phase or high-level stage
time created/started/finished
production_url when meaningful
current/active boolean when meaningful
cancel_requested after Task 97 only if contract addition is coordinated
safe canonical error summary
```

Do not leak internal execution identity.

### Validate before continuing

Contract tests assert allowed fields and explicitly reject known internal/provider fields.

## Milestone 2 — Project-level deploy + inspect/status adapters

### Deliverable

REST/MCP expose Task-91 deployment intent and durable status through the same service path.

### Implementation direction

MCP metadata/result must reflect actual effects:

```text
deploy → PRODUCTION_WRITE, durable asynchronous intent
inspect/status → READ
```

Retry guidance must follow Task-91 durable recovery, not generic safe retry claims.

### Validate before continuing

Authorization, effect/retry metadata, and lost-response replay tests pass through public transport.

## Milestone 3 — bounded stable history

### Deliverable

Authorized Project deployment history uses deterministic keyset pagination and the canonical mapper.

### Validate before continuing

Test equal timestamps, invalid/tampered cursor, max limit, inaccessible Project, empty page, and continuation without duplicates/skips.

# Failure / recovery cases to implement

```text
inaccessible Project/deployment
invalid/tampered/out-of-scope cursor
failed deployment safe error mapping
reconciling/unknown state
lost deploy response followed by rediscovery/status
```

# Tests

```text
no Git/SHA/provider/idempotency-key input
no provider/workflow IDs in results
PRODUCTION_WRITE/read metadata truthful
keyset history authorized/bounded/stable
REST/MCP same service semantics
reconciling differs from failed
canonical safe error only
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check:architecture
corepack pnpm check
```

Run deterministic AX contract scenarios from Task 53 if deployment scenarios already exist; do not add an external-LLM requirement.

# Documentation impact

Update `docs/agent-interface.md` and deployment architecture for the final public Project vocabulary/effect/retry semantics.

# Acceptance criteria

- [ ] Project-level deploy/status/history surface exists through one DeploymentService path;
- [ ] ordinary contracts expose no Git/SHA/provider/Workflow/idempotency plumbing;
- [ ] statuses including reconciling/unknown truth are represented accurately;
- [ ] results/history are bounded, keyset-stable, and provider-neutral;
- [ ] consequence/retry metadata matches real durable behavior;
- [ ] safe errors remain canonical/redacted;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when deployment public API is complete except cancellation. Do not alter provider execution or add UI.

# Non-goals

```text
- No cancellation in this task.
- No provider internals in public results.
- No custom domains/canary controls.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- public/internal boundary:
- pagination/bounds:
- retry/status truthfulness:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
