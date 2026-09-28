# Task 138 — Beta Git Workspace Cloud Acceptance

**Priority:** P0

## Task-size gate

One dominant outcome:

> Prove in real Cloudflare that the simplified beta workspace lifecycle reconstructs a Project from GitHub after physical Sandbox loss and preserves checkpointed source correctly.

This task does not benchmark cold-start optimization, does not use workspace backups, and does **not** own public preview DNS/TLS routing.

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
→ dev server becomes ready and serves recovered source
→ edited source remains present
```

Public preview routing is independently owned by Task 140.

## Why this is the beta acceptance boundary

GitHub is the durable development-source truth. Cloudflare Sandbox local filesystem is ephemeral. Closed beta needs to prove that losing compute does not lose checkpointed user source and that the normal rebuild path works.

It does **not** need to prove in this task:

```text
R2 workspace backup
FUSE restore
copy-on-write snapshot performance
backup corruption recovery
p50/p95 restore speed
sleepAfter tuning
public wildcard preview TLS
custom-domain DNS/Worker route
Browser Run
```

Workspace backup optimization belongs only to post-beta Task 139 if startup latency later warrants optimization.

Development preview custom-domain routing belongs to Task 140.

## Required context

Read:

```text
- tasks/135-beta-workspace-persistence-simplification.md
- tasks/136-beta-git-workspace-runtime-simplification.md completion report
- tasks/137-snapshot-publication-config-schema-cleanup.md completion report
- tasks/140-development-preview-custom-domain-routing.md for the separately owned preview blocker
- docs/testing.md
- tests/cloud/fixtures.ts
- apps/platform/src/sandbox/runtime.ts
- apps/platform/src/sandbox/workspace.ts
```

## Cloud acceptance design

Use one test file with one primary lifecycle test:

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
workspace MCP calls through public boundary
Cloudflare owned Sandbox cleanup
resource cleanup
failure diagnostics
```

Add only the minimum provider fixture needed to terminate/recreate the Project's physical Sandbox compute.

Do not make provider dashboard status a correctness source. The test needs only a supported way to destroy/replace compute and then observe that a subsequent normal workspace operation succeeds.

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
Git HEAD is repository vibeeasy/dev SHA
working tree usable
```

A preview URL may be returned, but this task does not navigate it.

Do not assert an exact cold-start duration.

### 3. Make a unique source edit

Write/edit one test-owned source file or bounded marker through the public workspace editing surface.

Use a unique run ID:

```text
VIBEEASY_CLOUD_RECOVERY_<runId>
```

Do not edit dependencies/lockfiles unless required by the source fixture.

### 4. Checkpoint

Call the public workspace checkpoint operation with a test-owned message.

Assert:

```text
checkpoint confirms success
workspace Git HEAD resolves to canonical 40-char SHA
GitHub vibeeasy/dev resolves to exactly that SHA
GitHub source at that SHA contains unique marker
```

The remote GitHub assertion is the durable checkpoint proof.

### 5. Destroy physical compute

Before destroy, create a test-owned ephemeral sentinel outside durable source:

```text
/tmp/vibeeasy-recovery-<runId>
```

Terminate only the Project Sandbox physical compute using the supported provider fixture.

Do not delete:

```text
Project PostgreSQL row
GitHub repository
ownership workspace
admission principal
```

### 6. Re-ensure through ordinary product path

Call workspace ensure again with no snapshot/backup manipulation.

Assert:

```text
workspace ready
HEAD == checkpoint SHA
branch == vibeeasy/dev
origin == Project repository
working tree clean
unique source marker exists
old /tmp sentinel absent
```

The missing sentinel is direct evidence that the previous physical filesystem was discarded rather than merely reusing a warm process.

### 7. Prove the recovered dev server serves recovered source

This task must prove more than "workspace.ensure returned ready", but it must not depend on public preview edge routing.

Use `workspace.exec` inside the recovered Sandbox to probe the local dev server on its canonical local port.

Preferred proof:

```bash
curl --fail --silent --show-error http://127.0.0.1:5173/
```

and, when the starter/Vite route supports it:

```bash
curl --fail --silent --show-error http://127.0.0.1:5173/src/App.tsx
```

Assert the local response is non-empty and the recovered source endpoint contains the unique marker when that endpoint is part of the starter's normal Vite behavior.

If Vite transforms/module routing changes, use the smallest stable local HTTP assertion that proves the dev server is actually serving the recovered Project. Do not weaken this to process existence alone.

### 8. Optional post-recovery write sanity

Perform one small write/read after recovery if useful to prove the reconstructed tree remains writable. Keep it bounded.

## Explicit separation from Task 140

A failure such as:

```text
ERR_SSL_VERSION_OR_CIPHER_MISMATCH
DNS NXDOMAIN
wildcard certificate mismatch
Worker route 404 for *.sandbox-dev.vibeeasy.dev
```

is **not owned by Task 138**.

Do not change preview DNS, certificates, host mapping or routing to make this test pass.

Task 140 owns the public edge path:

```text
sandbox-dev.vibeeasy.dev
*.sandbox-dev.vibeeasy.dev
```

Once Task 140 passes, dedicated preview/HMR/Browser Run tests prove the public preview surface.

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
local dev-server probe result
```

