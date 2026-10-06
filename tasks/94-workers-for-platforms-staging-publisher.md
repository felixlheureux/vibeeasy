# Task 94 — Workers for Platforms Immutable Candidate Publisher

**Status:** Complete — 2026-10-05
**Priority:** P0
**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)
**Depends on:** [90 — Production D1 Binding Integration](90-production-d1-binding-integration.md), [93 — Clean Exact-Checkpoint Deployment Builder](93-clean-exact-sha-deployment-builder.md), [254 — Production D1 Workflow Phase Composition](254-production-d1-workflow-phase-composition.md)
**Successor:** [95 — Production Candidate Health and Desired-Gated Activation](95-production-health-and-activation.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: publish/reconcile one immutable deployment-specific WfP candidate
[x] one upload/unknown-outcome model
[x] no activation/public routing
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
Task-93 artifact
+ Task-90 DB capability
→ deterministic candidate script identity from Project+deployment
→ WfP asset upload/session if required
→ user Worker upload with exact modules/assets/bindings/tags
→ exact candidate inspection/reconciliation
~~~

## B. Known-good repository pattern

Reuse narrow provider adapter, typed Cloudflare config, deterministic internal identity, provider calls outside DB transactions, inspect-before-retry and Task-104-compatible ownership metadata.

## C. State, race, and retry model

One deployment always targets the same candidate script name. Upload response loss is reconciled by exact script inspection and artifact/binding ownership evidence; never allocate a new candidate identity on retry.

## D. Trust and data-boundary model

WfP account/namespace/script names, upload payloads and DB provider UUID are internal. Customer source cannot choose bindings/tags/script identity.

## E. External guarantees vs observations

Current WfP dispatch namespace user Workers are addressed by script name; publishing/updating a script is separate from VibeEasy activation. Re-check current asset-session/upload/details/settings/binding APIs.

## F. Configuration and constant ownership

Dispatch namespace/account/token belong to existing Cloudflare config. Candidate naming/tag format is code-owned correctness/ownership convention.

## G. Applicable contract/developer rules

~~~text
artifact → Task-93 provider-neutral manifest
DB binding → Task-90 exact capability
provider upload → WfP adapter only
activation → Task 95 only
~~~

## Goal

Publish one exact immutable candidate for a deployment without affecting currently active production.

## Why now / dependency

Build, production D1, and the canonical Workflow database/migrate phase composition are ready. This step materializes the candidate that Task 95 can health and activate.

## Required context

~~~text
AGENTS.md
docs/architecture.md
docs/testing.md
tasks/90-production-d1-binding-integration.md
tasks/93-clean-exact-sha-deployment-builder.md
tasks/104-maintenance-resource-ownership-foundation.md
current WfP API/types/config
~~~

## Pre-implementation starting map

No concrete product WfP publisher exists. Task 90 now provides `ProductionDatabaseBindingResolver`, `cloudflareProductionUploadMetadata` and `verifyCloudflareProductionDatabaseBinding`; resolve fresh exact readiness for each publication attempt and reuse the strict binding metadata/settings path. DeploymentService already separates publish, health and activate phases. Task 254 composes build/database/migrate; the publish slot remains unimplemented and must retain separate ownership from Task-95 health/activation.

## Locked decisions / invariants

~~~text
- deterministic candidate script per deployment
- different deployments never overwrite each other's candidate
- same deployment retry uses same candidate
- artifact/source checkpoint/fingerprint and Project/deployment ownership are internally inspectable
- attach exact DB binding from Task 90 every upload
- publishing never changes projects.active_deployment_id
- publishing superseded deployment may be skipped before side effect; if upload already happened, candidate remains owned inactive resource
- unknown upload is inspect-first
- no provider IDs in public resource
~~~

## Implementation decisions resolved below

~~~text
- exact script-name encoding
- exact supported tags/metadata to prove expected candidate
- exact asset-session replay/reconciliation evidence
- Cloudflare SDK versus narrow fetch adapter
~~~

## Scope

### Expected to change

~~~text
ProductionPublisher publish/inspect adapter
candidate ownership/provenance persistence
WfP asset/module/binding upload
failure-injection/provider fixture tests
~~~

### May change if required

~~~text
deployment step persistence for publish descriptor
Task-104 resource ownership types
~~~

### Do not change in this task

~~~text
health
active routing
public status
cancellation logic
~~~

## External research questions

1. Current exact WfP script upload + asset session semantics.
2. Which details/settings/tags/content are available for exact post-upload reconciliation.
3. Current D1 binding replacement behavior.
4. Provider size/rate limits relevant to bounded artifact upload.

# Engineering proof obligations

~~~text
same deployment → same candidate identity
second deployment → different candidate
upload receives exact artifact + DB binding
lost response → inspect same candidate
inspection mismatch/insufficient evidence → reconciling
superseded before upload → no provider call
candidate upload → active pointer unchanged
provider credentials/IDs → not public/logged unsafely
~~~

# Implementation playbook

## Milestone 1 — deterministic candidate identity + metadata mapping

Define provider identity/ownership/provenance mapping and ensure exact Task-90 DB binding.

## Milestone 2 — upload + unknown-outcome reconciliation

Implement modules/assets/bindings upload and exact candidate inspection after ambiguous responses.

## Milestone 3 — real provider fixture

Publish/inspect a disposable candidate, prove binding/artifact identity and cleanup only fixture-owned candidate.

# Cross-cutting implementation rules

~~~text
- no mutable one-script-per-Project publishing
- no activation on upload
- no new candidate on retry
- no provider payload leakage
- no blind PUT replay after unknown
~~~

# Failure / recovery cases to implement

~~~text
asset session partial/lost response
script upload timeout
provider success/local persistence failure
existing candidate mismatch
superseded before publish
~~~

# Tests

Focused adapter/integration tests plus configured real WfP candidate publish/inspect/cleanup fixture.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm config:scan
corepack pnpm check
git diff --check
~~~

# Documentation impact

Document immutable deployment-specific candidates and publication-versus-activation separation.

# Acceptance criteria

- [x] deterministic immutable candidate per deployment;
- [x] exact artifact + DB binding uploaded;
- [x] ambiguous upload reconciles exact candidate;
- [x] publish never activates;
- [x] superseded pre-publish can skip work;
- [x] provider identity remains internal;
- [x] real fixture/full gates pass.

# Stop condition

Stop when exact inactive candidate can be published/reconciled. Do not health/cut over.

# Non-goals

~~~text
- No production routing
- No public deployment surface
- No rollback
~~~

# Completion report

Implemented on 2026-10-05:

- The canonical DeploymentWorkflow now composes the concrete publish phase after build/database/migrate. Health and activation remain unimplemented and fail closed; publication never updates `projects.active_deployment_id`.
- DeploymentPublisher consumes the exact immutable R2 build payload and verified checkpoint/source descriptor, resolves fresh Task-90 database readiness, and persists a restrictive PostgreSQL candidate ownership record before provider effects.
- Candidate names encode the full canonical Project and deployment UUIDv7 payloads (`p-<project>-d-<deployment>`, 57 characters). Seven provider tags identify ownership, checkpoint, artifact fingerprint and the salted asset-manifest digest. Different deployments cannot share a script identity.
- A narrow no-retry Cloudflare REST adapter uploads supported modules, salted path/content asset manifests, session buckets and the exact D1/ASSETS bindings. Account credentials and short-lived asset JWTs stay within the adapter. Dedicated Platform-only WFP credentials and the existing OpenTofu namespace are projected through canonical configuration; no namespace is provisioned during deployment.

Engineering evidence:

- PostgreSQL is the candidate business/ownership authority. Project/deployment row locks recheck desired state, cancellation and archival at the one-way upload admission fence. Provider calls run outside transactions; concurrent execution admits only one script PUT.
- An admitted upload is never replayed, including after response loss or local receipt persistence failure. Inspection validates exact namespace/name, immutable provider tag/etag, ownership/provenance tags, compatibility settings, strict D1/ASSETS bindings, entrypoint and every downloaded module byte. Incomplete/conflicting evidence remains unknown.
- Source acquisition and provider responses are bounded before parsing, abortable, and cleaned up on late R2 acquisition. Restrictive foreign keys retain inactive candidate ownership after failure/archive. Compare-and-set receipt persistence rejects later provider identity drift.
- Assets are proved through the controlled salted manifest/session upload and the manifest digest injected atomically with module publication. No provider guarantee of a downloadable asset-manifest integrity endpoint is assumed. Exact-candidate application health remains Task 95.

Research:

- Checked pinned Wrangler 4.147.0, its Cloudflare SDK 5.2.0 types/source, Miniflare 5.20261001.0-alpha and existing strict Task-90 binding contracts.
- Reviewed current official [WfP static asset uploads](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/static-assets/), [script content inspection](https://developers.cloudflare.com/api/resources/workers_for_platforms/subresources/dispatch/subresources/namespaces/subresources/scripts/subresources/content/methods/get/), [WfP limits](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/reference/limits/), Workers upload/session/settings APIs, static asset limits, Workers best practices and relevant changelogs. The implementation respects the eight-tag bound with seven tags.
- Observed actual provider behavior: missing exact scripts can return HTTP 200 with an explicitly scoped `script:null`; downloaded multipart module fields can be strings and identify the entrypoint through `cf-entrypoint`. Both shapes are validated rather than treated as undocumented general guarantees.

Provider fixture:

- `corepack pnpm test:provider:wfp` provisions a disposable dispatch namespace and D1 database, applies/inspects the real migration ledger, and publishes two modules plus two assets through DeploymentPublisher.
- A deliberately lost successful PUT response reconciles twice through the same candidate without another PUT. Exact D1 ownership and provider receipts are persisted; the active pointer remains unchanged.
- Final fixture passed in 14.99s (20.55s total). Cleanup checks receipt-owned script tag/etag, namespace UUID and D1 UUID/name before deletion, then verifies absence. No production/development namespace or customer resources are used.

Tests:

- Final focused PostgreSQL/HTTP/actual-workerd Workflow suites: 26/26 passed, including 14 publisher cases, one payload adapter case and 11 actual Workflow cases.
- Publication identity/bounded-stream and R2 artifact unit cases: 7/7 passed. Dedicated credential projection, generated types and cloud fixture TypeScript checks passed.
- Full deterministic `corepack pnpm check`: 26/26 tasks, 1,430 tests passed. Architecture, configuration, docs, lint and migration checks passed. The explicit provider suite is separate from this deterministic gate.
- Evidence: `/private/tmp/task94-focused-final.log`, `/private/tmp/task94-provider-final2.log`, `/private/tmp/task94-check-final.log`; earlier first-failure/provider logs and private ownership receipts are retained locally.
- No control-plane deployment, live PostgreSQL migration, health/cutover or unrelated native aggregate was run. Task 93's historical aggregate uncertainty is unchanged.

Failure/recovery evidence:

- Real PostgreSQL proves upload success/local persistence failure through a temporary database constraint, duplicate execution, permanent admission fencing, absent/mismatched inspection, fresh D1 rejection, provider identity drift, restrictive ownership retention and supersession before/during provider work.
- Real Workflow restart proves the concrete R2/artifact/database publisher path and lost-response recovery while health remains unconfigured. HTTP tests prove partial/lost asset responses, cached assets, malformed/mismatched details and forged binding rejection before provider calls.
- Initial provider failures exposed the two wire shapes above and a cleanup assertion that incorrectly required 404 for missing scripts. The adapter and fixture now recognize explicit scoped absence. All seven receipt-owned failed fixtures were subsequently inspected and verified cleaned; first-failure receipts remain retained. No timeout increase, blanket retry, sleeps, concurrency caps or weaker production-path substitution was introduced.

Docs impact: architecture, domain boundaries, configuration/Doppler, resource naming, testing and local development now describe immutable publication, inspection-only recovery, credential/namespace ownership and the explicit provider fixture. The queue and parent Task 32 advance to Task 95.

Deviations: added the necessary candidate ownership migration and dedicated Platform secret projection. Used a narrow fetch adapter rather than a new SDK dependency. Provider wire corrections follow observed supported behavior; no public contracts or cancellation semantics changed.

Follow-ups intentionally not done: Task 95 exact-candidate health/desired-gated activation, Tasks 96–97 public/operator surfaces and Task 98 hosted end-to-end release acceptance.
