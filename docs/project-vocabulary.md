# Project and application vocabulary

## Planned backend simplification

515/516 have removed Project archive/reopen terminology and state locally; 489 owns coherent rollout. Existing Projects remain ordinary owned Projects; proper deletion is deferred. Source ZIP archives and historical SQL migrations are unrelated. Runtime owner terminology changes with the owning 493/471 implementation. See [514](../tasks/514-backend-simplification-plan.md) and [the queue](../tasks/README.md). These are planned supersessions: each owning task updates code and the current descriptions below together; existing human holds remain in force.


This document defines VibeEasy's canonical domain vocabulary for active code, public contracts, runtime state, docs, and unfinished tasks.

## Core distinction

```text
Project = the VibeEasy-owned resource created through an authorized product flow and selected, edited, tested, deployed and managed by humans/agents.
Application / app = executable/generated software produced or run by a Project.
```

Use **Project** whenever the concept is identity, ownership, lifecycle, coordination, persistence, authorization, or resource scope inside VibeEasy.

Use **application/app** only when the concept genuinely refers to executable software or an upstream product/framework term.

## Canonical Project vocabulary

```text
projects PostgreSQL table
project_id public/domain/persistence selector
ProjectPublicId / ProjectInternalId
ProjectsService
ProjectSandbox
project-scoped runtime/provider state
projects.* public project tools
/projects REST project resources
projects.active_deployment_id
Project-owned production hostname
Project-owned development DB/snapshots/deployments/provider resources
```

The canonical Project development source root is:

```text
/workspace/project
```

and active runtime code uses:

```ts
PROJECT_DIR
```

Do not use the retired `APP_DIR` identifier.

`workspace.*` is the public tool namespace for operations on the selected Project's development workspace. It does not mean that Workspace is the primary product resource.

## Workspace terminology

`Workspace` remains a valid VibeEasy term and currently has two distinct uses:

```text
Ownership Workspace
= persistent ownership and membership boundary that contains Projects
= represented by the `workspaces` and `workspace_members` tables

Development Workspace
= live development environment belonging to a Project
= exposed through the public `workspace.*` tools
```

Do not rename the ownership concept to `Tenant`. The existing Workspace terminology is intentional.

When the meaning is obvious from the surrounding module, type, or API, plain `Workspace` is acceptable. When both concepts can reasonably appear in the same context, qualify the name as `OwnershipWorkspace` or `DevelopmentWorkspace` (and similarly for related types and variables) rather than introducing a new domain concept.

In user- and agent-facing development APIs, an unqualified `workspace` refers to the Project's development workspace. The persistent ownership Workspace is primarily an internal grouping and authorization concept.

## Legitimate application/app vocabulary

These remain correct because they refer to executable software or official upstream terminology:

```text
apps/                         # monorepo deployable applications
apps/platform
apps/auth
apps/dispatch
GitHub App
Hono app / React app / Vite app
generated application
production application
customer application code
application process / application response
Cloudflare User Worker when discussed as deployed application code
```

The generated application's source lives inside `/workspace/project`; the path is named after the owning VibeEasy resource, not after the executable artifact.

## Decision rule for agents

When naming a type, field, variable, path, table, provider resource, task, or document, ask:

```text
Does this exist because VibeEasy owns/coordinates a user's Project?
→ use Project terminology.

Does this specifically describe executable/generated software or an upstream product called an App/Application?
→ app/application is correct.
```

Examples:

```text
ProjectSandbox              # owns Project workspace mutation admission
project_id                  # identifies VibeEasy resource
Project production hostname # hostname belongs to Project
Project production D1       # provider resource owned by Project

DEV_SERVER_ARGV             # runs generated application
production application      # deployed executable software
GitHub App                  # official provider product name
const app = new Hono()      # framework application object
```

## Forbidden legacy Project-as-App vocabulary

Do not introduce these into active Project-domain/runtime code:

```text
AppsService
AppCoordinator
AppPublicId / AppInternalId when they mean the VibeEasy Project
app_id when it means Project identity
apps table when it means Project persistence
apps.* project tools
/apps project REST routes
APP_DIR
/workspace/app
apps.active_deployment_id
app-scoped when the scope is actually one VibeEasy Project
per-app resource scope when the resource belongs to a VibeEasy Project
```

There is no pre-beta compatibility requirement for the old Project-as-App contract.

## Mechanical enforcement

`corepack pnpm check:architecture` rejects high-risk legacy Project-as-App identifiers in active implementation boundaries, including the old workspace root.

The check is intentionally semantic rather than a repository-wide ban on the word `app`; legitimate executable/framework/provider application terminology remains allowed.

