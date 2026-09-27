# Task 127 — Workspace Cold-Start Cloud Acceptance

**Priority:** P0

## Task-size gate / role of this task

This task is a **real-cloud acceptance and measurement task**, not an implementation redesign task.

It starts only after Task 130 proves the supported Cloudflare Sandbox runtime image and real FUSE mount contract.

The dominant outcome is:

> Prove that VibeEasy's already-implemented template/project snapshot cold paths are correct in real Cloudflare, fall back safely when acceleration is unavailable, and materially reduce time-to-ready versus Git/install fallback.

Do not use Task 127 to repair Docker/FUSE/Sandbox runtime packaging. Do not redesign snapshot persistence. Do not add warm pools.

## Why now / dependency

Tasks 122–126 implemented the backup storage, template publication, new-Project template restore, and existing-Project checkpoint snapshot paths.

Initial Task-127 work discovered that VibeEasy's custom Sandbox image was reconstructing Cloudflare's runtime incorrectly. Task 130 now owns that prerequisite correction and provider mount proof.

Required order:

```text
122 → 123 → 124 → 125 → 126 → 130 → 127
```

Task 127 must not begin provider measurements until Task 130 is complete.

## Required context

Read before editing:

```text
- tasks/121-workspace-cold-start-acceleration.md
- tasks/122–126 completion reports
- tasks/130-sandbox-runtime-image-alignment.md + completion report
- docs/testing.md
- docs/external-dependency-research.md
- docs/configuration.md
- apps/platform/src/ide/service.ts
- apps/platform/src/sandbox/workspace.ts
- apps/platform/src/sandbox/ide-runtime.ts
- apps/platform/src/sandbox/runtime.ts
- apps/platform/src/sandbox/operations.ts
- tests/cloud/**
```

Inspect current code/tests before editing. This task was rewritten after an in-flight experimental branch; preserve only changes that still fit the scope below.

## Authoritative implementation path

The behavior under test already exists and must remain the one path exercised:

```text
public workspace.ensure / workspace.checkpoint
        ↓
HeadlessIdeService
        ↓
WorkspaceRuntime
        ↓
CloudflareWorkspaceRuntime
        ↓
WorkspaceManager
        ↓
CloudflareWorkspaceBackupStore
        ↓
@cloudflare/sandbox + Cloudflare Containers/R2
```

Durable truth:

```text
GitHub vibeeasy/dev revision = durable source truth
PostgreSQL snapshot/template metadata = control-plane acceleration metadata
R2 backup = reconstruction accelerator only
```

Do not create a second cold-start implementation for testing.

## Existing truthful timing/classification source

`WorkspaceManager` already owns the startup classification/timings. Reuse these exact concepts; do not create a duplicate timing model:

```text
bootstrap_path:
- warm
- template
- project_snapshot
- git_fallback
- git

container_ready_ms
git_policy_ms
git_hydrate_ms
dependency_install_ms
template_restore_ms
project_snapshot_restore_ms
dev_server_ready_ms
orchestration_ms
ensure_total_ms
warm_path
```

`HeadlessIdeService` currently emits these phase values through `workspace.startup_phase` telemetry and `workspace.ready`.

### Acceptance evidence rule

The cloud suite must be able to prove the actual `bootstrap_path` and phase timings for each measured ensure.

Preferred order:

```text
1. consume existing structured telemetry if the cloud harness already has a bounded/safe way to query it;
2. otherwise extend the existing internal `WorkspaceOperations` service-binding entrypoint with one narrow, test/operator-only diagnostic operation that returns the latest safe startup summary for a Project;
3. never expose internal phase timings or provider details in the public MCP/REST workspace API solely for benchmarking.
```

If an internal diagnostic operation is added, it must:

```text
- be reachable only through an internal Worker service binding, not public HTTP/MCP;
- accept only a validated internal Project ID;
- return only safe startup classification/timing fields;
- contain no source, secrets, backup handles, repository credentials, or provider IDs;
- reuse actual WorkspaceManager/telemetry state rather than independently re-computing whether a path was fast/fallback;
- be tested at the narrow internal boundary.
```

