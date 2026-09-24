# Task 98 — Production Deployment Cloud Acceptance

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: prove the complete Tasks-91–97 deployment path against real Cloudflare/GitHub/D1 provider infrastructure through the public product surface.

```text
- explicit cloud test fixture only plus evidence-driven narrow fixes
- <=3 milestones
- one end-to-end provider acceptance failure model
- no new deployment architecture
```

## Goal

Prove checkpointed source can deploy through the public API into real Workers for Platforms + D1, preserve previous production on broken next deploy, and report actual durable/provider state truthfully.

## Why now / dependency

Depends on Tasks 91–97. It closes the Task-32 parent plan before control-panel/maintenance work depends on production state.

## Required context

Read:

```text
tasks/32-production-deployment-workflow.md
tasks/91-production-source-transition-and-deployment-intent.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/93-clean-exact-sha-deployment-builder.md
tasks/94-workers-for-platforms-staging-publisher.md
tasks/95-production-health-and-activation.md
tasks/96-production-deployment-public-surface.md
tasks/97-deployment-cancellation-semantics.md
docs/testing.md
tests/cloud/**
```

## Current implementation / starting map

Reuse the existing destructive-target preflight/fixture ownership protections from Tasks 47–48. Provider dashboard telemetry must not be used as a synchronization primitive when direct runtime/product evidence exists.

## Locked decisions / invariants

```text
- acceptance uses public MCP/REST deployment surface, not direct services;
- real clean build, real D1, real WfP staging/activation, and dispatch are exercised;
- previous active production remains live after intentionally broken pre-activation deployment;
- production DB data persists across later code deploys;
- provider IDs remain absent from ordinary public results;
- destructive test target is fail-closed and fixture-owned;
- skipped provider suite is not a pass.
```

## Implementation decisions still open

```text
- exact deterministic fixture app/content;
- exact polling through public durable deployment status;
- whether cancellation race is included only if Task-97 provider API can be exercised deterministically.
```

## Scope

### Expected to change

```text
tests/cloud production deployment fixture/providers
small diagnostics helpers
production code only for evidence-backed correctness bugs discovered by the acceptance
```

### Do not change in this task

```text
deployment architecture preemptively
public API vocabulary
provider safety gates
```

# Implementation playbook

## Milestone 1 — successful production path

Create/checkpoint fixture, call public production.deploy, follow public status, prove clean build, D1 migration/binding, WfP activation, dispatch response, and persisted production D1 row.

**Gate:** happy path is green before failure scenario.

## Milestone 2 — broken next deployment preservation

Create a durable broken checkpoint/deploy that fails before activation and prove previous production URL/version + D1 data remain working.

**Gate:** failure must be visible in public deployment state without provider payload leakage.

## Milestone 3 — cleanup/optional cancellation race evidence

Safely clean fixture-owned resources. If Task 97 exposes deterministically testable running cancellation, exercise one race and prove final state follows actual provider outcome.

# Failure / recovery cases to implement

```text
build failure
migration failure or broken candidate health
provider status polling delay
cleanup failure
optional cancel/activation race
```

# Tests

Real cloud/provider acceptance is the test. Mocked paths may support diagnostics but cannot satisfy completion.

# Verification ladder

```bash
corepack pnpm check
# configured real production cloud acceptance
```

# Documentation impact

Update local-development/operator test docs only for actual cloud acceptance setup/evidence.

# Acceptance criteria

- [ ] public deploy reaches real production dispatch successfully;
- [ ] real D1 migration/binding/data path works;
- [ ] exact-source clean build is exercised;
- [ ] broken later deploy preserves previous production/data;
- [ ] public state remains provider-neutral/truthful;
- [ ] destructive fixture safety remains fail-closed;
- [ ] cloud acceptance passes or is reported accurately as unavailable/failed;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when Task 32 is proven end to end in the real provider environment; do not begin control-panel/maintenance work automatically.

# Non-goals

```text
- No custom domains.
- No new deployment feature design.
- No mock-only completion.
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
