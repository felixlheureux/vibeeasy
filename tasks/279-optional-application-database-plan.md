# Task 279 — Optional Application Database Capability Plan

**Type:** Parent Plan / Architecture + Acceptance — assign children, not this file.

**Status:** Complete — Tasks 280–285 and prerequisite Task 312 are closed.

**Priority:** P0 — complete before Basic, Website, and Game starter families and before the late Task 37 API audit.

## Outcome

Make the generated application's database a real optional Project capability instead of a platform-wide assumption.

Target product model:

```text
Project
├── database disabled
│   ├── no development DB requirement
│   ├── source-only checkpoints
│   ├── database and migrate release steps skipped
│   ├── no production D1 provisioned
│   └── no DB binding on the published User Worker
│
└── database enabled
    ├── source may opt into the canonical DB binding
    ├── DB-using checkpoints carry a development DB snapshot
    ├── first DB-using Live release lazily provisions one persistent production D1
    ├── migrations run only for DB-using releases
    └── published User Worker receives the exact platform-owned DB binding
```

A database can be enabled later from Project Settings or the public MCP/REST Project surface.

Database enablement is one-way for this phase:

```text
disabled → enabled
```

Do not implement database disable, delete, reset, provider choice, or data import.

## Why this is a parent plan

Current D1 assumptions span independently reviewable domains:

```text
Project/template durable capability state
development workspace preparation/checkpoint/restore
production workflow/migrations/publication
public REST/MCP enablement
dashboard Project Settings UX
real DB-less → enable → DB-backed acceptance
```

Per docs/task-authoring.md, execute as small children:

1. [280 — Project database capability state and template defaults](280-project-database-capability-state.md) — **complete**; durable capability/default foundation only.
2. [281 — Source-only checkpoints and optional development D1](281-optional-development-database.md) — **complete**; nullable snapshot/source-only protocol, native retirement/recovery and the deterministic gate passed without deployment.
3. [282 — Optional production D1 phases and publication binding](282-optional-production-database.md) — **complete**; source-only phase/build/publication and retained D1 reuse passed deterministic, native and real-provider proof without shared deployment.
4. [283 — Public database enablement through REST and MCP](283-project-database-enable-api.md) — **complete**; PostgreSQL-only idempotent capability state, REST/modern+legacy MCP, no-provider/source proof and the deterministic gate passed without deployment.
5. [284 — Project Settings database control](284-project-settings-database.md) — **complete**; narrow scoped UI/BFF enablement, inspection-first recovery and real local Chromium/Platform/PostgreSQL proof passed with owned cleanup; no deployment.
6. [285 — Optional database end-to-end acceptance](285-optional-database-acceptance.md) — **complete**; full hosted lifecycle and fresh App aggregate passed with verified owned cleanup. Final deterministic gate: 27 tasks / 1,731 tests; prior failures remain recorded.
7. [312 — Manual checkpoint recovery after idle retirement](312-checkpoint-recovery-after-idle-retirement.md) — **complete**; exact cold manual-checkpoint recovery under the existing Project lease passed deterministic/native gates and unchanged hosted acceptance. Task 303 is next.

## Locked durable model

Do not infer database permission from dependencies, source text, migration files, or provider state.

Durable Project truth:

```text
projects.database_enabled
projects.database_enabled_at
```

Template versions own only the initial value copied at Project creation:

```text
project_template_versions.database_enabled
```

Migration defaults:

```text
historical starter v1/v2 = true
app v1                  = true

future basic v1         = false
future website v1       = false
future game v1          = false
```

Workspace/deployment services must read Project capability state, not hard-code template names.

## Locked checkpoint applicability model

Project capability and exact checkpoint DB state are distinct:

```text
database_enabled
= Project is authorized to use the managed application database capability

development_checkpoints.snapshot_id
= this exact source revision actually configured the canonical DB binding
  and therefore owns a recoverable development DB snapshot
```

Examples:

```text
DB disabled + no DB source
→ source-only checkpoint

DB enabled + source still has no DB
→ source-only checkpoint
→ no empty production D1 on release

DB enabled + source adds DB binding and migrations
→ checkpoint captures source + DB snapshot
→ release runs database/migrate and publishes DB

later source removes DB binding
→ later checkpoint is source-only
→ later release has no DB binding
→ historical persistent production D1 remains retained
```

Never manufacture an empty snapshot merely because database_enabled is true.

## Locked source contract

Canonical application database source contract remains:

```text
binding name = DB
engine = D1/SQLite
development remote = false
migration directory = migrations
```

The existing localD1Fingerprint path remains the canonical source-level detector/validator.

If canonical DB source is present while Project database capability is disabled:

```text
workspace preparation/checkpoint
→ fail closed with stable database-not-enabled recovery guidance
```

Do not silently permit DB use.

Do not silently strip DB config.

## Locked enablement semantics

Enabling database capability:

```text
authorize active Project
→ atomic PostgreSQL false → true
→ set enabled_at once
→ return authoritative state
```

It performs no external provider mutation:

```text
no Cloudflare D1 create
no production database claim
no source edit
no checkpoint
no dev-server restart
no deployment
```

Repeated enablement is idempotent.

This design intentionally avoids provider unknown-outcome behavior in the Settings/MCP enable action.

## Source remains customer-owned

Settings/MCP enablement must not rewrite:

```text
package.json
wrangler.jsonc
schema
migrations
application code
```

The Project capability is permission/infrastructure eligibility. The coding agent uses ordinary workspace tools to add database source when the requested feature actually needs persistence.

MCP result/error guidance may describe the canonical DB binding and next source steps. It must not perform them implicitly.

## Locked development semantics

