# Task 250 — Cloudflare Long-Running Operation Workflow Foundation

**Priority:** P0
**Status:** Complete — 2026-10-05; local runtime and deterministic validation, no deployment.
**Parent:** [32 — Production Deployment Workflow](32-production-deployment-workflow.md)
**Successors:** [91 — Checkpoint-Derived Deployment Intent](91-production-source-transition-and-deployment-intent.md), [92 — Durable Deployment Workflow Orchestration](92-durable-deployment-workflow-orchestration.md), later [107 — Persistent Resource Purge](107-persistent-resource-purge.md)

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

At task entry, no Workflow binding/class existed for production deployments.
The completed foundation reserves a fail-closed `DeploymentWorkflow` and its
binding. DeploymentService still executes build/publish inline; replacement of
that execution owner belongs to Task 92. PostgreSQL deployment rows are unchanged.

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

- [x] canonical Platform Workflow binding/config exists;
- [x] deterministic domain-operation → Workflow instance identity is defined;
- [x] duplicate/lost-response Workflow start converges to one instance;
- [x] narrow status/restart/terminate control is reusable without a generic job framework;
- [x] PostgreSQL/product state remains independent of Workflow retention/status;
- [x] no Cloudflare Queue resource/dependency is introduced;
- [x] safe runtime/config tests pass;
- [x] full deterministic gate passes.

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

Implemented:

- Platform `DEPLOYMENT_WORKFLOW`, generated binding types and an explicit reserved domain entrypoint. It validates immutable identity/version and instance-ID agreement, then fails closed until Task 92 implements phases. No public start path exists.
- Internal `WorkflowControl`: deterministic identity, one create followed by exact-ID lookup on rejection, status-only observation, exact named-step restart, and terminal-race/lost-response termination inspection. Control uncertainty maps to the existing canonical inspect-first error with fixed diagnostic labels.

Engineering evidence:

- authoritative path reused: existing Platform exports, Wrangler generator, Config package, generated Env types, error boundary and Worker test lane. Domain state/schema and current inline executor are untouched.
- Workflow identity/retry model: fixed operation kind + canonical lowercase internal UUID; payload version does not change identity. Domain callers must commit and freshly check eligible PostgreSQL intent before start, including after retention. The helper cannot authorize domain work or guarantee exactly-once effects.
- config/constant ownership: `deploymentWorkflowConfig` owns environment naming, provider concurrency one, and explicit three-day success/error retention in base/local/types/deploy modes. No new env variable, per-instance override or OpenTofu resource.
- shortcuts explicitly avoided: no Queue, jobs table, payload dispatcher, public Workflow IDs, raw status output/error projection, message-based duplicate classification, create replay, restart-from-beginning fallback or domain-state update.

Research:

- Checked current [Workers API](https://developers.cloudflare.com/workflows/build/workers-api/), [limits](https://developers.cloudflare.com/workflows/reference/limits/), [local development](https://developers.cloudflare.com/workflows/build/local-development/), [test APIs](https://developers.cloudflare.com/workers/testing/vitest-integration/test-apis/), [Workflows changelog](https://developers.cloudflare.com/changelog/product/workflows/) and [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/).
- Matched Wrangler 4.147.0 schema, generated workerd 1.20261001.1 types, Miniflare 5.20261001.0-alpha implementation and Vitest plugin 1.3.6. Kept compatibility date 2026-09-21. Explicit three-day retention avoids dependence on differing account/default-retention descriptions.

Runtime/provider proof:

- Eight actual local Workflow tests pass: reserved receiver, payload/identity rejection, concurrent/retained duplicate create, real step retry, lost create, lost create plus lookup outage, named restart/cache reuse, termination/terminal races, unresolved control and deleted-state absence. Fault decorators preserve real effects; controlled retry reaches attempt two.
- Each fixture owns/deletes its exact instance and disposes introspection. Local absence after deletion is not elapsed cloud-retention proof. Hosted concurrency/hibernation/retention and deployment acceptance remain later domain/provider gates; no cloud publication was needed for the tested control APIs.

Tests:

- Platform typecheck and generated-types check passed, including the new runtime test file.
- Pure identity/payload tests: 2/2; Config suite: 26/26. Root projection proof covers base/local/types/deploy consistency and absence of Queues.
- `corepack pnpm test:worker`: all seven scheduled tasks passed; Platform runtime 61/61 at that checkpoint. Final full gate includes the strengthened 62/62 Platform runtime suite.
- Final `corepack pnpm check --summarize`: **26/26 uncached tasks, 1,311 tests passed**, including real PostgreSQL integration, dashboard build, local D1 and static checks. Run summary: `.turbo/runs/3KIFCyfrRN69NH6oKGTVQMEMd2H.json`.
- `config:scan`, architecture, docs, lint and `git diff --check` passed.

Failure/recovery evidence:

- Initial sandbox socket/log restrictions required ordinary test execution with localhost/log permission. No provider credentials or cloud effects were added.
- Initial runtime run: 4/6 passed; the reserved receiver's NonRetryableError message assertion failed and the termination fixture hit its unchanged 30,000 ms test clock while awaiting `waiting`. Isolated unchanged termination also timed out after owned pool teardown. Pinned Miniflare's `waitForEvent` does not transition to that status; the fixture now observes an actual completed admission step before terminating. No timeout, retry count or scheduling limit changed. The reserved receiver uses a fixed top-level Error outside step retry, avoiding a needless Node import dependency and preserving fail-closed behavior.
- Corrected runtime run: 6/6; strengthened runs: 7/7 and final 8/8. Expected provider errors/control/cleanup still emit local workerd diagnostics; none are suppressed or counted as hosted evidence.
- First full gate: all 1,310 then-current tests passed, but 25/26 tasks passed because the new index export order failed lint. Fixed only that order; independent lint and the final 26/26 gate passed.

Docs impact:

- Updated architecture, code architecture, configuration, testing and resource naming with current foundation/truth/retention/control boundaries; queue advances to Task 91.

Deviations from task:

- Optional subscription is omitted until a bounded consumer requires it. No event history or arbitrary Workflow output is collected.
- Foundation binding reserves the deployment-specific class without introducing deployment phases; it cannot silently report a successful release.

Follow-ups intentionally not done:

- Task 91 durable intent/eligibility/start handoff; Task 92 explicit phases and inline-executor replacement; Task 81 product admission; later build/publish/health/activation and cloud acceptance. Project purge and public contracts remain unchanged.
