# Task 115 — Full App → Project Domain Vocabulary Migration

**Priority:** P0 — execute immediately after Task 62 and before Task 63

## Task-size gate — explicit unsplittable migration exception

This task is intentionally larger than a normal executable task because it has one atomic migration invariant:

> **The user-owned VibeEasy resource is `Project`, not `App`, across persistence, public protocol, application services, runtime coordination, development workspace paths, provider ownership, telemetry, tests, active docs, and unfinished tasks.**

Splitting this migration into independently merged phases would leave a dangerous mixed vocabulary that later coding agents could copy and expand.

The human explicitly approved this pre-beta migration and confirmed that no real production database/user data must be preserved. A clean reset is preferred over compatibility machinery.

Expected shape:

```text
one semantic migration across all layers
<=3 tightly coupled milestones
one green atomic landing
no compatibility/dual-write period
no data-preservation/backfill requirement
```

Do not leave a long-lived App/Project compatibility state.

---

# Goal

Rename the primary VibeEasy user-owned resource from **App** to **Project** all the way from PostgreSQL through the public contract and runtime workspace, while preserving `app/application` only when it genuinely refers to executable/generated software or an upstream product/framework term.

Canonical distinction:

```text
Project = VibeEasy-owned resource the user/agent creates, edits, previews, deploys, and manages
Application/app = executable/generated software produced or run by a Project
```

Canonical hierarchy:

```text
User
└── Personal Workspace                 # internal ownership/grouping container
    └── Project                        # primary VibeEasy resource
        ├── Source                     # /workspace/project while live
        ├── Development runtime
        ├── Preview application
        ├── Development DB
        ├── Checkpoint
        ├── Browser/code tooling
        └── Deployment
            ├── Production D1
            └── Production application / User Worker
```

---

# Why now / dependency

Execute after Task 62 and before Task 63.

Task 62 establishes final convergent Project creation semantics. This task freezes the final vocabulary before later beta work expands the API/runtime.

```text
Task 61
→ Task 62
→ Task 115
→ Task 63+
```

---

# Human-approved destructive DB reset

There is no real production database/user dataset to preserve.

Therefore use a clean final schema and migration baseline.

```text
NO:
- apps → projects compatibility view
- dual writes
- app_id + project_id shadow columns
- backfill migration
- runtime aliases retained "for safety"
- old/new REST or MCP aliases

YES:
- canonical projects/project_id schema
- regenerated fresh migration baseline
- disposable local/test/shared-dev DB reset
- fixtures/tests regenerated against final vocabulary
```

Before deleting/regenerating migration history, verify configured environments remain disposable/non-production. If an unexpected persistent environment exists, stop and report it instead of silently inventing compatibility machinery.

Use the repository's existing Drizzle migration workflow; do not hand-edit migration journals/snapshots into an impossible generated state.

---

# Canonical vocabulary after migration

## Public / protocol

```text
apps.list      → projects.list
apps.search    → projects.search
apps.inspect   → projects.inspect
apps.create    → projects.create
apps.rename    → projects.rename
apps.archive   → projects.archive
apps.reopen    → projects.reopen

app_id         → project_id
AppPublicId    → ProjectPublicId
AppInternalId  → ProjectInternalId
App*Schema     → Project*Schema where it means the VibeEasy Project
App*Result     → Project*Result where it means the VibeEasy Project
/apps          → /projects for Project resources
```

Workspace/browser/code/production tools select the Project with:

```text
project_id
```

There is no beta compatibility alias for `apps.*`, `/apps`, or Project-domain `app_id`.

## Application/domain architecture

```text
apps/platform/src/apps/** → apps/platform/src/projects/**
AppsService               → ProjectsService
AuthorizedApp             → AuthorizedProject
ProjectCoordinator            → ProjectCoordinator
getAuthorizedApp          → getAuthorizedProject
app-scoped Project state  → project-scoped state
```

