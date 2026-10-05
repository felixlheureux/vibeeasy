# Task 250 — Cloudflare Long-Running Operation Workflow Foundation

**Priority:** P0
**Parent:** [32 — Production Deployment Workflow](32-production-deployment-workflow.md)
**Successors:** [92 — Durable Deployment Workflow Orchestration](92-durable-deployment-workflow-orchestration.md), later [107 — Persistent Resource Purge](107-persistent-resource-purge.md)

## Task-size gate — must pass before implementation

This file is an executable coding-agent task, not an epic.

~~~text
[x] one dominant outcome: establish the minimal Cloudflare Workflow runtime/control foundation reused by long-running domain operations
[x] no deployment business phases
[x] no Project purge business phases
[x] no Cloudflare Queue
[x] no generic jobs table/framework
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

VibeEasy already owns durable product state in PostgreSQL. Long-running execution needs a Cloudflare-native runner, not another product-state database.

Target layering:

~~~text
domain row/operation ID in PostgreSQL
→ deterministic Workflow instance ID
→ domain-specific Workflow class
→ narrow application-service phase methods
→ provider/runtime adapters

PostgreSQL
→ product truth

Cloudflare Workflow
→ durable execution / queueing / retry / control evidence
~~~

The foundation may provide small helpers for deterministic IDs and create/get/restart/terminate/subscribe behavior. Domain Workflow classes remain explicit.

## B. Known-good repository pattern

Reuse canonical Wrangler/config generation, Cloudflare bindings/types, application-service/provider-port boundaries, safe observability, and real workerd/Cloudflare acceptance patterns.

Do not hide Workflow APIs behind a large internal orchestration framework.

## C. State, race, and retry model

~~~text
durable domain operation exists first
→ derive deterministic Workflow instance ID from operation kind + internal ID
→ create instance

create response lost / duplicate start
→ get deterministic instance
→ converge on the same Workflow identity

Workflow step retry
→ may replay the application callback
→ domain/provider phase must therefore be idempotent or inspect/reconcile

Workflow state expires after configured retention
→ PostgreSQL product state remains sufficient
~~~

No Workflow status is allowed to overwrite newer domain truth.

## D. Trust and data-boundary model

Workflow parameters contain only bounded trusted internal operation identity/version fields. Customer source, SQL, credentials, provider tokens, build output and arbitrary error bodies do not become Workflow parameters or event labels.

Workflow IDs remain internal.

## E. External guarantees vs observations

Current Cloudflare docs reviewed 2026-10-05:

~~~text
Workflows are Cloudflare's durable engine for dependent multi-step background work
Workflow instances have a built-in queued state
per-Workflow concurrency limits queue excess instances
step.do persists successful results and retries failed steps
waiting/sleeping instances do not consume running concurrency slots
create accepts a caller-supplied ID; get resolves the exact instance
restart can resume from a named prior step while reusing earlier cached step results
terminate is control flow, not proof external side effects rolled back
subscribe exposes instance event history/live events
Workflows cannot be deployed inside a Workers-for-Platforms namespace; the control-plane Worker can own them
~~~

Official sources:

~~~text
https://developers.cloudflare.com/workers/best-practices/workers-best-practices/
https://developers.cloudflare.com/workflows/build/workers-api/
https://developers.cloudflare.com/workflows/build/trigger-workflows/
https://developers.cloudflare.com/workflows/reference/limits/
~~~

Cloudflare's own guidance says Queues are for decoupling/fan-out/buffering/simple jobs; Workflows are for dependent multi-step durable jobs. VibeEasy deployment/purge operations are the latter.

## F. Configuration and constant ownership

Workflow binding, concurrency, retention and provider coordinates belong to Wrangler/OpenTofu/provider config owners.

Domain concurrency policy belongs to existing RuntimeConfig/QuotaPolicy only when VibeEasy—not Cloudflare account limits—owns the value.

Do not create an environment variable for every Workflow option.

## G. Applicable contract/developer rules

~~~text
product state → PostgreSQL domain tables
execution → explicit domain Workflow class
provider/runtime calls → narrow domain ports
Workflow binding/config → canonical Wrangler/OpenTofu owners
observability → fixed safe workflow/domain/phase labels
testing → workerd Workflow behavior + one configured Cloudflare start/get/retry proof if local behavior is insufficient
~~~

## Goal

Provide the smallest reusable Cloudflare Workflow control foundation needed for durable background operations while keeping every domain's product state and phases explicit.

## Why now / dependency

Phase J needs durable automatic deployment execution, and future Project purge needs the same Cloudflare primitive. Adding a Queue plus a Workflow would create two at-least-once handoffs and more reconciliation without solving a current scaling requirement.

This task precedes deployment Workflow implementation.

## Required context

Read:

