# Task 55 — Beta Admission and Personal Workspace Persistence

**Priority:** P0

## Task-size gate — must pass before implementation

This is one executable coding-agent task with one dominant outcome: persist closed-beta admission and guarantee exactly one personal workspace per admitted user.

Expected size:

```text
- PostgreSQL schema/migrations + one narrow ownership service
- 2 implementation milestones
- one failure model: concurrent/retried convergence without duplicate personal workspaces
- one reviewable PR-sized diff
```

Do not absorb Auth Worker OAuth behavior, CIMD, DCR, or project lifecycle. Those are separate tasks.

## Goal

Make closed-beta admission durable and make personal-workspace ownership a PostgreSQL-enforced invariant exposed through one application resolver.

## Why now / dependency

This is the first executable child of the Task 24 parent plan. Task 56 needs a safe admission/workspace service before the Auth Worker can converge account setup.

## Required context

Read:

```text
- tasks/24-closed-beta-access-and-personal-workspace.md (parent design reference)
- docs/architecture.md
- docs/code-architecture.md
- docs/testing.md
- packages/db/src/schema/auth.ts
- packages/db/src/schema/workspaces.ts
- packages/db/src/schema/index.ts
- current workspace membership/application-service code
```

## Current implementation / starting map

Inspect first:

```text
packages/db/src/schema/workspaces.ts
packages/db/src/schema/auth.ts
packages/db/migrations/**
apps/auth/** only to understand user identity shape; do not wire hooks here
apps/platform/src/** ownership/workspace service patterns
```

Current gap:

```text
closed-beta admission is not the durable account gate
exactly-one personal workspace is not DB-enforced
ordinary product code has no single personal-workspace resolver
```

## Locked decisions / invariants

```text
- one admitted user has exactly one durable personal/default workspace;
- workspace membership remains the authorization representation for future team workspaces;
- uniqueness is enforced in PostgreSQL, not by SELECT-then-INSERT convention;
- repeated/concurrent ensure calls converge;
- no GitHub/Cloudflare side effects occur while creating the personal workspace;
- provider/internal IDs remain private;
- raw invite/admission secrets are stored hashed when recovery is unnecessary.
```

## Implementation decisions still open

```text
- exact admission table/column names;
- exact personal-workspace representation, provided uniqueness is DB-enforced;
- exact service/module names.
```

## Scope

### Expected to change

```text
packages/db/src/schema/workspaces.ts
packages/db/src/schema/auth.ts or focused admission schema
packages/db/src/schema/index.ts
packages/db/migrations/**
small admission/personal-workspace application module
focused PostgreSQL integration tests
```

### Do not change in this task

```text
apps/auth OAuth endpoints/hooks
MCP protected-resource behavior
CIMD/DCR
Apps list/search/create lifecycle
GitHub provisioning
maintainer CLI
```

# Implementation playbook

## Milestone 1 — durable admission + personal-workspace constraints

### Deliverable

PostgreSQL can represent admission state and enforces at most one personal workspace owner relation per user.

### Implementation direction

Use explicit durable ownership fields/relations and a unique constraint/index. Preserve `workspace_members` for membership authorization. Add deterministic invite expiry/revocation/single-use state only as needed by the admission contract.

### Validate before continuing

Run focused migration/PostgreSQL integration tests proving concurrent inserts cannot create duplicate personal workspaces.

**Gate:** do not add the resolver until the database invariant is real.

## Milestone 2 — personal workspace convergence service

### Deliverable

One narrow application seam provides conceptual operations equivalent to:

```text
ensurePersonalWorkspace(user/principal)
resolvePersonalWorkspace(user/principal)
```

### Implementation direction

Use transaction/upsert/conflict semantics backed by the unique DB invariant. Repeated and concurrent calls must resolve the same workspace. Impossible corrupt state must fail rather than choose arbitrarily.

### Validate before continuing

Focused service/PostgreSQL integration tests must prove convergence and authorization membership integrity.

# Failure / recovery cases to implement

```text
concurrent first-use workspace creation
repeated admission/workspace convergence
revoked/expired/used admission state
impossible duplicate/corrupt ownership state
```

# Tests

Required focused coverage:

```text
DB uniqueness
concurrent ensure
membership creation/integrity
resolve existing personal workspace
admission expiry/revocation/single-use semantics implemented by the schema
```

# Verification ladder

```bash
# focused DB/service integration tests
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Use the current owning-package command if the resolver lives outside platform.

# Documentation impact

Update `docs/architecture.md` only if the durable personal-workspace/admission representation changes documented product truth.

# Acceptance criteria

- [ ] admission state is durable;
- [ ] PostgreSQL enforces one personal workspace per user;
- [ ] repeated/concurrent ensure calls converge to one workspace;
- [ ] owner membership integrity is preserved;
- [ ] one reusable resolver/service owns personal-workspace lookup/convergence;
- [ ] no provider side effects occur;
- [ ] focused validation and `corepack pnpm check` are green;
- [ ] no Auth/OAuth/project-lifecycle work is mixed into the diff.

# Stop condition

Stop when Task 56 can consume one proven admission/personal-workspace service without inventing ownership SQL.

# Non-goals

```text
- No Auth Worker hooks.
- No OAuth/CIMD/DCR.
- No GitHub repository creation.
- No project lifecycle surface.
- No admin dashboard.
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
