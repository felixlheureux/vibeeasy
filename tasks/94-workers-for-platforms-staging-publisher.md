# Task 94 — Workers for Platforms Immutable Candidate Publisher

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

## Current implementation / starting map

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

## Implementation decisions still open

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

- [ ] deterministic immutable candidate per deployment;
- [ ] exact artifact + DB binding uploaded;
- [ ] ambiguous upload reconciles exact candidate;
- [ ] publish never activates;
- [ ] superseded pre-publish can skip work;
- [ ] provider identity remains internal;
- [ ] real fixture/full gates pass.

# Stop condition

Stop when exact inactive candidate can be published/reconciled. Do not health/cut over.

# Non-goals

~~~text
- No production routing
- No public deployment surface
- No rollback
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- candidate identity:
- upload/reconciliation:
- DB binding/provenance:
Research:
Provider fixture:
Tests:
Failure/recovery evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
