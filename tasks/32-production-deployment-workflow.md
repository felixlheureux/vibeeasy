# Task 32 — Automatic Production Release Workflow — Parent Plan — Complete

**Priority:** P0

> **Parent plan — do not assign directly.**

## Goal

Turn an explicit durable development checkpoint into an automatic, observable, retryable production release using Cloudflare Workflows, one persistent Project production D1, clean exact-checkpoint build compute, immutable WfP candidates, health verification, and eventual serving convergence after atomic business confirmation.

## Product trigger model

~~~text
explicit workspace.checkpoint
→ durable ready checkpoint
→ automatic production deployment intent
→ Cloudflare Workflow

automatic safety checkpoint
(eligible idle retirement)
→ durable recovery point only
→ NO production deployment
~~~

Once this phase lands, the public explicit checkpoint operation must truthfully communicate that it queues production. It is no longer merely a durable-development write.

## Cloudflare-native orchestration decision

Use **Cloudflare Workflows as both the durable execution engine and the lightweight queue**.

Do not add Cloudflare Queues for this phase.

Reason:

~~~text
deployment/purge work
→ dependent multi-step jobs
→ durable retries/status/control
→ Workflows are the intended primitive

Queues in front of Workflows
→ second at-least-once handoff
→ another duplicate/reconciliation boundary
→ no current fan-out/high-throughput need
~~~

Task 250 establishes the small reusable Workflow control foundation. Domain Workflows remain explicit; there is no generic jobs framework.

## Final release model

~~~text
explicit release checkpoint finalized
→ transaction creates deployment tied to exact checkpoint
→ projects.desired_deployment_id = new deployment
→ older not-yet-running desired/queued deployment(s) become superseded

start deterministic Workflow instance
→ Cloudflare concurrency may queue instance

Workflow
1. reload deployment + desired pointer
2. clean exact-checkpoint build
3. ensure one Project production D1
4. apply exact migration bundle
5. publish immutable deployment-specific WfP candidate
6. health exact candidate
7. desired/cancel/reconciliation admission gate + durable PostgreSQL activation intent
8. one admitted KV serving-route write; exact read-only reconciliation after uncertainty
9. atomic PostgreSQL activation confirmation:
     deployment=succeeded
     projects.active_deployment_id=deployment

normal production dispatch
→ Project
→ strict Workers KV route JSON
→ exact immutable internal candidate script
~~~

## Desired/latest-wins semantics

~~~text
new explicit checkpoint while old deployment is queued
→ old queued deployment superseded
→ new deployment becomes desired

new explicit checkpoint while old deployment is running
→ running deployment may continue its current already-admitted phase
→ before the next external phase it rechecks desired state
→ if safely superseded, it stops future work
→ it MUST NOT admit a new route mutation unless it is still desired
→ already-admitted route effects remain inspect-first even after desired changes

provider effect already happened before supersession
→ preserve/reconcile exact effect
→ do not pretend rollback
~~~

This bounds useful queue depth per Project without a separate queue product.

## Deployment step model

PostgreSQL exposes product-visible phase truth with a small deployment-specific step set, for example:

~~~text
build
database
migrate
publish
health
activate
~~~

Each step can be pending/running/succeeded/failed/reconciling/skipped as actually required by the implementation. Do not create a generic arbitrary job-step framework.

Workflow step history is execution evidence; PostgreSQL deployment/step state is public product truth.

## Locked product invariants

~~~text
- deployment source is one exact ready development checkpoint and its DirectoryBackup source record;
- no GitHub branch/source transition exists;
- explicit checkpoint automatically creates release intent; safety checkpoints never do;
- deployment intent and checkpoint relationship are durable before Workflow start;
- one Project has one latest desired deployment pointer;
- older queued releases are superseded rather than accumulating;
- one running deployment per Project for beta;
- global execution concurrency uses Cloudflare Workflow concurrency plus Task-81 product policy;
- PostgreSQL remains authoritative product/step state;
- Workflows provide durable queueing/execution/retry, not exactly-once provider effects;
- every external phase has idempotency or inspect/reconcile semantics;
- D1 persists across deployments and migrations are forward-compatible with current production before cutover;
- build compute is clean and restores exact DirectoryBackup checkpoint source;
- every WfP candidate has deterministic deployment-specific identity;
- publish never activates;
- only a still-desired deployment may admit a route mutation;
- exact candidate health precedes durable route admission and single-writer KV route update;
- Workers KV Project route is the eventually-consistent serving projection; projects.active_deployment_id is confirmed business state;
- failed/superseded pre-activation release preserves previous active pointer;
- cancellation/retry never fabricate rollback/non-execution;
- public interfaces expose deployment + step state, not provider/Workflow IDs;
- no manual deploy action is the normal product path.
~~~

## Executable tasks