Do not infer fast-path success merely because a snapshot row exists in PostgreSQL.

## Locked decisions / invariants

```text
- real Cloudflare Sandbox/Containers/R2 is required; mocks/local Wrangler cannot complete this task;
- Task 130's FUSE provider smoke is a prerequisite, not repeated/reimplemented here;
- every cold sample must prove a different physical container generation;
- logical Project/Sandbox identity remains stable while physical generation changes;
- correctness has priority over latency;
- GitHub remains source truth on every path;
- snapshot/provider failure degrades to Git hydrate/install when GitHub is healthy;
- optimized/fallback classification comes from WorkspaceManager's canonical bootstrap_path;
- benchmark failures are not repaired by weakening correctness checks;
- no production SLO is invented from this task;
- sleepAfter is changed only after measured evidence;
- public API shape is not expanded for benchmark convenience.
```

## Experimental branch cleanup — mandatory before implementing acceptance

The in-flight Task-127 branch contains changes created while diagnosing the FUSE problem. Task 127 must not carry unrelated/runtime-reconstruction changes after Task 130 exists.

Before adding acceptance behavior, inspect the branch diff against the Task-130-completed base and remove/move anything outside 127 scope.

### Must NOT remain owned by Task 127

```text
apps/platform/Dockerfile
- manual squashfuse/fuse-overlayfs/fuse3 package reconstruction
- binary-presence checks presented as FUSE proof
- any copied-Sandbox-binary runtime design

scripts/cleanup-orphaned-container.ts
- hard-coded orphan/container application IDs
- one-off cleanup target changes

scripts/publish-template.ts
- unrelated publication UX/error formatting unless it is independently required by an active task

docs/local-development.md / docs/testing.md
- wording that says VibeEasy must manually provide Cloudflare's FUSE runtime after Task 130 changes that ownership
```

Keep only changes whose purpose is Task-127 cloud acceptance.

### Good branch changes that may remain after review

```text
- reusable Cloudflare fixture support for destroying physical workspace compute;
- bounded provider instance observation used to prove replacement/diagnose rollout;
- PostgreSQL fault-injection helpers scoped to test-owned Project snapshot metadata;
- Task-127 cloud tests;
- safe timing/classification diagnostic seam if necessary;
- docs containing actual measured Task-127 evidence and final sleepAfter decision.
```

Do not mechanically keep an experimental change because it already exists.

## External research questions

Re-check current Cloudflare behavior immediately before provider acceptance:

```text
1. What does the current pinned Sandbox lifecycle guarantee when `destroy()` is called for a logical Sandbox?
2. What current Wrangler/Containers command/API can observe application rollout/instance state without being used as a synchronization guarantee?
3. Does the pinned Sandbox version have a known backup-restore issue relevant to the realistic snapshot size used by VibeEasy?
4. What current documented distinction exists between local backup restore and production FUSE restore?
```

For each material fact record:

```text
Dependency/capability:
Pinned version:
Official docs/source checked:
Documented guarantee:
Observed provider behavior:
Implementation/test consequence:
```

Provider telemetry/instance listing is diagnostic evidence. Do not treat it as a documented synchronization primitive unless Cloudflare explicitly guarantees that.

## Scope

Task 127 includes only:

```text
1. deterministic cloud fixture for proving physical container replacement;
2. new-Project template snapshot correctness acceptance;
3. existing-Project exact-revision snapshot correctness acceptance;
4. invalid/unavailable snapshot Git-fallback correctness acceptance;
5. repeated optimized-vs-fallback latency collection;
6. p50/p95 + phase breakdown reporting;
7. evidence-based sleepAfter retain/change decision;
8. concise durable documentation of measured results and provider limitations.
```

### Expected to change

```text
tests/cloud/workspace-cold-start.cloud.test.ts
small test-cloud provider/database fixture helpers
possibly apps/platform/src/sandbox/operations.ts + focused test if a narrow internal timing diagnostic is required
configuration sleepAfter only after measurement
docs/testing.md and/or cold-start architecture docs with final evidence
Task 127 completion report
```

