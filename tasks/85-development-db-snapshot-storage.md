# Task 85 — Development DB Snapshot Storage

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: define/store a durable logical development-D1 snapshot with safe platform-owned metadata/object storage, independent of checkpoint orchestration.

```text
- snapshot metadata schema + object-storage adapter + export/import artifact contract
- <=3 milestones
- one snapshot integrity/storage failure model
- no workspace.checkpoint orchestration yet
```

## Goal

Make VibeEasy able to persist and retrieve a bounded logical D1 SQL snapshot through platform-owned object storage with PostgreSQL metadata, checksums/state, and no provider credential leakage.

## Why now / dependency

Depends on Task 84. Task 86 composes this storage capability with source checkpointing.

## Required context

Read:

```text
tasks/36-development-d1-preview-state.md
tasks/78-beta-quota-policy-foundation.md
docs/platform-infrastructure.md
docs/external-dependency-research.md
current object-storage bindings/adapters
current DB schema/migration conventions
pinned Wrangler local D1 export/import capabilities
```

## Current implementation / starting map

Inspect current platform-owned object-storage availability and Task-84 local D1 persistence root/tooling. The durable format must not depend on Miniflare private files.

## Locked decisions / invariants

```text
- canonical durable format is a logical D1 SQL export (optional compression allowed);
- do not copy private SQLite/Miniflare state files as the durable contract;
- snapshot objects live in platform-owned private object storage;
- customer SQL/data never enters logs/traces/public errors;
- long-lived platform credentials never enter generated app/Sandbox;
- PostgreSQL stores enough metadata to prove snapshot identity/state/source association later;
- size/transfer bounds use Task-78 policy;
- never delete the only known-good snapshot while a replacement is writing/unknown.
```

## Implementation decisions still open

```text
- exact focused snapshot metadata table/fields;
- exact internal object-key scheme;
- compression/checksum algorithm;
- exact platform-mediated transfer mechanism supported by current Sandbox/R2 APIs.
```

## Scope

### Expected to change

```text
DB schema/migrations for development snapshot metadata
narrow object-storage/snapshot adapter
local D1 export/import helper contract
focused storage/integrity tests
platform bindings/config if internal bucket is newly introduced
```

### Do not change in this task

```text
workspace.checkpoint public semantics
workspace.ensure restore orchestration
production D1
maintenance retention scheduler
```

## External research questions

Verify pinned/current supported Wrangler local D1 export/import APIs and Cloudflare object-storage transfer options suitable for bounded private platform-mediated upload/download.

# Implementation playbook

## Milestone 1 — durable snapshot metadata + object-storage boundary

Add focused metadata states such as writing/ready/error/deleting with app/source revision placeholder, object identity, size/checksum, timestamps. Keep provider keys internal.

**Gate:** schema/integrity tests pass.

## Milestone 2 — logical export/upload and bounded integrity checks

Export local D1 logically, enforce size/time bounds, upload privately, persist checksum/size/state, and keep customer data out of telemetry.

**Gate:** upload retry/oversize tests pass and partial failures never become ready.

## Milestone 3 — private download/import primitive

Retrieve a ready snapshot by internal metadata, verify size/checksum, and expose a narrow import artifact/path to runtime without leaking storage credentials.

# Failure / recovery cases to implement

```text
oversized snapshot
export timeout
upload timeout/partial outcome
metadata persisted but object missing
object checksum mismatch
ready metadata points to corrupt object
```

# Tests

```text
logical export artifact
bounded private upload/download
checksum verification
customer SQL absent from telemetry/errors
partial failure does not mark ready
```

# Verification ladder

```bash
# focused DB/object-storage integration tests
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Run configured real object-storage fixture when required; skipped is not a pass for provider acceptance.

# Documentation impact

Update architecture/platform-infrastructure/local-development docs for private development-snapshot storage only.

# Acceptance criteria

- [ ] logical SQL snapshot is the durable format;
- [ ] private object storage + PostgreSQL metadata represent snapshot state safely;
- [ ] size/time/integrity checks are enforced;
- [ ] customer DB contents/credentials never leak;
- [ ] partial/unknown storage outcomes do not become ready snapshots;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when snapshots can be safely stored/retrieved independently; do not change checkpoint/restore semantics yet.

# Non-goals

```text
- No checkpoint orchestration.
- No retention cleanup scheduler.
- No customer-facing R2 capability.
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
