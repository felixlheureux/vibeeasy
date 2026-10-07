# Task 280 — Project Database Capability State and Template Defaults

**Status:** Queued — execute before Task 281.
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
- [ ] immutable template versions own initial DB capability;
- [ ] Projects own copied durable capability truth;
- [ ] existing Projects preserve DB-enabled behavior;
- [ ] public Project resource exposes only `database_enabled`;
- [ ] authorized internal context carries capability;
- [ ] no provider/workspace/deployment behavior changes;
- [ ] full deterministic gate passes.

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
