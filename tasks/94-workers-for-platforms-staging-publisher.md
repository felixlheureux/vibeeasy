# Task 94 — Workers for Platforms Staging Publisher

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: implement the concrete `ProductionPublisher` that stages the Task-93 artifact into Workers for Platforms with canonical assets/bindings/release metadata, without activating production.

```text
- publisher/provider adapter only
- <=3 milestones
- one upload/stage failure model
- no health/activation/public API work
```

## Goal

Stage one exact build artifact in the configured Workers for Platforms namespace using current supported upload/version semantics while keeping provider payload types and IDs internal.

## Why now / dependency

Depends on Tasks 90 and 93. Task 95 verifies/activates the staged candidate.

## Required context

Read:

```text
tasks/32-production-deployment-workflow.md
tasks/90-production-d1-binding-integration.md
tasks/93-clean-exact-sha-deployment-builder.md
docs/external-dependency-research.md
current ProductionPublisher port
Task 45 Workers-for-Platforms activation research/implementation if applicable
```

## Current implementation / starting map

Inspect current WfP dispatch namespace/script naming helpers and any existing Task-45 provider adapter. Reuse supported patterns instead of rebuilding upload logic.

## Locked decisions / invariants

```text
- use canonical production script naming from protocol/internal helper;
- target configured shared dispatch namespace;
- upload exact Task-93 Worker/assets artifact;
- attach canonical Task-90 `DB` binding;
- stamp immutable source/release metadata where supported;
- stage provider candidate without changing active DB pointer/public deployment success state;
- account IDs/tokens/provider payloads never enter customer code/public results;
- Cloudflare API types remain inside adapter.
```

## Implementation decisions still open

```text
- exact current WfP upload/version/stage API in pinned Cloudflare surface;
- exact provider candidate identity stored internally for Task 95;
- exact static-assets upload format.
```

## Scope

### Expected to change

```text
ProductionPublisher concrete Cloudflare adapter
provider upload/stage types/helpers
focused publisher contract tests
config/generated types only if binding requirements change
```

### Do not change in this task

```text
health verification
production activation/app pointer
public deployment API
cancellation semantics
```

## External research questions

Verify current Workers for Platforms API for script/version upload, assets, bindings, staged candidate addressing, release metadata, and failure/unknown-outcome semantics.

# Implementation playbook

## Milestone 1 — provider upload mapping

Map Task-93 artifact + Task-90 DB binding to current WfP provider request inside adapter only.

**Gate:** architecture/type tests prove provider payload types do not leak to services.

## Milestone 2 — stage exact candidate

Upload/stage one candidate and return a narrow internal candidate descriptor suitable for Task 95 verification, with bounded/redacted failure mapping.

**Gate:** retries do not accidentally create semantically competing candidates for one deployment intent.

## Milestone 3 — real provider staging fixture

Stage a disposable canonical starter artifact in the development namespace and inspect expected provider state without activating customer production.

# Failure / recovery cases to implement

```text
upload rejection
asset/binding mismatch
provider timeout after possible stage
retry after response loss
wrong namespace/script identity
```

# Tests

```text
canonical script name
assets + DB binding included
provider types/IDs remain internal
bounded error mapping
stage retry/unknown outcome safe
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
# configured real WfP staging fixture
```

# Documentation impact

Update architecture/platform-infrastructure docs for concrete production publisher only if current provider mechanism changes durable design.

# Acceptance criteria

- [ ] exact build artifact stages through current WfP API;
- [ ] DB binding/assets/release metadata are attached correctly;
- [ ] staging does not mark production active;
- [ ] provider IDs/payloads remain internal;
- [ ] unknown/retry behavior is safe;
- [ ] real staging fixture passes or is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when exact candidate can be staged safely; do not health-check or activate it.

# Non-goals

```text
- No activation.
- No public deployment history.
- No custom domains.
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
