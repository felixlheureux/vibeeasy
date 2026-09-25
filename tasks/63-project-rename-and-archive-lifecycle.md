# Task 63 — Project Rename, Archive, and Reopen Lifecycle

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add convergent product-level rename/archive/reopen lifecycle semantics for already-selected projects.

```text
- ProjectsService + canonical protocol/REST/MCP adapters
- <=2 milestones
- one local lifecycle conflict/retry model
- no provider deletion/renaming
```

## Goal

Make selected projects renameable, logically archivable, and reopenable without changing stable project/provider identity or synchronously mutating/deleting provider resources.

## Why now / dependency

Depends on Tasks 61, 62, and **115**.

Task 115 must already have completed the full App → Project domain migration, so this task is implemented only against the final:

```text
projects table
project_id
ProjectsService
projects.* public tools
/projects REST routes
ProjectCoordinator / Project* domain types
```

Do not reintroduce `App`, `app_id`, `AppsService`, `apps.*`, or the `apps` table for the VibeEasy project resource.

Task 34 children will later own delayed destructive cleanup/reconciliation.

## Required context

Read:

```text
tasks/25-natural-project-discovery-and-lifecycle.md
tasks/61-project-list-search-and-activity.md
tasks/62-convergent-project-create-recovery.md
tasks/115-project-domain-vocabulary-migration.md
tasks/TEMPLATE.md engineering-quality gate
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
apps/platform/src/projects/service.ts
apps/platform/src/projects/http.ts
apps/platform/src/projects/mcp.ts
packages/protocol/src/projects.ts or current post-Task-115 equivalent
packages/db/src/schema/projects.ts
```

## Current implementation / starting map

Reuse the canonical name/slug helper, personal-workspace authorization path, activity/archive state, and public project mapper established by Tasks 61–62 and renamed/normalized by Task 115.

Known-good structural direction:

```text
- ProjectsService owns lifecycle state transitions;
- DB conditional updates/unique constraints enforce local state races;
- REST/MCP are thin adapters;
- provider identity remains untouched;
- operations requiring an active project consume an explicit active-project authorization seam rather than each transport remembering to check archived_at.
```

## Locked decisions / invariants

```text
- project_id remains stable for the lifetime of the project;
- GitHub repository identity/name does not change on project rename/archive/reopen;
- rename uses the exact same canonical name/slug normalization as create;
- archive is logical and convergent/idempotent;
- reopen is the explicit way to make an archived project active again;
- archived projects are excluded from normal list/search by Task 61;
- archive performs no synchronous GitHub/Sandbox/D1/deployment purge;
- archived projects cannot be silently used by ordinary development/production mutation paths;
- activity advances only on an actual state/name change;
- repeated same-final-state operations do not advance activity;
- lifecycle state is enforced in the application/domain boundary, not only hidden in MCP descriptions/UI;
- Project/project_id/projects.* remains the only project-domain vocabulary.
```

## Implementation decisions still open

```text
- exact public active/archived status representation already established by Task 61/protocol;
- exact service method names (`getAuthorizedActiveProject`, `rename`, `archive`, `reopen`, etc.);
- whether inspect/get intentionally allows archived projects while mutation/runtime paths require active state.
```

## Scope

### Expected to change

```text
apps/platform/src/projects/service.ts
apps/platform/src/projects/http.ts
apps/platform/src/projects/mcp.ts
packages/protocol/src/projects.ts or current equivalent
focused projects integration/contract tests
small callers that must switch from generic authorized-project lookup to the active-project seam when that is necessary to enforce archive semantics structurally
```

### Do not change in this task

```text
provider repository naming/deletion
maintenance cleanup
project search/create semantics
team workspace UX
production provider cleanup
Project/App vocabulary migration — Task 115 already owns and must have completed it
```

## Engineering proof obligations

Define the project state machine before coding:

```text
ACTIVE --archive--> ARCHIVED
ARCHIVED --reopen--> ACTIVE
ACTIVE --rename--> ACTIVE
```

Then prove:

