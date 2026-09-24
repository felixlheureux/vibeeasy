# Task 109 — Deployment Outcome Reconciliation

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: reconcile uncertain deployment activation/cancellation outcomes from observed provider truth and converge durable VibeEasy deployment/app state accordingly.

```text
- deployment reconciliation worker/handler + provider inspection adapter
- <=3 milestones
- one unknown-outcome/cancellation-race failure model
- no generic resource reconciliation framework
```

## Goal

Make unresolved deployment states from Tasks 95/97 converge to actual provider truth without fabricating rollback, cancellation, failure, or success from request intent alone.

## Why now / dependency

Depends on Tasks 95, 97, and 104. It closes the deployment-specific maintenance part of Task 34.

## Required context

Read:

```text
tasks/34-maintenance-and-reconciliation.md
tasks/95-production-health-and-activation.md
tasks/97-deployment-cancellation-semantics.md
tasks/104-maintenance-resource-ownership-foundation.md
docs/external-dependency-research.md
current deployment durable states/provider activation inspection APIs
```

## Locked decisions / invariants

```text
- provider-observed truth wins over local request intent;
- cancel_requested never proves non-execution or rollback;
- activation/provider response loss remains reconcilable until inspected;
- final `apps.active_deployment_id` reflects verified actual activation semantics;
- reconciliation is idempotent and bounded;
- provider success + local persistence failure can be repaired;
- no generic long-running-operation framework across unrelated domains.
```

## Scope

Expected: deployment reconciliation candidate query, provider inspection adapter use, durable state repair tests, operator/telemetry visibility. Do not reconcile unrelated orphan resources here.

## External research questions

Verify current WfP/Workflow APIs that can prove which candidate/version/script is actually active after ambiguous activation/cancellation outcomes.

# Implementation playbook

## Milestone 1 — bounded unresolved-deployment selection

Select deployments in explicit reconciling/unknown/cancel-race states in small batches with lease/idempotency protection.

**Gate:** succeeded/failed/cancelled final states are not unnecessarily re-driven.

## Milestone 2 — provider truth inspection and durable convergence

Inspect actual activation/execution state and transition deployment/app pointer to verified succeeded/failed/cancelled/reconciling truth. Never infer rollback from cancellation timestamp.

**Gate:** contradictory provider/local fixtures converge to provider-observed truth.

## Milestone 3 — real ambiguity/race fixture where feasible

Exercise one provider success/local failure or cancellation/activation ambiguity in the designated development environment and prove subsequent reconciliation converges correctly.

# Failure / recovery cases to implement

```text
activation succeeded, response/DB update lost
cancel requested before provider start
cancel requested but activation actually completed
provider inspection temporarily unavailable
provider state remains ambiguous
```

# Tests

```text
active pointer repaired only from verified truth
false cancelled/failed state not fabricated
idempotent repeated reconciliation
provider unavailable leaves state reconcilable
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured provider ambiguity/race fixture where feasible
```

# Documentation impact

Update maintenance/deployment docs for actual reconciliation behavior and operator visibility.

# Acceptance criteria

- [ ] uncertain activation/cancellation states reconcile from provider truth;
- [ ] cancel intent never fabricates rollback/non-execution;
- [ ] active deployment pointer is repaired correctly;
- [ ] provider-unavailable cases remain safely reconcilable;
- [ ] repeated reconciliation is idempotent/bounded;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when deployment unknown outcomes converge safely; do not broaden into a generic reconciliation engine.

# Non-goals

```text
- No generic workflow reconciler.
- No orphan resource inventory.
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
