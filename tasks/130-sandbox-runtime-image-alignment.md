# Task 130 — Sandbox Runtime Image Alignment and FUSE Provider Proof

**Priority:** P0

## Task-size gate

This is one executable prerequisite with one dominant outcome:

> Make the deployed VibeEasy Sandbox inherit Cloudflare's supported Sandbox runtime image contract instead of reconstructing it manually, and prove that the deployed image can perform the FUSE mounts required by production backup restore.

This task is intentionally separate from Task 127. Task 127 measures workspace snapshot behavior; it must not also redesign the Sandbox image/runtime contract.

## Why now / dependency

Task 127's first real-cloud work exposed a runtime-image problem before meaningful cold-start acceptance could begin.

The experimental Task-127 branch changed `apps/platform/Dockerfile` to install `squashfs-tools`, `squashfuse`, `fuse-overlayfs`, and `fuse3` manually while continuing to copy only the Sandbox executable from Cloudflare's image. That is the wrong ownership boundary.

Cloudflare's Sandbox runtime owns more than the `/sandbox` executable. Current upstream Sandbox images configure the FUSE runtime, mount helpers, `/etc/fuse.conf`, `/etc/mtab`, and a known-good `fuse-overlayfs` implementation in addition to the Sandbox server itself. Production `restoreBackup()` then uses `squashfuse` + `fuse-overlayfs` for copy-on-write restore.

Task 130 must complete before Task 127 resumes.

Required queue:

```text
126 existing-project snapshot resume
  ↓
130 Sandbox runtime image alignment + FUSE provider proof
  ↓
127 cold-start correctness/performance acceptance
```

## Required context

Read before editing:

```text
- tasks/121-workspace-cold-start-acceleration.md
- tasks/127-workspace-cold-start-cloud-acceptance.md
- docs/external-dependency-research.md
- docs/testing.md
- docs/configuration.md
- apps/platform/Dockerfile
- apps/platform/package.json
- apps/platform/src/sandbox/container.ts
- apps/platform/src/sandbox/runtime.ts
- apps/platform/src/sandbox/backups.ts
- tests/cloud/**
```

Follow `docs/external-dependency-research.md` before changing the image.

## Verified research starting point — re-check before coding

Repository pin at task creation:

```text
@cloudflare/sandbox = 0.13.0-next.751.1
Cloudflare Sandbox image currently referenced = cloudflare/sandbox:0.13.0-next.751.1
```

Current official/upstream evidence establishes:

```text
- Cloudflare supports FUSE inside production Containers.
- Sandbox production backup restore uses squashfuse + fuse-overlayfs copy-on-write mounts.
- Cloudflare's Sandbox Docker image includes and configures the runtime dependencies required by that restore path.
- Cloudflare recommends extending the matching Sandbox image for custom Sandbox environments rather than copying only the Sandbox binary when the full supported runtime is desired.
- package/image versions must remain aligned, especially for preview/@next releases.
```

Re-check current official sources during implementation:

```text
https://developers.cloudflare.com/sandbox/configuration/dockerfile/
https://developers.cloudflare.com/sandbox/concepts/backup-restore/
https://developers.cloudflare.com/containers/examples/r2-fuse-mount/
https://developers.cloudflare.com/containers/configuration/rollouts/
https://github.com/cloudflare/sandbox-sdk/tree/main/packages/sandbox
```

Also inspect the exact pinned package/image where possible; current upstream source is evidence of the runtime contract, not permission to assume an arbitrary `main` commit is byte-for-byte identical to the pinned preview.

Record in the completion report:

```text
Dependency/capability: Cloudflare Sandbox custom image + backup restore
Pinned package/image:
Official docs/source checked:
Current supported mechanism:
FUSE guarantee/constraint:
Any preview-version discrepancy:
```

## Current implementation / starting map

### Correct existing application path

Keep these semantics:

```text
WorkspaceManager
→ CloudflareWorkspaceBackupStore
→ @cloudflare/sandbox createBackup()/restoreBackup()
→ R2 + Sandbox container backup service
```

Do not create a second VibeEasy backup implementation.

### Current Dockerfile problem

Before the experimental Task-127 branch, VibeEasy used approximately:

```dockerfile
FROM node:24.21.0-bookworm-slim
...
COPY --from=docker.io/cloudflare/sandbox:0.13.0-next.751.1 /container-server/sandbox /sandbox
ENTRYPOINT ["/sandbox"]
```

The experimental branch then added distro FUSE packages on top:

```text
squashfs-tools
squashfuse
fuse-overlayfs
fuse3
```

This is not the target architecture. It makes VibeEasy responsible for reconstructing Cloudflare's Linux/runtime contract and can silently diverge from the exact Sandbox version.

## Locked architecture

```text
Cloudflare owns:
- Sandbox server runtime
- FUSE userspace runtime required by Sandbox backup restore
- squashfs mount runtime
- overlay implementation/version expected by Sandbox
- required Linux/FUSE image configuration
- upstream ENTRYPOINT/runtime startup contract

VibeEasy owns:
- VibeEasy-required package manager/tooling layered on the Sandbox image
- project/template snapshot policy
- Git source-of-truth/fallback behavior
- R2 credentials/configuration
- workspace lifecycle and measurements
```

