# Task 93 — Clean Exact-SHA Deployment Builder

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: implement the concrete deployment-scoped builder for one exact Task-91 source SHA and produce one bounded provider-neutral immutable build artifact.

```text
- DeploymentBuilder + clean build Sandbox/runtime + artifact contract
- <=3 milestones
- one build/source-integrity failure model
- no publisher/activation work
```

If implementation starts routing production traffic, uploading WfP scripts, or redesigning project source policy, stop.

## Goal

Build production artifacts from a clean deployment-scoped checkout of the exact persisted source SHA, never from the mutable interactive workspace or branch head, and emit a content-identifiable artifact whose provenance can be verified by downstream deployment phases.

## Why now / dependency

Depends on Tasks 91–92. Task 94 consumes the resulting artifact for Workers for Platforms publishing.

## Required context

Read:

```text
tasks/TEMPLATE.md engineering-quality gate
tasks/32-production-deployment-workflow.md
tasks/91-production-source-transition-and-deployment-intent.md
tasks/92-durable-deployment-workflow-orchestration.md
docs/app-standard.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/deployments/service.ts
apps/platform/src/sandbox/runtime.ts
apps/platform/src/sandbox/git.ts
apps/platform/src/sandbox/deadlines.ts
current Sandbox image/build tooling
```

## Current implementation / starting map

Current deployment domain already owns a narrow:

```text
DeploymentBuilder.build(DeploymentSource)
```

Current interactive workspace Git/runtime code is useful for:

```text
- repository outbound credential isolation;
- exact SHA verification commands;
- absolute operation deadlines;
- Sandbox lifecycle/error normalization.
```

Do not call `HeadlessIdeService.ensure()` and then build from the interactive workspace. Build compute is deployment-scoped and disposable.

## Current upstream/provider research — revalidate before implementation

Cloudflare Sandbox/container behavior relevant to the builder must be checked against the pinned `@cloudflare/sandbox` version before coding:

```text
- creation/acquisition semantics for deployment-scoped Sandbox compute;
- command timeout/output bounds;
- file streaming/read APIs used to collect build outputs;
- physical destroy semantics;
- runtime/image compatibility expectations.
```

Use Task-48 lifecycle principles: provider/control-plane telemetry is diagnostic, not a synchronization primitive. Successful SDK operations + runtime-local evidence are authoritative where available.

## Locked decisions / invariants

```text
- build compute is separate from interactive development compute;
- source identity is the exact persisted Task-91 SHA;
- mutable branch state is never authoritative after deployment intent creation;
- the checkout verifies `git rev-parse HEAD == expected SHA` before install/build;
- repository credentials are injected only through the existing narrow outbound Git mechanism, never argv/env/artifact/log output;
- package installation uses the canonical package manager and frozen lockfile contract;
- no install script may silently mutate durable source; build compute is disposable;
- build command is the app-standard production build contract, not caller-supplied arbitrary shell;
- all command phases consume one absolute deployment/build deadline rather than resetting timeouts per retry;
- build output/logs are bounded at collection time;
- the final artifact includes exact source SHA + deterministic manifest/checksum metadata;
- artifact is provider-neutral; Cloudflare multipart payloads/API IDs belong to Task 94 adapter;
- migration bundle in the artifact is exactly the Task-89 trusted bundle for the same SHA, not re-read from mutable development state;
- build compute cleanup failure is observable/reconcilable but cannot turn a successful artifact into unknown source identity.
```

## Implementation decisions still open

```text
- exact deployment-scoped Sandbox naming/ownership scheme;
- exact artifact byte representation and internal storage/streaming strategy;
- exact SHA-256 manifest fields for Worker module/assets/migration bundle;
- whether build artifact persists temporarily in platform-owned storage or is passed directly to next Workflow phase, provided bounds/provenance remain explicit.
```

## Scope

### Expected to change

```text
DeploymentBuilder concrete adapter
internal immutable build artifact type
build compute/runtime helper
focused exact-SHA/build/failure tests
canonical starter fixture if needed
```

### May change if required

```text
small deployment build telemetry events
small reusable exact-SHA checkout helper owned by deployment/runtime layer
```

### Do not change in this task

```text
Workers-for-Platforms publisher
production routing/activation
public deployment tools
D1 resource provisioning
interactive workspace build semantics
```

## External research questions

Before coding verify:

```text
1. Pinned Sandbox lifecycle/create/destroy behavior suitable for disposable build compute.
2. Supported streaming/file APIs for bounded artifact collection.
3. Current canonical starter build output paths and Worker/static-assets contract.
4. Whether deployment build needs a newer explicit runtime/image compatibility marker to prevent building with an image different from the tested app standard.
```

# Engineering proof obligations

Prove:

