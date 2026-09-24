# Task 61 — Project List, Search, and Activity Ordering

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: make a user's personal projects naturally discoverable through bounded recent listing and lexical search without public workspace identity.

```text
- DB activity/archive fields + AppsService query boundary + canonical REST/MCP adapters
- <=3 milestones
- one pagination/authorization failure model
- no create/rename/archive implementation
```

## Goal

Add bounded recent project listing and literal lexical search that resolve the personal workspace internally and expose provider-neutral project summaries.

## Why now / dependency

Depends on Tasks 55–56. Task 62 needs natural discovery so lost-response create recovery can rediscover existing projects cleanly.

## Required context

Read:

```text
tasks/25-natural-project-discovery-and-lifecycle.md
tasks/55-beta-admission-and-personal-workspace-persistence.md
tasks/TEMPLATE.md engineering-quality gate
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
apps/platform/src/apps/service.ts
apps/platform/src/apps/http.ts
apps/platform/src/apps/mcp.ts
packages/db/src/schema/apps.ts
packages/protocol/src/apps.ts or current equivalent
```

## Current implementation / starting map

Inspect current `AppsService`, canonical public app resource mapping, and personal-workspace resolver. Do not assume pre-Task-40 DTO shapes.

Current code to correct rather than duplicate:

```text
- AppsService.list currently accepts a public workspace ID and uses a fixed `.limit(100)`;
- public AppResource currently includes workspace_id;
- apps table currently has created_at/updated_at but no explicit last-activity/archive contract.
```

Known-good repository patterns:

```text
- AppsService owns authorization/query semantics;
- @vibeeasy/protocol owns public schemas/cursors/results;
- REST/MCP remain adapters;
- PostgreSQL/Testcontainers proves real ordering/index/query behavior.
```

## Locked decisions / invariants

```text
- personal workspace resolves server-side;
- ordinary list/search input has no workspace_id/user_id/provider identity;
- app_id remains the stable public selector after selection;
- search is simple project name/slug lexical search, not vector/semantic search;
- user search text is treated literally; SQL wildcard characters are not an undocumented query language;
- results are bounded at the application contract, not sliced after unbounded collection;
- pagination uses deterministic keyset/seek semantics, not OFFSET pagination;
- ordering has a unique stable tie-breaker such as app internal/public ID after last_activity_at;
- cursor is opaque, versioned/validated, size-bounded, and cannot be used to bypass authorization/filtering;
- archived projects are excluded by default;
- public summaries omit workspace/provider/source/internal IDs;
- passive list/search does not advance activity;
- recent-project pagination is not falsely advertised as a transactional snapshot while last_activity_at remains mutable.
```

## Implementation decisions still open

```text
- exact cursor encoding/version field;
- whether cursor binds normalized search/filter parameters directly or through a compact fingerprint;
- exact default/max page size within existing bounded-result conventions;
- exact literal case-insensitive SQL expression/index based on measured beta needs.
```

Do not add pg_trgm/full-text/vector infrastructure merely because it could make search more sophisticated. Start with the smallest indexed/bounded PostgreSQL query suitable for the beta dataset; add specialized indexing later only with evidence.

## Scope

### Expected to change

```text
packages/db/src/schema/apps.ts
packages/db/migrations/**
packages/protocol/src/apps.ts or current equivalent
apps/platform/src/apps/service.ts
apps/platform/src/apps/http.ts
apps/platform/src/apps/mcp.ts
focused apps integration/contract tests
```

### Do not change in this task

```text
apps.create retry semantics
rename/archive mutation implementation
GitHub repository behavior
hidden current-project state
semantic/vector search
```

## Engineering proof obligations

Before coding define the exact ordering tuple, conceptually:

```text
(last_activity_at DESC, app_id DESC)
```

Then prove:

```text
- equal activity timestamps cannot duplicate/skip rows solely because ordering is non-unique;
- next-page queries use seek predicates against the ordering tuple rather than OFFSET;
- cursor values are re-authorized/re-filtered; a forged cursor cannot expose another workspace;
- cursor from a different query/filter is rejected or safely bound to that filter;
- max page size is enforced before query execution;
- archived rows are filtered in SQL, not fetched then discarded;
- literal `%`, `_`, and escape characters in search input do not accidentally become wildcard operators unless that is an explicit documented feature;
- public mapper cannot reintroduce workspace/provider/internal fields.
```

For activity semantics, explicitly enumerate which currently existing events update `last_activity_at`. Do not make list/search itself count as activity.

# Implementation playbook

## Milestone 1 — activity/archive fields + query indexes

### Deliverable

The DB has the minimum explicit state/indexes needed for recent active-project queries.

### Implementation direction

```text
1. Add explicit `last_activity_at` and archive state rather than overloading `updated_at` with ambiguous meaning.
2. Backfill deterministically from existing app timestamps.
3. Add the narrow composite/partial index that matches the actual personal-workspace active ordering query.
4. Do not add unrelated search extensions without measured need.
```

### Validate before continuing

Real PostgreSQL migration/integration tests verify backfill, active filtering, ordering, and index-compatible query shape where practical.

**Gate:** migration/query semantics must be stable before cursor code.

## Milestone 2 — AppsService bounded keyset list/search

### Deliverable

AppsService resolves personal workspace internally and returns a canonical bounded page.

### Implementation direction

Use one normalized query path where possible:

```text
resolve personal workspace
→ normalize/validate optional literal search
→ decode/validate cursor
→ SQL authorize/filter/order/seek/limit(max+1 if needed)
→ map provider-neutral summaries
→ issue next cursor only when more rows exist
```

Do not load all apps and paginate/search in memory.

### Validate before continuing

Service/Testcontainers tests prove authorization, equal-timestamp tie-breaking, query-bound cursor behavior, literal wildcard handling, bounds, archived default behavior, and no passive activity update.

## Milestone 3 — canonical REST/MCP exposure

### Deliverable

Natural `apps.list` / `apps.search` use the same application service/result schema with no workspace/internal plumbing.

### Implementation direction

Use `registerVibeEasyTool` and canonical protocol schemas/results. Keep summaries compact and useful for selecting an `app_id`.

# Failure / recovery cases to implement

```text
malformed/oversized/unsupported-version cursor
cursor used with incompatible search/filter
empty/no search results
archived filtering
project activity changes between pages
literal wildcard/escape search input
```

Do not attempt snapshot isolation across multiple user pagination requests. The contract should guarantee deterministic seek semantics for the cursor, not freeze mutable project activity forever.

# Tests

Required focused coverage:

```text
no workspace input
only personal-workspace accessible apps
deterministic equal-timestamp keyset pagination
no OFFSET-based implementation
bounded defaults/max
literal case-insensitive search including %, _, backslash-like edge cases
archived excluded by default
passive list/search leaves activity unchanged
public results contain no workspace/provider/internal identity
REST/MCP parity through AppsService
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

Update agent-interface/architecture docs only if durable public discovery/activity semantics change.

# Acceptance criteria

- [ ] list/search require no workspace ID and expose no workspace/provider identity;
- [ ] results are authorized, application-bounded, and use deterministic keyset pagination;
- [ ] cursor/filter validation prevents accidental cross-query/cross-workspace semantics;
- [ ] literal lexical search works without speculative search infrastructure;
- [ ] activity/archive semantics are explicit and SQL-enforced;
- [ ] REST/MCP share one AppsService/canonical protocol path;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when existing projects can be naturally found without workspace/provider plumbing and pagination behavior is strong enough for retries/concurrent activity.

# Non-goals

```text
- No create retry redesign.
- No rename/archive mutation implementation.
- No semantic/vector search.
- No snapshot-consistent multi-request pagination framework.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- AppsService/query path reused:
- ordering/cursor invariant:
- bounds enforced at:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
