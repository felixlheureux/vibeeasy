# Task 93 — Clean Exact-Checkpoint Deployment Builder

**Priority:** P0
**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)
**Depends on:** [81 — Deployment Execution Concurrency and Backlog Bounds](81-deployment-concurrency-quota.md)
**Successor:** [94 — Workers for Platforms Immutable Candidate Publisher](94-workers-for-platforms-staging-publisher.md)

## Task-size gate — must pass before implementation

~~~text
[x] one dominant outcome: build one immutable production artifact from one exact ready checkpoint source
[x] clean deployment-scoped compute only
[x] no GitHub checkout
[x] no D1/provider publication
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

~~~text
deployment.source_checkpoint_id
→ ready development checkpoint
→ source_backup_id
→ immutable DirectoryBackup object in R2
→ clean deployment Sandbox/container
→ restore exact source backup
→ verify source backup metadata/gitCommitSha
→ frozen install/build
→ immutable artifact + migration manifest
~~~

## B. Known-good repository pattern

Reuse existing DirectoryBackup restore verification, Sandbox process execution, package-manager/lockfile policy, bounded output collection, deployment-scoped ownership/cleanup and Task-89 migration-bundle reader.

## C. State, race, and retry model

Build is pure with respect to product/provider state except temporary build compute/artifact storage. Retrying the same deployment must restore the same exact source and either reproduce the same artifact fingerprint or fail deterministically.

Supersession is checked before acquiring expensive build compute and again before handing the artifact to later phases.

## D. Trust and data-boundary model

Customer source is untrusted build input. Build runs without Cloudflare control-plane D1/WfP credentials. Artifact/log output is bounded; source bodies/env/secrets never enter generic telemetry.

## E. External guarantees vs observations

Re-check current Sandbox container/build APIs and current starter production build contract. No Git provider guarantee is required.

## F. Configuration and constant ownership

Build deadline/output/artifact bounds use existing RuntimeConfig/QuotaPolicy owners. Build command/package manager is app-standard code, not caller-configurable.

## G. Applicable contract/developer rules

~~~text
source truth → checkpoint/DirectoryBackup
build compute → clean deployment-scoped Sandbox
migration manifest → Task-89 exact checkpoint reader
artifact → provider-neutral internal type
~~~

## Goal

Produce a bounded immutable production artifact from exactly the source saved in the deployment's checkpoint, independent of mutable development compute.

## Why now / dependency

Task 92 provides the `build` phase and Task 81 bounds execution. This task supplies that phase without relying on removed GitHub source infrastructure.

## Required context

~~~text
AGENTS.md
docs/app-standard.md
docs/code-architecture.md
docs/testing.md
tasks/92-durable-deployment-workflow-orchestration.md
tasks/89-exact-source-d1-migrations.md
packages/db/src/schema/development-checkpoints.ts
packages/db/src/schema/development-source-backups.ts
current DirectoryBackup restore/source store
current Sandbox process/image/build helpers
starter production build contract
~~~

## Current implementation / starting map

Old task text assumes exact Git SHA checkout and repository credentials. Current durable source is DirectoryBackup/R2 with a recorded Git commit SHA used as provenance, not as a remote fetch coordinate.

## Locked decisions / invariants

~~~text
- build source = exact deployment checkpoint source backup
- no live Project Sandbox source
- no GitHub/repository fetch
- restore verifies backup identity/hash/format before build
- clean deployment compute is separate from interactive workspace
- frozen lockfile/package-manager policy
- no caller arbitrary build command
- no Cloudflare control-plane credentials in customer build runtime
- one absolute build deadline, not reset per subcommand retry
- output/artifact collection bounded before buffering
- artifact includes source checkpoint ID, source backup hash/gitCommitSha provenance, build manifest/checksum, static assets/modules and Task-89 migration manifest
- artifact is provider-neutral
- cleanup is ownership-scoped and observable
~~~

## Implementation decisions still open

~~~text
- exact deployment Sandbox ownership/name identity
- exact artifact byte/storage representation
- whether artifact is persisted temporarily in R2 or passed through Workflow step result, subject to Workflow result-size limits
- exact reproducibility expectation for source-equivalent build outputs
~~~

Prefer external artifact storage if Workflow step result limits make in-memory/result transport inappropriate.

## Scope

### Expected to change

~~~text
DeploymentBuilder implementation
clean deployment runtime/composition
artifact manifest/storage type
Task-89 migration-manifest integration
build/cleanup tests
real clean-build fixture
~~~

### May change if required

~~~text
temporary deployment artifact storage ownership
maintenance ownership metadata for abandoned build compute/artifacts
~~~

### Do not change in this task

~~~text
production D1 provider
WfP publishing
activation
public deployment API
~~~

## External research questions

1. What current Workflow step result size makes direct artifact return inappropriate?
2. What Sandbox/runtime primitive is best for clean deployment-scoped restore/build?
3. Which production build outputs/static asset shapes Task 94 needs?
4. Which dependencies can use prefetched/offline store versus public registry during production build?

# Engineering proof obligations

~~~text
dirty/uncheckpointed dev changes → absent from build
later checkpoint/source changes → do not alter prior deployment build
backup metadata/hash mismatch → fail before install/build
frozen install/build only
superseded before build → no build compute
build output missing/invalid → no artifact
artifact fingerprint binds exact checkpoint/source/build bytes
migration manifest matches same checkpoint
Cloudflare control credentials absent from build env/files/argv
cleanup attempted on success/failure
~~~

# Implementation playbook

## Milestone 1 — clean exact checkpoint restore

Acquire deployment-owned compute, restore exact DirectoryBackup source, verify metadata/provenance and reject any live-workspace fallback.

## Milestone 2 — frozen build + immutable artifact

Install/build under one deadline; create bounded manifest/checksum plus migration manifest and persist/return through the smallest provider-neutral mechanism.

## Milestone 3 — cleanup + real build proof

Exercise generated starter from exact checkpoint through real clean compute, including failure and supersession before build.

# Cross-cutting implementation rules

~~~text
- no GitHub
- no interactive workspace build
- no caller shell command
- no unbounded logs/artifact memory
- no provider upload types in artifact
- no Cloudflare control credentials in customer runtime
~~~

# Failure / recovery cases to implement

~~~text
source backup missing/corrupt
restore interrupted
dependency install failure
build timeout/nonzero/unknown outcome
artifact storage response loss
cleanup failure
superseded before/after build
~~~

# Tests

Use deterministic source-backup fixtures plus real Sandbox clean-build smoke. Mock-only source restoration is insufficient.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm test:native
corepack pnpm --filter vibeeasy-starter build
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update architecture/app-standard to state production builds restore checkpoint DirectoryBackup source, not Git/branches.

# Acceptance criteria

- [ ] exact checkpoint backup is the only build source;
- [ ] build uses clean deployment-scoped compute;
- [ ] no GitHub credential/fetch remains;
- [ ] artifact is bounded/provider-neutral/fingerprinted;
- [ ] migration manifest comes from same source;
- [ ] control-plane credentials are absent from customer build;
- [ ] superseded deployment can avoid expensive build;
- [ ] real clean-build fixture and full gate pass.

# Stop condition

Stop when Task-92 build phase can produce one immutable artifact. Do not provision/migrate/publish production resources.

# Non-goals

~~~text
- No WfP publish
- No production D1 mutation
- No activation
- No source repository
~~~

# Completion report

~~~text
Implemented:
Engineering evidence:
- source restore/provenance:
- build/artifact bounds:
- credential isolation:
Research:
Real build proof:
Tests:
Failure/recovery evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
