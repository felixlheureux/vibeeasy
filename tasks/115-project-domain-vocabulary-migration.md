# Task 115 — Full App → Project Domain Vocabulary Migration

**Priority:** P0 — execute immediately after Task 62 and before Task 63

## Task-size gate — explicit unsplittable migration exception

This task is intentionally larger than a normal executable task.

It has one atomic invariant:

> **The user-owned VibeEasy domain resource is `Project`, not `App`, across persistence, protocol, application services, coordination, telemetry, tests, docs, and all downstream task specifications.**

Splitting this migration into independently merged phases would leave the repository in a dangerous mixed-vocabulary state where later agents could reintroduce `app_id`, `AppsService`, `apps.*`, or the `apps` table after part of the stack had already moved to `project`.

The human has explicitly approved this larger pre-beta migration and explicitly confirmed that the database has never been deployed for real and may be reset destructively.

This task therefore uses the `tasks/TEMPLATE.md` unsplittable-migration exception.

Expected shape:

```text
- one semantic rename invariant across all layers
- <=3 tightly coupled migration milestones
- one green atomic landing
- no compatibility/dual-write period
- no data-preservation/backfill requirement
```

Do **not** split the repository into a long-lived `App`/`Project` compatibility state.

---

# Goal

Rename the primary VibeEasy user-owned resource from **App** to **Project** all the way down to PostgreSQL and internal application architecture, while preserving behavior and keeping the word **app/application** only where it genuinely refers to generated/running customer software rather than the VibeEasy project resource.

After this task, the canonical hierarchy is:

```text
User
└── Personal Workspace           # internal ownership/grouping container
    └── Project                  # primary VibeEasy public/domain resource
        ├── Source
        ├── Development runtime/workspace
        ├── Preview application
        ├── Development DB
        ├── Checkpoint
        ├── Browser/code tooling
        └── Deployment
            ├── Production D1
            └── Production application / Worker
```

The distinction is intentional:

```text
Project      = thing the VibeEasy user/agent owns and works on
Application  = software produced/run by that project
```

---

# Why now / dependency

Execute **after Task 62** because Task 62 establishes the final convergent project-creation behavior that this migration renames without redesigning.

Execute **before Task 63** and every later beta task so future work is built on the final vocabulary and cannot expand the old `App` terminology.

Dependencies:

```text
Task 61 — project discovery/search
Task 62 — convergent project creation/recovery
```

Task 63 and all later tasks must consume the post-migration `Project` vocabulary.

---

# Required context

Read before editing:

```text
tasks/TEMPLATE.md
docs/task-authoring.md
tasks/25-natural-project-discovery-and-lifecycle.md
tasks/61-project-list-search-and-activity.md
tasks/62-convergent-project-create-recovery.md
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
packages/db/src/schema/apps.ts
packages/db/src/schema/deployments.ts
packages/db/src/schema/repositories.ts
packages/db/src/schema/index.ts
packages/db/migrations/**
packages/protocol/src/apps.ts
packages/protocol/src/ids.ts
packages/protocol/src/manifest.ts
packages/protocol/src/errors.ts
packages/protocol/src/workspace.ts
packages/protocol/src/production.ts
apps/platform/src/apps/**
apps/platform/src/ide/**
apps/platform/src/deployments/**
apps/platform/src/observability.ts
apps/platform/src/index.ts
current coordinator/runtime bindings and generated Worker types
```

Inspect the **current repository** for semantic `App`/`app_id`/`apps.*` usages before changing anything. Do not rely on this task's path list as an exhaustive inventory.

---

# Human-approved destructive DB reset

There is no real production database or user dataset to preserve.

Therefore this task must prefer a clean final schema over migration compatibility machinery.

Locked decision:

```text
NO:
apps table → compatibility view → projects table
dual writes
app_id + project_id shadow columns
backfill migration
runtime aliases kept "for safety"
old/new REST or MCP aliases

YES:
canonical schema rewritten to projects/project_id
fresh migration baseline generated from the final schema
disposable local/test/shared-dev DBs reset explicitly
all tests/fixtures regenerated against the final vocabulary
```

Before deleting/regenerating migration history, verify that every configured environment containing this schema is disposable/non-production as stated by the human. If an unexpected persistent environment is discovered, stop and report it rather than inventing a compatibility migration silently.

Use the repository's existing Drizzle migration-generation workflow. Do not hand-edit Drizzle journal/snapshot metadata into a state the generator would not produce.

---

# Canonical vocabulary after migration

## Public / protocol

Replace project-domain concepts:

