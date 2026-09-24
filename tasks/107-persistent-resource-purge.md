# Task 107 — Persistent Resource Purge After Grace Period

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: purge known-owned persistent resources only after explicit tombstone/grace-period eligibility and per-provider ownership proof.

```text
- persistent app lifecycle cleanup only
- <=3 milestones
- one destructive deletion/retry failure model
- no unknown-orphan reconciliation
```

## Goal

Make permanent app deletion/tombstone cleanup remove eligible persistent provider resources conservatively after grace periods, while never broadening provider permissions casually or deleting by name alone.

## Why now / dependency

Depends on Tasks 63, 88–90, 104, and any explicit permanent-delete/tombstone state actually implemented by the product. If permanent deletion is not yet supported, keep this task queued rather than inventing it.

## Required context

Read:

```text
tasks/34-maintenance-and-reconciliation.md
tasks/63-project-rename-and-archive-lifecycle.md
tasks/104-maintenance-resource-ownership-foundation.md
current app tombstone/purge schema if present
GitHub/D1/WfP provider adapter permissions
```

## Locked decisions / invariants

```text
- archive alone does not trigger persistent purge;
- permanent purge requires explicit logical tombstone/unavailable state + grace period;
- stronger/high-value resources may use longer grace periods;
- every provider delete requires Task-104 ownership proof;
- GitHub repository deletion is enabled only if beta permissions/policy explicitly approve it;
- already-missing after proven deletion intent is converged success;
- partial multi-resource purge resumes safely;
- no production D1 recreation if data is missing.
```

## Scope

Expected: persistent purge candidate/handlers for supported resource kinds, idempotent deletion state, focused provider tests. Do not discover/delete unknown provider orphans or reconcile deployment activation.

# Implementation playbook

## Milestone 1 — tombstone/grace eligibility

Select only explicit permanent-delete candidates after configured grace periods. Archive-only resources remain retained.

**Gate:** high-value resource cannot become eligible from archive/name alone.

## Milestone 2 — idempotent per-provider purge

Delete supported known-owned resources through owner-specific adapters and persist progress so partial purge resumes safely.

**Gate:** provider success + DB update failure retries do not target a different resource.

## Milestone 3 — real disposable persistent-resource fixture

Exercise D1/WfP and GitHub deletion only where intentionally permissioned, using fixture-owned resources and fail-closed target assertions.

# Failure / recovery cases to implement

```text
archive mistaken for delete
ownership proof missing
provider delete timeout
partial app purge
provider resource already missing
GitHub permission intentionally absent
```

# Tests

```text
archive never purges
explicit tombstone + grace required
ownership proof required
partial purge resumes
already-missing converges
permissions not broadened implicitly
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured disposable persistent-resource cleanup fixture
```

# Documentation impact

Update maintenance/operator docs for permanent-delete grace/permission policy.

# Acceptance criteria

- [ ] archive alone never purges persistent resources;
- [ ] tombstone + grace + ownership proof are required;
- [ ] partial/retried purge converges safely;
- [ ] high-value resource policies are conservative;
- [ ] provider permissions are not broadened casually;
- [ ] real provider fixture is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when known-owned persistent purge is conservative and resumable; do not process unknown provider orphans.

# Non-goals

```text
- No unknown-orphan deletion.
- No archive-triggered purge.
- No automatic recovery of lost persistent data.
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