```text
- archive and reopen are idempotent/convergent;
- rename-to-current-name is a no-op and does not bump activity;
- archive/reopen no-op repeats do not bump activity;
- rename slug uniqueness is enforced by PostgreSQL, not a preflight count;
- rename/archive races cannot leave impossible state or bypass archived checks;
- ordinary IDE/deployment mutation authorization has one structural active-project check rather than many transport-local checks;
- archived project can still be deliberately inspected/lifecycle-managed if the product contract allows it;
- no lifecycle transition calls GitHub/Sandbox/Cloudflare/D1 synchronously.
```

For concurrent lifecycle operations, prefer one conditional SQL statement/transaction whose affected-row result determines the observed state. Do not use `read archived_at → decide → update` as an unguarded check-then-act sequence.

# Implementation playbook

## Milestone 1 — canonical active-state seam + convergent rename

### Deliverable

ProjectsService has one explicit way for active-only product operations to reject archived projects, and rename is a conditional provider-neutral local transition.

### Implementation direction

```text
1. Reuse one canonical normalizeName/slug implementation from create.
2. Establish an active-project authorization/service seam used by the mutation/runtime paths owned by this task.
3. Rename with a DB conditional update and workspace slug unique constraint.
4. Treat same final name/slug as success/no-op without activity churn.
5. Map unique violations to the canonical slug-conflict error; do not expose SQL details.
```

### Validate before continuing

Integration tests cover same-name no-op, slug conflict, archived rename policy, concurrent conflicting rename, stable project/provider identity, and active-only seam behavior.

**Gate:** fix local state enforcement before exposing archive/reopen.

## Milestone 2 — logical archive + reopen

### Deliverable

Archive/reopen are explicit idempotent state transitions with intentional activity semantics and no provider cleanup.

### Implementation direction

Use conditional updates such as `... WHERE archived_at IS NULL` / `... WHERE archived_at IS NOT NULL` or equivalent transaction-safe state changes. Derive result from actual affected/current row, not optimistic in-memory state.

Ensure the public resource/result communicates enough state for an agent/UI to know whether the project is active or archived without returning provider/internal fields.

### Validate before continuing

Tests cover repeated/concurrent archive/reopen, archive-vs-rename races, normal list/search exclusion, active-operation rejection, and zero provider calls.

# Failure / recovery cases to implement

```text
rename slug conflict
repeated same-name rename
concurrent rename attempts
repeated/concurrent archive
repeated/concurrent reopen
archive racing rename
operation on inaccessible project
ordinary development/production mutation attempted on archived project
```

These are local/durable DB transitions; do not invent provider reconciliation or caller idempotency tokens for them.

# Tests

Required focused coverage:

```text
stable project_id
provider repository fields unchanged
activity advances only on real lifecycle/name change
rename uniqueness enforced under concurrency
archive idempotent
reopen idempotent
archived active-only operations fail through application service
inspect/lifecycle behavior for archived project matches contract
no provider delete/rename calls
REST/MCP parity through one ProjectsService path
no project-domain App/apps/app_id regression
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/protocol test
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check:architecture
corepack pnpm check
```

# Documentation impact

Update project lifecycle and archived-project behavior in agent-interface/architecture docs if those durable semantics are not already captured.

# Acceptance criteria

- [ ] rename/archive/reopen preserve stable project/provider identity;
- [ ] slug conflicts and archived-state restrictions are enforced at the ProjectsService/DB boundary;
- [ ] repeated/concurrent lifecycle operations converge safely without caller retry tokens;
- [ ] activity timestamps change only for real state/name changes;
- [ ] archive triggers no synchronous provider purge/rename;
- [ ] REST/MCP use the same canonical lifecycle service/schemas;
- [ ] no project-domain App/apps/app_id vocabulary is reintroduced;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when project lifecycle mutations are durable, race-safe, provider-neutral, and remain on the post-Task-115 Project vocabulary. Do not continue into maintenance cleanup/provider deletion.

# Non-goals

```text
- No provider deletion.
- No GitHub repository rename.
- No team/org lifecycle.
- No purge/tombstone implementation.
- No App→Project compatibility layer.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- lifecycle state/atomic update model:
- active-project enforcement seam:
- provider side effects avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