```text
- dirty/uncheckpointed interactive changes cannot enter the artifact;
- a moving branch after Task 91 cannot change the checkout;
- exact HEAD SHA is verified before dependency install/build;
- install/build use one absolute deadline budget;
- stdout/stderr/artifact collection is bounded before memory growth becomes unbounded;
- credentials/tokens are absent from argv, returned artifact, public errors, and generic telemetry;
- broken/missing build output never produces a valid artifact object;
- artifact manifest/checksum changes when build bytes/assets change and records exact source SHA;
- cleanup is attempted for both success and failure with fixture ownership identity.
```

## Prohibited shortcuts for this task

```text
- building inside the interactive Sandbox;
- `git checkout branch` without proving exact SHA;
- fetching latest branch at build time;
- `pnpm install` without frozen lockfile;
- caller-provided arbitrary build command;
- collecting unlimited build logs and truncating later;
- embedding Cloudflare upload request structures in DeploymentBuilder artifact;
- returning a path to mutable Sandbox build output as if it were an immutable artifact;
- treating cleanup dashboard status as proof compute was destroyed.
```

# Implementation playbook

## Milestone 1 — clean exact-SHA compute + source proof

### Deliverable

DeploymentBuilder can create/acquire deployment-owned compute, hydrate only the managed repository, checkout the exact SHA, and prove HEAD identity.

### Implementation direction

Prefer deterministic narrow Git steps, for example:

```text
create empty deployment workdir
→ configure narrow Git outbound policy
→ fetch managed repository objects/ref needed for exact SHA
→ checkout/detach exact SHA
→ verify rev-parse HEAD == expected SHA
```

Do not let a mutable production branch become the build selector.

### Validate before continuing

Test that:

```text
branch advances after intent creation → artifact still uses old intended SHA
dirty interactive workspace exists → clean build unaffected
wrong/unavailable SHA → fail before install/build
```

**Gate:** exact source identity must be proven before build work.

## Milestone 2 — frozen build + immutable artifact manifest

### Deliverable

Run canonical frozen dependency install/build under absolute deadline and produce a bounded artifact with provenance.

### Implementation direction

Artifact should contain only what downstream phases need, conceptually:

```text
source_sha
worker entry/module bytes or bounded internal reference
static asset manifest + content identities
trusted migration bundle identity from same SHA
compatibility/build metadata required by app standard
artifact SHA-256/content manifest
```

Hash raw bytes, not filenames/timestamps alone. Keep timestamps out of content identity if they would make identical builds appear different without semantic reason.

### Validate before continuing

Broken lockfile/install/build/missing output/oversized artifact must produce stage-specific canonical errors and no valid artifact.

## Milestone 3 — cleanup + real clean-build smoke

### Deliverable

Compute is cleaned on success/failure and the canonical starter builds from exact SHA in real Sandbox compute.

### Implementation direction

Capture useful diagnostics before destructive cleanup. Destroy only fixture/deployment-owned compute. Do not wait on laggy control-plane status to decide whether build acceptance passed.

# Failure / recovery cases to implement

```text
exact SHA unavailable/mismatch
Git fetch/auth failure
absolute deadline exhaustion during install/build
frozen install failure
build command failure
missing/invalid/oversized output
artifact collection interrupted
cleanup fails after artifact success
build Sandbox dies mid-build
```

# Tests

Required deterministic coverage:

```text
exact SHA proof
branch race isolation
dirty interactive workspace isolation
frozen install/build
bounded logs/output
artifact provenance/checksum
provider type isolation
cleanup on success/failure
absolute deadline not reset by retries
```

Real Sandbox build smoke should use the actual canonical starter and exact commit identity.

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter vibeeasy-starter build
corepack pnpm check:architecture
corepack pnpm check
# configured real exact-SHA clean-build smoke
```

# Documentation impact

Update app-standard/architecture/local-development docs for production build semantics only if the implementation changes the durable build contract or required image/configuration.

# Acceptance criteria

- [ ] build uses clean deployment-scoped compute;
- [ ] exact persisted SHA is verified before build;
- [ ] frozen canonical build produces a bounded immutable/provenance-aware artifact;
- [ ] interactive workspace/mutable branches cannot affect artifact contents;
- [ ] deadlines/logs/artifact collection are bounded at the lowest practical layer;
- [ ] credentials and provider upload types do not leak;
- [ ] cleanup is attempted safely with diagnostics captured first;
- [ ] real build smoke passes or is reported accurately;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when one exact SHA can be built into one provider-neutral immutable artifact. Do not publish or activate it.

# Non-goals

```text
- No WfP upload.
- No production activation/routing.
- No build farm/microservice.
- No generalized artifact service.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- exact source proof:
- artifact identity/bounds:
- cleanup/lifecycle proof:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
