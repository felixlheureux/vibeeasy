# Task 93 — Clean Exact-Checkpoint Deployment Builder

**Priority:** P0
**Status:** Complete — 2026-10-05 by explicit operator acceptance; Task-93-specific build/DB/deterministic proof accepted, residual standard native aggregate uncertainty retained below.
**Parent:** [32 — Automatic Production Release Workflow](32-production-deployment-workflow.md)
**Depends on:** [81 — Deployment Execution Concurrency and Backlog Bounds](81-deployment-concurrency-quota.md)
**Successor:** [254 — Production D1 Workflow Phase Composition](254-production-d1-workflow-phase-composition.md)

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

- [x] exact checkpoint backup is the only build source;
- [x] build uses clean deployment-scoped compute;
- [x] no GitHub credential/fetch remains;
- [x] artifact is bounded/provider-neutral/fingerprinted;
- [x] migration manifest comes from same source;
- [x] control-plane credentials are absent from customer build;
- [x] superseded deployment can avoid expensive build;
- [x] real clean-build fixture and deterministic full gate pass; explicit operator acceptance closes the task with the unrelated rotating standard native aggregate failure preserved as unresolved evidence.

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

Implemented on 2026-10-05:

- Task-92's canonical build phase now selects only `deployment.source_checkpoint_id` and its ready manual, same-Project source backup. It checks supersession before compute; the existing locked phase settlement checks it again before any successor.
- A separate `DeploymentBuildRunner` Durable Object/image restores verified DirectoryBackup source, verifies Git/blob identity, materializes only committed regular files, removes the restored checkout, and runs fixed frozen pnpm install/Vite build as UID/GID 1000. Task-89 reads the exact migration manifest before customer execution.
- Provider-neutral modules/assets and compatibility metadata live in an immutable checksummed R2 JSON object. PostgreSQL migration `0006_careful_scream.sql` records deployment/Project/checkpoint/backup ownership and the accepted fingerprint; it was generated, not applied to a live database.
- A synced Durable Object admission/upload receipt fences interrupted work. Exact-byte inspection reconciles a lost R2 acknowledgement without rerunning customer code. Missing/corrupt upload or failed cleanup remains unknown. Compute is destroyed on successful and failed attempts; inspection can retire only its own temporary compute.

Engineering evidence:

- Source restoration/provenance: real DirectoryBackup capture/restore, exact committed Git blobs, dirty/untracked-source exclusion, later-checkpoint independence, same-Project PostgreSQL constraints and digest/provenance rejection.
- Bounds: typed QuotaPolicy owns 8 MiB total decoded source/artifact bytes, 4 MiB per file and 1,024 files. JSON/base64 transport is separately bounded before buffering. Existing deployment lifetime and command-output bounds apply; one absolute deadline reserves the existing 10s cleanup budget. No new environment override.
- Credential isolation: customer execution receives an environment allowlist, no Worker bindings, provider credentials, source Git metadata or original restored directory; image tooling and the pinned pnpm executable are read-only to the customer user. Native Vite assertions prove these boundaries even with fake control credentials configured on the Worker.
- Immutable acceptance: object naming is deployment-scoped, conditional R2 put cannot overwrite it, and PostgreSQL insert/replay requires the same source and fingerprint. Completed artifacts are reused rather than promising deterministic reproduction of arbitrary customer builds.

Research:

- [Workflow limits](https://developers.cloudflare.com/workflows/reference/limits/): non-streaming step results are limited to 1 MiB; artifact bytes therefore remain outside Workflow results.
- [DirectoryBackup](https://developers.cloudflare.com/sandbox/reference/directory-backups/), [native commands](https://developers.cloudflare.com/sandbox/commands/), and [Sandbox security](https://developers.cloudflare.com/sandbox/concepts/security/) checked against pinned Sandbox 1.0.0 and installed native Container types/source. The September 30 [1.0 release](https://developers.cloudflare.com/changelog/post/2026-09-30-sandbox-sdk-1-0/) supersedes the local skill's older preview API examples.
- [R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) checked for conditional writes and inspection; [Vite output API](https://developers.cloudflare.com/workers/vite-plugin/reference/api/) and pinned starter outputs establish the module/static-asset shape. [pnpm install](https://pnpm.io/cli/install) and pinned implementation establish frozen/offline behavior.
- Final [Workers best-practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) and [Durable Objects](https://developers.cloudflare.com/durable-objects/best-practices/) review checked generated Wrangler 4.147.0 native Container/binding types, durable-before-provider receipts, awaited effects, bounded reads and cleared timers; no additional changes required.

Real build proof:

- Seven native workerd/Container/R2 cases pass against image `sha256:7ed25b91fe6d5b3c1ae9e2b9ce74f22d8a03b4ee24bce1e35136ab89c2f4216d`: actual starter build, lost-upload acknowledgement/recovery/eviction/reuse, interrupted receipt inspection, missing/corrupt artifact, cleanup fencing and missing/corrupt backup. Four owned compute creations were removed with zero residue.
- The complete corrected native DB lane passes 7/7 tests (7m19.715s), including both physical recovery modes, mismatch rejection/cold manual replay and effect-ledger/lease recovery. Eighteen owned creations were removed with zero residue (`/tmp/vibeeasy-task93-native-db-complete.log`).
- Six real PostgreSQL builder cases and the schema migration suite pass (7/7 focused); eight tooling cases and six artifact validation cases pass. The starter production build passes.
- `corepack pnpm check` passes all 26 tasks and 1,377 deterministic tests, including the full 319-test Platform PostgreSQL integration suite, builds, typechecks, architecture, lint, docs and starter live-local-D1 checks. `git diff --check` passes. The final full-gate repetition after the native replay correction also passes all 26 tasks in 1m23.602s (`/tmp/vibeeasy-task93-check-complete.log`).

Failure/recovery evidence retained:

- Initial real build failures exposed unprivileged-user package-manager/cache ownership: Corepack's binary and pnpm registry-policy cache had been prefetched only for root. The image now provides a fixed read-only pnpm executable and the build user's prefetched cache. Unsupported `--cache-dir` and ineffective cache environment settings were removed after pinned-CLI proof; no install policy or timeout was weakened.
- Completed-build eviction initially hit the existing 30s bound because runner-owned timeout signals remained live. Explicitly cleared timers fixed eviction at the same bound. Expected negative RPC assertions were moved to actual Durable Object instance calls to avoid the runtime test plugin treating handled remote exceptions as unhandled; the production path remains real.
- The first existing native foundation run passed 42/46 tests and cleaned 95 owned creations. Two source-backup cases exceeded their outer 30s test clock; two failed in `backupSource` at their existing 20s operation deadlines with native/command completion unknown. That run overlapped deterministic/build verification. After cleanup, all four cases passed unchanged in isolation (81.75s total; ten owned creations removed). This is scheduling-sensitive evidence, not a proved root cause. All original timeouts, assertions and fixture scheduling remain unchanged; the first failure log is `/tmp/vibeeasy-task93-native.log`, and the focused proof is `/tmp/vibeeasy-task93-native-focused.log`.
- The third standard aggregate passed 45/46 foundation tests and removed 92 owned creations. The four original failing source-backup cases passed; a different case failed in `ensureCompute` before its body because the unchanged `ProjectSandbox.startAndConfigure` readiness probe observed a container that was no longer running. That case then passed unchanged in isolation (43.44s; four owned creations removed). The container stop cause is not proved; neither inactivity nor contention is claimed as its root cause. Records: `/tmp/vibeeasy-task93-native-complete.log` and `/tmp/vibeeasy-task93-native-startup-focused.log`. The standard aggregate remained **failed**, not waived or passed, at implementation verification time. The failure is preserved as unresolved cross-suite evidence; explicit operator acceptance below closes Task 93 without reclassifying that aggregate as passed.
- The second aggregate started the DB lane first and passed 5/7 tests, cleaning sixteen owned creations. Both physical recovery cases failed deterministically at the old fixture's replay request: it reused a **manual** checkpoint identity with `reason: automatic`, correctly receiving `checkpoint_reason_mismatch`. The fixture now proves that mismatch remains rejected with cold compute, then replays the original `manual` intent. This preserves the canonical reason-binding invariant and restores the intended lost-response test; no product behavior or timeout changed. The failure record is `/tmp/vibeeasy-task93-native-final.log`. Both corrected physical recovery cases then passed through actual cold replay/source+D1 hydration in 373.67s, with seven owned creations removed and zero residue (`/tmp/vibeeasy-task93-native-db-focused.log`).
- Full-gate failures identified an obsolete migration-count assertion (6 → 7), a missing test type import, and a container/migration projection expectation that omitted the newly added runner. These were corrected to assert the new behavior, preserving prior migrations. No timeout increase, blanket retry or sleep was introduced.

Docs impact: architecture, app-standard, configuration, resource naming, testing and local-development now describe the checkpoint build path, artifact/ownership/recovery contract, separate image/bindings, quota owners and explicit native build proof.

Deviations: bounded R2 JSON/base64 storage instead of returning artifact bytes through Workflow; native stable Sandbox 1.0 Container APIs instead of obsolete preview wrappers. Production installs may access the public registry; the checked-in starter native proof uses the prefetched store offline. Migration manifest is read before customer execution, and arbitrary caller build commands remain unsupported.

Follow-ups intentionally not done: Task 254 production-D1 Workflow phase composition, Task 94 publication, activation, hosted provider acceptance, live schema migration and deployment. No production resources were mutated.


## Operator acceptance closure — 2026-10-05

The operator explicitly accepted Task 93 as complete after review of the implementation and retained verification evidence.

This closure means:

~~~text
accepted as sufficient for Task 93:
- exact-checkpoint build source and provenance
- separate clean deployment compute
- immutable bounded artifact + migration manifest
- Task-93-specific seven-case native build/recovery proof
- corrected complete native DB lane
- PostgreSQL builder/schema proof
- starter production build
- 26-task / 1,377-test deterministic repository gate
- owned cleanup evidence

explicitly NOT reclassified:
- the standard native aggregate did not achieve a clean final pass
- its rotating ProjectSandbox source/startup failures remain unresolved
- no universal root cause is claimed
- no timeout/retry/assertion was weakened
~~~

The residual aggregate uncertainty is not evidence of a Task-93 deployment-builder defect: the failing cases moved among existing ProjectSandbox source/startup paths and passed unchanged in focused reproduction, while the separate deployment build runtime and its owned acceptance remained green. Preserve the logs and failure narrative above for later native-reliability work.

Task 93 is therefore closed by human direction. The next executable production-deployment task is Task 254, which wires the already-completed production D1 provisioning/migration capabilities into the real Deployment Workflow before WfP publication.
