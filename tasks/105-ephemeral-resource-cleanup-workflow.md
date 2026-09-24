# Task 105 — Ephemeral Resource Cleanup Workflow

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: run bounded scheduled cleanup for known-owned ephemeral resources using Task-104 ownership proof.

```text
- scheduled Workflow/Cron + browser/build/dev compute cleanup policies
- <=3 milestones
- one idempotent deletion/retry model
- no persistent data purge or orphan adoption
```

## Goal

Clean stale Browser Run sessions, abandoned build compute, and long-idle disposable development compute in small idempotent batches without deleting logical project/source/checkpoint state.

## Why now / dependency

Depends on Task 104 and the browser/deployment/runtime resource lifecycles.

## Required context

Read:

```text
tasks/34-maintenance-and-reconciliation.md
tasks/104-maintenance-resource-ownership-foundation.md
docs/external-dependency-research.md
current browser session/build Sandbox/dev Sandbox metadata and provider adapters
Task-78 quota/TTL policy
```

## Locked decisions / invariants

```text
- only known-owned ephemeral resources are eligible;
- scheduled work runs in bounded batches;
- provider calls occur outside DB transactions;
- delete/destroy is idempotent; already-missing after proven ownership is success;
- development compute destruction never deletes logical app/source/checkpoint/dev-DB snapshot state;
- no silent auto-checkpoint before cleanup;
- normal product paths should already attempt cleanup; maintenance is the backstop.
```

## Implementation decisions still open

```text
- exact schedule/batch size;
- exact inactivity thresholds from central policy;
- whether browser/build/dev compute share one Workflow or several bounded handlers.
```

## Scope

### Expected to change

```text
scheduled maintenance Workflow/Cron composition
browser/build/dev-compute cleanup candidate handlers
provider delete/destroy adapter calls
focused idempotency/batch tests
```

### Do not change in this task

```text
production D1/GitHub/source purge
development snapshot retention/deletion
unknown provider orphans
deployment activation reconciliation
```

## External research questions

Verify current provider close/destroy semantics and Workflow/Cron retry behavior for Browser Run and Sandbox resources.

# Implementation playbook

## Milestone 1 — bounded scheduled maintenance runner

Add scheduled durable execution that selects <= configured candidate count and persists per-candidate result/retry state.

**Gate:** one failing candidate cannot make batch semantics unsafe/unbounded.

## Milestone 2 — browser/build cleanup

Close stale browser sessions and abandoned build compute only after Task-104 ownership proof.

**Gate:** repeated cleanup/already-missing provider state converges successfully.

## Milestone 3 — long-idle development compute cleanup

Destroy physical compute after explicit conservative policy while retaining durable source/checkpoint/local-DB snapshot state; do not auto-checkpoint dirty work.

# Failure / recovery cases to implement

```text
provider delete succeeds, DB update fails
provider timeout
already-missing resource
candidate becomes active again before delete
one candidate failure in bounded batch
```

# Tests

```text
bounded candidate batch
ownership proof before delete
idempotent already-missing behavior
provider success/local failure retry
logical project/checkpoint state preserved
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured real disposable Browser/Sandbox cleanup fixture
```

# Documentation impact

Update maintenance/platform-infrastructure docs for schedule and ephemeral lifecycle policies.

# Acceptance criteria

- [ ] scheduled cleanup runs in bounded durable batches;
- [ ] stale browser/build/dev compute can be cleaned safely;
- [ ] ownership proof is required before destruction;
- [ ] retries/already-missing state converge;
- [ ] durable logical/source/checkpoint state is preserved;
- [ ] no auto-checkpoint behavior is introduced;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when ephemeral cleanup is reliable; do not purge persistent data or unknown orphans.

# Non-goals

```text
- No production D1/GitHub purge.
- No dev-snapshot retention cleanup.
- No orphan adoption/deletion.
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
