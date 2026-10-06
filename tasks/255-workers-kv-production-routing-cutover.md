# Task 255 — Workers KV Production Routing Cutover

**Status:** Complete — development namespace, matching Platform/Dispatch publication, deployed routing smoke and owned cleanup verified on 2026-10-05.

**Priority:** P0

**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)

**Follow-up to:** [95 — Production Candidate Health and Desired-Gated Activation](95-production-health-and-activation.md)

**Depends on:** Tasks 95 and 96, complete.

**Blocks:** Tasks 97 and 98.

## Task-size gate — explicit unsplittable migration exception

This is one coordinated serving-plane migration. Platform activation, Dispatch, infrastructure bindings, route-storage ownership, deployment tooling, and the activation receipt schema must move together. The human explicitly accepts temporary development routing breakage because no customer currently depends on this path.

Splitting would create invalid half-states such as Platform writing KV while Dispatch still reads R2, or infrastructure removing R2 while deployed code still requires it. The repository's unsplittable-migration exception therefore applies.

~~~text
[x] one dominant outcome: Workers KV becomes the only production route store
[x] one invariant spans Platform activation + Dispatch + infra + receipt schema
[x] no live-user compatibility requirement
[x] temporary development breakage explicitly accepted
[x] <=3 milestones
[x] one recovery model: one admitted KV write + inspect-first reconciliation
~~~

Do not add dual-read, dual-write, compatibility flags, or route-data migration.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Refresh latest main before editing.

Current Task-95 path:

~~~text
health exact immutable candidate
→ DeploymentActivation
→ deployment_activations intent
→ inspect private R2 route
→ conditional R2 PUT / ETag
→ exact R2 inspection
→ applied_etag / applied_at
→ DeploymentService settlement
→ deployment succeeded
→ projects.active_deployment_id

production request
→ apps/dispatch
→ R2 route metadata
→ strict ProductionRoute
→ DISPATCHER.get(exact WfP candidate)
~~~

Primary owners:

