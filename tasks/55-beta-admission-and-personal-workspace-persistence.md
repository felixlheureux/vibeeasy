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
- tasks/TEMPLATE.md engineering-quality gate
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
apps/auth/** only to understand Better Auth user identity shape; do not wire hooks here
apps/platform/src/apps/service.ts for direct Drizzle/application-service style
```

Known-good repository patterns to reuse:

```text
- direct Drizzle queries inside an application service;
- PostgreSQL unique constraints as the authoritative concurrency guard;
- newUuidV7()/typed IDs from @vibeeasy/protocol;
- VibeEasyError canonical errors rather than DB/provider messages leaking outward.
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
- raw invite/admission secrets are never stored when a non-reversible verifier is sufficient;
- personal-workspace creation and owner-membership creation converge transactionally as one local DB invariant.
```

## Implementation decisions still open

```text
- exact admission table/column names;
- exact personal-workspace representation, provided uniqueness is DB-enforced;
- exact service/module names;
- whether admission is email-bound, token-bound, or both, based on the parent product contract and current schema.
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

## Engineering proof obligations

Before implementation, write down the chosen DB invariant and prove all applicable cases:

```text
- two concurrent first-use requests cannot create two personal workspaces;
- owner membership cannot be omitted while the workspace is considered successfully created;
- retry after a transaction/result loss resolves the existing personal workspace;
- expired/revoked/consumed admission cannot be resurrected by retry;
- impossible duplicate legacy state is detected rather than arbitrarily selecting one row.
```

The concurrency proof must come from a real PostgreSQL constraint/atomic write path, not an in-memory mutex or a pre-insert SELECT.

If a token is used for admission, require cryptographically random high-entropy tokens and store only a non-reversible verifier appropriate for that entropy. Do not use a human-memorable/low-entropy code with a fast unsalted hash.

# Implementation playbook

## Milestone 1 — durable admission + personal-workspace constraints

### Deliverable

PostgreSQL can represent admission state and enforces at most one personal workspace owner relation per user.

### Implementation direction

```text
1. Model the durable invariant first.
2. Enforce uniqueness with a real PostgreSQL UNIQUE/partial-UNIQUE constraint or equivalent schema invariant.
3. Make workspace + owner membership creation one local transaction.
4. Use INSERT ... ON CONFLICT / conflict-aware convergence rather than SELECT-then-INSERT.
5. Make migrations safe for existing rows: explicitly detect/backfill/abort on conflicting legacy state rather than silently choosing one.
```

Do not add a generic repository layer around Drizzle.

### Validate before continuing

Use real PostgreSQL/Testcontainers integration tests. Issue concurrent inserts/ensure calls from independent promises/connections and prove one logical personal workspace remains.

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

Return product/domain state only. Do not expose internal workspace ownership mechanics to ordinary callers.

### Validate before continuing

Focused service/PostgreSQL integration tests must prove convergence, owner membership integrity, and retry after simulated local result loss.

# Failure / recovery cases to implement

```text
concurrent first-use workspace creation
repeated admission/workspace convergence
transaction/result retry after commit
revoked/expired/used admission state
impossible duplicate/corrupt ownership state
migration encountering conflicting legacy ownership
```

# Tests

Required focused coverage:

```text
DB uniqueness under real concurrency
workspace + owner membership atomicity
concurrent ensure convergence
resolve existing personal workspace
retry after commit/result loss
admission expiry/revocation/single-use semantics implemented by the schema
migration behavior for existing valid and conflicting state
```

Do not mock PostgreSQL for the uniqueness/concurrency proof.

# Verification ladder

```bash
# focused DB/service integration tests using committed migrations
corepack pnpm --filter @vibeeasy/platform test:integration

# architecture/contract guardrails where touched
corepack pnpm check:architecture

# full deterministic repository gate
corepack pnpm check
```

Use the current owning-package command if the resolver lives outside platform.

# Documentation impact

Update `docs/architecture.md` only if the durable personal-workspace/admission representation changes documented product truth.

# Acceptance criteria

- [ ] admission state is durable and secret-safe;
- [ ] PostgreSQL, not application timing, enforces one personal workspace per user;
- [ ] workspace + owner membership creation is one local DB invariant;
- [ ] repeated/concurrent ensure calls converge to one workspace;
- [ ] retry after commit/result loss converges without duplicate state;
- [ ] one reusable resolver/service owns personal-workspace lookup/convergence;
- [ ] no provider side effects occur;
- [ ] focused validation and `corepack pnpm check` are green.

# Stop condition

Stop when Task 56 can consume one proven admission/personal-workspace service without inventing ownership SQL.

Do not add Auth Worker hooks or project lifecycle behavior here.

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
Engineering evidence:
- authoritative DB/service path reused:
- uniqueness/atomicity model:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
