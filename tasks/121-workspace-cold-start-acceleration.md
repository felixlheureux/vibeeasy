# Task 121 — Workspace Cold-Start Acceleration — Parent Plan

**Priority:** P0

> **Parent plan — do not assign this file as one coding-agent implementation task.**
>
> This objective spans Cloudflare backup infrastructure, project-template selection, template snapshot publication, new-project bootstrap, existing-project checkpoint/restore, Sandbox runtime-image compatibility, and real-cloud performance validation. Those are independently reviewable outcomes with different failure models, so they must remain separate executable tasks under `TEMPLATE.md`.

## Goal

Make development workspaces resume from prepared Cloudflare-backed filesystem snapshots instead of repeatedly paying `git clone` + dependency installation on every physical cold container generation, while keeping GitHub as the durable source of truth and making project templates an explicit extensible product concept.

Target model:

```text
Cloudflare Sandbox runtime image
= provider-owned supported execution/runtime contract
= Sandbox server + required Linux/FUSE backup runtime

VibeEasy runtime extension
= thin template-neutral layer
= pinned project tooling such as pnpm + VibeEasy workspace defaults

Project template snapshot
= immutable prepared filesystem for one template version
= source + installed dependencies
= no project Git identity

Project workspace snapshot
= prepared filesystem for one concrete Project revision
= acceleration/cache only
= never source truth

GitHub
= durable source truth
```

Cold boot selection:

```text
new Project
  → selected immutable TemplateVersion snapshot
  → restore to staging path
  → attach/verify generated Project Git identity
  → materialize /workspace/project
  → start dev server

existing Project
  → latest valid ProjectWorkspaceSnapshot for durable vibeeasy/dev revision
  → restore to /workspace/project
  → verify source/runtime compatibility
  → start dev server

missing/invalid/expired/incompatible snapshot
  → existing Git hydrate + pnpm install fallback
  → workspace remains correct
```

## Verified external basis — September 27, 2026

Official Cloudflare documentation/current upstream behavior currently establishes:

```text
- Sandbox `createBackup()` snapshots an allowed directory to R2 and returns a serializable backup handle.
- production `restoreBackup()` uses squashfs + FUSE copy-on-write mounting; local Wrangler behavior is not equivalent proof of that path.
- restored mounts disappear when the physical container sleeps/restarts, so the handle must be stored durably and restored again.
- Cloudflare explicitly positions backup/restore as the way to avoid repeating expensive git clone + dependency install setup.
- generated caches such as node_modules/.vite must be excluded/removed because overlay filesystem behavior can conflict with Vite rename operations.
- Cloudflare supports FUSE in production Containers.
- the Sandbox runtime image owns more than the Sandbox executable: current upstream images include/configure FUSE helpers and runtime assumptions required by backup restore.
- custom Sandbox environments should extend the matching Cloudflare Sandbox image when they need the supported Sandbox runtime rather than copying only the Sandbox executable into an independently reconstructed OS image.
- package/image versions must remain aligned, especially for preview/@next releases.
- Containers use globally distributed/pre-fetched images; cold starts vary with image size, placement, and entrypoint work.
```

Official GitHub documentation establishes that repositories generated from a template start with their own commit/history rather than sharing the template repository's Git history. Therefore a template filesystem snapshot must not carry the template repository's `.git` identity into a generated Project.

Authoritative references to re-check in executable tasks:

```text
https://developers.cloudflare.com/sandbox/api/backups/
https://developers.cloudflare.com/sandbox/guides/backup-restore/
https://developers.cloudflare.com/sandbox/concepts/backup-restore/
https://developers.cloudflare.com/sandbox/configuration/dockerfile/
https://developers.cloudflare.com/containers/examples/r2-fuse-mount/
https://developers.cloudflare.com/containers/configuration/rollouts/
https://developers.cloudflare.com/containers/concepts/architecture/
https://github.com/cloudflare/sandbox-sdk/tree/main/packages/sandbox
https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-repository-from-a-template
```

## Current architecture decisions

