# Task 25 — Natural Project Discovery and Lifecycle

**Priority: P0 — required for arbitrary-agent usability**

## Goal

Make projects discoverable and manageable in the language users naturally use, without requiring workspace IDs, provider/source details, or caller-generated retry tokens in the ordinary MCP flow.

After this task, an arbitrary agent should be able to satisfy:

```text
show my projects
find my CRM
continue yesterday's project
create a customer tracker
rename this project
archive this project
```

through stable VibeEasy semantics.

## Existing behavior to evolve

Today:

- `apps.list` requires `workspace_id`;
- `apps.create` requires `workspace_id`;
- `apps.create` requires the MCP caller to provide `idempotency_key`;
- public `AppResource` mirrors `workspace_id` even though the ordinary personal-project flow does not need it;
- list ordering is creation order;
- no `apps.search` exists;
- no intentional activity timestamp exists;
- no rename/archive lifecycle exists.

Do not implement a second project service. Extend `AppsService` as the authoritative business path and adapt REST/MCP over it.

Task 37 performs the final cross-surface agent-ergonomics/idempotency audit after the remaining beta tools exist. This task must establish the correct project contract now rather than knowingly introducing friction Task 37 would immediately remove.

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

Change the ordinary `AppsService.list`/REST/MCP contract so the authenticated actor's accessible personal projects can be listed without a required workspace ID.

Support bounded pagination from the start:

```text
limit optional with safe default
cursor optional
include_archived = false by default
```

Default ordering:

```text
last_activity_at DESC
id/created_at stable tie-breaker
```

Do not return an unbounded array or hard-code a hidden cap without pagination metadata.

For the personal beta path, do not preserve a `workspace_id` argument merely for future flexibility. Multi-workspace/team selection belongs to the future product that actually needs it.

## 3. App search

Add `apps.search` using PostgreSQL lexical/name matching only.

Beta requirements:

```text
query
limit optional with safe default
cursor when needed
case-insensitive name matching
accessible apps only
archived excluded by default
recent/relevance-stable ordering
```

Do not add embeddings, vector search, Elasticsearch, fuzzy-search infrastructure, or a separate search service.

Search must never reveal inaccessible app names through result counts/errors.

## 4. Natural create contract

The ordinary personal-user `apps.create` path resolves the authenticated actor's personal workspace from Task 24.

The target MCP call is deliberately minimal:

```json
{
  "name": "Customer Tracker"
}
```

Do not require:

```text
workspace_id
user_id
GitHub/source identity
caller-generated UUID/random idempotency_key
provider/resource identity
```

Durable create retry safety is still mandatory. A timeout/lost response must not create duplicate apps/repositories. Implement the smallest correct retry/recovery mechanism supported by the current MCP transport/runtime and application model, following the research requirement in Task 37. Do not simply move correctness into model instructions.

If the final Task 37 protocol research determines that the current MCP host/runtime cannot safely provide the needed retry identity at this stage, preserve service-layer durable correctness with a temporary internal mechanism and a normal search/recovery path; do not make an opaque caller-generated key the desired long-term MCP contract.

REST may retain an optional conventional `Idempotency-Key` for advanced programmatic callers if it provides a real guarantee. REST transport mechanics and MCP transport mechanics may differ while sharing one `AppsService` business/idempotency model.

## 5. Duplicate-resistant create/recovery

Agents commonly retry after uncertainty. Make project creation recoverable through normal product concepts.

Combine:

```text
search/list before create
canonical name/slug rules
durable create intent
post-timeout rediscovery
structured conflict/recovery information
```

If a create collides with an accessible existing name/slug, expose enough safe structured context for the agent to inspect the existing project instead of blindly creating another one.

Do not automatically assume every same-name project represents the same user intent.

## 6. Rename

Add a single app rename operation.

Requirements:

- validates with the same canonical naming/slug rules as creation;
- enforces uniqueness in the owning workspace;
- does not rename the managed GitHub repository in beta;
- does not change the stable public app ID/production hostname;
- advances meaningful activity;
- is naturally idempotent or has explicit safe retry semantics;
- requires no workspace/provider identity from the caller.

