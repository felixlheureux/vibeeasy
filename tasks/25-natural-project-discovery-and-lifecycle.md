# Task 25 — Natural Project Discovery and Lifecycle — Parent Plan

**Priority:** P0

> **Parent plan — do not assign this file as one coding-agent implementation task.**
>
> The original Task 25 mixed discovery, pagination, search, activity ordering, durable create recovery, DTO cleanup, rename, archive, transports, provider recovery, and the legacy `App` domain vocabulary. Those are separate executable outcomes under the current sizing rules.

## Goal

Make projects discoverable and manageable in natural product terms without workspace/provider plumbing or model-generated retry tokens, using **Project** as the canonical resource name from PostgreSQL through public MCP/REST contracts.

Target experience:

```text
show my projects
find my CRM
create a customer tracker
rename it
archive it
```

with `project_id` remaining the explicit selector after project selection.

## Locked product invariants

```text
- personal workspace resolves server-side;
- no public workspace_id/user_id/provider/source identity in ordinary project flow;
- no hidden mutable current_project_id/session project state;
- search is simple PostgreSQL lexical/name search for beta;
- create correctness does not depend on model-generated idempotency keys or MCP request IDs;
- same-workspace canonical slug uniqueness remains the beta identity/conflict rule;
- GitHub repository identity remains stable across project rename;
- archive is logical/convergent and does not synchronously purge provider resources;
- REST and MCP share ProjectsService semantics after Task 115;
- `Project` / `project_id` / `projects.*` is the final domain/public/persistence vocabulary;
- the database is pre-production and may be reset during Task 115; no App→Project compatibility layer is required.
```

## Executable child tasks

1. [`61-project-list-search-and-activity.md`](61-project-list-search-and-activity.md) — bounded recent list/search + activity ordering + provider-neutral summaries.
2. [`62-convergent-project-create-recovery.md`](62-convergent-project-create-recovery.md) — natural create with durable/lost-response recovery and one managed repository, still against the pre-migration code vocabulary where necessary.
3. [`115-project-domain-vocabulary-migration.md`](115-project-domain-vocabulary-migration.md) — atomic pre-beta `App` → `Project` migration across PostgreSQL, protocol, services/modules, coordinator/runtime identity, telemetry, tests, active docs, and unfinished downstream task specifications; reset/regenerate the database baseline instead of carrying compatibility/backfill machinery.
4. [`63-project-rename-and-archive-lifecycle.md`](63-project-rename-and-archive-lifecycle.md) — stable-identity rename and logical archive/reopen semantics on the final `Project` domain model.

## Parent completion condition

Task 25 is complete when Tasks **61, 62, 115, and 63** are complete and ordinary project operations:

```text
- use Project/project_id/projects.* consistently;
- require only product intent/selectors rather than workspace/provider/idempotency plumbing;
- contain no compatibility App/apps/app_id path for the VibeEasy project resource.
```

Do not implement this parent directly.