### Required image shape

The final image must extend the **matching Cloudflare Sandbox image directly**.

Target shape:

```dockerfile
FROM docker.io/cloudflare/sandbox:<EXACT SAME VERSION AS @cloudflare/sandbox>

# Add only VibeEasy-owned runtime additions that are actually required.
# Example: install/pin pnpm used by generated Projects.

WORKDIR /workspace
RUN mkdir -p /workspace/project

EXPOSE 5173

# Do not override the upstream ENTRYPOINT.
```

The implementing agent must inspect the pinned image before deciding the exact pnpm installation command. Do not assume Corepack availability if the image does not provide it.

### Template-neutral image

Remove starter-template dependency prefetching from the runtime image:

```text
COPY templates/starter/pnpm-lock.yaml ...
pnpm fetch starter dependencies into /pnpm/store
```

Prepared template/project snapshots now own dependency acceleration. The runtime image must not grow a dependency cache for every future template.

Git fallback may be slower than the snapshot path; Task 127 measures that intentionally.

## Bad code / experimental changes to remove

Task 130 explicitly owns removal of the failed runtime reconstruction attempt.

From the in-flight Task-127 branch or equivalent current code, remove/revert:

```text
apps/platform/Dockerfile
- manual apt ownership of squashfuse/fuse-overlayfs/fuse3 solely to reconstruct Cloudflare Sandbox
- `test -x` build checks presented as proof that FUSE works
- copying only `/container-server/sandbox` into a separately owned Node base image
- custom Sandbox ENTRYPOINT override
- starter-template pnpm-store prefetch
```

Update docs that currently claim:

```text
"our custom image must supply squashfuse/fuse-overlayfs because it copies only the Sandbox server binary"
```

That statement becomes false once the supported base image is inherited.

Do not preserve a manual-package fallback "just in case". There must be one runtime ownership model.

## Configuration and version ownership

Do not create a new environment variable for the Sandbox image version.

The package/image version is a build-time compatibility invariant, not an operator runtime knob.

Add a small deterministic architecture check so future upgrades cannot accidentally drift:

```text
apps/platform/package.json @cloudflare/sandbox exact version
                ==
apps/platform/Dockerfile cloudflare/sandbox image tag
```

The check must also reject the old architecture where the Dockerfile copies only the Sandbox binary from a matching image while running a different base image.

Place this check in the existing architecture/convention checking path rather than creating a new framework.

## Scope

Includes:

```text
1. align `apps/platform/Dockerfile` to inherit the matching Cloudflare Sandbox image;
2. remove VibeEasy-owned reconstruction of the Cloudflare FUSE runtime;
3. keep only necessary VibeEasy additions (for example pinned pnpm/project workdir);
4. add deterministic package/image version-alignment enforcement;
5. add one focused real-cloud FUSE runtime smoke test;
6. update the durable docs that describe Sandbox image/FUSE ownership.
```

### Expected to change

```text
apps/platform/Dockerfile
existing architecture/convention check + focused test
one focused tests/cloud Sandbox-runtime smoke test
docs/local-development.md and/or docs/testing.md where current runtime ownership is described
```

### Do not change

```text
WorkspaceManager snapshot-selection logic
CloudflareWorkspaceBackupStore semantics
R2 credential model
Project/template database model
checkpoint durability ordering
public MCP/REST schemas
sandbox sleepAfter policy
Task-127 benchmark/fault matrix
```

If completing this task requires redesigning backup metadata or project bootstrap, stop: that is evidence that the provider/runtime assumption is not isolated as expected.

## Engineering proof obligations

### Deterministic image contract

Prove locally/repository-side:

```text
- Cloudflare Sandbox package and image tag are exactly aligned;
- Dockerfile extends that image as its runtime base;
- VibeEasy does not copy only the Sandbox binary into a separately reconstructed OS image;
- upstream ENTRYPOINT is inherited;
- starter-specific dependency prefetch is absent.
```

### Real-cloud FUSE contract

The cloud smoke must prove actual **mount behavior**, not binary presence.

On a genuinely deployed Sandbox container, through the existing workspace execution path:

```text
1. verify `/dev/fuse` exists as a usable character device;
2. verify the exact helpers required by the pinned backup service exist;
3. create a tiny source directory + sentinel file;
4. create a squashfs archive with mksquashfs;
5. mount it with squashfuse;
6. read the sentinel through the squashfuse mount;
7. create lower/upper/work/merged directories;
8. mount fuse-overlayfs over the squashfuse lower layer;
9. read the lower sentinel through the merged mount;
10. write a new file through the merged mount and verify the writable upper layer receives it;
11. unmount overlay then squashfuse using fusermount3;
12. clean only the test-owned temporary directory in `finally`/trap logic.
```

Use a unique `/tmp/vibeeasy-fuse-<run-id>` path. Do not touch `/workspace/project` for the mount experiment itself.