DB-less or enabled-but-unused source:

```text
workspace prepare
→ hydrate/install
→ localD1Fingerprint = null
→ no local D1 migration
→ no DB restore

checkpoint
→ capture/verify source
→ no DB export
→ ready checkpoint with snapshot_id = null
```

DB-enabled source with canonical DB config:

```text
workspace prepare
→ existing local D1 migration/restore semantics

checkpoint
→ existing source + DB snapshot semantics
```

DB-disabled source with canonical DB config:

```text
→ stable database-not-enabled failure
```

Current checkpoint schema must evolve so snapshot_id is nullable while source_backup_id remains mandatory.

## Locked production semantics

Keep the existing six-step deployment vocabulary:

```text
build
database
migrate
publish
health
activate
```

Do not create a second workflow for DB-less applications.

For source-only checkpoints:

```text
build      succeeded
database   skipped
migrate    skipped
publish    normal, no DB binding
health     normal
activate   normal
```

The existing public contract already supports skipped. Ordering, retry, observation, and UI must treat skipped as a satisfied prerequisite.

For checkpoints with a DB snapshot, current database/migration/publish behavior remains authoritative.

## Locked publication semantics

Cloudflare Workers for Platforms isolates User Workers by explicit bindings. A DB-less candidate must simply omit DB.

DB-less publication:

```text
required application modules/assets
ASSETS binding
other currently required platform-owned bindings
no DB binding
```

DB-backed publication:

```text
existing exact migration-ready DB binding
```

Do not attach placeholder DB resources and do not create an empty D1 to satisfy publisher types.

Official provider research to re-check in Task 282:
https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/bindings/
https://developers.cloudflare.com/workers/runtime-apis/bindings/

## Build/migration implication

Current production build tooling requires a migrations directory before customer build code runs.

Task 282 must make absence of migrations a valid input only for a source-only/DB-less checkpoint.

DB-backed checkpoints retain the existing bounded immutable migration rules.

Do not force empty migration files/directories into Basic/Game/Website merely for platform compatibility.

## Public contract direction

Expose only the minimal product fact on Project resources:

```text
database_enabled: boolean
```

Do not expose provider/database/snapshot identities.

Add one MCP semantic operation because enabling a platform capability is a real agent decision and cannot be safely reproduced through shell access:

```text
projects.database.enable
input: project_id
scope: projects:write
consequence: DURABLE_DEVELOPMENT_WRITE
idempotent: true
destructive: false
```

No confirm/approved payload field.

Task 37 must run after this tool lands.

## Dashboard direction

Add one narrow Project Settings section:

```text
Overview
Deployments
Settings
```

Settings v1 contains only Database.

Disabled:
Your app does not currently use VibeEasy's persistent database capability.
[Enable database]

Enabled:
Database capability is enabled.
Your assistant can add database-backed features when needed.

```

Before enable, state plainly:

~~~text
Enabling is permanent.
It does not create a Live database immediately.
A Live database is created only when a released revision actually uses it.
```

Do not expose D1/provider terminology to ordinary dashboard users.

Do not resurrect the old broad lifecycle/settings feature bucket.

## External research basis

Current official Cloudflare docs confirm:

- Workers for Platforms User Workers only receive explicitly attached bindings.
- D1 requires a Worker binding to access the database.
- Static assets and Workers can be deployed without D1.

Re-check exact pinned/provider behavior per docs/external-dependency-research.md during children.

## Required sequence

```text
280
→ 281
→ 282
→ 283
→ 284
→ 285
→ additional starter families
→ Task 37 late API audit
→ Sentry
```

## Parent acceptance

A fresh DB-less Project must prove:

```text
create
hydrate
run
source-only checkpoint
physical Sandbox replacement
source-only recovery
release
Live serving
```

with evidence of:

```text
no development DB snapshot
no production D1
database/migrate skipped
no DB binding on candidate
```

The same Project must then prove:

```text
enable database through MCP and dashboard state
no provider DB created merely by enabling
agent adds canonical DB source
checkpoint source + DB
release
first persistent production D1 lazily created
candidate receives DB
later DB-backed release reuses same production D1
```

Existing App v1 DB behavior remains green.

## Non-goals

```text
No database disable/delete/reset
No PostgreSQL customer database
No generic capability registry
No arbitrary binding marketplace
No automatic source edits from Settings
No database provider choice
No development rows copied to production
No control-plane PostgreSQL replacement
No Website/Game implementation inside this parent
```

## Completion report

Tasks 280–285 and prerequisite Task 312 are complete. Final acceptance evidence
is in Task 285; cold checkpoint recovery proof is in Task 312. Task 303 is next.

```text
Children completed: 280, 281, 282, 283, 284, 285; prerequisite 312.
Project capability schema: authoritative PostgreSQL database_enabled/enabled_at.
Template defaults: copied once; historical/App defaults preserved.
Source-only checkpoint proof: nullable pair, exact backup, physical recovery.
DB-backed checkpoint regression: exact saved source/SQL pair and local row restore.
DB-less release proof: Live succeeds without D1 provisioning or binding.
Skipped phase proof: database/migrate skipped with zero attempts.
No-DB publisher proof: exact candidate settings omit DB.
MCP enablement: idempotent capability-only mutation; no provider/source effects.
Dashboard Settings: actual browser Off/On corresponds to ProjectResource.
Late-enable flow: ordinary source/config/migration changes then paired checkpoint.
Production D1 lazy/reuse proof: first DB source creates; next release reuses.
Existing App regression: immediate checkpoint, release, Notes/reload persistence.
Provider cleanup: final two hosted runs verified with zero failures; native residue zero.
```