```text
apps.list           → projects.list
apps.search         → projects.search
apps.inspect        → projects.inspect
apps.create         → projects.create
apps.rename         → projects.rename
apps.archive        → projects.archive
apps.reopen         → projects.reopen

app_id              → project_id
AppPublicId          → ProjectPublicId
App*Schema           → Project*Schema
App*Result           → Project*Result
```

Workspace/browser/code/production tools should take:

```text
project_id
```

not `app_id`.

REST resource paths owned by this domain should become `/projects...`, not `/apps...`.

There is no beta compatibility alias for `/apps`, `apps.*`, or `app_id`.

## Application/domain architecture

Rename concepts such as:

```text
apps/ module               → projects/ module
AppsService                → ProjectsService
AuthorizedApp              → AuthorizedProject
AppInternalId              → ProjectInternalId
AppPublicId                → ProjectPublicId
getAuthorizedApp           → getAuthorizedProject
getAuthorizedActiveApp     → getAuthorizedActiveProject
AppCoordinator             → ProjectCoordinator
app-scoped domain variables → project-scoped equivalents
```

Use exact current names found in the code; do not invent aliases merely to match this illustrative list.

## Persistence

Canonical database vocabulary becomes:

```text
apps table                         → projects
apps.id                            → projects.id
app_id FK columns                  → project_id
apps_workspace_slug_unique         → projects_workspace_slug_unique
apps_workspace_active_activity_idx → projects_workspace_active_activity_idx
apps_active_deployment_same_app_fk → project-named equivalent
```

Every FK, relation, index, constraint, query, fixture, and Drizzle relation using the project-domain identity must use `project` vocabulary.

Examples likely include:

```text
repositories.app_id   → repositories.project_id
deployments.app_id    → deployments.project_id
future/current ownership/resource tables that reference project identity
```

Do not leave `app_id` in SQL merely because the TypeScript layer was renamed.

## Telemetry / diagnostics

Project-domain correlation becomes:

```text
app_id → project_id
```

across typed telemetry schemas, diagnostic context, CLI query/report fields, logs, and tests where it means the VibeEasy project resource.

Do not rename fields that genuinely refer to a generated external/customer application if such a distinct concept exists.

## Provider-owned deterministic names

Inspect VibeEasy-owned provider naming that embeds the old project-domain word, including the Task-62 managed GitHub repository convention.

Because the product is pre-beta and resettable, prefer the final vocabulary for newly managed resources, conceptually:

```text
app-<project internal UUID>
→ project-<project internal UUID>
```

Only rename provider identifiers that are genuinely VibeEasy's project-domain naming policy. Do **not** rename third-party API concepts whose official term is "app/application" (for example GitHub App, Cloudflare application concepts, generated application code).

Any disposable provider fixtures/resources created under the old convention may be cleaned using existing ownership-safe test/dev cleanup; do not implement a general destructive migration system for them.

---

# Semantic exceptions — do not globally replace the string `app`

This is a semantic migration, **not** `sed -i 's/app/project/g'`.

The following remain valid uses of `app` / `application` when they truly mean software/application rather than the VibeEasy resource:

```text
apps/                         # monorepo top-level directory containing deployable applications
apps/auth
apps/platform
apps/dispatch
customer app / generated app
preview application
production application
application code
GitHub App                    # official GitHub product term
Better Auth application concepts where upstream uses that term
Cloudflare application/runtime terms where upstream uses that term
Hono app instance / React app / Vite app when referring to framework application objects
```

The implementing agent must classify each remaining `app` usage semantically rather than trying to reach zero raw string matches repository-wide.

The forbidden residue is specifically **old vocabulary for the VibeEasy project resource**.

---

# Locked invariants

```text
- Project is the primary public/domain/persistence name after this task.
- `project_id` is the stable selector used by workspace/browser/code/production surfaces.
- Project UUID semantics remain stable; the concept is renamed, not redesigned.
- Personal Workspace remains an internal ownership/grouping concept.
- Development `workspace.*` tools remain workspace operations on a selected Project.
- Generated/running software may still be called app/application.
- Provider IDs remain internal.
- Task-62 convergence/retry semantics do not change.
- Project create/list/search/lifecycle behavior does not change except names/routes/schema fields.
- no public backwards-compatibility aliases are needed pre-beta.
- no DB backfill/data migration is required; DB reset is explicitly allowed.
- no broad architecture redesign is allowed under cover of the rename.
```

---

# Current authoritative-path map

The agent must inventory and migrate the real paths, including:

```text
@vibeeasy/protocol project/app schemas + IDs + manifest + errors
→ platform REST/MCP project adapters
→ ProjectsService application boundary
→ PostgreSQL projects/project_id state
→ repository/deployment/project-owned provider ports
→ IDE ProjectCoordinator / WorkspaceRuntime callers
→ telemetry + diagnostics
```

