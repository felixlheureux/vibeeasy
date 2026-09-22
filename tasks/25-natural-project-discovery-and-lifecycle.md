# Task 25 — Natural Project Discovery and Lifecycle

**Priority: P0 — required for arbitrary-agent usability**

## Goal

Make projects discoverable and manageable in the language users naturally use, without requiring workspace IDs or provider/source details.

After this task, an arbitrary agent should be able to satisfy:

```text
show my projects
find my CRM
continue yesterday's project
rename this project
archive/delete this project
```

through stable VibeEasy semantics.

## Existing behavior to evolve

Today:

- `apps.list` requires `workspace_id`;
- `apps.create` requires `workspace_id`;
- list ordering is creation order;
- no `apps.search` exists;
- no intentional activity timestamp exists;
- no rename/archive lifecycle exists.

Do not implement a second project service. Extend `AppsService` as the authoritative business path and adapt REST/MCP over it.

## 1. App activity/lifecycle schema

Add only the durable fields required for beta UX.

At minimum support:

```text
last_activity_at
archived_at nullable
```

`last_activity_at` must represent meaningful project activity, not merely any SQL update. Define one authoritative policy for what advances it, such as successful:

```text
app creation
workspace mutation/ensure when meaningfully opened
checkpoint
deployment creation/completion
explicit project rename
```

Do not advance it for passive status polling.

Use DB indexes needed for recent-project listing/search without speculative indexing.

Archive should be reversible only if the implementation remains simple; permanent provider deletion belongs to Task 34, not this task.

## 2. Natural list contract

Change the ordinary `AppsService.list`/REST/MCP contract so the actor's accessible personal projects can be listed without a required workspace ID.

Support bounded pagination from the start:

```text
limit
cursor
include_archived = false by default
```

Default ordering:

```text
last_activity_at DESC
id/created_at stable tie-breaker
```

Do not return an unbounded array or hard-code a hidden 100-item cap without pagination metadata.

An optional workspace filter may remain for future/admin use if it does not complicate the default contract.

## 3. App search

Add `apps.search` using PostgreSQL lexical/name matching only.

Beta requirements:

```text
query
limit
cursor when needed
case-insensitive name matching
accessible apps only
archived excluded by default
recent/relevance-stable ordering
```

Do not add embeddings, vector search, Elasticsearch, fuzzy-search infrastructure, or a separate search service.

Search must never reveal inaccessible app names through result counts/errors.

## 4. Natural create contract

Allow the ordinary personal-user `apps.create` path to omit `workspace_id` and resolve the actor's personal workspace from Task 24.

Preserve durable idempotency.

If an explicit workspace ID remains accepted for REST/future advanced callers, its behavior must call the same service path and authorization logic.

For MCP, optimize for the simple form:

```json
{
  "name": "Customer Tracker",
  "idempotency_key": "..."
}
```

The user/model should not need to know a workspace exists.

## 5. Rename

Add a single app rename operation.

Requirements:

- validates with the same canonical naming/slug rules as creation;
- enforces uniqueness in the owning workspace;
- does not rename the managed GitHub repository in beta;
- does not change the stable public app ID/production hostname;
- advances meaningful activity;
- has clear retry/idempotency semantics.

A provider resource name must never become the user-facing project identity.

## 6. Archive/delete semantics

For beta, implement **logical archive** as the normal safe removal operation.

```text
apps.archive
→ project disappears from normal list/search
→ live development access is denied or explicitly treated as archived
→ production handling follows the defined beta policy
→ provider resources are not synchronously destroyed in the request
```

Choose and document the production policy explicitly. Preferred safe beta behavior: archive hides/disables new control-plane work but does not immediately destroy source/data. Task 34 owns delayed cleanup/purge.

If a permanent `delete` API is exposed, make it a tombstone request that Task 34 executes after a grace period; do not synchronously delete GitHub/D1/production resources here.

## 7. MCP and REST surfaces

MCP should include at least:

```text
apps.list
apps.search
apps.inspect
apps.create
apps.rename
apps.archive
```

Tool descriptions must teach agents:

- search/list before creating when the user refers to an existing app;
- do not create a duplicate because the exact project is cold;
- workspace recovery is handled by `workspace.ensure`.

REST must expose equivalent semantics through `AppsService`; exact route shapes should remain consistent with the current `/v1/apps` resource style.

## 8. Structured project resource

Return human-useful state, not provider internals.

At minimum project list/search items need:

```text
id
name
created_at
last_activity_at
archived_at/status if relevant
```

Do not expose:

```text
GitHub repository
branch names
Sandbox ID
internal UUID
provider IDs
```

Production/development summary fields may be added only when they can be computed cheaply and authoritatively; the control panel task may introduce a richer project overview later.

## 9. Tests

Use PostgreSQL Testcontainers.

Prove:

- list works without workspace ID for a personal user;
- list includes only accessible projects;
- stable cursor pagination under equal timestamps;
- archived apps are excluded by default;
- search is case-insensitive and authorization-safe;
- create without workspace ID resolves personal workspace;
- create idempotency still detects payload conflict;
- rename enforces canonical uniqueness;
- archive is idempotent or has explicitly safe retry semantics;
- meaningful activity ordering changes only for defined events;
- an agent saying "continue CRM" can search → inspect → ensure without creating a second app.

## Documentation impact

Update `docs/architecture.md` for the natural app discovery/lifecycle contract and any durable app-state semantics.

Update MCP/tool documentation only through the canonical source; do not create a second manually synchronized API reference unless needed.

## Verification

Run focused app REST/MCP/service integration tests, then:

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm check
```

## Acceptance criteria

- normal project listing/creation requires no workspace ID;
- `apps.search` exists and is bounded;
- recent ordering uses an intentional activity field;
- rename/archive lifecycle works through one service path;
- archived projects do not accidentally lose provider resources synchronously;
- MCP descriptions discourage duplicate creation;
- REST/MCP enforce identical authorization/business semantics;
- no semantic/vector search infrastructure is introduced.

## Non-goals

- No full-text content search inside repositories.
- No semantic/vector project search.
- No GitHub repo rename.
- No team workspace UX.
- No hard provider purge; Task 34 owns reconciliation/purge.