A provider resource name must never become the user-facing project identity.

## 7. Archive/delete semantics

For beta, implement **logical archive** as the normal safe removal operation.

```text
apps.archive({ app_id })
→ project disappears from normal list/search
→ live development access is denied or explicitly treated as archived
→ production handling follows the defined beta policy
→ provider resources are not synchronously destroyed in the request
```

Make archive convergent/idempotent so repeated calls do not require an opaque retry token merely as ceremony.

Preferred safe beta behavior: archive hides/disables new control-plane work but does not immediately destroy source/data. Task 34 owns delayed cleanup/purge.

If a permanent `delete` API is exposed later, make it a tombstone request that Task 34 executes after a grace period; do not synchronously delete GitHub/D1/production resources here.

## 8. MCP and REST surfaces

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
- workspace recovery is handled by `workspace.ensure`;
- retry/recovery semantics are described in product terms, not provider/idempotency plumbing.

REST must expose equivalent business semantics through `AppsService`; exact route shapes should remain consistent with the current `/v1/apps` resource style.

## 9. Structured project resource

Return human/agent-useful state, not relational/provider internals.

At minimum project list/search items need:

```text
id
name
created_at
last_activity_at
archived_at/status if relevant
```

Ordinary project resources must not expose:

```text
workspace_id
user_id
GitHub repository
branch names
raw source SHA
Sandbox ID
D1 ID
internal UUID
provider IDs
```

`app_id` remains the stable explicit selector after the agent chooses a project. Do not replace it with hidden `current_app` session state.

Production/development summary fields may be added only when they can be computed cheaply and authoritatively; the control panel task may introduce a richer project overview later.

## 10. Tests

Use PostgreSQL Testcontainers.

Prove:

- list works with no workspace ID for a personal user;
- list includes only accessible projects;
- stable cursor pagination under equal timestamps;
- archived apps are excluded by default;
- search is case-insensitive and authorization-safe;
- create resolves personal workspace from authenticated actor;
- ordinary MCP create accepts only user intent such as `name`, not a caller-generated idempotency key;
- a retried/lost-response create path cannot create competing app/repository resources;
- create conflict/recovery remains authorization-safe;
- ordinary project resources omit `workspace_id` and provider/source IDs;
- rename enforces canonical uniqueness;
- archive is convergent/idempotent;
- meaningful activity ordering changes only for defined events;
- an agent saying "continue CRM" can search → inspect → ensure without creating a second app;
- multiple clients for the same user can select different apps explicitly by `app_id` without shared mutable current-project state.

## Documentation impact

Update `docs/architecture.md` for the natural app discovery/lifecycle contract and the invariant that personal-workspace ownership is derived from authentication rather than passed by ordinary clients.

Task 37 later locks the broader agent-first public-contract/idempotency invariant into active docs/`AGENTS.md` after auditing the complete beta surface.

Update MCP/tool documentation only through the canonical executable source; do not create a second manually synchronized API reference unless needed.

## Verification

Run focused app REST/MCP/service integration tests, then:

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm check
```

## Acceptance criteria

- normal project listing/creation requires no workspace ID;
- ordinary project resources do not expose workspace/provider/source identity;
- MCP `apps.create` expresses user intent without requiring an opaque caller-generated idempotency key;
- durable create retries/lost responses cannot duplicate provider resources;
- `apps.search` exists and is bounded;
- recent ordering uses an intentional activity field;
- rename/archive lifecycle works through one service path;
- archived projects do not accidentally lose provider resources synchronously;
- `app_id` remains the explicit selector for project-specific work; no hidden current-project session state is introduced;
- MCP descriptions discourage duplicate creation and explain recovery without internal plumbing;
- REST/MCP enforce identical authorization/business semantics even when retry transport mechanics differ;
- no semantic/vector search infrastructure is introduced.

## Non-goals

- No full-text content search inside repositories.
- No semantic/vector project search.
- No GitHub repo rename.
- No team workspace UX.
- No global/current app stored in auth/session state.
- No hard provider purge; Task 34 owns reconciliation/purge.