The test may call a static `bash -lc` script through `workspace.exec` if that is the smallest way to exercise mount tools. No user-controlled value may be interpolated into that script except a validated/generated test token.

### What does NOT count as proof

These are diagnostics only:

```text
apt package installed
`which squashfuse`
`test -x /usr/bin/squashfuse`
Docker build success
local `wrangler dev` restore
Cloudflare deploy command returning success
```

They do not prove `/dev/fuse` or mount capability in a real Cloudflare Container.

## Implementation playbook

### Milestone 1 — Restore the supported image boundary

1. Re-check the pinned package/image version and official Dockerfile guidance.
2. Replace the Node-base + copied-Sandbox-binary model with `FROM cloudflare/sandbox:<matching-version>`.
3. Remove manual FUSE/squashfs package reconstruction and custom ENTRYPOINT.
4. Remove starter-specific dependency prefetch.
5. Add only VibeEasy-owned additions required by actual workspace code (for example exact pnpm version).
6. Build locally if Docker is available.

**Gate:** do not proceed if the matching upstream image cannot provide required VibeEasy tooling without reconstructing its runtime. Surface that as a provider/version conflict instead.

### Milestone 2 — Prevent future version drift

1. Extend the existing architecture/convention check.
2. Parse the exact `@cloudflare/sandbox` dependency from `apps/platform/package.json`.
3. Parse the Cloudflare Sandbox base-image tag from `apps/platform/Dockerfile`.
4. Fail on mismatch, missing direct Sandbox base, copied-binary runtime architecture, or an overridden Sandbox ENTRYPOINT.
5. Add focused deterministic test coverage for the check.

**Gate:** focused check/test and `corepack pnpm check:architecture` must pass.

### Milestone 3 — Real-cloud FUSE smoke

1. Deploy the development Platform/Sandbox image using the **current officially supported rollout mechanism** that targets the new image immediately/full rollout where available.
2. Do not assume deploy completion means every old physical instance is gone; inspect the current rollout/instance evidence using current Wrangler/provider tooling.
3. Force a fresh physical Sandbox generation.
4. Run the mount smoke above through the normal workspace execution path.
5. Record safe diagnostics and clean test resources.

**STOP CONDITION:** if the mount smoke fails while the deployed image directly inherits the matching Cloudflare Sandbox image, stop. Do **not** add apt packages, privileged flags, alternate mount implementations, Docker capabilities, or backup workarounds inside this task. Capture the diagnostics below and classify it as a Cloudflare/pinned-preview provider issue for explicit human/provider follow-up.

## Required diagnostics on provider failure

Capture safely:

```text
@cloudflare/sandbox package version
Cloudflare Sandbox image tag
Cloudflare Container application/image/instance version evidence
fresh physical boot ID
`test -c /dev/fuse` result
`ls -l /dev/fuse` (no secrets)
mksquashfs version
squashfuse version
fuse-overlayfs version
fusermount3 version
first failing mount command exit code/stderr
Cloudflare/Sandbox error code/message
```

Do not dump Worker secrets, R2 credentials, customer source, or unbounded logs.

## Tests

Deterministic:

```bash
# focused architecture check/test
<existing focused command>

corepack pnpm check:architecture
corepack pnpm check
```

Provider:

```bash
# exact focused cloud smoke command added by this task
corepack pnpm test:cloud:run tests/cloud/sandbox-runtime-fuse.cloud.test.ts
```

If the repository's canonical command/path differs after inspection, use it and update this task's completion report. A skipped/unconfigured provider smoke is not a pass.

## Acceptance criteria

- [ ] `apps/platform/Dockerfile` directly extends the exact Cloudflare Sandbox image matching the pinned `@cloudflare/sandbox` package;
- [ ] upstream Sandbox ENTRYPOINT/runtime ownership is preserved;
- [ ] VibeEasy no longer reconstructs the Cloudflare FUSE runtime with manual distro packages;
- [ ] starter-template dependency prefetch is removed from the runtime image;
- [ ] deterministic architecture enforcement prevents package/image drift and copied-binary regression;
- [ ] a fresh real Cloudflare Sandbox proves actual squashfuse + fuse-overlayfs read/write mount behavior through `/dev/fuse`;
- [ ] failure diagnostics/STOP rule are documented and no provider workaround is added if the supported base image itself cannot mount FUSE;
- [ ] focused tests, `corepack pnpm check:architecture`, and `corepack pnpm check` pass;
- [ ] docs describe Cloudflare as owner of the Sandbox OS/FUSE runtime and VibeEasy as a thin extension.

## Non-goals

```text
- no R2 backup benchmarking;
- no cold-start p50/p95 collection;
- no snapshot fallback matrix;
- no sleepAfter tuning;
- no warm pools/prewarming;
- no alternative backup format/provider;
- no public diagnostic API.
```

## Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- image/package compatibility invariant:
- bad runtime reconstruction removed:
Research:
Tests:
Provider/cloud evidence:
Failure/recovery evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
