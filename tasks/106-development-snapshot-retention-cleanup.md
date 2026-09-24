# Task 106 — Development Snapshot Retention Cleanup

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: enforce bounded retention/orphan cleanup for Task-85 development DB snapshots without deleting the only known-good recoverable checkpoint state.

```text
- snapshot metadata/object-storage lifecycle only
- <=3 milestones
- one retention/orphan integrity failure model
- no production-resource purge
```

## Goal

Clean superseded development DB snapshots and abandoned upload objects according to explicit retention/ownership rules while surfacing missing/corrupt referenced snapshots instead of silently resetting user data.

## Why now / dependency

Depends on Tasks 85–87, 78, and 104.

## Required context

Read:

```text
tasks/34-maintenance-and-reconciliation.md
tasks/85-development-db-snapshot-storage.md
tasks/87-development-db-restore-and-cloud-acceptance.md
tasks/104-maintenance-resource-ownership-foundation.md
tasks/78-beta-quota-policy-foundation.md
```

## Locked decisions / invariants

```text
- latest/known-good ready snapshot is never deleted while replacement is writing/unknown;
- superseded snapshots become eligible only after a newer ready snapshot is proven;
- temp/upload objects without committed metadata may be cleaned after orphan TTL when ownership is proven;
- ready metadata + missing/corrupt object is an integrity problem, not permission to silently reset development DB;
- object with no matching metadata is quarantined before destructive cleanup;
- customer snapshot contents never enter logs/errors.
```

## Scope

Expected: snapshot cleanup candidate queries/handlers, object delete adapter usage, focused retention/integrity tests. Do not touch production D1/GitHub/deployment reconciliation.

# Implementation playbook

## Milestone 1 — retention eligibility policy

Define bounded recent-set/age eligibility from Task-78 policy and prove the only known-good ready snapshot cannot be selected.

**Gate:** deterministic metadata tests pass.

## Milestone 2 — temp/superseded cleanup

Delete proven-owned eligible objects idempotently and update metadata. Treat already-missing after valid deletion intent as converged.

## Milestone 3 — orphan/integrity handling

Quarantine object-without-metadata candidates before deletion; mark/report ready-metadata/missing-or-corrupt-object as unresolved integrity issue.

# Failure / recovery cases to implement

```text
only ready snapshot candidate
new replacement still writing
object delete succeeds, DB update fails
metadata ready but object missing/corrupt
object exists without metadata
```

# Tests

```text
only-known-good never deleted
bounded retention
idempotent delete/retry
orphan quarantine
missing/corrupt referenced snapshot surfaced
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured object-storage cleanup fixture
```

# Documentation impact

Update maintenance/architecture docs for dev-snapshot retention/integrity policy.

# Acceptance criteria

- [ ] snapshot retention is bounded;
- [ ] only-known-good ready snapshot is protected;
- [ ] superseded/temp objects clean safely;
- [ ] untracked objects are quarantined first;
- [ ] missing/corrupt referenced snapshot is surfaced, not reset;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when dev snapshot lifecycle is bounded and integrity-safe; do not purge unrelated persistent resources.

# Non-goals

```text
- No production D1/GitHub purge.
- No generic object-store garbage collector.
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