Use the exact current names found in the code. Do not create aliases merely to make the rename easier.

## Development workspace/runtime

The Project development source root is part of the migration invariant:

```text
/workspace/project     → /workspace/project
PROJECT_DIR            → PROJECT_DIR
appRoot/appDir     → projectRoot/projectDir when they mean the Project source root
```

Canonical active runtime contract:

```ts
export const PROJECT_DIR = "/workspace/project";
```

`workspace.*` public tools operate on the selected Project's development workspace rooted there.

Runtime-only VibeEasy state may live elsewhere under `/workspace` when appropriate, for example prepared-state metadata, but **Project source is `/workspace/project`**.

## Persistence

```text
apps table                         → projects
apps.id                            → projects.id
app_id FK columns                  → project_id
apps_workspace_slug_unique         → projects_workspace_slug_unique
apps_workspace_active_activity_idx → projects_workspace_active_activity_idx
apps_active_deployment_same_app_fk → Project-named equivalent
apps.active_deployment_id          → projects.active_deployment_id
```

Every FK, relation, constraint, index, query, fixture, and durable ownership relationship that identifies the VibeEasy Project uses Project vocabulary.

Likely examples:

```text
repositories.app_id → repositories.project_id
deployments.app_id  → deployments.project_id
```

## Telemetry / diagnostics

Where the identifier means the VibeEasy Project:

```text
app_id → project_id
```

This applies to typed telemetry schemas, correlation context, diagnostic CLI/query fields, safe log metadata, and tests.

## Provider-owned deterministic names

VibeEasy-owned provider resource naming that represents a Project should use Project vocabulary, for example:

```text
project-<project UUID> → project-<project UUID>
```

Do not rename official upstream concepts such as **GitHub App**, framework application objects, or generated application terminology.

---

# Semantic exceptions — do not globally replace `app`

The following remain correct because they genuinely refer to executable software or official upstream terms:

```text
apps/                         # monorepo deployable applications
apps/auth
apps/platform
apps/dispatch
GitHub App
Hono app
React app
Vite app
generated application
preview application
production application
customer application code
Cloudflare User Worker / application runtime terminology
```

The generated application's source still lives under `/workspace/project` because that path names the owning VibeEasy resource.

A simple naming rule:

```text
Does this exist because VibeEasy owns/co-ordinates a user's resource?
→ Project

Does this specifically describe executable/generated software or an upstream product called App/Application?
→ app/application
```

`/workspace/project` is **not** a legitimate exception.

---

# Locked invariants

```text
- Project is the primary public/domain/persistence/runtime ownership name.
- project_id is the stable selector used by workspace/browser/code/production surfaces.
- Project source root is /workspace/project.
- active runtime constant is PROJECT_DIR.
- ProjectCoordinator owns Project-scoped mutation serialization.
- Personal Workspace remains the internal ownership/grouping concept.
- Generated/running software may still be called app/application.
- Project UUID semantics are renamed, not redesigned.
- Provider IDs remain internal.
- Task-62 convergence/retry semantics do not change.
- Project create/list/search/lifecycle semantics do not change beyond names/routes/schema/path vocabulary.
- no public backwards-compatibility aliases are required pre-beta.
- no DB backfill/data migration is required.
- no broad architecture redesign is allowed under cover of the rename.
```

---

# Required context

Read before editing:

```text
tasks/TEMPLATE.md
docs/task-authoring.md
docs/project-vocabulary.md if it already exists
tasks/25-natural-project-discovery-and-lifecycle.md
tasks/61-project-list-search-and-activity.md
tasks/62-convergent-project-create-recovery.md
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
packages/db/src/schema/**
packages/db/migrations/**
packages/protocol/src/**
apps/platform/src/projects/** or legacy apps domain
apps/platform/src/ide/**
apps/platform/src/sandbox/**
apps/platform/src/deployments/**
apps/platform/src/observability.ts
apps/platform/src/index.ts
scripts/check-architecture.mjs
```

