# Task 280 — Project Database Capability State and Template Defaults

**Status:** Complete — execute Task 281 next.
**Priority:** P0
**Parent:** [279 — Optional Application Database Capability Plan](279-optional-application-database-plan.md)
**Successor:** [281 — Source-Only Checkpoints and Optional Development D1](281-optional-development-database.md)

## Task-size gate
```text
[x] one dominant outcome: durable Project DB-capability truth initialized from immutable template version
[x] PostgreSQL + Project contracts/service only
[x] no Sandbox or deployment behavior
[x] <=3 milestones
```

## Goal
Add one authoritative durable boolean describing whether a Project is allowed to use VibeEasy's managed application database capability.

## Authoritative path
```text
projects.create
→ ProjectsService
→ selected immutable project_template_version
→ projects row
→ ProjectResource
```
Reuse this path. Do not create a second capability store.

## Locked schema
Add to `project_template_versions`:
```text
database_enabled boolean not null
```
Add to `projects`:
```text
database_enabled boolean not null
database_enabled_at timestamptz null
```

Project creation copies the selected template version's value atomically with admission.

Initial retained values:
```text
starter v1 = true
starter v2 = true
app v1     = true
```
Future Basic/Website/Game versions will declare `false` in their own catalog migrations.

Do not hard-code template names in runtime services.

## Existing-Project migration
Use a new ordinary PostgreSQL migration; do not rewrite baseline/history.

Existing Projects must preserve current behavior, so backfill `database_enabled=true`. Set `database_enabled_at` using the narrowest truthful migration convention; document the chosen meaning. Do not rewrite `template_version_id`.

## Public contract
Add:
```text
database_enabled: boolean
```
to canonical Project resource/summary.

Do not expose `database_enabled_at`, D1/provider IDs, snapshot IDs, names, migration runs, or account coordinates.

Authorized internal Project context should carry `databaseEnabled` so downstream services consume ProjectsService truth rather than querying template metadata.

## State / race / retry
Creation keeps existing admission/idempotency behavior:
```text
same creation intent
→ same immutable template version
→ same initial database_enabled
→ same Project
```
No provider effect exists in this task.

## Verification
Real PostgreSQL proof:
```text
new app Project → database_enabled=true
retained starter versions → true
template default copied once
later active-template change does not mutate existing Project
existing Project migration backfill remains true
public Project resource contains boolean only
```
Run focused contracts/DB/Projects tests, migration generation checks, then `corepack pnpm check`.

## Acceptance criteria
- [x] immutable template versions own initial DB capability;
- [x] Projects own copied durable capability truth;
- [x] existing Projects preserve DB-enabled behavior;
- [x] public Project resource exposes only `database_enabled`;
- [x] authorized internal context carries capability;
- [x] no provider/workspace/deployment behavior changes;
- [x] full deterministic gate passes.

## Stop condition
Stop when durable capability/default semantics are proven. Do not implement enabling or runtime behavior.

## Non-goals
```text
No enable endpoint/tool
No Settings UI
No nullable snapshots
No DB-less release
No source rewrite
No disable/delete
```

## Completion report
```text
Implemented:
Migration:
Existing Project backfill:
Template defaults:
Creation invariant:
Public contract:
PostgreSQL tests:
Full gate:
Deviations:
```

## Implementation evidence — 2026-10-07

- Implemented: explicit non-null capability fields on immutable template versions
  and Projects; authorized context reads Project-owned `databaseEnabled`.
- Migration: additive `0013_cooing_martin_li.sql` and generated Drizzle snapshot;
  baseline and migrations 0000–0012 are unchanged. Temporary true defaults
  preserve existing records without updating immutable template versions, then
  are dropped so future inserts must explicitly declare/copy capability.
- Existing Project backfill: active and archived historical Projects are true;
  `database_enabled_at` stays null because historical enablement time is unknown.
  Newly created enabled Projects record creation-time enablement; disabled
  Projects record null. Template selection is untouched.
- Template defaults: retained starter v1/v2 and App v1 are true. Admission copies
  the selected version inside the existing Workspace-locked transaction, with no
  template-name policy. Natural/keyed recovery never recopies a later default.
- Public contract: canonical resource/summary requires `database_enabled`;
  REST/MCP reuse the service mapper. Bounded MCP model text includes the boolean;
  no timestamp, database/provider or snapshot identity is exposed.
- PostgreSQL tests: 91 focused tests passed, including actual pre-0013 history,
  ordinary migration upgrade, historical backfill, retained defaults, false
  template admission, activation/replay preservation, authorized context and
  public projection. The disposable isolated database/catalog owns all fixture
  changes and cleanup. Full catalog MCP integration also passed.
- Contracts: 55 tests passed. Focused modern/legacy MCP adapter suite: 34 passed.
  AX: 15/15 scenarios passed, including capability discovery in content and
  structured results. Repeated `db:generate` reports no schema changes.
- First full gate: failed three MCP unit assertions/fixtures that omitted the
  newly added model-visible boolean. Corrected to assert exact true/false output;
  no assertion, timeout or retry policy was weakened. Final `corepack pnpm check`
  passed all 27 tasks / 1,679 tests, including 422 Platform PostgreSQL tests,
  563 Platform unit tests, actual Worker lanes and the starter live-D1 gate.
  Evidence: `/private/tmp/task280-check-final.log`; first failure retained in
  `/private/tmp/task280-check.log`.
- Research: pinned Drizzle ORM 0.45.3 / Drizzle Kit 0.31.4 and PostgreSQL 18;
  checked [PostgreSQL ALTER TABLE/default behavior](https://www.postgresql.org/docs/current/ddl-alter.html)
  and [Drizzle migration workflow](https://orm.drizzle.team/docs/migrations).
  Real PostgreSQL verifies the researched upgrade behavior.
- Docs impact: updated architecture, agent-interface and testing documentation
  for capability ownership/projection, timestamp meaning and upgrade proof.
- Provider tests: not applicable; no provider/runtime behavior changed.
- Deployment/reset: none. Migration executed only in disposable test databases.
  Apply 0013 before publishing consumers of the new schema.
- Deviations: none. Task 281 retains all optional development/checkpoint work;
  enablement and Settings remain Tasks 283–284.