~~~text
apps/platform/src/deployments/activation.ts
apps/platform/src/deployments/r2-routes.ts
apps/platform/src/deployments/health-composition.ts
apps/platform/src/deployments/service.ts
apps/dispatch/src/index.ts
apps/dispatch/scripts/wrangler-config.ts
apps/dispatch/tests/index.test.ts
packages/contracts/src/production.ts
packages/config/src/production-routing.ts
packages/db/src/schema/deployment-activations.ts
infra/modules/cloudflare-platform/**
infra/environments/development/outputs.tf
infra/environments/production/outputs.tf
apps/platform/scripts/wrangler-config.ts
scripts/deploy-platform.ts
~~~

Target:

~~~text
PostgreSQL
  desired_deployment_id
  active_deployment_id
  deployment_activations
        ↓ one admitted writer per Project
Workers KV
  projects/<Project public ID> = strict serialized ProductionRoute
        ↓ eventual serving convergence
apps/dispatch
  canonical host
  → KV get(cacheTtl=30)
  → strict route parse
  → exact immutable WfP candidate
~~~

There is no R2 routing fallback after this task.

## B. Known-good repository patterns

Reuse Task 95's durable activation intent, one-unconfirmed-activation fence, generation and inspect-first handling; Task 94's immutable candidate identity; Task 89's old/new schema compatibility; Auth's OpenTofu-owned Workers KV binding pattern; and the current tiny Dispatch request path.

Do not add a routing Durable Object, routing service Worker, Hyperdrive request lookup, second database, or generic routing framework.

## C. State / consistency / retry model

~~~text
desired_deployment_id
= release eligibility truth

active_deployment_id
= control-plane-confirmed active deployment

deployment_activations
= activation admission/generation/write confirmation

Workers KV
= eventually-consistent serving projection

WfP candidate
= immutable execution resource
~~~

Semantic correction:

~~~text
active_deployment_id does NOT mean every Cloudflare PoP already routes to the new deployment.

It means:
candidate healthy
+ activation admitted while still desired
+ exact KV write accepted or later observed
+ PostgreSQL activation finalized.
~~~

During KV propagation, old and new immutable candidates may both receive traffic. Do not call the cutover globally atomic.

### Provider facts to re-check

Current official Cloudflare documentation states that WfP hostname/dynamic routing can use KV; KV is read-heavy and eventually consistent; default cacheTtl is 60s, minimum 30s; negative lookups are cached; same-key writes are limited to 1/sec; concurrent same-key writers may overwrite; and KV has no CAS transaction.

Re-check:
- https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/hostname-routing/
- https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/dynamic-dispatch/
- https://developers.cloudflare.com/kv/concepts/how-kv-works/
- https://developers.cloudflare.com/kv/api/read-key-value-pairs/
- https://developers.cloudflare.com/kv/api/write-key-value-pairs/
- https://developers.cloudflare.com/kv/platform/limits/
- https://developers.cloudflare.com/api/terraform/resources/kv/subresources/namespaces/

Record the current supported mechanism and any changed constraint before coding.

### Single-writer invariant

Do not recreate R2 CAS semantics in KV.

~~~text
Project/deployment activation lock
+ deployment_activations_one_unconfirmed
→ at most one admitted route mutation for a Project
→ one writer stream for projects/<Project>
~~~

Each admitted activation performs at most ONE automatic KV put.

Never blindly repeat a put after timeout/lost response; the prior write may still be in flight.

### Normal activation

~~~text
health B succeeds

transaction:
→ verify Project/deployment/checkpoint
→ verify desired / not cancelled / not archived
→ health step succeeded
→ activate step running
→ no unconfirmed activation
→ generation = previous confirmed generation + 1
→ persist activation intent

outside transaction:
→ ONE KV put(key, canonical ProductionRoute(B))

put succeeds:
→ persist applied_at
→ DeploymentService settles
→ deployment B = succeeded
→ active_deployment_id = B
→ confirmed_at
~~~

Do not require read-after-write after a successful KV put.

### Lost KV response

~~~text
intent persisted
→ put may have committed
→ response lost
→ applied_at unset
→ phase reconciling

reconcile:
→ KV get exact Project key only
→ exact intended generation observed => persist applied_at / converge
→ old generation / null / unavailable / malformed => UNKNOWN
→ NO second put
~~~

Old/null reads are never proof of non-execution because KV may be stale.

### Later generations

A later activation cannot be admitted while an earlier activation remains unconfirmed. After generation N confirms, N+1 may be admitted. During propagation, Dispatch may serve N or N+1; both immutable candidates must remain available.

## D. Trust boundary

Trusted internal data: Project/deployment IDs, deterministic candidate script name, candidate fingerprint, activation generation/timestamps, KV binding.

Untrusted until validated: raw KV values, provider errors, User Worker responses.

Task-96 public resources remain provider-neutral. Never expose KV namespace ID, WfP script name, D1 UUID, Cloudflare account/token, or raw route values.

Dispatch derives Project from the canonical hostname and validates Project/deployment/script/fingerprint/generation before dispatch.

## E. Configuration ownership

OpenTofu owns the long-lived routing KV namespace.

Canonical output:

~~~text
production_route_kv_id
~~~

Platform and Dispatch bind the same namespace as PRODUCTION_ROUTES.

Use one code-owned policy:

~~~text
PRODUCTION_ROUTE_CACHE_TTL_SECONDS = 30
owner: packages/config/src/production-routing.ts
~~~

No environment override. Do not raise product timeouts for KV propagation.

---

# Prohibited shortcuts

Do not:

~~~text
retain R2 fallback
dual-read or dual-write R2/KV
migrate R2 route objects into KV
add R2/KV feature flag
query PostgreSQL/Hyperdrive from Dispatch
add routing service Worker or routing DO
infer latest candidate
store only unchecked scriptName
use KV list on request path
add another routing cache
blindly retry unknown KV put
treat stale/null KV read as proof no write occurred
sleep for global propagation inside activation
claim globally atomic cutover
delete previous candidate immediately
keep expected_etag / applied_etag dead columns
leave routing R2 resource/output/binding behind
weaken Task-95 unknown/race tests
mutate production environment in this task
~~~

---

## Goal

Replace the deployed R2 production-route mechanism completely with Workers KV while preserving durable desired-state, activation-generation and unknown-outcome semantics.

## Why now / dependency

Task 95's R2 design is deployed in development. The human selected Workers KV as the cleaner Cloudflare-native WfP routing primitive and accepts temporary development breakage because there are no users.

Task 96 is complete and remains PostgreSQL-only. Task 97 still assumes R2 activation semantics and must not begin until this cutover lands.

Accepted trade-off:

~~~text
R2 strong consistency + ETag CAS
→
KV read-heavy routing + eventual consistency + PostgreSQL single-writer admission
~~~

## Required context

Read before editing:

~~~text
AGENTS.md
docs/task-authoring.md
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
docs/platform-infrastructure.md
docs/resource-naming.md
docs/testing.md
docs/app-standard.md
docs/external-dependency-research.md
tasks/32-production-deployment-workflow.md
tasks/95-production-health-and-activation.md
tasks/96-production-deployment-public-surface.md
tasks/97-deployment-cancellation-semantics.md
tasks/98-production-deployment-cloud-acceptance.md
apps/platform/src/deployments/activation.ts
apps/platform/src/deployments/r2-routes.ts
apps/platform/src/deployments/health-composition.ts
apps/platform/src/deployments/service.ts
apps/platform/scripts/wrangler-config.ts
apps/dispatch/src/index.ts
apps/dispatch/scripts/wrangler-config.ts
apps/dispatch/tests/index.test.ts
packages/contracts/src/production.ts
packages/config/src/production-routing.ts
packages/db/src/schema/deployment-activations.ts
packages/db/migrations/0008_tired_marvel_boy.sql
infra/modules/cloudflare-platform/main.tf
infra/modules/cloudflare-platform/outputs.tf
infra/environments/development/outputs.tf
infra/environments/production/outputs.tf
scripts/deploy-platform.ts
apps/platform/tests/integration/deployment-activation.integration.test.ts
apps/platform/tests/runtime/production-routes.runtime.test.ts
tests/provider/production-candidate.provider.test.ts
tests/provider/support/production-routing-worker.ts
scripts/check-architecture.ts
tests/architecture.test.ts
~~~

## Current implementation / target cleanup

Delete/retire:

~~~text
apps/platform/src/deployments/r2-routes.ts
R2 production-route binding/config
cloudflare_r2_bucket.production_routes
production_route_bucket_name
productionRoutesBucketName if unused
R2-specific production-route runtime assertions
~~~

Replace with:

~~~text
explicit KVProductionRoutes adapter
cloudflare_workers_kv_namespace.production_routes
production_route_kv_id
KV bindings for Platform + Dispatch
KV runtime/provider proof
~~~

Current activation fields:

~~~text
deployment_id
project_id
previous_deployment_id
expected_etag       REMOVE
generation
applied_etag        REMOVE
applied_at
confirmed_at
created_at
~~~

Target:

~~~text
deployment_id
project_id
previous_deployment_id
generation
applied_at
confirmed_at
created_at
~~~

Generate the next migration after 0008. Do not rewrite deployed migration 0008.

Preserve one-unconfirmed activation per Project, unique Project+generation, ownership FKs, safe positive generation, and confirmed_at implies applied_at.

ProductionRoute remains:

~~~text
version
project
deployment
script
fingerprint
generation
~~~

Store canonical bounded JSON under:

~~~text
projects/<canonical Project public ID>
~~~

Dispatch reads text with cacheTtl=30 and strictly parses it.

---

# Scope

Includes:

~~~text
Platform R2→KV route adapter
activation eventual-consistency semantics
Dispatch R2→KV read path
route serialization/parser adjustment
activation ETag schema cleanup
OpenTofu routing resource replacement
Platform/Dispatch KV binding generation
canonical deployment tooling for KV ID + Dispatch deployment
deterministic and real-provider routing proof
operator-approved development routing-R2 decommission
development KV provisioning
development DB migration + Platform/Dispatch rollout
active docs and queue correction
~~~

Expected core changes:

~~~text
apps/platform/src/deployments/activation.ts
apps/platform/src/deployments/health-composition.ts
apps/platform/src/deployments/r2-routes.ts
apps/platform/src/deployments/kv-routes.ts
apps/platform/src/deployments/service.ts
apps/dispatch/src/index.ts
apps/dispatch/scripts/wrangler-config.ts
apps/dispatch/tests/index.test.ts
packages/contracts/src/production.ts
packages/contracts/tests/production.test.ts
packages/config/src/production-routing.ts
packages/db/src/schema/deployment-activations.ts
packages/db/migrations/<next generated migration>
packages/db/migrations/meta/**
infra/modules/cloudflare-platform/**
infra/environments/development/outputs.tf
infra/environments/production/outputs.tf
apps/platform/scripts/wrangler-config.ts
scripts/deploy-platform.ts
activation/routing/provider/architecture tests
~~~

May also update AGENTS.md, active docs, Tasks 32/97/98/README, and generated Worker types/config.

Do not change candidate publication, Task-89 migration policy, Task-96 public DTOs, Workflow phase order, or rollback/product semantics.

---

# Engineering proof obligations

## 1. Dispatch

~~~text
exact KV route N
→ canonical host
→ one KV get
→ strict route validation
→ exact candidate N
~~~

Dispatch has no R2/Hyperdrive/Platform/Auth binding.

A stale but valid N while PostgreSQL already confirms N+1 is legitimate; serve N until KV converges.

Missing route => 404.
Malformed/unavailable route => safe 502.
No latest fallback.

## 2. Activation

~~~text
two same-Project activation admissions
→ PostgreSQL permits one unconfirmed intent / one writer

intent
→ one KV put
→ success
→ applied_at
→ business settlement
~~~

No read-after-write on normal success.

Lost response:

~~~text
put call count = 1
→ reconcile reads only
→ exact intended generation => success
→ old/null/unavailable => unknown
→ no active pointer advance until exact observation
~~~

## 3. Successor generation

~~~text
confirmed N
→ admit/write N+1
→ business confirms N+1
→ Dispatch may serve N or N+1 during propagation
→ both candidates remain valid
~~~

No ETag/CAS remains.

## 4. Infrastructure/config

Old:

~~~text
cloudflare_r2_bucket.production_routes
production_route_bucket_name
~~~

New:

~~~text
cloudflare_workers_kv_namespace.production_routes
production_route_kv_id
~~~

Platform binds PRODUCTION_ROUTES to KV.

Dispatch binds the same PRODUCTION_ROUTES KV plus existing DISPATCHER, with no routing R2 and no Hyperdrive.

## 5. Development cutover

This task includes the operator-approved development resource cutover.

Preflight:

~~~text
explicit target = development
resolve exact dedicated production-routing R2 resource
verify it is not a snapshot resource
inspect current ownership/state
~~~

Use the current supported Cloudflare/OpenTofu process to retire the dedicated routing R2 resource and provision the KV replacement. Follow current Cloudflare R2 deletion requirements and do not touch snapshot buckets.

Verify:

~~~text
old routing R2 resource absent
routing KV namespace present
snapshot R2 resources unchanged
dispatch namespace unchanged
Hyperdrive unchanged
~~~

Apply the new PostgreSQL migration to development.

Deploy Platform and Dispatch with the same KV binding. If canonical deployment tooling does not deploy Dispatch, correct it here instead of leaving a manual dashboard step.

Temporary development routing breakage is accepted. Do not deploy production.

## 6. Provider proof

Update the existing WfP provider fixture for owned KV routing.

Prove actual:

~~~text
KV namespace/key ownership
candidate A routing
candidate B route transition
health before activation
eventual observed transition at tested location
lost-response seam causes no duplicate KV write
owned cleanup
~~~

Do not claim global convergence from one test location.

---

# Implementation playbook

## Milestone 1 — domain/schema/dispatch

Replace R2 with KV in activation and Dispatch, remove ETag semantics, generate the next schema migration, add the 30-second KV read policy, and replace focused R2 tests with KV invariants.

Gate contracts/config/PostgreSQL/workerd/Dispatch/schema/architecture tests.

## Milestone 2 — infrastructure/config/deployment ownership

Replace the dedicated routing R2 resource/output with KV, project the KV ID into Platform and Dispatch, ensure canonical deployment tooling deploys Dispatch, regenerate types/config fixtures, and update active architecture/config/infrastructure/testing docs.

Gate OpenTofu formatting/validation, config scan, generated config/type checks, docs/architecture checks and affected typechecks.

## Milestone 3 — development cutover + provider proof

Only after the full deterministic gate is green:

~~~text
record current development routing resource
perform owned R2→KV infrastructure cutover
verify routing R2 absent and KV present
apply development DB migration
deploy Platform + Dispatch
run real KV/WfP proof
verify bindings and unrelated resources
~~~

No production deployment.

---

# Failure / recovery cases

Cover:

~~~text
KV binding missing
KV put response lost after possible commit
stale old KV generation
negative cached first route
KV unavailable
malformed/wrong route
same-Project activation contention
new desired release before admission
new desired release after admission
PostgreSQL confirmation response lost
candidate missing while stale route references it
development resource ownership mismatch
KV infrastructure output missing/invalid
Platform/Dispatch binding mismatch
provider cleanup failure
~~~

Unknown external effects remain inspect-first.

---

# Verification ladder

Focused:

~~~bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/config test
corepack pnpm --filter @vibeeasy/dispatch test
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:worker
~~~

Static/schema:

~~~bash
corepack pnpm --filter @vibeeasy/db test
corepack pnpm check:architecture
corepack pnpm config:scan
corepack pnpm docs:check
corepack pnpm exec tsc -p tsconfig.cloud.json
tofu fmt -check -recursive infra
git diff --check
~~~

Full deterministic:

~~~bash
corepack pnpm check
~~~

Then provider:

~~~bash
corepack pnpm test:provider:wfp
~~~

Only then perform the development cutover.

Skipped development resource replacement or rollout is not completion.

---

# Documentation impact

Update active truth in:

~~~text
AGENTS.md
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
docs/platform-infrastructure.md
docs/resource-naming.md
docs/testing.md
docs/local-development.md
docs/app-standard.md if relevant
tasks/32-production-deployment-workflow.md
tasks/97-deployment-cancellation-semantics.md
tasks/98-production-deployment-cloud-acceptance.md
tasks/README.md
~~~

Required architecture language:

~~~text
PostgreSQL = deployment/business truth
Workers KV = eventual serving-plane route projection
Dispatch = canonical host → KV → immutable candidate
activation = route write accepted/observed + PostgreSQL settlement
global route convergence = eventual, not atomic
~~~

Do not rewrite Task 95 historical completion evidence. Task 255 supersedes only its serving-store mechanism.

---

# Acceptance criteria

- [x] Workers KV is the sole production route store; no R2 routing code/binding/resource/fallback remains.
- [x] Dispatch performs canonical host → one KV read with 30-second cache TTL → strict route validation → exact WfP candidate, with no control-plane dependency.
- [x] PostgreSQL one-unconfirmed activation is the single-writer invariant; one admitted activation issues at most one automatic KV put.
- [x] Successful KV put finalizes without read-after-write; unknown put reconciles by reads only and stale/null reads remain unknown.
- [x] R2-specific activation ETag fields/checks are removed by a new migration after 0008 while generation/lineage/applied/confirmed invariants remain.
- [x] OpenTofu owns one dedicated routing KV namespace and both Workers receive its exact ID; routing R2 infrastructure is removed.
- [x] Development routing R2 resource is retired, KV exists, snapshot R2 is untouched, migration is applied, and Platform + Dispatch are deployed with KV.
- [x] Focused/full deterministic and real KV/WfP proof pass without claiming simultaneous global convergence.

# Stop condition

Stop when KV is the sole route store, the development R2 routing resource is gone, both deployed Workers use KV, and all required proof passes.

Do not continue into Task 97 or Task 98.

# Non-goals

~~~text
no zero-downtime migration
no R2/KV compatibility
no route-data import
no routing DO/service
no rollback engine
no immediate old-candidate deletion
no global propagation SLA
no production environment apply/deploy
no Task-96 public DTO change
~~~

# Completion report

Append:

~~~text
Implemented:
- KV adapter / activation / Dispatch
- schema cleanup
- infrastructure + deployment tooling
- R2 removal

Research:
- official sources checked
- implementation consequences

Engineering evidence:
- one writer
- lost response
- stale reads
- successor generation
- trust/config ownership

Tests:
- focused
- full deterministic
- provider

Development cutover:
- old routing R2 ownership verified
- old routing R2 resource retired
- KV namespace created
- migration applied
- Platform/Dispatch deployed
- final routing smoke
- unrelated resources verified intact

Failure/recovery evidence:
Docs impact:
Deviations:
Follow-ups intentionally not done:
- Task 97
- Task 98
- production rollout
~~~


## Implementation preflight — 2026-10-05

The operator explicitly confirmed that this task supersedes AGENTS.md's R2-only routing invariant. HEAD matched refreshed origin/main. Existing unrelated deletions under discussions/ and tasks/_notes.md edits are preserved.

Live development inspection found the dedicated `production-routes-dev` bucket already absent, no dispatch namespace, no Dispatch Worker, and no Platform production routing binding. The snapshot bucket and Hyperdrive exist. The reviewed initial OpenTofu plan adds only the routing KV namespace; no R2 resource is present in development state to destroy. This contradicts the task's "deployed R2" premise; no data migration or bucket deletion is necessary. Completing rollout requires resolution of the missing development dispatch prerequisite.

Research: pinned Wrangler 4.147.0, Miniflare 5.20261001.0-alpha, Cloudflare provider 5.23.0, generated KV types/config and current official KV/WfP docs checked. KV minimum cache TTL is 30 seconds, same-key write limit 1/second, cached misses and stale reads are expected, and no CAS/transaction exists. Platform emits one admitted write and never repeats it after uncertainty. Provider fixtures use the supported `/storage/kv/namespaces` API; legacy routes retire October 15. Current official sources: [consistency](https://developers.cloudflare.com/kv/concepts/how-kv-works/), [read API](https://developers.cloudflare.com/kv/api/read-key-value-pairs/), [write API](https://developers.cloudflare.com/kv/api/write-key-value-pairs/), [limits](https://developers.cloudflare.com/kv/platform/limits/), [hostname routing](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/hostname-routing/), [dynamic dispatch](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/dynamic-dispatch/), [OpenTofu provider resource](https://developers.cloudflare.com/api/terraform/resources/kv/subresources/namespaces/), [KV changelog](https://developers.cloudflare.com/changelog/product/kv/), [R2 deletion](https://developers.cloudflare.com/r2/buckets/delete-buckets/).

Provider proof policy: the migrated KV/WfP case alone uses a 180-second outer test deadline (previous R2 case: 60 seconds). Task 95 measured the base provider path at 45.36 seconds; KV adds documented cached old/missing values that may last 60 seconds or more for each route transition. Polls observe conditions with 90-second local bounds, and the existing 10-second HTTP/product health/activation bounds remain unchanged. This is a new consistency mechanism budget, not remediation for an unexplained timeout, and not a propagation SLA.


## Execution report — 2026-10-05

Implemented KVProductionRoutes, one-write accepted/observed activation, strict bounded canonical route JSON, 30-second Dispatch reads, ETag schema removal in generated migration `0009`, OpenTofu resource/output replacement, matching validated binding generation, and canonical Platform → Dispatch deployment. AGENTS.md now reflects the explicitly approved KV design. No routing R2 fallback, CAS, data import or compatibility flag remains. Candidate publication and public DTOs are unchanged.

Passed: full `corepack pnpm check`, 26/26 tasks and 1,484 tests; Contracts 51, Config 30, Dispatch 8; 16 focused real-PostgreSQL activation cases; actual workerd KV binding proof; Cloudflare/tooling and Platform typechecks; architecture/config/docs checks; development OpenTofu validation and recursive format check; diff whitespace check. The additional architecture cases prove Dispatch cannot use the cache-policy import to acquire broader configuration. Focused tests proved both independent PostgreSQL admissions share one intent/writer, accepted puts do not read back, and stale/null/unavailable/malformed observations never advance business truth or authorize another put.

Real `test:provider:wfp`: 1/1 passed, 41.88 seconds test execution (44.82 seconds total). Receipt-owned KV namespace/key, immutable A/B candidates, D1 and fixture bridge proved cached missing first route, direct B health while A serves, observed A → B transition at one location, lost accepted B response, one put per activation (two total), exact read-only reconciliation and owned cleanup. No global convergence claim. The fixture uses actual KV/health/Dispatch code, without a control-plane request dependency.

Development cutover completed so far: reviewed OpenTofu plan added only `production-routes-dev` KV; apply added one resource, changed/destroyed none. The dedicated routing R2 bucket was independently already absent, so there was nothing to retire. Snapshot creation identity, Hyperdrive identity and dispatch inventory were compared before/after and remained unchanged. The live database was still at baseline `0000`; committed `0001`–`0009` were applied unchanged through Drizzle, one migration per commit, without reset or deleting retained data. Journal now contains ten entries and activation fields are exactly deployment/project/previous/generation/applied/confirmed/created. Committing each prefix avoids using a newly added existing enum value before its transaction commits ([PostgreSQL guarantee](https://www.postgresql.org/docs/current/sql-altertype.html)); pinned Drizzle's ordinary migrator wraps pending migrations in one transaction. This was an operator execution detail, not a new runtime migration framework or historical migration rewrite.

Remaining: the live development account has no dispatch namespace or Dispatch Worker, and Platform previously had no production route binding. The task's "deployed R2" premise was false. A user decision is pending on provisioning the missing OpenTofu-owned development namespace so Platform + Dispatch can be published. Current dev_ops also lacks dedicated PRODUCTION_WFP_API_TOKEN/PRODUCTION_D1_API_TOKEN; no operator/test token was copied into Worker secrets. Full hosted release provisioning remains Task 98. No Platform/Dispatch publication or final hosted routing smoke is claimed.

Failure evidence: initial local runtime/DB attempts were blocked by sandbox socket/Docker restrictions; authorized unsandboxed focused runs passed. New concurrent test initially reused one request-scoped PostgreSQL client; independent sessions corrected transaction interleaving. Existing generator fixtures initially lacked the newly required KV coordinate; they were corrected. Earlier red gate logs remain under private temporary task paths; no timeout increase hid those errors. The provider-only propagation budget change is documented above; product clocks remain unchanged.

Docs impact: updated AGENTS.md, architecture, code architecture, configuration, infrastructure, resource naming, testing, local development, agent-interface serving-state wording, infra README and production task queue/parent/successor context. Application starter conventions are unchanged; app-standard reviewed and needs no edit.

Task 255 remains unfinished until the matching development Worker rollout and final verification complete. Task 97, Task 98 and production rollout have not begun.

## Rollout preparation — 2026-10-05

Resumed as the next unfinished task. A refreshed development plan first showed
no infrastructure drift; read-only provider inventory confirmed that no dispatch
namespace exists. Prepared the development root to enable the existing shared
module's `vibeeasy-development` namespace, matching the production root's pattern.
The saved plan adds exactly that namespace: one add, zero changes and zero
deletions. It is private temporary output, not committed state or a plan artifact
in the repository. No apply or publication has occurred in this preparation.

Passed: OpenTofu development validation, recursive infrastructure formatting,
Platform and Dispatch Wrangler deployment dry runs with the same existing
OpenTofu routing KV and planned namespace. Dry runs built the three pinned
container images and Wrangler removed its temporary image tags afterward.
Presence-only credential checks confirmed `SANDBOX_ACCESS_SECRET` is configured,
while dedicated `PRODUCTION_WFP_API_TOKEN` and `PRODUCTION_D1_API_TOKEN` remain
absent. No operator token was projected into runtime secrets. Corrected remaining
active architecture prose that still described R2 activation.

Requested the explicit namespace/rollout decision recorded above, with the exact
reviewed plan available. Task 255 remains in progress; Tasks 97 and 98 remain
unstarted. Docs impact: architecture and infrastructure ownership clarification,
plus this preparation evidence. Current official dynamic-dispatch and Wrangler
deployment documentation was rechecked against pinned Wrangler 4.147.0.


## Development rollout completion — 2026-10-05

The operator approved the reviewed namespace plan and matching development rollout.
OpenTofu created only `vibeeasy-development` (one add, zero changes/deletions).
The post-apply refreshed plan reports no drift. The routing KV, snapshot bucket,
Hyperdrive and OAuth KV identities are unchanged; the dedicated routing R2 bucket
remains absent. Previously applied migrations 0001–0009 were not reapplied.

Canonical `deploy:development --platform-only` published Platform version
`138dbb35-c5d2-4527-bde1-92ed4fb5641c` and Dispatch version
`8e19a448-36d5-43b7-b9f7-d7079b293665`. Both deployed settings bind the exact
OpenTofu routing KV and dispatch namespace. Dispatch has only APPS_DOMAIN,
PRODUCTION_ROUTES and DISPATCHER. Existing Project Sandbox image identity was
preserved; deployment published the pinned migration/build images and Workflow
composition required by the checked-in Platform implementation.

A private temporary authenticated service-binding bridge invoked the deployed
Workers, rather than bundling another dispatcher implementation. Its receipt-owned
canonical Project key and immutable candidate proved Platform `/ready`, denied
fixture authorization, invalid and missing Project route 404s, and the exact
KV → deployed Dispatch → WfP candidate marker with the original application path.
The bridge, exact KV key and candidate were deleted only after ownership inspection,
and absence was verified. Shared namespace/KV and unrelated durability resources
were retained. No customer Project or durable deployment row was changed. Receipt:
`/private/tmp/vibeeasy-task255-smoke-FAaY0W/ownership.json` (private local evidence).
This is a deployed service-binding routing smoke, not public application-domain
DNS/TLS or full checkpoint-to-release acceptance; those remain Task 98.

Failure evidence: the initial temporary bridge readiness error page exceeded the
bounded reader. Owned cleanup passed. The corrected fixture classifies non-200
readiness responses before reading their bodies; the unchanged 10-second request,
30-second readiness, 90-second route-observation and response byte bounds remain.
The second fresh owned smoke passed. Container image publication completed without
a second deploy attempt or a timeout change (Platform upload took 529.55 seconds).

Current validation: development infrastructure validation/recursive format,
matching Worker dry runs, eight Dispatch tests, architecture/docs checks and diff
whitespace passed. The earlier 26-task/1,484-test deterministic and real KV/WfP
gates remain the implementation proof; this continuation changed infrastructure
admission and documentation only. Dedicated production WfP/D1 runtime secrets are
still absent; no operator token was copied into Worker secrets. Hosted full release
provisioning and public-domain acceptance remain Task 98.

Docs impact: corrected remaining R2 activation prose and documented explicit
namespace ownership; queue, parent and successor prerequisites now record this
cutover as complete. Task 97 is now executable. Production rollout remains excluded.
