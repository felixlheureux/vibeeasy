# Task 25 — Natural Project Discovery and Lifecycle — Parent Plan

**Priority:** P0

> **Parent plan — do not assign this file as one coding-agent implementation task.**
>
> The original Task 25 mixed discovery, pagination, search, activity ordering, durable create recovery, DTO cleanup, rename, archive, transports, and provider recovery. Those are separate executable outcomes under the current sizing rules.

## Goal

Make projects discoverable and manageable in natural product terms without workspace/provider plumbing or model-generated retry tokens.

Target experience:

```text
show my projects
find my CRM
create a customer tracker
rename it
archive it
```

with `app_id` remaining the explicit selector after project selection.

## Locked product invariants

```text
- personal workspace resolves server-side;
- no public workspace_id/user_id/provider/source identity in ordinary project flow;
- no hidden mutable current_app_id/session project state;
- search is simple PostgreSQL lexical/name search for beta;
- create correctness does not depend on model-generated idempotency keys or MCP request IDs;
- same-workspace canonical slug uniqueness remains the beta identity/conflict rule;
- GitHub repository identity remains stable across project rename;
- archive is logical/convergent and does not synchronously purge provider resources;
- REST and MCP share AppsService semantics.
```

## Executable child tasks

1. [`61-project-list-search-and-activity.md`](61-project-list-search-and-activity.md) — bounded recent list/search + activity ordering + provider-neutral summaries.
2. [`62-convergent-project-create-recovery.md`](62-convergent-project-create-recovery.md) — natural create with durable/lost-response recovery and one managed repository.
3. [`63-project-rename-and-archive-lifecycle.md`](63-project-rename-and-archive-lifecycle.md) — stable-identity rename and logical archive/reopen semantics.

## Parent completion condition

Task 25 is complete when Tasks 61–63 are complete and ordinary project operations require only product intent/selectors rather than workspace/provider/idempotency plumbing.

Do not implement this parent directly.