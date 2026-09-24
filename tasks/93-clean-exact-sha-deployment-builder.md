# Task 93 — Clean Exact-SHA Deployment Builder

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: implement the concrete deployment-scoped clean builder for one exact Task-91 source SHA and produce a narrow internal build artifact.

```text
- DeploymentBuilder + clean build Sandbox/runtime + artifact type
- <=3 milestones
- one build/source-integrity failure model
- no publisher/activation work
```

## Goal

Build production artifacts from a clean deployment-scoped checkout of the exact persisted source SHA, never from the dirty interactive workspace or mutable branch state.

## Why now / dependency

Depends on Tasks 91–92. Task 94 consumes the resulting artifact for Workers for Platforms publishing.

## Required context

Read:

```text
tasks/32-production-deployment-workflow.md
tasks/91-production-source-transition-and-deployment-intent.md
tasks/92-durable-deployment-workflow-orchestration.md
docs/app-standard.md
docs/code-architecture.md
docs/external-dependency-research.md
current DeploymentBuilder port
current Sandbox/repo access helpers
```

## Current implementation / starting map

Inspect current builder port/artifact expectations and trusted Git credential injection. Do not reuse the interactive development Sandbox as build compute.

## Locked decisions / invariants

```text
- deployment build compute is separate from interactive workspace;
- source checkout proves exact persisted SHA;
- Git credentials stay outside customer/container environment except narrow repo access mechanism;
- install uses frozen lockfile/package-manager contract;
- canonical build command comes from app standard;
- build logs/output are bounded/redacted;
- artifact contains compiled Worker/assets/migration bundle/release metadata needed downstream, not provider upload payload types;
- build compute is disposable and destroyed on success/failure where possible.
```

## Implementation decisions still open

```text
- exact clean compute primitive/reuse policy;
- exact internal artifact representation;
- exact static asset collection shape from canonical starter.
```

## Scope

### Expected to change

```text
DeploymentBuilder concrete adapter
internal build artifact type
build compute/runtime helper
focused exact-SHA/build tests
starter build fixture if needed
```

### Do not change in this task

```text
Workers-for-Platforms publisher
production activation
public deployment tools
D1 provider provisioning semantics beyond consuming Task-89 migration bundle artifact
```

## External research questions

Verify pinned Sandbox/runtime behavior required for clean ephemeral build compute, package manager execution, output collection, and destruction semantics.

# Implementation playbook

## Milestone 1 — clean exact-SHA checkout

Create deployment-scoped compute, configure repo access, fetch/check out the exact SHA, and fail if identity cannot be proven.

**Gate:** mutable branch/dirty workspace changes cannot affect the checkout.

## Milestone 2 — frozen install/build + artifact collection

Run canonical frozen install/build and collect narrow artifact fields including static assets and Task-89 migration bundle/source metadata.

**Gate:** broken install/build yields bounded stage error, not partial artifact success.

## Milestone 3 — cleanup + runtime/provider smoke

Destroy build compute in success/failure paths where possible and run a real clean-build fixture against the canonical starter.

# Failure / recovery cases to implement

```text
exact SHA unavailable/mismatch
Git fetch/auth failure
frozen install failure
build failure
artifact missing/oversized
build compute cleanup failure
```

# Tests

```text
exact SHA proof
clean checkout independent of dev workspace
frozen install/build
bounded logs/errors
artifact shape/provider type isolation
cleanup on success/failure
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter vibeeasy-starter build
corepack pnpm check
# configured real clean-build smoke
```

# Documentation impact

Update app-standard/architecture/local-development docs for production build semantics and build-provider config.

# Acceptance criteria

- [ ] build uses clean deployment-scoped compute;
- [ ] exact persisted SHA is proven before build;
- [ ] frozen install/canonical build produces narrow artifact;
- [ ] interactive workspace/dirty state cannot affect build;
- [ ] build logs/errors are bounded;
- [ ] cleanup is attempted safely;
- [ ] real build smoke passes or is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when one exact SHA can be built into a provider-neutral artifact; do not publish/activate it.

# Non-goals

```text
- No publisher.
- No activation/health.
- No build farm/microservice.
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
