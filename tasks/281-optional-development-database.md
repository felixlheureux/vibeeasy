# Task 281 — Source-Only Checkpoints and Optional Development D1

**Status:** Complete — source-only development/checkpoint/recovery, native retirement and the full repository gate passed; no deployment or shared database reset.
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
The following was the pre-task path; implementation now uses the explicit optional
snapshot protocol described below.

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
- [x] snapshot_id nullable, source durability still mandatory;
- [x] source-only checkpoints create no DB snapshot row/object;
- [x] DB-less prepare runs no D1 migration/import;
- [x] disabled capability rejects canonical DB source;
- [x] enabled-but-unused remains source-only;
- [x] DB-backed behavior remains unchanged;
- [x] automatic retirement works DB-less;
- [x] physical source-only recovery proven;
- [x] full gate passes.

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
- Schema migration: additive `0014_new_azazel.sql` drops only the snapshot
  column's not-null constraint. Required source-backup ownership/FKs, snapshot
  ownership for non-null references and existing history remain intact. Repeated
  `db:generate` reports no changes. Shared databases have not been migrated.
- Decision matrix: authorized Project source context carries the durable
  capability; `localD1Fingerprint` remains the source detector. Missing/empty
  bindings mean no database; malformed/unsupported/remote bindings fail closed.
  Dependencies and migration directories do not establish database use.
- Stable error: `project.database_not_enabled` maps to HTTP 409,
  `after_user_action` and `enable_project_database`, without provider/source
  details. REST and MCP reuse the canonical taxonomy. AX verifies no automatic
  command retry or source rewrite.
- Source-only checkpoint evidence: real PostgreSQL proves manual/automatic
  capture with enabled and disabled capability, mandatory verified source,
  explicit null snapshot identity, ready replay and stage/finalization
  lost-response inspection without duplicate capture. No snapshot capability is
  required. Recorded DB-pair identity cannot be downgraded during replay.
- No snapshot evidence: PostgreSQL tests remove the initial snapshot fixture and
  assert zero snapshot rows and create/verify calls. Explicit-null restoration
  skips staging/import/reset. Missing source or missing historical non-null
  snapshot fails closed.
- Physical restore / automatic retirement: both source-only native cases passed
  in `/private/tmp/task281-native-source-only-verified.log` (2 passed, 5 unselected).
  Owned cleanup verified seven creations and zero residue.
  The existing native production-path fixture now covers disabled and
  enabled-but-unused source alongside its DB-backed retirement/fallback cases.
  It exercises manual save, actual maintenance alarm, lost destroy response,
  immutable R2 archives, physical destruction and exact-source cold recovery.
- DB-backed regression: both existing native retirement/fallback cases passed
  in `/private/tmp/task281-native.log`; existing D1 data recovery assertions remain.
- Focused tests: 85 PostgreSQL checkpoint/hydration tests, 39 detector/preparation
  tests, 13 REST tests and 16 root AX tests passed. AX passed 16/16 scenarios,
  61 calls and zero unsafe retries. Platform/tooling typechecks, architecture,
  docs and focused Biome checks passed.
- Full gate: `corepack pnpm check` passed all 27 tasks / 1,692 tests,
  including 430 Platform PostgreSQL tests, 568 Platform unit tests, actual Worker
  lanes and starter live-D1 proof. Evidence: `/private/tmp/task281-check-final.log`.
- First full gate: stopped on two stale integration expectations: migration count
  14 rather than 15, and an exact source-context fixture missing
  `databaseEnabled`. Corrected both and explicitly checked nullable snapshot /
  mandatory source columns. All ten focused migration/Project tests then passed.
  Evidence: `/private/tmp/task281-check.log` and
  `/private/tmp/task281-integration-gate-fixes.log`.
- Earlier failures: native source-only recovery reached readiness but the new
  filesystem assertions incorrectly treated generic persistence directories,
  then namespace alarm metadata, as application DB state. Evidence is preserved
  in `task281-native.log`, `task281-native-source-only.log` and
  `task281-native-source-only-final.log` under `/private/tmp`. Owned cleanup
  verified zero residue (13, 7 and 7 creations respectively). No timeouts,
  retries, scheduling limits or product behavior changed to address these
  assertions. Pinned Vite 1.57.0 / Miniflare 5.20260921.0-alpha create the local
  explorer namespace without bindings; Miniflare excludes `metadata` from object
  enumeration. [workerd's namespace alarm scheduler](https://github.com/cloudflare/workerd/blob/main/src/workerd/server/server.c%2B%2B)
  owns `metadata.sqlite`. The final check excludes only its three exact
  filenames and still rejects application D1 SQLite files.
- Research: checked current official [D1 local development](https://developers.cloudflare.com/d1/best-practices/local-development/),
  [DirectoryBackup](https://developers.cloudflare.com/sandbox/reference/directory-backups/),
  [Sandbox lifetime](https://developers.cloudflare.com/sandbox/concepts/lifetime/)
  and [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html),
  plus pinned Sandbox 1.0.0 types and Vite/Miniflare implementation. Native tests
  establish observed physical recovery; backups do not guarantee source
  quiescence, so existing lease/clean-Git verification remains authoritative.
- Docs impact: architecture, agent-interface, code-architecture and testing now
  describe explicit-null source-only checkpoints and DB-use/capability decisions.
- Deployment/reset: none. Migration runs only in disposable test databases;
  apply 0014 before deploying consumers of nullable checkpoints.
- Deviations: no production publication or enablement API/UI changes. Manual
  saves retain existing release-intent semantics; DB-less production support
  remains Task 282, and public enablement remains Tasks 283–284.
