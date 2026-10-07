# Task 281 — Source-Only Checkpoints and Optional Development D1

**Status:** Queued — execute after Task 280.
**Priority:** P0
**Parent:** [279 — Optional Application Database Capability Plan](279-optional-application-database-plan.md)
**Depends on:** Task 280 durable Project database capability.
**Successor:** [282 — Optional Production D1 Phases and Publication Binding](282-optional-production-database.md)

## Task-size gate
```text
[x] one dominant outcome: development preparation/checkpoint/recovery works without DB
[x] existing localD1Fingerprint remains canonical DB-source detector
[x] checkpoint schema/protocol change is tightly coupled
[x] <=3 milestones
```

## Goal
Support DB-less applications in Working/checkpoint/recovery without fake D1 config or snapshot artifacts, while preserving exact source+DB recovery for DB-backed apps.

## Current path
```text
WorkspaceManager.prepare
→ localD1Fingerprint
→ applyLocalD1Migrations when configured

DevelopmentCheckpointService
→ source capture
→ always create DB snapshot
→ stage(sourceBackupId, snapshotId)

DevelopmentDbRestoreService
→ restore snapshot
```

## Locked schema
Change `development_checkpoints.snapshot_id` from required to nullable.

Invariant:
```text
source_backup_id always required + verified
snapshot_id = null     → source-only checkpoint
snapshot_id != null    → verified source + DB checkpoint
```
Never create fake empty development_db_snapshots rows.

## Capability + source decision matrix
Resolve Project.database_enabled through ProjectsService-authorized context and inspect source using existing `localD1Fingerprint`.

```text
database_enabled=false + no DB source
→ prepare/checkpoint normally without DB

database_enabled=false + canonical DB source
→ fail stable database-not-enabled error

database_enabled=true + no DB source
→ prepare/checkpoint normally without DB

database_enabled=true + canonical DB source
→ existing migration/snapshot behavior
```

Do not infer DB use from dependencies or a migrations directory alone.

## Stable recovery error
Add/use one canonical error following repository naming, e.g. `project.database_not_enabled`, with safe next-action guidance to enable the Project database capability.

Do not expose source/provider details.

## Workspace preparation
DB-less or enabled-but-unused source must not:
```text
run wrangler d1 migrations
restore D1
require migrations/
create local D1 solely for platform bookkeeping
```

When source transitions to canonical DB config after capability enablement, existing prepared-state/fingerprint logic should apply migrations/restart only as required.

## Checkpoint behavior
Source-only checkpoint:
```text
prepare/quiesce source
capture + register + verify source backup
skip DB export entirely
stage snapshot_id=null
verify source
finalize ready
```

DB-backed checkpoint retains current ordering, DB export/verify, unknown-outcome handling, and source+DB coherence.

A failure to determine whether DB config is valid must fail closed; never downgrade to source-only.

## Restore
For explicit source-only checkpoint:
```text
restore exact source
no DB import
no local D1 reset
```
For DB-backed checkpoint keep existing restore/import/migration path.

Missing/corrupt historical snapshot must still fail; only an explicit null snapshot means no DB.

## Automatic retirement
Retirement-only automatic checkpointing must work for DB-less Projects while preserving existing lease/quiescence/finalization fences.

## Verification
Use real PostgreSQL/native runtime where material:
```text
DB-disabled no-DB prepare succeeds
DB-disabled DB-source prepare fails database-not-enabled
DB-enabled no-DB prepare succeeds
DB-enabled DB source migration path remains green
source-only manual checkpoint has snapshot_id null
source-only automatic retirement checkpoint works
physical Sandbox replacement restores source-only checkpoint
DB-backed checkpoint/restore regression passes
```

Run focused suites then full `corepack pnpm check`.

## Acceptance criteria
- [ ] snapshot_id nullable, source durability still mandatory;
- [ ] source-only checkpoints create no DB snapshot row/object;
- [ ] DB-less prepare runs no D1 migration/import;
- [ ] disabled capability rejects canonical DB source;
- [ ] enabled-but-unused remains source-only;
- [ ] DB-backed behavior remains unchanged;
- [ ] automatic retirement works DB-less;
- [ ] physical source-only recovery proven;
- [ ] full gate passes.

## Stop condition
Stop when Working/checkpoint/recovery are truly DB-optional. Do not change production publication or public enablement.

## Non-goals
```text
No DB-less production release yet
No MCP/REST enable mutation
No Settings UI
No source auto-edit
No disable/delete
```

## Completion report
```text
Schema migration:
Decision matrix:
Stable error:
Source-only checkpoint evidence:
No snapshot evidence:
Physical restore:
DB-backed regression:
Automatic retirement:
Tests:
Full gate:
Deviations:
```
