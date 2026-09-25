# Task 98 — Production Deployment Cloud Acceptance

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: prove Tasks 91–97 as one real production deployment contract against Cloudflare/GitHub/D1 through the public product surface, with no architectural redesign unless the evidence exposes a concrete correctness bug.

```text
- explicit real-cloud acceptance fixture + diagnostics
- <=3 scenario milestones
- one end-to-end provider/distributed failure model
- no new product features
```

## Goal

Prove checkpointed Project source deploys through the public API into a real deployment-specific Workers-for-Platforms candidate + Project production D1, health-verified DB-pointer cutover works, lost responses/retries do not duplicate durable/provider resources, and a broken later deployment preserves the previous production/data.

## Why now / dependency

Depends on Tasks 91–97 and Task 81 deployment concurrency quota. It closes the Task-32 parent plan before control-panel/maintenance work depends on production state.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/32-production-deployment-workflow.md
tasks/91-production-source-transition-and-deployment-intent.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/81-deployment-concurrency-quota.md
tasks/93-clean-exact-sha-deployment-builder.md
tasks/94-workers-for-platforms-staging-publisher.md
tasks/95-production-health-and-activation.md
tasks/96-production-deployment-public-surface.md
tasks/97-deployment-cancellation-semantics.md
docs/testing.md
docs/external-dependency-research.md
tests/cloud/**
current cloud preflight/resource ownership helpers from Tasks 47–48
```

## Current implementation / starting map

Reuse established real-cloud principles:

```text
- destructive target preflight must fail closed;
- fixture-owned resources have deterministic ownership identity/tags/names;
- capture diagnostics before cleanup;
- product/runtime-local evidence is authoritative;
- laggy dashboard/CLI control-plane telemetry is diagnostic only;
- skipped external suite is not a pass.
```

## Current provider model to prove

The expected implemented production path is:

```text
durable Project checkpoint exact SHA
→ Task 91 durable deployment/source transition
→ Task 92 deterministic Workflow
→ Task 89 production D1 migrations
→ Task 93 clean exact-SHA artifact
→ Task 94 immutable deployment-specific WfP candidate script
→ internal exact-candidate /health
→ Task 95 atomic deployment-succeeded + projects.active_deployment_id cutover
→ dynamic dispatcher env.DISPATCHER.get(activeCandidate)
```

A later deployment creates a **new candidate script**, not an in-place overwrite of the active one.

## Locked decisions / invariants

```text
- acceptance begins through public REST/MCP product APIs, not direct DeploymentService/provider calls;
- provider setup/diagnostic fixture helpers may inspect provider resources but cannot bypass product execution;
- real clean build, real D1, real WfP asset/binding upload, Workflow, candidate health, and dynamic dispatch are exercised;
- production DB data persists across later code deployments;
- broken deployment before cutover leaves `projects.active_deployment_id` and production response on previous candidate;
- deployment/provider IDs remain absent from ordinary public results except VibeEasy public deployment ID;
- lost-response retry converges to same durable deployment + same WfP candidate + same Project D1;
- destructive test target is explicit and fail-closed;
- cleanup deletes only fixture-owned inactive/candidate/test resources and never current unrelated production;
- provider control-plane status is never the sole synchronization condition.
```

## Implementation decisions still open

```text
- exact fixture source changes/migrations/health failure mechanism;
- exact public status polling cadence bounded by absolute scenario timeout;
- exact network fault/lost-response injection seam from existing cloud harness;
- whether one deterministic cancellation scenario is stable enough to include without making the suite flaky.
```

## Scope

### Expected to change

```text
tests/cloud production deployment fixture/providers
diagnostics/failure injection helpers
small production code only for evidence-backed correctness bugs discovered by acceptance
```

### Do not change in this task

```text
deployment architecture preemptively
public API vocabulary
provider safety gates
product feature scope
```

# Engineering proof obligations

The cloud acceptance must prove the following with direct evidence.

## Durable/product identity

```text
- one public Project deploy request yields one durable VibeEasy deployment ID;
- lost response + same user intent rediscovers/resumes that deployment rather than creating a duplicate intent;
- provider inspection shows one production D1 for the Project and one candidate script for that deployment;
- candidate script ownership/source metadata matches intended Project/deployment.
```

## Exact source/build

```text
- production response identifies fixture release content that exists only in checkpointed exact SHA;
- dirty/uncheckpointed Project workspace content is not deployed;
- candidate release metadata/artifact identity agrees with durable source intent where inspectable internally.
```

## D1

```text
- exact-source migration exists in real production D1;
- generated application writes/reads production row through canonical `DB` binding;
- later code deployment preserves that production row;
- development snapshot rows were not copied implicitly.
```

## Candidate + cutover

```text
- first successful deployment candidate becomes active through Project product pointer;
- second deployment uses a different candidate script;
- broken second candidate fails health/pre-cutover;
- first candidate remains production-active and continues serving production DB data;
- successful later candidate cutover switches production without overwriting/removing previous candidate synchronously.
```

## Distributed failure

```text
- at least one lost-response boundary is injected after a durable/provider side effect;
- retry/status path converges without duplicate provider resource;
- public product state does not derive success from provider telemetry lag.
```

## Safety/diagnostics

```text
- no secret/provider ID/customer SQL appears in generic cloud logs/errors captured by the test;
- on failure, fixture prints correlation/deployment IDs and direct provider diagnostics before cleanup;
- cleanup is ownership-scoped and reports leftovers rather than deleting ambiguous resources.
```

# Implementation playbook

## Milestone 1 — successful exact-source production path + lost-response convergence

### Scenario

```text
create/resolve fixture Project
→ write migration + release marker + generated-application health
→ checkpoint Project source
→ create a dirty uncheckpointed marker that must NOT deploy
→ call public production.deploy with an injected lost response at one durable boundary
→ rediscover/resume through public status/history
→ wait on public durable state with absolute deadline
→ call production URL
→ prove exact release marker and dirty marker absent
→ write/read production D1 row through generated application
→ inspect fixture-owned provider resources for one D1 + one candidate for deployment
```

**Gate:** no failure scenario until the normal/lost-response path is green.

## Milestone 2 — broken next deployment preserves old production/data

### Scenario

```text
checkpoint second revision that deterministically fails build, migration, or candidate /health before cutover
→ deploy publicly
→ wait for terminal failed/reconcilable state as appropriate
→ verify Project active production still first successful deployment
→ production URL still serves first release
→ production D1 row still present
→ provider may contain inactive failed candidate if phase reached upload, but it is not routed as active
```

Prefer a deterministic health failure after candidate publication if you need to prove the immutable-candidate/active-pointer separation specifically.

## Milestone 3 — successful second cutover + cleanup; optional deterministic cancellation

### Scenario

```text
checkpoint fixed third revision
→ deploy
→ verify distinct candidate becomes active
→ production DB row persists
→ optionally run one cancellation-before-activation scenario only if deterministic
→ capture final resource inventory
→ cleanup only fixture-owned resources in safe dependency order
```

Do not make cancellation mandatory if provider timing makes the test intrinsically race-flaky; Task 97 deterministic integration tests remain authoritative for race semantics and a real cloud cancellation smoke can be separately explicit.

# Failure / recovery cases to exercise

```text
public response lost after durable/provider side effect
build/migration/health failure before cutover
provider status/control-plane lag
production candidate missing/unhealthy
cleanup failure
optional cancel/activation race
```

# Test synchronization rules

```text
- poll public durable deployment status with bounded backoff + absolute deadline;
- use direct production HTTP/D1 behavior as runtime proof;
- use deterministic provider resource identity for diagnostics/reconciliation;
- never sleep a fixed number of seconds and assume convergence;
- never wait for dashboard/wrangler status to become a particular value when product/runtime evidence is stronger.
```

# Verification ladder

```bash
corepack pnpm check
# configured real production deployment cloud acceptance
```

If the suite is unavailable because credentials/account configuration are absent, report it as unavailable. Do not mark Task 98 complete.

# Documentation impact

Update cloud-test/operator documentation only for the final fixture requirements, destructive target configuration, and diagnostic workflow. Product docs should already reflect Tasks 91–97.

# Acceptance criteria

- [ ] public Project deployment reaches real production dynamic dispatch successfully;
- [ ] exact checkpointed source and clean build are proven; dirty Project workspace state is excluded;
- [ ] real Project production D1 migration/binding/read-write path works and data persists across deploys;
- [ ] lost-response retry does not create duplicate deployment/D1/candidate resources;
- [ ] broken later candidate preserves previous active production and data;
- [ ] later healthy deployment cuts over to a distinct candidate through durable `projects.active_deployment_id`;
- [ ] public state remains provider-neutral/truthful and control-plane telemetry is diagnostic only;
- [ ] destructive fixture safety/cleanup is fail-closed and ownership-scoped;
- [ ] real cloud acceptance passes;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when Task 32 is proven end to end against the real provider environment. Do not begin control-panel/maintenance work automatically or add deployment features discovered during the test; report narrow follow-ups instead.

# Non-goals

```text
- No custom domains.
- No canary/traffic-split product.
- No new deployment architecture without evidence-backed bug.
- No mock-only completion.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- exact-source/provider identity:
- lost-response convergence:
- blue/green cutover preservation:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
