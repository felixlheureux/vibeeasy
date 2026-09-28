# Task 138 — Beta Git Workspace Cloud Acceptance

**Priority:** P0

## Task-size gate

One dominant outcome:

> Prove in real Cloudflare that the simplified beta workspace lifecycle reconstructs a Project from GitHub after physical Sandbox loss and preserves checkpointed source correctly.

This task does not benchmark cold-start optimization and does not use workspace backups.

## Goal

Replace Task-127's broad snapshot/FUSE/performance suite with one small release-critical real-cloud proof of the architecture beta actually ships.

The scenario must prove:

```text
create Project
→ ensure workspace ready
→ edit source
→ checkpoint/push
→ verify durable GitHub SHA/source
→ destroy physical Sandbox compute
→ ensure workspace again
→ Git rehydrates exact checkpoint
→ dependencies install as needed
→ dev server/preview becomes ready
→ edited source remains present
```

## Why this is the beta acceptance boundary

GitHub is the durable development-source truth. Cloudflare Sandbox local filesystem is ephemeral. Closed beta needs to prove that losing compute does not lose checkpointed user source and that the normal rebuild path works.

It does **not** need to prove:

```text
R2 workspace backup
FUSE restore
copy-on-write snapshot performance
backup corruption recovery
p50/p95 restore speed
sleepAfter tuning
```

Those belong only to post-beta Task 139 if startup latency later warrants optimization.

## Required context

Read:

```text
- tasks/135-beta-workspace-persistence-simplification.md
- tasks/136-beta-git-workspace-runtime-simplification.md completion report
- tasks/137-snapshot-publication-config-schema-cleanup.md completion report
- docs/testing.md
- tests/cloud/fixtures.ts
- current cloud auth/Project/preview acceptance helpers
- apps/platform/src/sandbox/runtime.ts
- apps/platform/src/sandbox/workspace.ts
```

## Cloud acceptance design

Prefer one test file with one primary lifecycle test:

```text
tests/cloud/workspace-git-recovery.cloud.test.ts
```

Do not resurrect `workspace-cold-start.cloud.test.ts` fault matrices.

### Fixture ownership

Use existing `CloudAcceptanceWorld`/provider fixtures for:

```text
admission/auth
Project create
GitHub repository assertion
workspace MCP/REST calls through public boundary
Cloudflare owned Sandbox cleanup
resource cleanup
failure diagnostics
```

Add only the minimum new fixture needed to terminate/recreate the Project's physical Sandbox compute.

Do not make provider dashboard status a correctness source. The test needs only a supported way to destroy/replace compute and then observe that a subsequent normal workspace operation succeeds.

If the Sandbox SDK/runtime exposes a supported `destroy()` path already used by repository code/tests, use it through the narrow provider fixture.

## Test scenario — exact steps

### 1. Create a fresh Project

Create through the public Projects surface using the default `starter` template.

Record:

```text
project public ID
GitHub repository identity
initial remote vibeeasy/dev SHA
```

### 2. First ensure

Call the ordinary public workspace ensure path.

Assert:

```text
workspace status ready
preview URL issued
Git HEAD is the repository's vibeeasy/dev SHA
working tree is usable
```

Do **not** assert an exact cold-start duration.

### 3. Make a unique source edit

Write/edit one test-owned source file or a bounded marker in an existing starter file through the public workspace editing surface.

Use a unique run ID so stale provider state cannot accidentally satisfy the assertion.

Example semantic marker:

```text
VIBEEASY_CLOUD_RECOVERY_<runId>
```

Do not edit generated lockfiles/dependencies for this acceptance unless source editing requires it.

### 4. Checkpoint

Call the public workspace checkpoint operation with a test-owned message.

Assert:

```text
checkpoint confirms success; workspace Git HEAD resolves to a canonical 40-char commit SHA
GitHub vibeeasy/dev resolves to exactly that SHA
GitHub source at that SHA contains the unique marker
```

The public checkpoint result is `{ checkpointed: true }`; it intentionally does not expose Git provider state. Resolve HEAD through `workspace.exec`, then compare it with GitHub. The remote GitHub assertion is the durable checkpoint proof.

### 5. Destroy physical compute

Terminate the Project Sandbox's physical compute using the supported test/provider path.

The test must not delete:

```text
Project PostgreSQL row
GitHub repository
ownership workspace
admission principal
```

Only ephemeral compute is removed.

If the provider exposes physical boot/instance identity, record it for diagnostics, but do not make undocumented identity behavior the sole pass criterion.

### 6. Re-ensure through the ordinary product path

Call workspace ensure again with no snapshot/backup manipulation.

Expected implementation path is ordinary Git hydrate + dependency install.

Assert:

```text
workspace ready
HEAD == checkpoint SHA
branch == vibeeasy/dev
origin points to the Project repository
working tree is clean before any post-recovery test write
unique source marker exists
preview/dev server responds
```

The test should prove a real new compute recovery rather than merely reusing the warm process. Use the supported destroy/replacement semantics available in the current Sandbox runtime/test fixture.

### 7. Optional post-recovery edit sanity

Perform one small write/read after recovery to prove the reconstructed working tree remains writable.

This is useful but must not grow into another full editor acceptance suite.

## Diagnostics

On failure, capture bounded safe information before cleanup:

```text
run ID
Project public ID
GitHub repository
expected checkpoint SHA
observed remote SHA
workspace state/status
provider instance/boot identity if available
which lifecycle phase failed
bounded Platform/Sandbox error message
```

Never dump:

```text
GitHub private key
Sandbox secret
OAuth tokens
full environment
unbounded customer source/logs
```

## Intermittency policy

This is a beta release-critical cloud test, so intermittent failures must be classified rather than hidden behind arbitrary retries.

Allowed:

```text
one normal product-level retry only when the production API itself documents/implements that retry behavior
provider inspection to classify a transient provider outage
```

Not allowed:

```text
repeat test N times until green
sleep 30 seconds and hope
skip failed assertions under CI/provider flake labels
turn Git/pnpm timeout failures into passes
```

If the provider is experiencing an external outage, record that run as unavailable—not passed—and rerun in a healthy environment later.

## Commands

Deterministic prerequisite:

```bash
corepack pnpm check
```

Deploy development Platform through the canonical repository deployer:

```bash
corepack pnpm deploy:development -- --platform-only
```

Run only this acceptance test first:

```bash
corepack pnpm test:cloud \
  tests/cloud/workspace-git-recovery.cloud.test.ts
```

If `test:cloud` wrapper syntax changes during Tasks 136/137, use the canonical current command and update this task's completion report.

The old snapshot cold-start suite must be absent; do not run it as part of the beta gate.

## Success evidence

Record a compact timeline:

```text
Project created:
first ensure ready:
checkpoint SHA:
remote GitHub SHA verified:
compute destroyed:
second ensure ready:
recovered HEAD:
marker verified:
preview verified:
cleanup complete:
```

Timing may be recorded diagnostically, but there is no p50/p95 or startup SLO in this task.

## Acceptance criteria

- [ ] deterministic `corepack pnpm check` passes before cloud execution;
- [ ] fresh Project first ensure succeeds through public product boundaries;
- [ ] checkpoint commit is verified as durable on GitHub;
- [ ] physical Sandbox compute is actually discarded/replaced without deleting durable Project state;
- [ ] second ensure reconstructs `/workspace/project` from GitHub and reaches ready;
- [ ] recovered HEAD equals the exact checkpoint SHA and source marker is present;
- [ ] preview/dev server works after recovery;
- [ ] test cleans only resources it owns;
- [ ] no workspace backup/R2/FUSE setup or assertions are required;
- [ ] the obsolete Task-127 acceptance suite is removed.

## Completion report

Report exactly:

```text
Deterministic prerequisite:
Deployment:
Cloud test command:
Project/repository:
Checkpoint SHA:
Compute replacement evidence:
Recovered SHA/source proof:
Preview proof:
Failure diagnostics if any:
Cleanup proof:
Test runtime (diagnostic only):
Deviations:
```

## Notes

The focused run proved the Git recovery path: GitHub held checkpoint 7560697aad1c199d036b8868445643f68add5b35, the Sandbox was destroyed, and a new ensure restored the same SHA on vibeeasy/dev with a clean tree and no ephemeral sentinel. The remaining failure is preview TLS: Chromium received ERR_SSL_VERSION_OR_CIPHER_MISMATCH for the Project preview host. The fixture cleanup completed. I’m recording that as an unmet release gate.
