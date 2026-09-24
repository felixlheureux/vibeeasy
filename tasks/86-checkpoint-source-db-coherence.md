# Task 86 — Checkpoint Source + Development DB Coherence

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: extend `workspace.checkpoint` so source and the matching Task-85 development DB snapshot become one coherent recoverable checkpoint.

```text
- existing checkpoint orchestration + snapshot storage capability
- <=3 milestones
- one partial/unknown outcome reconciliation model
- no restore implementation
```

## Goal

Make a successful standard-app `workspace.checkpoint` mean both durable source and development DB snapshot are associated with the exact same durable source revision, without falsely reporting success after partial outcomes.

## Why now / dependency

Depends on Tasks 84–85 and the existing durable source checkpoint implementation.

## Required context

Read:

```text
tasks/36-development-d1-preview-state.md
tasks/85-development-db-snapshot-storage.md
current workspace.checkpoint implementation
Task-48 checkpoint unknown-outcome/reconciliation principles
docs/agent-interface.md
```

## Current implementation / starting map

Inspect the existing source checkpoint ordering, AppCoordinator serialization, Git remote verification, and Task-85 snapshot states. Preserve one app mutation lease across the checkpoint intent.

## Locked decisions / invariants

```text
- successful checkpoint means source + DB durability is complete for the same source revision;
- snapshot source revision must exactly match the durable checkpoint revision;
- no snapshot provider identity appears publicly;
- retry after partial/unknown outcomes converges safely;
- source success + DB failure is not reported as fully checkpointed;
- DB upload success + metadata/pointer failure remains reconcilable;
- customer DB contents never enter telemetry/errors;
- no auto-checkpoint on every DB write.
```

## Implementation decisions still open

```text
- exact safe internal ordering between source checkpoint, DB export/upload, and metadata finalization;
- exact public high-level incomplete/failed result if existing error contract needs one;
- exact reconciliation helper reuse from current checkpoint architecture.
```

## Scope

### Expected to change

```text
workspace checkpoint service/runtime orchestration
snapshot metadata/source-revision association
canonical checkpoint result/error only if needed
focused partial-outcome/retry tests
```

### Do not change in this task

```text
workspace.ensure restore
production D1
snapshot retention cleanup
project lifecycle
```

# Implementation playbook

## Milestone 1 — exact revision association

Define/order the checkpoint flow so the snapshot is tied to the exact durable source revision and cannot be finalized for a different/mutable revision.

**Gate:** mismatch tests fail closed.

## Milestone 2 — partial/unknown outcome reconciliation

Cover source-pushed/snapshot-failed, snapshot-uploaded/metadata-failed, upload-timeout-unknown, and client-response-loss retry. Preserve enough durable state to resume without duplicate/incorrect history.

**Gate:** no partial case returns fully successful checkpoint.

## Milestone 3 — public semantics + deterministic recovery tests

Expose only high-level durability result/error and prove repeated unchanged checkpoint converges.

# Failure / recovery cases to implement

```text
source push succeeds, DB export fails
snapshot upload succeeds, DB metadata finalization fails
object upload timeout with unknown outcome
response lost after complete durability
source revision changes unexpectedly
```

# Tests

```text
exact source/snapshot revision pairing
partial outcome not reported complete
retry converges safely
unchanged retry has no harmful duplicate effect
provider/storage identities remain private
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Run configured real Git + object-storage partial-outcome fixture if required by the existing cloud test tier.

# Documentation impact

Update checkpoint durability docs only after the coherent source+DB contract is implemented.

# Acceptance criteria

- [ ] checkpointed DB state is associated with the exact durable source revision;
- [ ] partial outcomes never become false success;
- [ ] lost-response/retry converges safely;
- [ ] public contract remains provider-neutral;
- [ ] AppCoordinator serialization/durable source invariants remain intact;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when checkpoint durability is coherent; do not implement fresh-Sandbox restore.

# Non-goals

```text
- No restore/ensure changes.
- No production data copy.
- No retention cleanup.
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
