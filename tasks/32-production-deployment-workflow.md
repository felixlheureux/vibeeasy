# Task 32 — Production Deployment Workflow — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original Task 32 combined source transition, durable Workflow orchestration, clean build compute, artifact design, Workers for Platforms publishing, health verification, activation, public APIs/history, cancellation, reconciliation semantics, and real-cloud acceptance. These are independent reviewable outcomes.

## Goal

Turn one durable checkpointed app into a real production deployment through exact source, durable orchestration, clean build, migrated resources, staged Workers for Platforms publishing, health verification, activation, and provider-neutral public status.

## Locked product invariants

```text
- normal deploy input is app-level intent, not Git/branch/SHA/provider plumbing;
- production deploy uses durable checkpointed source only;
- one exact immutable source SHA owns each deployment intent;
- long-running execution is durable and PostgreSQL product state remains authoritative;
- build compute is clean/deployment-scoped, never the dirty interactive workspace;
- provider/resource calls happen outside DB transactions;
- Task-31 production D1 migrations complete before activation;
- candidate health is verified before active production changes;
- failed pre-activation deployment preserves the previous active production;
- uncertain activation remains reconcilable rather than falsely failed/succeeded;
- cancel requested is cooperative stop intent, never rollback or proof of non-execution;
- public deployment contracts omit Workflow/Cloudflare/repository internals;
- no fake `confirm`/`approved` boolean represents human approval.
```

## Executable child tasks

1. [`91-production-source-transition-and-deployment-intent.md`](91-production-source-transition-and-deployment-intent.md) — trusted development→production source transition, exact SHA, durable deployment intent.
2. [`92-durable-deployment-workflow-orchestration.md`](92-durable-deployment-workflow-orchestration.md) — Cloudflare Workflow orchestration + persisted resumable phases.
3. [`93-clean-exact-sha-deployment-builder.md`](93-clean-exact-sha-deployment-builder.md) — clean exact-SHA build compute + provider-neutral artifact.
4. [`94-workers-for-platforms-staging-publisher.md`](94-workers-for-platforms-staging-publisher.md) — stage exact Worker/assets/bindings into Workers for Platforms without activation.
5. [`95-production-health-and-activation.md`](95-production-health-and-activation.md) — exact staged health verification + activation + truthful unknown-outcome handling.
6. [`96-production-deployment-public-surface.md`](96-production-deployment-public-surface.md) — bounded provider-neutral REST/MCP deploy/status/history surface.
7. [`97-deployment-cancellation-semantics.md`](97-deployment-cancellation-semantics.md) — honest cooperative cancellation/race semantics.
8. [`98-production-deployment-cloud-acceptance.md`](98-production-deployment-cloud-acceptance.md) — real provider end-to-end success + broken-next-deploy preservation acceptance.

Task 81 deployment-concurrency quota should execute after Task 92 establishes durable queued/executing state and before expensive build/publish rollout is considered complete.

## Parent completion condition

Task 32 is complete when Tasks 91–98 and Task 81 are complete and the public deployment path passes real production-provider acceptance while preserving truthful failure/cancellation semantics.

Do not implement this parent directly.