~~~text
AGENTS.md
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
docs/testing.md
docs/external-dependency-research.md
tasks/32-production-deployment-workflow.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/107-persistent-resource-purge.md
apps/platform/wrangler.jsonc
apps/platform/scripts/wrangler-config.ts
apps/platform/src/env.ts
packages/config/src/**
~~~

## Current implementation / starting map

No Workflow binding/class currently owns production deployments. DeploymentService executes build/publish inline and PostgreSQL already contains deployment rows.

## Locked decisions / invariants

~~~text
- use Cloudflare Workflows, not Cloudflare Queues, for current deployment/purge orchestration
- no generic jobs table
- no generic saga/workflow framework
- one domain operation ID maps deterministically to one Workflow instance ID
- domain row exists before Workflow creation
- PostgreSQL remains authoritative product truth
- Workflow params contain immutable internal identity only
- Workflow status/events are execution evidence, never product authorization or success truth
- Workflow retries do not imply exactly-once external side effects
- domain phases own explicit inspect/reconcile behavior
- domain-specific Workflow classes remain understandable in code
- future Queue adoption requires a concrete fan-out/buffering/high-throughput need
~~~

## Implementation decisions still open

~~~text
- exact deterministic ID encoding/prefix within Cloudflare's 100-character instance-ID bound
- exact small helper/controller interface around create/get/status/restart/terminate/subscribe
- exact retention defaults for success/error instances
- exact development Workflow concurrency defaults versus Task-81 product policy
~~~

## Scope

### Expected to change

~~~text
apps/platform Workflow binding/config/types
small long-running-operation Workflow control helper/module
Wrangler/OpenTofu config if current deployment path requires provider resource declaration
focused Workflow runtime/config tests
docs architecture/config/testing
~~~

### May change if required

~~~text
apps/platform/src/index.ts exports
safe Workflow observability helpers
cloud preflight for Workflow binding
~~~

### Do not change in this task

~~~text
deployment schema/state machine
D1 provisioning/migrations
build/publish/activation
Project deletion/tombstone semantics
Cloudflare Queue resources
public REST/MCP contracts
~~~

## External research questions

Before coding re-check:

1. Current Workflow binding/config shape and compatibility-date requirements.
2. Duplicate caller-supplied instance-ID behavior and retained-ID semantics.
3. Local Vitest/workerd support for create/get/restart/terminate/subscription.
4. Current per-Workflow concurrency and retention configuration.
5. Which Workflow events/spans are safe/useful for internal diagnostics.

# Engineering proof obligations

~~~text
domain operation exists
→ deterministic Workflow ID
→ one create attempt

duplicate/concurrent/lost-response start
→ same instance identity
→ no second logical Workflow

Workflow status unavailable/expired
→ domain product row still authoritative

restart from step
→ exact named step behavior exposed through narrow helper

terminate
→ no claim that provider side effects rolled back
~~~

# Implementation playbook

## Milestone 1 — canonical Workflow binding + deterministic identity

Add the Platform-owned Workflow configuration and a tiny typed identity helper. Prove current limits/config generation and no public exposure.

## Milestone 2 — narrow instance-control helper

Implement only the operations needed by later domain tasks: create/get reconciliation, status, restart-from-step, terminate, and optional subscription/event access.

Do not build domain phase logic here.

## Milestone 3 — runtime/provider proof

Prove duplicate/lost create convergence and restart/terminate/status behavior through local Workflows; add a narrow configured cloud smoke only for behavior local mode cannot establish.

# Cross-cutting implementation rules

~~~text
- no Cloudflare Queue
- no generic job payload union
- no generic jobs/status table
- no provider call from helper beyond Workflow control
- no customer data in Workflow IDs/params/traces
- no Workflow status → product status shortcut
~~~

# Failure / recovery cases to implement

~~~text
create succeeds and response is lost
same instance started concurrently
retained deterministic ID already exists
get/status transient failure
restart invalid/missing step
terminate races terminal completion
Workflow state retention expires
~~~

# Tests

Use deterministic pure-ID/config tests plus actual Workflows runtime tests for instance lifecycle. Do not mock create/get and claim Cloudflare semantics.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm test:worker
corepack pnpm config:scan
corepack pnpm check
git diff --check
~~~

# Documentation impact

Document the durable truth split:

~~~text
PostgreSQL domain row = product truth
Cloudflare Workflow = queued/durable execution
Workflow step = retry boundary
provider phase = still needs domain idempotency/reconciliation
Cloudflare Queue = intentionally not used yet
~~~

# Acceptance criteria

- [ ] canonical Platform Workflow binding/config exists;
- [ ] deterministic domain-operation → Workflow instance identity is defined;
- [ ] duplicate/lost-response Workflow start converges to one instance;
- [ ] narrow status/restart/terminate control is reusable without a generic job framework;
- [ ] PostgreSQL/product state remains independent of Workflow retention/status;
- [ ] no Cloudflare Queue resource/dependency is introduced;
- [ ] safe runtime/config tests pass;
- [ ] full deterministic gate passes.

# Stop condition

Stop when later domain tasks can own explicit Workflow classes without repeating unsafe start/control plumbing.

Do not implement deployment or purge phases.

# Non-goals

~~~text
- No generic job scheduler
- No Cloudflare Queue
- No deployment business state
- No purge/delete business state
- No production rollback engine
~~~

# Completion report

Report exactly:

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- Workflow identity/retry model:
- config/constant ownership:
- shortcuts explicitly avoided:
Research:
Runtime/provider proof:
Tests:
Failure/recovery evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
