# Task 95 — Production Health Verification and Activation

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: verify one staged production candidate and activate it only after health succeeds, preserving the previous active deployment on pre-activation failure.

```text
- staged candidate health + provider activation + DB active pointer
- <=3 milestones
- one activation/unknown-outcome failure model
- no public API/history redesign
```

## Goal

Make the deployment workflow health-check the exact Task-94 staged candidate and switch production only after verified success, with uncertain activation left reconcilable rather than falsely failed/succeeded.

## Why now / dependency

Depends on Tasks 92 and 94. Task 96 exposes final status/history; Task 97 adds cancellation semantics.

## Required context

Read:

```text
tasks/32-production-deployment-workflow.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/94-workers-for-platforms-staging-publisher.md
docs/app-standard.md
docs/external-dependency-research.md
current deployment active-pointer transaction logic
```

## Current implementation / starting map

Inspect existing DeploymentService stage/verify/activate ports and `apps.active_deployment_id` semantics. Reuse Task-45 activation behavior where current.

## Locked decisions / invariants

```text
- health targets exact staged candidate, not current old production;
- canonical starter health contract is `/health` unless current app standard changed;
- retries/backoff are bounded;
- platform credentials are not sent into user code;
- failed build/migration/upload/health before activation preserves previous active production;
- after verified provider activation, deployment success + active pointer update transactionally;
- uncertain activation outcome remains reconcilable and is not lied about.
```

## Implementation decisions still open

```text
- exact provider-specific staged candidate addressing;
- exact durable reconciling state if existing schema cannot represent uncertainty;
- exact bounded health retry policy.
```

## Scope

### Expected to change

```text
health verifier/activation provider adapter
DeploymentService/Workflow phase integration
DB deployment/app pointer transition tests
focused provider activation tests
```

### Do not change in this task

```text
public deployment API/history
cancellation request semantics
maintenance reconciliation implementation
source/build/publisher architecture
```

## External research questions

Verify current WfP staged-candidate addressing, activation/version semantics, and ambiguous response behavior relevant to proving actual activation.

# Implementation playbook

## Milestone 1 — exact staged-candidate health

Probe the staged candidate using the app-standard health contract with bounded retry/backoff and safe result mapping.

**Gate:** broken candidate fails without changing active production.

## Milestone 2 — provider activation + transactional active pointer

Activate only a healthy candidate. On confirmed success, persist deployment success and `active_deployment_id` transactionally.

**Gate:** DB/provider success path and pre-activation failure preservation tests pass.

## Milestone 3 — uncertain activation representation

Inject provider-success/response-loss or equivalent ambiguity and leave durable state reconcilable for maintenance rather than marking false failed/cancelled/succeeded.

# Failure / recovery cases to implement

```text
health timeout/failure
provider activation rejection
provider activation succeeds but response/persistence fails
DB active-pointer update failure after confirmed provider success
```

# Tests

```text
broken candidate preserves previous production
healthy candidate activates
active pointer updates only after confirmed activation
unknown activation remains reconcilable
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured real staged-health/activation fixture
```

# Documentation impact

Update deployment architecture for final health/activation truthfulness semantics.

# Acceptance criteria

- [ ] exact staged candidate is health-verified before activation;
- [ ] pre-activation failure preserves previous active deployment;
- [ ] confirmed activation updates durable success/active pointer correctly;
- [ ] uncertain activation remains reconcilable;
- [ ] platform credentials do not enter app health request;
- [ ] real provider fixture passes or is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when verified production activation is correct; do not add public history/cancellation work.

# Non-goals

```text
- No public API redesign.
- No cancellation implementation.
- No automatic database rollback.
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