Never dump credentials/tokens/full env/unbounded logs.

## Intermittency policy

This is a beta release-critical cloud test, so intermittent failures must be classified rather than hidden behind arbitrary retries.

Allowed:

```text
one normal product-level retry only when production API already implements it
provider inspection to classify an external outage
```

Not allowed:

```text
repeat until green
fixed sleeps and hope
skip failed assertions as "flake"
turn Git/pnpm timeout failures into passes
```

## Commands

Deterministic prerequisite:

```bash
corepack pnpm check
```

Deploy development Platform:

```bash
corepack pnpm deploy:development -- --platform-only
```

Focused acceptance:

```bash
corepack pnpm test:cloud \
  tests/cloud/workspace-git-recovery.cloud.test.ts
```

The old snapshot cold-start suite must be absent.

## Success evidence

Record:

```text
Project created:
first ensure ready:
checkpoint SHA:
remote GitHub SHA verified:
compute destroyed:
second ensure ready:
recovered HEAD:
marker verified:
ephemeral sentinel absent:
local dev-server HTTP proof:
cleanup complete:
```

Timing is diagnostic only.

## Acceptance criteria

- [ ] deterministic `corepack pnpm check` passes;
- [ ] fresh Project first ensure succeeds through public product boundaries;
- [ ] checkpoint commit is verified durable on GitHub;
- [ ] physical Sandbox compute is discarded/replaced without deleting durable Project state;
- [ ] second ensure reconstructs `/workspace/project` from GitHub and reaches ready;
- [ ] recovered HEAD equals exact checkpoint SHA and marker is present;
- [ ] previous-generation ephemeral sentinel is absent;
- [ ] local dev server responds after recovery and serves the recovered Project/source;
- [ ] test cleans only resources it owns;
- [ ] no workspace backup/R2/FUSE setup or assertions are required;
- [ ] public preview TLS/DNS is not modified or used as Task-138 pass criterion;
- [ ] obsolete Task-127 acceptance suite is removed.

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
Ephemeral-state proof:
Local dev-server proof:
Failure diagnostics if any:
Cleanup proof:
Test runtime (diagnostic only):
Deviations:
Preview follow-up:
```

## Current evidence — 2026-09-28

A focused run already proved the core Git-recovery invariant:

```text
checkpoint SHA = 7560697aad1c199d036b8868445643f68add5b35
GitHub vibeeasy/dev = same SHA
physical Sandbox destroyed
new ensure recovered same SHA
branch = vibeeasy/dev
working tree clean
unique source marker present
old ephemeral sentinel absent
cleanup completed
```

The run then failed only while Chromium navigated the public Project preview host with `ERR_SSL_VERSION_OR_CIPHER_MISMATCH`.

That TLS failure predates Task 135 and is now explicitly routed to Task 140. Finish Task 138 by replacing the public-browser assertion with the local recovered dev-server proof above; do not reopen workspace persistence architecture.