### Do not change

```text
apps/platform/Dockerfile / Sandbox OS runtime
Cloudflare backup implementation/format
R2 credential architecture
Template/Project snapshot database schema except test-scoped fault helpers
WorkspaceManager bootstrap selection semantics
checkpoint ordering/durability semantics
public MCP/REST result schemas
Template publication workflow
warm pools/prewarming
production deployment architecture
```

If provider acceptance reveals an implementation bug in Tasks 122–126, stop the benchmark, create/fix the smallest owning implementation task, then resume 127 after that path is green. Do not absorb an architectural repair into this acceptance task.

## Engineering proof obligations

### Physical-cold proof

Every cold trial must establish:

```text
logical Project/Sandbox identity is the same
        AND
physical Linux boot ID changed after explicit compute destruction
```

Use the existing internal `destroyWorkspaceCompute` path rather than deleting arbitrary provider resources by name.

Suggested proof:

```text
boot_before = cat /proc/sys/kernel/random/boot_id
→ destroy Project compute through internal WorkspaceOperations binding
→ next ensure
→ boot_after = cat /proc/sys/kernel/random/boot_id
→ assert boot_after != boot_before
```

Container instance/version observations may be logged as bounded diagnostics, but boot ID is the direct in-container physical-generation assertion.

### New Project / template snapshot proof

Precondition:

```text
selected template version has an active verified publication from Task 124
```

Flow:

```text
create fresh Project through public product path
→ first cold workspace.ensure
```

Assert:

```text
workspace ready
bootstrap_path == "template"
template_restore_ms > 0
git_hydrate_ms == 0
dependency_install_ms == 0
Project HEAD == generated Project durable development SHA
origin == exact generated Project repository
working source matches expected template marker/content
node_modules exists
working tree is clean
no inherited template repository Git identity
```

This test must prove `bootstrap_path == template`. A snapshot row/publication existing in PostgreSQL is insufficient.

### Existing Project / project snapshot proof

Flow:

```text
edit source through public workspace tool
→ checkpoint
→ verify GitHub vibeeasy/dev exact commit SHA
→ verify one current snapshot candidate exists for that durable revision
→ record physical boot ID
→ destroy physical compute
→ ensure same Project
```

Assert:

```text
new physical boot ID
workspace ready
bootstrap_path == "project_snapshot"
project_snapshot_restore_ms > 0
git_hydrate_ms == 0
dependency_install_ms == 0
HEAD == exact durable checkpoint SHA
branch == vibeeasy/dev
origin correct
working tree clean
edited marker/source present
node_modules exists
dependency fingerprint still matches snapshot metadata
```

### Fallback correctness proof

Fault injection operates only on the test-owned Project's snapshot metadata/provider handle and must restore original state in `finally`.

Required cases:

```text
missing snapshot metadata
runtime-incompatible snapshot metadata
invalid/malformed backup handle
provider backup not-found/expired equivalent that can be safely injected
exact-revision mismatch/stale snapshot
```

For each case:

```text
destroy physical compute
→ ensure
→ assert bootstrap_path == "git_fallback"
→ assert workspace ready
→ HEAD/source/origin correct
```

Where dependencies are absent in the fallback generation, assert the dependency install phase occurred. Do not require non-zero install time in a case where the runtime legitimately reused an already-populated dependency state; classify using the actual canonical fields.

Failure injection must not mutate another Project/template or globally break R2/GitHub.

### Provider outage boundary

Do not revoke real shared credentials or disable the shared R2 bucket to simulate an outage.

Use a Project-scoped invalid/not-found backup handle to prove restore failure degrades to Git fallback. A global R2 outage is an operational/provider drill, not required for this task.

## Test structure — do not create one giant scenario

`workspace-cold-start.cloud.test.ts` should be organized into separately diagnosable tests/fixtures.

Target structure:

```text
describe("workspace cold-start cloud acceptance", () => {
  test("new Project uses verified template snapshot on first cold boot", ...)

  test("existing Project resumes exact checkpoint from project snapshot", ...)

  test.each(snapshotFaults)("snapshot fault %s falls back safely to Git", ...)

  test("project snapshot is materially faster than forced Git fallback", ...)
})
```

Shared setup helpers may create Project/auth/workspace fixtures, but each test owns its state and cleanup.

Do not make one failure prevent all remaining categories from producing useful diagnostics when they can be isolated safely.

## Implementation playbook

### Milestone 1 — Clean branch + deterministic cold/timing fixture

1. Rebase/compare against the Task-130-completed base.
2. Remove the experimental Docker/FUSE/runtime reconstruction and unrelated cleanup/publication edits listed above.
3. Keep/refine only test-cloud helpers genuinely needed by 127.
4. Implement one helper that performs:

```text
read current boot ID
→ destroy physical Project compute
→ workspace.ensure
→ read new boot ID
→ fetch canonical startup classification/timings
→ assert physical boot changed
```

5. If current telemetry is not queryable by the test harness, add the smallest internal-only `WorkspaceOperations` diagnostic described above.
6. Add focused deterministic tests for helper/diagnostic validation where applicable.

**Gate:** one cold-generation fixture can prove `boot_after != boot_before` and return canonical `bootstrap_path` without adding public API fields.

### Milestone 2 — Correctness + failure acceptance

Implement the separate tests in this order:

```text
A. new Project → template snapshot
B. checkpointed existing Project → project snapshot
C. missing snapshot → Git fallback
D. incompatible snapshot → Git fallback
E. invalid/not-found handle → Git fallback
F. stale revision mismatch → Git fallback
```

For each, assert durable Git source identity in addition to workspace readiness.

**Gate:** do not begin latency benchmarking until all correctness/fallback cases are green in real cloud. A benchmark of a path whose classification/source correctness is unproven is invalid.

### Milestone 3 — Performance evidence + sleepAfter decision

Benchmark only controlled, already-proven paths:

```text
existing Project valid project_snapshot
vs
same Project forced missing snapshot → git_fallback
```

Optionally report new-Project template-vs-fallback separately if the fixture can reset the one-time bootstrap claim cleanly without introducing artificial product behavior. Do not mutate production semantics solely to benchmark it.

Collect:

```text
minimum 10 samples/path
20 samples/path preferred when runtime/cost is reasonable
```

Do not call 5 samples a meaningful p95.

For each path record:

```text
sample_count
p50 ensure_total_ms
p95 ensure_total_ms
min/max
median phase breakdown:
  container_ready_ms
  git_policy_ms
  git_hydrate_ms
  dependency_install_ms
  project_snapshot_restore_ms/template_restore_ms
  dev_server_ready_ms
```

Exclude setup/destroy time from `ensure_total_ms`; separately record client-observed wall-clock ensure latency if useful.

After evidence, decide `sandboxSleepAfter`:

```text
retain current value
OR
change to an explicit value through EnvironmentConfig
```

Document:

```text
measured cold penalty
frequency/user-experience tradeoff
cost implication qualitatively unless actual billing evidence is available
chosen value and rationale
```

No hard release SLO is created by this task.

## Percentile calculation

Use one small deterministic percentile helper, tested locally.

For nearest-rank p95:

```text
sort ascending
rank = ceil(0.95 * n)
value = sorted[rank - 1]
```

Always report `n`; p95 without sample count is misleading.

## Known provider failure distinction

If a tiny Task-130 FUSE mount smoke passed but a realistic prepared snapshot restore fails, do not diagnose that as "FUSE unavailable" without evidence.

Classify the stage:

```text
archive create
R2 upload
R2 download
squashfuse lower mount
fuse-overlayfs merged mount
post-restore source/dependency validation
```

Check the pinned Sandbox SDK/release/issues for realistic-backup-size bugs before changing VibeEasy architecture.

**STOP CONDITION:** if the real provider violates the Task-130-proven runtime contract or the pinned SDK has a provider/runtime defect blocking backup restore, stop measurements and report the provider blocker with bounded diagnostics. Do not add alternate backup formats, manual FUSE packages, privileged flags, or fallback architecture inside Task 127.

