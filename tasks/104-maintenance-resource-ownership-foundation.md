# Task 104 — Maintenance Resource Ownership Foundation

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: define the explicit durable resource/ownership evidence maintenance needs before any destructive cleanup can run.

```text
- resource inventory model + owner-specific proof policy interfaces
- <=3 milestones
- one safety failure model: never delete without proven ownership
- no scheduled deletion/reconciliation execution
```

## Goal

Give VibeEasy one explicit way to identify maintenance-managed provider resources and prove ownership strongly enough for later cleanup/reconciliation tasks to act safely.

## Why now / dependency

Depends on production/browser/snapshot resources already existing (Tasks 71+, 85+, 88+, 94+). Tasks 105–108 consume this foundation.

## Required context

Read:

```text
tasks/34-maintenance-and-reconciliation.md
docs/code-architecture.md
docs/platform-infrastructure.md
current provider-resource/snapshot/browser/deployment metadata schemas
current provider adapters
```

## Current implementation / starting map

Inspect whether Task 88 introduced an explicit provider-resource representation and which resources already have focused metadata tables. Do not force every native DO/Workflow object into a universal table.

## Locked decisions / invariants

```text
- provider deletion requires proven VibeEasy ownership;
- name prefix alone is never sufficient proof;
- preferred proof combines persisted exact provider identity + controlled account/namespace/bucket + provider ownership metadata when supported;
- focused domain tables (e.g. dev snapshots) may remain focused rather than join a universal JSON blob table;
- maintenance consumes narrow owner-specific interfaces;
- provider IDs remain internal;
- no generic cloud-controller framework.
```

## Implementation decisions still open

```text
- minimal shared resource table vs focused typed records for resource classes not already represented;
- exact ownership proof structure per provider kind;
- exact lifecycle/last-used/delete-after fields required by later tasks.
```

## Scope

### Expected to change

```text
explicit resource metadata schema/migrations only where missing
maintenance ownership/proof policy types
narrow adapters/interfaces exposing resource identity/state to maintenance
focused DB/architecture tests
```

### Do not change in this task

```text
scheduled cleanup Workflow
provider delete calls
snapshot retention policy execution
deployment reconciliation
```

# Implementation playbook

## Milestone 1 — inventory current resource representations

Map GitHub repo, browser session, build/dev Sandbox, dev snapshots, production D1, production Worker/deployment to their authoritative metadata owners. Add shared representation only where there is a genuine missing durable business record.

**Gate:** no generic JSON resource registry is introduced by convenience.

## Milestone 2 — ownership proof contracts

Define typed owner-specific proof rules/ports for every resource kind later tasks may delete. Encode that name-only candidates are insufficient.

**Gate:** tests prove destructive eligibility cannot be produced without required identity/account/namespace evidence.

## Milestone 3 — maintenance candidate query seams

Expose bounded query interfaces for known resources eligible for later lifecycle policy, without performing deletion.

# Failure / recovery cases to implement

```text
resource lacks exact provider identity
name matches but ownership cannot be proven
provider account/namespace mismatch
corrupt/ambiguous local metadata
```

# Tests

```text
ownership proof required
name-only candidate rejected
provider/internal IDs remain private
architecture boundaries remain narrow
bounded candidate queries
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

# Documentation impact

Update architecture/code-architecture docs only for durable resource ownership/reconciliation boundaries.

# Acceptance criteria

- [ ] maintenance can identify owned resource records without generic provider blobs;
- [ ] every deletable resource kind has explicit ownership proof requirements;
- [ ] name prefix alone cannot authorize deletion;
- [ ] provider identities remain internal;
- [ ] later cleanup tasks have bounded candidate-query seams;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when destructive follow-up tasks can reason about ownership safely; do not delete anything yet.

# Non-goals

```text
- No scheduled maintenance Workflow.
- No provider deletion.
- No universal cloud resource controller.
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
