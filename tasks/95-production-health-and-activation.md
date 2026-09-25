# Task 95 — Production Candidate Health and Routing Activation

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: health-check one Task-94 deployment-specific WfP candidate and atomically make it the Project's active production target only after health succeeds.

```text
- direct candidate dispatch health + product routing resolver + DB active pointer
- <=3 milestones
- one health/cutover race model
- no public deployment history/cancellation work
```

## Goal

Make VibeEasy route production traffic through the Project's durable `active_deployment_id`, health-check the exact generated-application candidate before cutover, and preserve previous production on every pre-cutover failure without relying on a nonexistent WfP per-script activation API.

## Why now / dependency

Depends on Tasks 92 and 94. Task 96 exposes final durable status/history; Task 97 adds cancellation semantics.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/32-production-deployment-workflow.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/94-workers-for-platforms-staging-publisher.md
docs/app-standard.md
docs/architecture.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/deployments/service.ts
apps/platform/src/index.ts
packages/db/src/schema/projects.ts
packages/db/src/schema/deployments.ts
current dispatch namespace binding/config
```

## Current implementation / starting map

Current database has the Project-level cutover pointer:

```text
projects.active_deployment_id
```

with a same-Project foreign-key invariant. Existing deployment logic may still conceptually update deployment success + active pointer after an external activation call; this task must use the post-Task-94 model instead.

Task 94 establishes that the WfP candidate is already an immutable deployment-specific user Worker. There is no need for a second provider activation mutation if VibeEasy's dynamic dispatch Worker chooses the active candidate from durable Project state.

## Current upstream research — revalidate before implementation

Workers for Platforms currently supports dynamic routing with:

```ts
env.DISPATCHER.get(scriptName).fetch(request)
```

The dispatch Worker may choose the script name programmatically from hostname/path/platform state. Cloudflare documents this as the core dynamic-dispatch model.

Authoritative references:

```text
https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/dynamic-dispatch/
https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/how-workers-for-platforms-works/
current generated dispatch binding types
```

Current WfP dispatch-script upload APIs do not document an ordinary Workers Versions/Deployments activation primitive. Therefore production cutover is a VibeEasy Project-routing-state operation unless current provider research proves a newer supported primitive that materially improves the invariant.

## Locked decisions / invariants

```text
- exact Task-94 deployment candidate is health-checked directly by its internal candidate script identity;
- health does not accidentally exercise the previous active deployment;
- canonical app-standard health contract is `/health` unless current app standard differs;
- health retries use one absolute deadline with bounded backoff;
- platform auth/provider credentials are not passed into generated application code;
- normal production dispatch resolves Project identity → durable active deployment → internal candidate script name;
- `projects.active_deployment_id` is the activation/cutover source of truth;
- deployment `succeeded` + Project active pointer update occur in one DB transaction;
- pre-cutover build/migration/publish/health failure leaves the old active pointer unchanged;
- if the DB activation transaction fails, old production remains authoritative;
- response loss after DB transaction commit is reconciled by reading durable DB state, not by repeating provider publication;
- candidate/provider script names remain internal;
- a missing active deployment or inconsistent candidate mapping fails closed; never pick newest candidate heuristically.
```

## Implementation decisions still open

```text
- exact public production hostname/path mapping owned by current architecture;
- exact narrow internal candidate descriptor lookup from deployment row;
- exact bounded health attempt/backoff values from Task-78 policy/current provider behavior;
- caching strategy for active routing only if it preserves immediate/defined cutover semantics and invalidation correctness.
```

## Scope

### Expected to change

```text
production dispatch routing path in platform Worker/domain
candidate health verifier using dispatch namespace binding
DeploymentService/Workflow health + activation phase
DB transaction tests for deployment success + Project active pointer
focused routing/health tests
```

### May change if required

```text
internal deployment candidate fields populated by Task 94
small production-host routing helper/protocol type
```

### Do not change in this task

```text
public deployment API/history
cancellation semantics
candidate upload implementation
maintenance reconciliation scheduler
custom domains
```

## External research questions

Verify before coding:

```text
1. Current dispatch binding invocation behavior/errors for a named WfP user Worker.
2. Whether candidate health can be invoked internally without exposing a public unactivated URL.
3. Current production-route hostname/path constraints and whether dispatch Worker state lookup can use the existing control DB safely within request limits.
4. Any Cloudflare caching semantics that could make an active-pointer cutover stale if a cache is introduced.
```

Do not add KV/cache merely to avoid a DB lookup unless consistency/invalidation is explicitly designed and proven.

# Engineering proof obligations

Prove:

```text
- health request targets candidate B while Project production still routes to active candidate A;
- broken candidate B cannot change the Project active pointer;
- active pointer and deployment succeeded status commit atomically;
- production dispatcher selects script only from authorized durable Project/deployment relationship, never caller-provided workerName;
- response loss after activation transaction is reconciled by reading DB state and returns the same final deployment;
- concurrent deployments cannot activate out of policy order; Task-81/Workflow state plus transaction predicate prevents an older/stale candidate from overwriting a newer authoritative activation unexpectedly;
- missing/deleted active provider candidate returns a typed production-unavailable/reconcilable path rather than dispatching another candidate heuristically;
- provider script identity never appears publicly.
```

## Prohibited shortcuts for this task

```text
- overwriting one mutable WfP script as "activation";
- health-checking the normal production URL before cutover and accidentally testing old production;
- accepting candidate script name from request/tool input;
- selecting latest deployment by timestamp when active pointer is missing;
- updating deployment status and Project active pointer in separate commits;
- setting active pointer before health succeeds;
- using a random sleep to wait for candidate availability instead of bounded direct health polling;
- caching active routing without a proven consistency/invalidation model.
```

# Implementation playbook

## Milestone 1 — exact candidate health through internal dispatch

### Deliverable

Task-94 candidate can be invoked directly by internal identity and verified through the app-standard health endpoint before cutover.

### Implementation direction

Health flow:

```text
load durable Project deployment + owned candidate identity
→ env.DISPATCHER.get(candidateScriptName)
→ fetch internal health request
→ require documented app-standard status/body contract
→ retry bounded transient startup failures under one absolute deadline
```

Strip platform credentials and send only the minimum request context the generated application needs.

### Validate before continuing

Healthy candidate passes; broken candidate fails; Project active production pointer remains unchanged in both tests.

## Milestone 2 — production dispatcher + atomic cutover

### Deliverable

Normal production request resolves the Project's current active deployment and invokes its candidate script. Health success allows one atomic DB activation transaction.

### Implementation direction

Use a guarded transaction conceptually:

```text
verify deployment candidate is still eligible/healthy/current workflow intent
→ update deployment status=succeeded + finished_at
→ update projects.active_deployment_id=deployment.id
→ commit atomically
```

Production routing reads that durable pointer and validates deployment belongs to the same Project before dispatch.

### Validate before continuing

Before transaction: production=A. After successful transaction: production=B. Failed transaction: production=A.

## Milestone 3 — activation race/lost-response proof

### Deliverable

Concurrency and response-loss tests prove cutover truth comes from durable Project state.

### Implementation direction

Inject:

```text
DB activation commits, caller/Workflow loses response
older deployment tries to activate after newer authoritative one
active deployment provider candidate missing
```

Retry/reconcile through database state; do not republish candidate as part of activation recovery.

# Failure / recovery cases to implement

```text
candidate health timeout/failure
candidate missing from dispatch namespace
health succeeds but activation transaction fails
activation transaction commits but response is lost
concurrent/stale deployment activation attempt
active candidate later missing at request time
```

# Tests

Required coverage:

```text
health exact candidate, not old production
broken candidate preserves previous production
atomic succeeded + Project active pointer
response-loss read-after-commit reconciliation
stale/concurrent activation guarded
provider candidate identity private
production dispatcher fail-closed behavior
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check:architecture
corepack pnpm check
# configured real WfP candidate health + production-pointer cutover fixture
```

# Documentation impact

Update deployment architecture to document the real blue/green model:

```text
immutable WfP candidate per deployment
→ internal candidate health
→ atomic projects.active_deployment_id cutover
→ dynamic dispatch resolves active candidate
```

Remove any stale docs implying a provider-side WfP version activation API.

# Acceptance criteria

- [ ] exact unactivated candidate is health-verified directly;
- [ ] pre-cutover failure preserves previous Project production;
- [ ] production dispatcher selects only the durable Project active deployment's candidate;
- [ ] success + Project active pointer update are atomic;
- [ ] lost-response/concurrent activation recovers from durable state without republishing;
- [ ] provider script identity remains internal;
- [ ] real cutover fixture passes or is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when health-verified DB-controlled Project blue/green cutover is correct. Do not add public history or cancellation.

# Non-goals

```text
- No custom domains.
- No provider-side version rollout abstraction.
- No cancellation implementation.
- No automatic DB rollback.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- candidate health identity:
- routing/cutover atomicity:
- lost-response/race recovery:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
