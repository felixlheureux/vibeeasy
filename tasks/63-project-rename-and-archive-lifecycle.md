# Task 63 — Project Rename and Archive Lifecycle

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add convergent product-level rename/archive lifecycle semantics for already-selected projects.

```text
- AppsService + canonical protocol/REST/MCP adapters
- <=2 milestones
- one lifecycle conflict/retry model
- no provider deletion/renaming
```

## Goal

Make selected projects renameable and logically archivable without changing stable app/provider identity or synchronously deleting provider resources.

## Why now / dependency

Depends on Tasks 61–62. Task 34 children will later own delayed destructive cleanup.

## Required context

Read:

```text
tasks/25-natural-project-discovery-and-lifecycle.md
tasks/61-project-list-search-and-activity.md
tasks/62-convergent-project-create-recovery.md
docs/agent-interface.md
docs/testing.md
apps/platform/src/apps/**
packages/protocol/src/apps.ts or current equivalent
```

## Current implementation / starting map

Reuse the canonical name/slug helper and public app mapper established by Tasks 61–62.

## Locked decisions / invariants

```text
- app_id remains stable;
- GitHub repository identity/name does not change on project rename;
- rename uses the same canonical slug normalization as create;
- archive is logical and convergent/idempotent;
- archived projects are excluded from normal list/search by Task 61;
- archive performs no synchronous GitHub/Sandbox/D1/production purge;
- activity advances only on real lifecycle change.
```

## Implementation decisions still open

```text
- whether unarchive/reopen is included only if it falls out as a tiny symmetric operation;
- exact archived-conflict recovery detail.
```

## Scope

### Expected to change

```text
apps/platform/src/apps/service.ts
apps/platform/src/apps/http.ts
apps/platform/src/apps/mcp.ts
packages/protocol/src/apps.ts or current equivalent
focused apps integration/contract tests
```

### Do not change in this task

```text
provider repository naming/deletion
maintenance cleanup
project search/create semantics
team workspace UX
```

# Implementation playbook

## Milestone 1 — convergent rename

Authorize app, normalize name/slug, enforce workspace uniqueness, preserve stable app/provider identity, update activity only on real change, and make repeating the same final name converge successfully.

**Gate:** rename conflict/idempotency tests pass.

## Milestone 2 — logical archive

Add idempotent archive semantics, exclude normal development actions according to current product policy, and perform no provider deletion. Add reopen only if it remains a tiny same-boundary extension; otherwise report as follow-up.

# Failure / recovery cases to implement

```text
rename slug conflict
repeated same-name rename
repeated archive
operation on inaccessible app
attempt normal development on archived app according to policy
```

# Tests

```text
stable app_id
provider repository unchanged
activity only advances on real change
archive idempotent
no provider delete calls
REST/MCP parity
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

# Documentation impact

Update project lifecycle docs only if durable semantics change.

# Acceptance criteria

- [ ] rename preserves stable app/provider identity;
- [ ] slug conflicts are explicit;
- [ ] repeated rename/archive converge safely;
- [ ] archive is logical and triggers no synchronous provider purge;
- [ ] activity semantics remain intentional;
- [ ] REST/MCP share one AppsService path;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when project lifecycle mutations are safe and provider-neutral; do not continue into maintenance cleanup.

# Non-goals

```text
- No provider deletion.
- No GitHub repository rename.
- No team/org lifecycle.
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