Inspect the actual repository before editing; the path list is not exhaustive.

---

# Engineering proof obligations

Before coding, inventory migration targets by category:

```text
DB table/columns/constraints/relations
protocol schemas/types/tool names/routes/error codes
application services/modules/types
coordinator/runtime identities
workspace filesystem constants/paths
provider deterministic naming
telemetry/diagnostic fields
fixtures/tests
active docs
unfinished downstream tasks 63+
```

After implementation prove:

```text
1. Fresh DB contains projects, not the old Project-domain apps table.
2. No Project-domain FK remains app_id.
3. Drizzle schema and fresh generated migration baseline agree.
4. projects.* are the only public Project tool names.
5. Project REST routes use /projects only.
6. Workspace/browser/code/production selectors use project_id.
7. ProjectsService / ProjectCoordinator own Project semantics.
8. Project source resolves under /workspace/project.
9. No PROJECT_DIR or Project-source /workspace/project remains in active implementation.
10. Task-62 concurrency/lost-response creation behavior remains unchanged.
11. Telemetry/diagnostics use project_id for Project identity.
12. projects.active_deployment_id is the production cutover pointer vocabulary.
13. Architecture/contract tests reject high-risk legacy Project-as-App identifiers.
14. Downstream unfinished tasks/docs do not instruct agents to reintroduce AppsService, ProjectCoordinator, app_id, apps.active_deployment_id, PROJECT_DIR, /workspace/project, or per-app wording when scope is Project.
15. Legitimate executable/framework/provider app/application usages remain intact.
```

---

# Prohibited shortcuts

```text
- rename TypeScript types while leaving apps/app_id in PostgreSQL;
- Project aliases layered over legacy App types;
- old apps.* tools or /apps routes retained for hypothetical compatibility;
- dual-write apps + projects;
- compatibility views/triggers/backfills despite approved reset;
- retain AppsService/ProjectCoordinator internally because users cannot see them;
- retain PROJECT_DIR or /workspace/project because "it contains an app";
- globally replace every literal app and break legitimate application/framework/provider terminology;
- regenerate DB migrations without checking resulting SQL/schema;
- hand-edit generated migration metadata instead of using tooling;
- redesign identity/auth/provisioning/lifecycle semantics during vocabulary migration;
- leave active downstream task/docs stale.
```

---

# Implementation playbook

## Milestone 1 — persistence + public protocol

### Deliverable

Canonical DB and public contracts are Project-native.

### Implementation direction

```text
rename/reset Drizzle apps schema to projects
rename Project FKs/relations/constraints/indexes to project/project_id
regenerate clean migration baseline
rename protocol IDs/schemas/types/errors/tool manifest to Project/project_id/projects.*
remove legacy public aliases
add schema/contract regression tests
```

### Validation gate

Fresh Testcontainers/PostgreSQL from zero exposes only the final Project schema. Public protocol exposes only `projects.*` + `project_id` for Project identity.

## Milestone 2 — application/runtime/provider ownership

### Deliverable

Platform internals and the development workspace use one Project vocabulary.

### Implementation direction

```text
apps/platform/src/apps/** → apps/platform/src/projects/**
AppsService → ProjectsService
App* Project-domain types → Project*
ProjectCoordinator → ProjectCoordinator
PROJECT_DIR → PROJECT_DIR
/workspace/project → /workspace/project
Project-scoped provider naming/telemetry fields updated
REST/MCP registration/imports/tests updated
```

Do not change provider/product semantics beyond the semantic rename.

### Validation gate

Run Task-61/62 discovery/create concurrency/lost-response tests plus IDE/sandbox/deployment/architecture tests. `resolveWorkspacePath("")` must resolve `/workspace/project`.

## Milestone 3 — active guidance + mechanical drift prevention

### Deliverable