```text
- Do NOT create one Cloudflare container image per project template.
- Extend the exact matching Cloudflare Sandbox image; do not reconstruct its OS/FUSE runtime by copying only the Sandbox binary.
- Keep the VibeEasy runtime extension template-neutral and reasonably small.
- Do not put starter/template dependency caches into the runtime image once prepared snapshots own dependency acceleration.
- Project templates are explicit VibeEasy resources/configuration, not hidden GitHub literals.
- `starter` is the first/default template, but the model must support additional templates without schema redesign.
- template versions are immutable once published.
- a Project records the exact template version selected at creation.
- template snapshots never contain the template repository's `.git` directory/project identity.
- existing Project snapshots correspond to an exact durable Project development revision.
- GitHub remains source truth; snapshot restore is an optimization and may always fall back to Git hydrate + dependency install.
- PostgreSQL remains control-plane truth for Project/template/snapshot metadata.
- Cloudflare/R2 backup handles/provider IDs remain internal.
- snapshot/runtime compatibility is explicit and versioned; never blindly restore across incompatible runtime generations.
- exclude/remove `node_modules/.vite` from restored snapshots before Vite starts.
- snapshot creation must not weaken checkpoint durability: Git commit/push/remote verification succeeds before a Project snapshot becomes current.
- an R2/backup outage must degrade performance, not make Projects inaccessible when GitHub is healthy.
- Task 114 filesystem-safety findings still apply; this optimization does not bypass that audit.
```

## Executable child tasks

1. [`122-sandbox-backup-storage-foundation.md`](122-sandbox-backup-storage-foundation.md) — add the least-privilege R2/Sandbox backup infrastructure and a narrow VibeEasy backup port, with exact pinned-SDK verification.
2. [`123-project-template-catalog-and-selection.md`](123-project-template-catalog-and-selection.md) — add an extensible template catalog/version model and optional `template` selection on project creation; `starter` remains default.
3. [`124-template-workspace-snapshot-publication.md`](124-template-workspace-snapshot-publication.md) — build/publish immutable prepared template snapshots from exact template source revisions and atomically activate verified versions.
4. [`125-new-project-template-snapshot-bootstrap.md`](125-new-project-template-snapshot-bootstrap.md) — cold-bootstrap newly created Projects from their recorded template snapshot without importing template Git identity, with correctness fallback.
5. [`126-existing-project-workspace-snapshot-resume.md`](126-existing-project-workspace-snapshot-resume.md) — create a Project snapshot after durable checkpoint and restore the latest valid exact-revision snapshot on later cold generations.
6. [`130-sandbox-runtime-image-alignment.md`](130-sandbox-runtime-image-alignment.md) — align VibeEasy's deployed Sandbox image with Cloudflare's supported matching runtime image and prove real `/dev/fuse` squashfuse + fuse-overlayfs mount behavior before benchmarking.
7. [`127-workspace-cold-start-cloud-acceptance.md`](127-workspace-cold-start-cloud-acceptance.md) — after Task 130 passes, prove new/existing cold paths in real Cloudflare, verify failure fallback, quantify p50/p95 improvement with canonical startup timings, and tune the interactive sleep policy from evidence.

## Required order

```text
122 backup/storage foundation
  ↓
123 template catalog + create selection
  ↓
124 template snapshot publication
  ↓
125 new-project snapshot bootstrap
  ↓
126 existing-project snapshot resume
  ↓
130 Sandbox runtime image alignment + real FUSE mount proof
  ↓
127 real-cloud cold-start correctness/performance acceptance
```

Tasks 125 and 126 use the same backup primitive but intentionally remain separate because new-project restore has template/Git-identity semantics while existing-project restore has checkpoint/exact-revision durability semantics.

Task 130 is intentionally separate from Task 127 because provider/runtime-image compatibility has a different failure model from cold-start correctness/performance. If Task 130's supported Cloudflare base image cannot perform the documented FUSE mount contract, stop and treat that as a provider/pinned-preview blocker rather than adding runtime hacks inside Task 127.

## Parent completion condition

Task 121 is complete only when Tasks **122–126, 130, and 127** are complete and all are true:

```text
- new Projects may choose an explicit template; omitted selection resolves to starter;
- template selection is stored as an immutable template version on the Project;
- template snapshots are versioned, validated, and published independently of the runtime image;
- the VibeEasy Sandbox directly extends the exact matching Cloudflare Sandbox image instead of reconstructing its FUSE runtime;
- real Cloudflare proves the supported Sandbox image can perform the FUSE mounts required by production restore;
- a normal new-Project cold boot does not require clone + pnpm install when its template snapshot is valid;
- a normal existing-Project cold boot does not require clone + pnpm install when its exact-revision snapshot is valid;
- stale/missing/expired/corrupt/incompatible snapshots safely fall back to GitHub + install;
- GitHub remains durable source truth and PostgreSQL remains control-plane truth;
- real-cloud evidence demonstrates and quantifies the optimized-vs-fallback cold-start behavior with truthful bootstrap classification and p50/p95 timings;
- sandbox sleep policy is explicitly retained/changed from measured evidence;
- corepack pnpm check remains green.
```

Do not implement this parent directly.
