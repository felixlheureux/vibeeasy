# Task 04 — Deployment Schema Redesign

## Goal

Fix deployment database semantics before production deployment data exists.

This task changes schema and migrations only. Do not implement the deployment Workflow or Cloudflare upload path here.

## Files in scope

- `packages/db/src/schema/deployments.ts`
- `packages/db/src/schema/apps.ts`
- new `packages/db/migrations/0003_*.sql`
- focused PostgreSQL integration test(s)

## Required schema changes

### Deployment status

Change:

```text
queued | building | deploying | active | failed
```

to:

```text
queued | building | deploying | succeeded | failed | cancelled
```

A deployment row describes execution/history. It does not itself represent which deployment currently serves production.

### Active production pointer

`apps.active_deployment_id` is the authoritative pointer to the deployment currently serving production.

Enforce that the active deployment belongs to the same app.

The database invariant should be equivalent to:

```text
apps(id, active_deployment_id)
  → deployments(app_id, id)
```

Add the required unique target constraint/index on `(app_id, id)`.

If Drizzle cannot cleanly express the composite FK, add the FK explicitly in the generated migration after reviewing the generated SQL.

### Other constraints/indexes

Add:

- index on `(app_id, created_at)`
- unique partial index on `workflow_instance_id` where non-null
- DB-level source-SHA check for lowercase 40-character hexadecimal SHA

## Migration rules

- Generate a new migration; never rewrite old migration history.
- Review generated SQL manually.
- The enum change may be destructive; this is acceptable now because meaningful deployment data does not yet exist.
- Do not pretend this migration is reversible if PostgreSQL enum/data semantics make reversal unsafe.

## Tests

Against real PostgreSQL, prove:

- App A may point to one of App A's succeeded deployments.
- App A cannot point to App B's deployment.
- duplicate non-null `workflow_instance_id` is rejected.
- invalid source SHA is rejected by PostgreSQL.
- normal deployment inserts still work.

## Verification

Run against an isolated PostgreSQL database:

```bash
corepack pnpm db:generate
# inspect generated SQL
corepack pnpm db:migrate
corepack pnpm --filter @vibeeasy/db typecheck
corepack pnpm check
```

## Non-goals

- No `app.deploy` endpoint/tool.
- No Cloudflare Workflow.
- No Workers for Platforms upload.
- No deployment UI.
