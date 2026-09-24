# Task 87 — Development DB Restore and Cloud Acceptance

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: restore the exact Task-86 development DB snapshot after physical Sandbox recreation and prove the source+DB durability contract in the real cloud.

```text
- workspace ensure/hydration restore path + explicit cloud fixture
- <=3 milestones
- one restore/integrity failure model
- no production D1 provisioning
```

## Goal

Make a fresh physical Sandbox restore checkpointed source and the matching development DB snapshot coherently, while allowing uncheckpointed source/DB changes to disappear and proving no real app D1 exists before production deploy.

## Why now / dependency

Depends on Tasks 84–86. Task 88+ production-D1 work can then rely on a proven separation between development and production data lifecycles.

## Required context

Read:

```text
tasks/36-development-d1-preview-state.md
tasks/84-local-d1-preview-runtime.md
tasks/85-development-db-snapshot-storage.md
tasks/86-checkpoint-source-db-coherence.md
docs/testing.md
current workspace ensure/hydration/prepared-state code
tests/cloud/**
```

## Current implementation / starting map

Inspect fresh-Sandbox hydration ordering and existing physical destruction/recovery acceptance from Tasks 47–48. Reuse runtime boot/lifecycle evidence; do not depend on laggy Wrangler status telemetry as a correctness gate.

## Locked decisions / invariants

```text
- restore only a ready snapshot whose recorded source revision exactly matches hydrated durable source;
- if no historical snapshot exists, initialize empty local D1 + apply migrations;
- if a matching snapshot is expected but missing/corrupt, fail safely rather than silently reset user data;
- checksum/size is verified before import;
- uncheckpointed source/DB state may disappear after physical destruction;
- production D1 is not provisioned or populated by restore;
- snapshot SQL/customer data never enters telemetry/errors.
```

## Implementation decisions still open

```text
- exact ensure phase/order for download/import/migration;
- exact recoverable error code for corrupt/missing expected snapshot;
- exact provider-side no-real-D1 assertion mechanism.
```

## Scope

### Expected to change

```text
workspace ensure/hydration restore path
snapshot lookup/import integration
focused restore/integrity tests
tests/cloud source+DB recovery fixture
Task-26 MCP guidance source only after behavior is real
```

### Do not change in this task

```text
production D1 provisioning/migrations
development-to-production data copy
snapshot retention cleanup
```

# Implementation playbook

## Milestone 1 — fresh-workspace snapshot restore

On hydrate, resolve durable source revision, fetch matching ready snapshot, verify integrity, import into Task-84 local D1, apply pending migrations, then start dev runtime.

**Gate:** mismatch/missing/corrupt expected snapshot fails safely.

## Milestone 2 — deterministic destruction/recovery proof

Test checkpointed row A + uncheckpointed row B, physically recreate runtime, and prove A/source checkpoint return while B/dirty source do not.

**Gate:** do not weaken behavior by silently preserving/recreating dirty state.

## Milestone 3 — real-cloud no-real-D1 acceptance + guidance update

Run the real Sandbox/object-storage fixture and provider-side assertion that create/preview/checkpoint/destroy/restore created zero real app D1 resources. Update MCP operating guidance to the now-true source+DB checkpoint semantics.

# Failure / recovery cases to implement

```text
matching snapshot object missing
checksum mismatch/corrupt SQL
import timeout/failure
snapshot source revision mismatch
provider-side accidental real D1 provisioning
```

# Tests

```text
fresh restore exact revision
checkpointed row survives
uncheckpointed row disappears
corrupt expected snapshot fails rather than resets
no customer SQL in telemetry
no real D1 before production deploy
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured real Sandbox/object-storage/no-real-D1 acceptance
```

# Documentation impact

Update architecture/app-standard/local-development and MCP operating guidance for the now-implemented recoverable local DB checkpoint contract.

# Acceptance criteria

- [ ] fresh physical workspace restores exact checkpointed source+DB state;
- [ ] dirty uncheckpointed source/DB changes may be lost as documented;
- [ ] corrupt/missing expected snapshot fails safely;
- [ ] ordinary development still creates zero real app D1 resources;
- [ ] production data remains independent;
- [ ] real cloud recovery evidence passes or is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when Task 36's development-state contract is proven end to end; do not implement production D1.

# Non-goals

```text
- No production D1.
- No automatic dev→prod data copy.
- No snapshot cleanup scheduler.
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
