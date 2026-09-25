# Task 32 — Production Deployment Workflow — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> Task 32 describes the complete deployment product contract. Its source transition, durable orchestration, clean build, production D1, immutable Workers-for-Platforms candidate publishing, health/cutover, public surface, cancellation, and real-cloud acceptance are separate executable child tasks.

## Goal

Turn one durable checkpointed Project into a real production deployment through exact source, durable orchestration, clean build, migrated production D1, immutable deployment-specific WfP candidate publishing, direct candidate health verification, and an atomic VibeEasy-controlled production routing cutover.

## Final deployment model

Current Workers for Platforms research establishes that dispatch-namespace user Workers are addressed by `script_name` and dynamically invoked through the dispatch binding; WfP does not currently provide the ordinary Workers per-script Versions/Deployments activation model assumed by the older parent wording.

The VibeEasy beta model is therefore:

```text
durable exact Project checkpoint SHA
→ durable deployment intent
→ deterministic Cloudflare Workflow
→ exact-source D1 migrations
→ clean exact-SHA build artifact
→ immutable deployment-specific WfP candidate script
→ direct health check of that candidate
→ atomic transaction:
     deployment=succeeded
     projects.active_deployment_id=candidate deployment
→ production dispatcher resolves Project active deployment to internal candidate script name
```

A new deployment publishes a **different candidate script**. It does not overwrite the currently active candidate before health/cutover.

## Locked product invariants

```text
- normal deploy input is Project-level intent, not Git/branch/SHA/provider plumbing;
- production deploy uses durable checkpointed Project source only;
- durable deployment/source-transition intent exists before external Git transition side effects;
- one exact immutable source SHA owns each deployment intent;
- long-running execution is durable and PostgreSQL product state remains authoritative;
- Workflow is orchestration evidence, not public product truth;
- Workflow step durability does not make external provider side effects exactly-once; phases still reconcile unknown outcomes;
- build compute is clean/deployment-scoped, never the dirty interactive Project workspace;
- provider/resource calls happen outside DB transactions;
- Project production D1 migrations from the exact source complete before candidate activation;
- every deployment publishes to one deterministic deployment-specific WfP candidate identity;
- publishing a candidate does not activate production;
- candidate health is verified directly before active production changes;
- `projects.active_deployment_id` is the production cutover/routing source of truth;
- succeeded status + Project active pointer change commit atomically;
- failed pre-cutover deployment preserves the previous active candidate + production data;
- response loss after cutover is reconciled from durable DB state, not by republishing;
- active candidate missing is an integrity incident, not permission to route newest/previous heuristically;
- cancel requested is durable cooperative stop intent, never rollback or proof of non-execution;
- public deployment contracts omit Workflow/Cloudflare/repository/D1/source internals;
- no fake `confirm`/`approved` boolean represents human approval.
```

## Executable child tasks

1. [`91-production-source-transition-and-deployment-intent.md`](91-production-source-transition-and-deployment-intent.md) — persist durable deploy/source-transition intent first, merge the exact checkpoint SHA, reconcile lost GitHub responses, and bind one immutable production SHA to the deployment.
2. [`92-durable-deployment-workflow-orchestration.md`](92-durable-deployment-workflow-orchestration.md) — deterministic Workflow instance + persisted semantic phases; external side effects retain explicit idempotency/reconciliation contracts.
3. [`93-clean-exact-sha-deployment-builder.md`](93-clean-exact-sha-deployment-builder.md) — clean deployment compute, exact-SHA proof, frozen build, bounded immutable artifact/provenance.
4. [`94-workers-for-platforms-staging-publisher.md`](94-workers-for-platforms-staging-publisher.md) — publish one immutable deployment-specific WfP candidate with assets/bindings/tags; publication never changes active routing.
5. [`95-production-health-and-activation.md`](95-production-health-and-activation.md) — health the exact candidate, then atomically update succeeded + `projects.active_deployment_id`; dynamic dispatch resolves that durable pointer.
6. [`96-production-deployment-public-surface.md`](96-production-deployment-public-surface.md) — bounded provider-neutral REST/MCP deploy/status/history surface with truthful reconciling state.
7. [`97-deployment-cancellation-semantics.md`](97-deployment-cancellation-semantics.md) — durable cooperative cancellation, Workflow control, unknown-outcome preservation, and cutover-race truth.
8. [`98-production-deployment-cloud-acceptance.md`](98-production-deployment-cloud-acceptance.md) — real-provider exact-source/D1/candidate/cutover/lost-response/broken-next-deploy acceptance.

Task 81 deployment-concurrency quota executes after Task 92 establishes durable queued/executing state and before expensive build/publish rollout is considered complete.

Task 109 later provides maintenance reconciliation for explicit unresolved states under the final truth hierarchy:

```text
projects.active_deployment_id = production cutover truth
exact WfP candidate = provider candidate-resource truth
Workflow status = orchestration evidence
```

## Parent completion condition

Task 32 is complete when Tasks 91–98 and Task 81 are complete and the real-cloud public deployment path proves:

```text
exact durable Project source
one Project production D1
deterministic Workflow
immutable candidate per deployment
health-before-cutover
atomic DB-controlled routing switch
lost-response duplicate resistance
failed-next-deploy preservation
truthful cancellation/reconciling semantics
```

Do not implement this parent directly.