1. [250 — Cloudflare long-running-operation Workflow foundation](250-cloudflare-long-running-operation-workflow-foundation.md)
2. [91 — Checkpoint-derived automatic deployment intent and supersession](91-production-source-transition-and-deployment-intent.md)
3. [x] [253 — Production migration pre-apply recovery](253-production-migration-pre-apply-recovery.md) — complete; exact pre-admission recovery and durable runner replay fencing proven. Tasks 92, 81, 93, 254 and 94 are complete; Task 95 is complete; Task 96 is complete; Task 97 is complete; Task 98 is complete; parent 32 is closed and Task 102 is next.
4. [x] [92 — Durable deployment Workflow and step orchestration](92-durable-deployment-workflow-orchestration.md) — complete; fixed PostgreSQL steps, actual Workflow retry/restart and unknown-effect/supersession gates passed the deterministic gate; the build port is implemented by Task 93; Tasks 254 and 94 now compose database/migrate/publish through their owning domains; Task 95 now composes health/activation with durable KV serving intent.
5. [x] [81 — Deployment execution concurrency and backlog bounds](81-deployment-concurrency-quota.md) — complete; typed global concurrency, one-running PostgreSQL claims, latest-wins backlog and native contention retry/restart proof passed the deterministic gate. Hosted global queue proof passed in Task 98.
6. [x] [93 — Clean exact-checkpoint deployment builder](93-clean-exact-sha-deployment-builder.md) — complete by explicit operator acceptance; exact-checkpoint clean build/artifact proof is accepted and the unresolved rotating standard native aggregate evidence remains recorded without a root-cause claim.
7. Phase I: [88](88-production-d1-resource-provisioning.md) → [89](89-exact-source-d1-migrations.md) → [90](90-production-d1-binding-integration.md)
8. [x] [254 — Production D1 Workflow phase composition](254-production-d1-workflow-phase-composition.md) — complete; concrete database/migrate phases, inspection-only recovery, real PostgreSQL/workerd and native receipt/source proof, and the 26-task/1,405-test deterministic gate passed without deployment or live migration. Task 94 is complete; Task 95 is complete; Task 96 is complete; Task 97 is complete; Task 98 is complete; parent 32 is closed and Task 102 is next.
9. [x] [94 — Workers for Platforms candidate publisher](94-workers-for-platforms-staging-publisher.md) — complete; immutable exact module/asset/D1 publication, durable admission fencing, actual Workflow and disposable provider recovery/cleanup proof; 26-task/1,430-test gate passed without control-plane deployment or live migration.
10. [x] [95 — Production candidate health and activation](95-production-health-and-activation.md) — complete; exact direct health, durable conditional R2 serving intent, unknown-outcome reconciliation and atomic PostgreSQL confirmation. Real provider cutover/cleanup and the 26-task/1,461-test gate passed without hosted rollout or persistent migration.
11. [x] [96 — Production deployment observation surface](96-production-deployment-public-surface.md) — complete; authorized snapshot reads, REST/MCP resources, bounded keyset history and fixed steps; 26-task/1,473-test deterministic gate and 14 AX scenarios passed without deployment.
12. [x] [255 — Workers KV production routing cutover](255-workers-kv-production-routing-cutover.md) — complete; sole KV serving store, development infrastructure/schema, matching Platform/Dispatch rollout and deployed routing smoke/owned cleanup verified. Task 97 is complete; Task 98 is complete; parent 32 is closed and Task 102 is next.
13. [x] [97 — Deployment retry and cancellation semantics](97-deployment-cancellation-semantics.md) — complete; safe same-deployment restart, durable single-request intent, unknown-effect inspection and cooperative cancellation. Real PostgreSQL/Workflow/public-interface proof and the 26-task/1,511-test gate passed; no live migration/publication.
14. [x] [98 — Production deployment cloud acceptance](98-production-deployment-cloud-acceptance.md) — complete; development hosted three-scenario release/D1/queue/supersession/response-loss/retry proof and owned cleanup passed, alongside the 26-task/1,526-test gate. Production environment excluded.

Recommended implementation order:

~~~text
Phase I: 88 → 89 → 90 → close 31
→ 250
→ 91
→ 253
→ 92
→ 81
→ 93
→ 254
→ 94
→ 95
→ 96
→ 255
→ 97
→ 98
→ close 32
~~~

Runtime phase order is independent of implementation order: the deployment Workflow may build first and only then ensure/migrate D1 so a broken build does not create or mutate production infrastructure unnecessarily.

Task 109 later reconciles unresolved provider/Workflow outcomes; stable operation must not depend on periodic reconciliation for ordinary success.

## Parent acceptance

- [x] explicit checkpoint automatically creates one durable release intent;
- [x] safety checkpoints never deploy;
- [x] newer release intent supersedes stale queued work and cannot be overwritten by older activation;
- [x] Cloudflare Workflows supplies durable queued execution without Cloudflare Queues;
- [x] per-step PostgreSQL status is truthful and retryable;
- [x] exact checkpoint/DirectoryBackup source builds cleanly;
- [x] one persistent production D1 is provisioned/migrated/bound;
- [x] immutable candidate publishes without cutover;
- [x] direct health + desired admission gate precedes single-writer KV route update and atomic PostgreSQL confirmation;
- [x] previous production remains routed after failed/superseded next release;
- [x] bounded history/current/step status is observable by agents/humans;
- [x] failed safe steps can be retried without creating duplicate provider effects;
- [x] real cloud acceptance proves automatic checkpoint→production.

## Non-goals

~~~text
no Cloudflare Queue
no generic jobs/saga framework
no GitHub source transition
no manual Deploy button as normal workflow
no production DB rollback engine
no blue/green database copies
no production data copy from development
~~~


Task-255 rollout completed (2026-10-05): development routing KV, migration 0009 and OpenTofu dispatch namespace are applied; matching Platform/Dispatch versions, deployed service-binding routing smoke and owned cleanup passed. The routing R2 bucket was already absent. Task 97 is complete; full hosted checkpoint-to-release and first-level public-domain acceptance subsequently passed in Task 98.


Parent closeout (2026-10-06): all children and acceptance criteria are complete.
Task 98 proved public explicit checkpoint → all real Workflow phases → first-level
HTTPS serving, safety isolation, hosted native queueing/latest-wins supersession,
failed-release preservation, persistent D1 and same-deployment safe retry after
client response loss. Its owned fixtures and earlier retained failure resources
were cleaned after exact inspection. Production environment remained excluded.
See Task 98 for full evidence, provider-boundary distinctions and first-failure
records. Next execute Task 102 in Phase K.