Future agents cannot reintroduce the old Project-as-App model from docs/tasks or active code.

### Implementation direction

Update active docs, normalized public contract snapshots, queue/unfinished tasks, fixture names, and architecture checks.

`check:architecture` should reject high-risk active-code regressions such as:

```text
AppsService
ProjectCoordinator
Project-domain app_id
PROJECT_DIR
/workspace/project
legacy apps product-domain directory
```

without banning legitimate executable/application terminology globally.

### Validation gate

Perform a semantic audit of remaining `app` uses. Every high-risk match must be either removed or explicitly legitimate application/framework/provider terminology.

---

# Database reset procedure

```text
1. verify no live DB requires preservation;
2. update final Drizzle schema;
3. remove obsolete migration baseline/history according to repo tooling;
4. generate fresh baseline;
5. recreate local/test DBs from zero;
6. run DB integration tests from blank PostgreSQL;
7. document any manually reset shared development environment.
```

Do not add destructive reset behavior to runtime production code.

---

# Tests

Required coverage includes:

```text
fresh DB migration
projects table + project_id FK/constraints
no old Project-domain apps table
protocol Project IDs/tools/routes
ProjectsService authorization/create/list/search
Task-62 concurrent duplicate create
Task-62 provider-lost-response recovery
workspace read/write/edit/checkpoint with project_id
resolveWorkspacePath rooted at /workspace/project
ProjectCoordinator serialization
telemetry project_id
REST/MCP parity
normalized public contract regression
architecture checks rejecting legacy Project vocabulary/path
```

Do not mock the DB migration proof.

---

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/protocol test
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check:architecture
corepack pnpm check
```

Use current package-owned migration/schema verification commands discovered at execution time.

If a real provider fixture is needed for renamed deterministic provider resources, run it explicitly; normal `pnpm check` remains provider-independent.

---

# Documentation impact

Update active docs that define:

```text
Project resource/IDs
module/domain names
DB ownership
Project selection
workspace/browser/code/deployment inputs
telemetry vocabulary
Project development source root
production active-deployment pointer
```

Final durable vocabulary includes:

```text
Project
project_id
projects.*
/projects
ProjectsService
ProjectCoordinator
/workspace/project
PROJECT_DIR
projects.active_deployment_id
```

---

# Acceptance criteria

- [ ] PostgreSQL uses `projects` + `project_id` for the VibeEasy resource.
- [ ] migration history is cleanly reset/regenerated for pre-production.
- [ ] public Project MCP namespace is `projects.*` only.
- [ ] REST Project resources use `/projects` only.
- [ ] application service/coordinator/types use Project terminology.
- [ ] Project development source root is `/workspace/project` via `PROJECT_DIR`.
- [ ] `PROJECT_DIR` and Project-source `/workspace/project` are absent from active implementation.
- [ ] telemetry/diagnostic Project correlation uses `project_id`.
- [ ] `projects.active_deployment_id` is used for Project production cutover vocabulary.
- [ ] Task-62 convergence/lost-response behavior remains green.
- [ ] active docs + unfinished downstream tasks use Project terminology consistently.
- [ ] architecture checks mechanically reject high-risk Project-as-App regression.
- [ ] legitimate generated/customer/framework/provider app/application terminology remains intact.
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when VibeEasy has one coherent **Project** vocabulary from PostgreSQL through public contracts, runtime ownership, and `/workspace/project`, with Task-62 behavior preserved.

Do not continue into Task 63 implementation or unrelated cleanup.

# Non-goals

```text
- No data backfill/zero-downtime DB compatibility migration.
- No team/org redesign.
- No Project-ID format redesign.
- No lifecycle semantic changes.
- No source/checkpoint/deployment redesign beyond semantic naming/path migration.
- No renaming legitimate executable/generated application concepts to Project.
- No post-beta compatibility aliases.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- persistence rename/reset:
- protocol/domain rename:
- runtime workspace path migration:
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