The old `apps` module must not remain as an adapter around a new `projects` module after completion. That would preserve the mixed vocabulary this task exists to remove.

---

# Engineering proof obligations

Before coding, build a migration inventory by category:

```text
DB table/columns/constraints/relations
protocol schemas/types/tool names/routes/error codes
application services/modules/types
coordinator/runtime identities
provider deterministic naming
telemetry/diagnostic fields
fixtures/tests
active docs
unfinished downstream tasks 63+
```

After implementation prove:

```text
1. A freshly created database contains `projects`, not `apps`.
2. No project-domain FK column remains named `app_id`.
3. Drizzle schema and generated fresh migration baseline agree.
4. `projects.create/list/search/...` are the only public project tool names.
5. REST project routes use `/projects` only.
6. Workspace/edit/checkpoint/runtime APIs take `project_id`.
7. Project coordination/application services use Project naming.
8. Task-62 concurrent/lost-response creation guarantees still pass after the rename.
9. Telemetry/diagnostic context uses `project_id` for this resource.
10. Architecture/contract tests reject reintroduction of public/domain `apps.*` / `app_id` vocabulary where practical.
11. Downstream unfinished task specs/docs no longer instruct agents to implement `AppsService`, `apps.*`, `app_id`, `apps.active_deployment_id`, etc.
12. Legitimate application-framework/generated-app uses of `app` remain untouched.
```

---

# Prohibited shortcuts

```text
- rename TypeScript types while leaving `apps`/`app_id` in PostgreSQL;
- introduce `Project` aliases over `App` types and call migration complete;
- keep old `apps.*` MCP tools or `/apps` REST aliases for hypothetical compatibility;
- dual-write `apps` + `projects`;
- add compatibility views/triggers/backfills despite the approved DB reset;
- retain `AppsService` internally because "users won't see it";
- globally replace every literal `app` and break legitimate application/framework terminology;
- regenerate migrations without checking resulting SQL/schema;
- hand-edit generated migration metadata instead of using current tooling;
- redesign project identity, auth, provisioning, or lifecycle semantics during the vocabulary migration;
- leave downstream task files stale so later agents reintroduce old names.
```

---

# Implementation playbook

## Milestone 1 — canonical persistence + protocol vocabulary

### Deliverable

The canonical DB and protocol contracts are Project-native.

### Implementation direction

```text
1. Rename Drizzle `apps` schema file/export/table to `projects`.
2. Rename all project FK columns/relations/constraints/indexes from app/app_id to project/project_id.
3. Rewrite/reset migration history using the existing generation workflow to produce a clean fresh baseline.
4. Rename protocol IDs/schemas/types/errors/tool manifest entries to Project/project_id/projects.*.
5. Remove old public aliases entirely.
6. Add focused schema/contract tests preventing mixed vocabulary.
```

### Validation gate

A fresh Testcontainers/PostgreSQL DB built only from the new baseline must expose the expected `projects` schema and no project-domain `apps`/`app_id` residue.

Protocol tests must expose only `projects.*` + `project_id`.

**Stop and fix before Milestone 2 if schema/protocol terminology is mixed.**

## Milestone 2 — application/runtime/provider-owned project identity

### Deliverable

The platform's internal project domain uses Project terminology consistently while preserving Task-62 behavior.

### Implementation direction

Rename/move the current project-domain implementation, including where applicable:

```text
apps/platform/src/apps/** → apps/platform/src/projects/**
AppsService → ProjectsService
App* internal/public domain types → Project*
AppCoordinator → ProjectCoordinator
app-scoped IDE/deployment/provider parameters → project-scoped names
Task-62 deterministic managed repository naming → project vocabulary
telemetry/diagnostic app_id → project_id
REST route registration/imports/tests
MCP registration/imports/tests
```

Do not change provider/product semantics beyond names.

### Validation gate

Run Task-61/62 discovery/create concurrency/lost-response suites plus IDE/deployment/architecture tests affected by the type rename.

Task-62's exact convergence guarantees must still pass.

**Stop and fix before Milestone 3 if any runtime behavior changes unexpectedly.**

## Milestone 3 — remove stale vocabulary from active contracts/docs/tasks

### Deliverable

Future agents cannot reintroduce the old domain vocabulary from stale documentation.

### Implementation direction

Update:

```text
docs/architecture.md
docs/agent-interface.md
docs/code-architecture.md and other active docs where applicable
normalized public contract snapshots/manifests
Task 25 parent terminology
Task 63 and every unfinished downstream task that names app_id/AppsService/apps table/apps.* as the VibeEasy resource
tasks/README.md release-gate wording
relevant test/fixture names
```

