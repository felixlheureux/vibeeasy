# Task 61 — Project List, Search, and Activity Ordering

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: make a user's personal projects naturally discoverable through bounded recent listing and lexical search without public workspace identity.

```text
- DB activity fields + AppsService query boundary + REST/MCP adapters
- <=3 milestones
- one pagination/authorization failure model
- no create/rename/archive implementation
```

## Goal

Add bounded recent project listing and lexical search that resolve the personal workspace internally and expose provider-neutral project summaries.

## Why now / dependency

Depends on Tasks 55–56. Task 62 needs natural discovery so lost-response create recovery can rediscover existing projects cleanly.

## Required context

Read:

```text
tasks/25-natural-project-discovery-and-lifecycle.md
tasks/55-beta-admission-and-personal-workspace-persistence.md
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
apps/platform/src/apps/**
packages/db/src/schema/apps.ts
packages/protocol/src/apps.ts or current equivalent
```

## Current implementation / starting map

Inspect current `AppsService`, canonical public app resource mapping, and personal-workspace resolver. Do not assume pre-Task-40 DTO shapes.

## Locked decisions / invariants

```text
- personal workspace resolves server-side;
- ordinary list/search input has no workspace_id/user_id/provider identity;
- app_id remains the stable public selector after selection;
- search is simple PostgreSQL lexical/name/slug search, not vector search;
- results are bounded and cursor-stable;
- archived projects are excluded by default;
- public summaries omit workspace/provider/source/internal IDs;
- passive list/search does not advance activity.
```

## Implementation decisions still open

```text
- exact cursor encoding;
- exact case-insensitive operator/index;
- exact default/max page size within existing bounded-result conventions.
```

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
rename/archive
GitHub repository behavior
hidden current-project state
semantic/vector search
```

# Implementation playbook

## Milestone 1 — activity/archive query fields

Add/backfill the minimal fields/indexes required for `last_activity_at` ordering and archived filtering. Define which currently existing meaningful events update activity; do not add future deployment behavior here.

**Gate:** migration/DB tests pass.

## Milestone 2 — AppsService bounded list/search

Resolve personal workspace internally, authorize access, implement stable ordering/cursor and case-insensitive lexical matching.

**Gate:** service tests prove authorization, equal-timestamp pagination stability, bounds, and archived default behavior.

## Milestone 3 — canonical REST/MCP exposure

Expose natural `apps.list` / `apps.search` shapes through existing typed registry/adapters and provider-neutral summaries.

# Failure / recovery cases to implement

```text
invalid cursor
inaccessible project
empty/no search results
archived filtering
pagination boundary changes
```

# Tests

```text
no workspace input
only accessible apps
stable cursor ordering
bounded defaults/max
archived excluded by default
public results contain no provider/workspace identity
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

# Documentation impact

Update agent-interface/architecture docs only if durable public discovery semantics change.

# Acceptance criteria

- [ ] list/search require no workspace ID;
- [ ] results are authorized, bounded, cursor-stable, and provider-neutral;
- [ ] lexical search works without vector infrastructure;
- [ ] activity ordering uses explicit durable semantics;
- [ ] archived projects are excluded by default;
- [ ] REST/MCP share one AppsService path;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when existing projects can be naturally found without workspace/provider plumbing.

# Non-goals

```text
- No create retry redesign.
- No rename/archive.
- No semantic search.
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
