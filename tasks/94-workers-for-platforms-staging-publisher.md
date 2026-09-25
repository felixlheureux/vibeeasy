# Task 94 — Workers for Platforms Candidate Publisher

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: publish one immutable deployment-specific Task-93 artifact into Workers for Platforms without changing which deployment receives normal production traffic.

```text
- concrete ProductionPublisher/WfP adapter only
- <=3 milestones
- one upload/unknown-outcome reconciliation model
- no health/routing activation/public API work
```

## Goal

Upload one exact build artifact as a uniquely named WfP user-Worker candidate for one Project deployment, attach canonical assets/bindings/release identity, and make retries/lost responses converge to that same candidate without overwriting the currently active production application script.

## Why now / dependency

Depends on Tasks 90 and 93. Task 95 health-checks and activates the published candidate through VibeEasy routing.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/32-production-deployment-workflow.md
tasks/90-production-d1-binding-integration.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/93-clean-exact-sha-deployment-builder.md
docs/external-dependency-research.md
docs/platform-infrastructure.md
apps/platform/src/deployments/service.ts
current dispatch namespace config/generated Env types
```

## Current implementation / starting map

Current `ProductionPublisher` is only an internal port. There is no production WfP adapter yet.

Preserve the port boundary and change its shape if needed so it expresses product concepts such as:

```text
publishCandidate(Project/deployment identity, artifact, bindings)
inspectCandidate(candidate identity)
```

rather than Cloudflare request objects.

## Current upstream research — revalidate before implementation

Current Workers for Platforms provider model:

```text
- user Workers live in a dispatch namespace;
- a user Worker is identified by `script_name`;
- upload/update is `PUT /accounts/{account_id}/workers/dispatch/namespaces/{namespace}/scripts/{script_name}`;
- static assets use an asset upload session and are attached on the final script upload;
- bindings are supplied through upload metadata; Wrangler config is not uploaded as the binding contract;
- WfP API exposes get script/details/content/settings/bindings/tags for reconciliation/inspection;
- dynamic dispatch invokes a selected user Worker with `env.DISPATCHER.get(scriptName)`;
- current WfP docs do NOT provide the ordinary Workers version/deployment activation model for one dispatch script name.
```

Authoritative sources to re-check:

```text
https://developers.cloudflare.com/api/resources/workers_for_platforms/subresources/dispatch/
https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/static-assets/
https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/bindings/
https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/tags/
https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/dynamic-dispatch/
current Cloudflare API client types, if used
```

## Locked decisions / invariants

```text
- every deployment candidate gets a deterministic deployment-specific script name; publishing a new deployment never overwrites the currently active candidate;
- candidate script identity is derived from internal Project/deployment identity, not caller input/display name;
- retries for one deployment target the same script name;
- Task-93 artifact exact SHA/checksum identity is attached internally through tags/metadata/bindings only where provider supports it safely;
- canonical Task-90 Project production D1 is bound as `DB`;
- static assets use the provider-supported asset upload session/final attachment flow;
- account ID/API token/namespace/provider request payloads stay inside adapter/config;
- no provider ID/script name appears in ordinary public deployment results;
- candidate publication does not update `projects.active_deployment_id` and does not route normal production requests to the candidate;
- uncertain upload outcomes are inspected/reconciled; never blindly upload under a new script name;
- provider tags/metadata are ownership/reconciliation evidence, not authorization input from callers.
```

## Implementation decisions still open

```text
- exact deterministic candidate script-name encoding within provider length/character constraints;
- exact ownership/release tags supported by current API;
- exact artifact fingerprint metadata representation;
- exact Cloudflare API client vs narrow fetch adapter, following current repository dependency/config style;
- how to prove an existing candidate matches the intended artifact when reconciling an ambiguous PUT.
```

## Scope

### Expected to change

```text
ProductionPublisher internal port if required
Cloudflare WfP publisher adapter
provider config/types/helpers
focused upload/asset/binding/reconciliation tests
```

### May change if required

```text
small deployment DB/internal candidate fields needed by Tasks 95/maintenance
small typed telemetry events for provider request/result identity
```

### Do not change in this task

```text
production dispatcher routing
projects.active_deployment_id activation
health verification
public deployment API
cancellation semantics
```

## External research questions

Before coding verify:

```text
1. Exact WfP user-Worker upload metadata shape for module Worker + assets + D1 binding in the current API.
2. Asset upload session completion-token flow and retry/expiry behavior.
3. Script-name limits and GET/details/settings/bindings/content endpoints useful for reconciliation.
4. Tag semantics/limits and whether tags can provide stable Project/deployment/source ownership evidence.
5. Provider behavior when PUT response is lost or repeated for the same script name.
```

Do not import ordinary Workers Versions/Deployments assumptions into the dispatch-namespace API without explicit current documentation.

# Engineering proof obligations

Prove:

```text
- one deployment ID deterministically maps to one candidate script name;
- a second deployment for the same Project uses a different candidate script and leaves prior script untouched;
- exact artifact source SHA/checksum and expected D1 binding are known before upload;
- assets are content-identified/bounded and attached through supported WfP flow;
- a lost/ambiguous upload response triggers inspection of the same candidate identity;
- if inspection cannot prove intended candidate state, deployment stays reconciling/unknown rather than reporting staged;
- retries do not allocate new script identities;
- API token/account/namespace/provider payloads never enter generated application code, public results, or generic logs;
- candidate publication alone never changes production routing.
```

## Prohibited shortcuts for this task

```text
- using one mutable `project-<id>` script name and overwriting active production on every deploy;
- treating WfP upload success as production activation;
- generating a random candidate name per retry;
- passing Cloudflare multipart/binding types through DeploymentService;
- logging multipart metadata containing secrets/bindings indiscriminately;
- assuming PUT retry is harmless without proving same identity/artifact semantics;
- using provider dashboard/list telemetry instead of direct GET/known candidate identity for reconciliation;
- re-uploading static assets through an unbounded in-memory base64 envelope.
```

# Implementation playbook

## Milestone 1 — deterministic candidate identity + provider mapping

### Deliverable

The adapter maps one Task-93 artifact and Task-90 `DB` descriptor to one deterministic deployment-specific WfP script candidate.

### Implementation direction

Define one canonical internal helper for candidate script names and provider tags. Map artifact/bindings/assets inside the adapter only.

For static assets:

```text
artifact asset manifest
→ create WfP asset upload session
→ upload only requested asset buckets/files using bounded streaming
→ receive completion token
→ final candidate script PUT with asset token + module + bindings
```

### Validate before continuing

Architecture tests prove provider request/binding types stay adapter-local. Unit tests prove candidate names are deterministic and distinct across deployment IDs.

## Milestone 2 — upload + ambiguous-outcome reconciliation

### Deliverable

`publishCandidate` either proves the intended candidate exists or returns a typed retry/reconcile outcome.

### Implementation direction

After successful PUT, inspect provider state sufficiently to record a narrow internal candidate descriptor.

On timeout/lost response:

```text
GET deterministic candidate script/details/settings/bindings/tags
→ prove Project/deployment ownership + expected source/artifact/binding identity when possible
→ success if intended state is proven
→ otherwise remain outcome-unknown/reconciling
```

Do not create a second script to escape ambiguity.

### Validate before continuing

Failure injection must cover provider committed + response lost, asset session interruption, and final PUT rejection.

## Milestone 3 — real provider candidate fixture

### Deliverable

A disposable exact starter artifact is uploaded to the development dispatch namespace under a fixture-owned candidate script name, inspected directly, and cleaned safely.

### Implementation direction

Capture diagnostics before cleanup. Delete only script names/tags owned by the fixture. Do not route ordinary production traffic to the fixture.

# Failure / recovery cases to implement

```text
asset upload-session failure/expiry
asset upload partial failure
final script PUT rejection
PUT commits but response lost
direct GET returns candidate with mismatched ownership/artifact metadata
binding mismatch
wrong namespace/config
cleanup/delete failure
```

# Tests

Required coverage:

```text
deterministic candidate naming
second Project deployment does not overwrite prior candidate
assets + DB binding included
provider types/credentials remain internal
ambiguous PUT reconciles by same identity
mismatched existing candidate fails closed
bounded asset transfer
real disposable WfP fixture
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check:architecture
corepack pnpm check
# configured real WfP candidate publish/inspect/cleanup fixture
```

# Documentation impact

Update deployment/platform-infrastructure docs to state the actual candidate model:

```text
one immutable deployment-specific WfP user Worker
activation occurs later through VibeEasy Project dispatch routing
```

Do not document a nonexistent WfP version activation primitive.

# Acceptance criteria

- [ ] each Project deployment publishes to one deterministic deployment-specific WfP candidate script;
- [ ] new candidate publication cannot overwrite current production candidate;
- [ ] exact artifact/assets/DB binding are attached through supported WfP APIs;
- [ ] lost-response/retry converges on the same candidate identity;
- [ ] ambiguous/mismatched provider state remains reconciling/fails closed;
- [ ] provider credentials/types/IDs remain internal;
- [ ] real candidate fixture passes or is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when a deployment-specific candidate can be published and reconciled safely. Do not change active routing or public deployment state to succeeded.

# Non-goals

```text
- No production cutover.
- No health activation.
- No public deployment history.
- No ordinary Workers Versions/Deployments abstraction unless WfP provider docs explicitly support it.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- candidate identity/ownership:
- provider upload/reconciliation:
- active-production preservation:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