Do not rewrite historical/completed task evidence merely for cosmetic consistency unless it is actively referenced as current implementation guidance. Historical completed task files may describe the old state; active authoritative docs and unfinished tasks must describe the new state.

Add a targeted repository check/test if practical that catches reintroduction of forbidden project-domain names in canonical public/schema surfaces without falsely banning legitimate framework/customer-app terminology.

### Validation gate

Perform a semantic grep/audit for:

```text
AppsService
AppPublicId
AppInternalId
app_id
apps.* public tool names
/apps public project routes
`apps` DB table references
AppCoordinator
apps.active_deployment_id in active docs/tasks
```

Classify every remaining match as either:

```text
legitimate application/framework/provider terminology
historical completed-task evidence
or a migration bug that must be removed
```

Do not close the task with unexplained project-domain residues.

---

# Database reset procedure

Because this is pre-production:

```text
1. establish/record that no live production DB requires preservation;
2. update canonical Drizzle schema first;
3. remove obsolete migration baseline/history according to repo migration tooling conventions;
4. generate a fresh baseline from the renamed final schema;
5. recreate local/test DBs from zero;
6. run DB integration tests from a blank database;
7. document any manually reset shared development DB needed by the team.
```

Do not write destructive reset logic into production application code.

The reset is an operator/developer migration action, not a runtime feature.

---

# Tests

Required coverage includes:

```text
fresh DB migration from empty PostgreSQL
projects table + project_id FK/constraint inspection
no apps table in fresh canonical DB
protocol project IDs/tool names/routes
ProjectsService authorization/create/list/search semantics
Task-62 concurrent duplicate create
Task-62 provider-lost-response recovery
workspace.edit/read/checkpoint using project_id
ProjectCoordinator serialization tests
telemetry/diagnostic project_id tests
REST/MCP parity
normalized public contract regression
architecture import checks after module rename
```

Do not mock the DB migration proof; use the existing Testcontainers integration boundary.

---

# Verification ladder

Run in this order using current repo-equivalent scripts:

```bash
# protocol/schema focused tests
corepack pnpm --filter @vibeeasy/protocol test

# DB migration/integration from a fresh Postgres
corepack pnpm --filter @vibeeasy/platform test:integration

# platform unit/runtime suites affected by the rename
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime

# architecture + canonical contract checks
corepack pnpm check:architecture

# migration/schema verification commands owned by packages/db
# use current package scripts discovered at execution time

# full deterministic repository gate
corepack pnpm check
```

If a real provider fixture is needed to verify the renamed deterministic GitHub repository convention, run it explicitly and report unavailable/skipped honestly. Normal `pnpm check` remains provider-independent.

---

# Documentation impact

This migration intentionally changes canonical product vocabulary.

Update all active docs that define:

```text
public resources
public IDs
domain/module names
DB ownership relationships
project selection
workspace/browser/code/deployment inputs
telemetry vocabulary
production active-deployment pointer terminology
```

Final production wording should use, for example:

```text
projects.active_deployment_id
```

not `apps.active_deployment_id`.

---

# Acceptance criteria

- [ ] canonical PostgreSQL table is `projects`, with `project_id` FKs and project-named constraints/indexes;
- [ ] current migration history is reset/regenerated cleanly for the pre-production schema, with no compatibility/backfill layer;
- [ ] public project MCP namespace is `projects.*` only;
- [ ] public project selector is `project_id` only;
- [ ] REST project routes use `/projects` only;
- [ ] application domain/module/service/coordinator use Project terminology;
- [ ] telemetry/diagnostic project correlation uses `project_id`;
- [ ] Task-62 convergence/lost-response behavior is unchanged and green;
- [ ] active docs + unfinished downstream tasks use Project terminology consistently;
- [ ] legitimate generated/customer/framework/provider `app/application` terminology remains intact;
- [ ] no unexplained project-domain `App`/`apps`/`app_id` residue remains;
- [ ] architecture/contract checks and `corepack pnpm check` are green.

# Stop condition

Stop when VibeEasy has one coherent **Project** vocabulary from PostgreSQL through public protocol and all active implementation guidance, with Task-62 behavior preserved.

Do not continue into Task 63 lifecycle implementation or unrelated architecture cleanup.

# Non-goals

```text
- No data backfill or zero-downtime DB compatibility migration.
- No team/org model redesign.
- No project-ID format change.
- No project lifecycle semantic changes.
- No source/checkpoint/deployment redesign.
- No renaming legitimate customer/generated application concepts to "project".
- No post-beta backwards-compatibility aliases.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- persistence rename/reset:
- protocol/domain rename:
- remaining legitimate app/application usages:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
DB reset/migration evidence:
Downstream docs/tasks updated:
Deviations from task:
Follow-ups intentionally not done:
```