## Cleanup / resource safety

Every cloud test run must own and clean its resources.

```text
- unique run identity;
- only mutate/delete the Project/repo/snapshot rows created for that run;
- use stable internal IDs, not names alone, for destructive provider actions;
- capture bounded safe diagnostics before cleanup on failure;
- cleanup in finally/equivalent;
- report cleanup failures separately;
- never hard-code a historical Container application ID or orphan ID into repository scripts.
```

## Verification ladder

Run deterministic validation before spending provider resources:

```bash
# focused tests for any fixture/internal-diagnostic code
<focused package/test command>

corepack pnpm check:architecture
corepack pnpm check
```

Then exact provider acceptance:

```bash
corepack pnpm test:cloud:run tests/cloud/workspace-cold-start.cloud.test.ts
```

If Task 130 added a separate FUSE smoke, that smoke should already be green and does not need to be repeated in every benchmark iteration.

Skipped/unconfigured provider tests are not a pass.

## Required evidence artifact

The cloud test should emit one bounded machine-readable summary at the end, for example:

```json
{
  "environment": "development",
  "sandbox_package_version": "...",
  "samples": {
    "project_snapshot": {
      "n": 20,
      "p50_ms": 0,
      "p95_ms": 0,
      "min_ms": 0,
      "max_ms": 0
    },
    "git_fallback": {
      "n": 20,
      "p50_ms": 0,
      "p95_ms": 0,
      "min_ms": 0,
      "max_ms": 0
    }
  },
  "phase_medians": {},
  "sleep_after": "..."
}
```

Do not include credentials, backup handles, source code, access tokens, database URLs, cookies, or private provider IDs.

## Documentation impact

Update only durable facts after measurements exist:

```text
docs/testing.md
- exact acceptance command and what it proves

cold-start/runtime architecture doc if one owns the operational behavior
- measured environment/date/sample count
- optimized vs fallback p50/p95
- chosen sleepAfter rationale
- known provider limitations
```

Do not document planned numbers before real execution.

## Acceptance criteria

- [ ] Task 130 is complete and its real-cloud FUSE mount smoke is green;
- [ ] experimental Docker/FUSE reconstruction and unrelated Task-127 branch changes are removed/moved to their owning tasks;
- [ ] cold fixture proves a new physical Linux boot generation for every measured sample;
- [ ] new Project first cold boot proves `bootstrap_path == template` with correct generated Project Git identity/source and no clone/install phases;
- [ ] existing Project cold boot proves `bootstrap_path == project_snapshot` with exact durable checkpoint SHA/source and no clone/install phases;
- [ ] missing, incompatible, invalid/not-found, and stale snapshot cases prove `bootstrap_path == git_fallback` and reach correct ready state;
- [ ] no public API was expanded solely to expose benchmark internals;
- [ ] optimized and forced-fallback performance each use at least 10 physical-cold samples, with `n`, p50, p95, min/max, and phase breakdown recorded;
- [ ] measured improvement is explicitly reported as material/not material without inventing an unsupported SLO;
- [ ] `sandboxSleepAfter` is explicitly retained or changed from measured evidence through canonical config ownership;
- [ ] focused deterministic checks and `corepack pnpm check` pass;
- [ ] exact real-cloud cold-start suite passes without skipped acceptance;
- [ ] cleanup completes or any cleanup failure is explicitly reported.

## Non-goals

```text
- no Docker/Sandbox OS/FUSE repair;
- no alternate snapshot provider/format;
- no warm pool or speculative prewarming;
- no public debugging/benchmark endpoint;
- no multi-region benchmark framework;
- no production SLO;
- no global R2 outage drill;
- no unrelated template-publication or orphan-cleanup tooling edits.
```

## Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- physical-cold proof:
- bootstrap classification source:
- source/Git correctness:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud evidence:
Performance evidence:
- environment/date:
- sample counts:
- project_snapshot p50/p95:
- git_fallback p50/p95:
- phase medians:
- measured improvement:
Sleep policy decision:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
