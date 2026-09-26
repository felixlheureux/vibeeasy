# Task 121 — Workspace Cold-Start Acceleration — Parent Plan

**Priority:** P0

> **Parent plan — do not assign this file as one coding-agent implementation task.**
>
> This objective spans Cloudflare backup infrastructure, project-template selection, template snapshot publication, new-project bootstrap, existing-project checkpoint/restore, and real-cloud performance validation. Those are independently reviewable outcomes with different failure models, so they must remain separate executable tasks under `TEMPLATE.md`.

## Goal

Make development workspaces resume from prepared Cloudflare-backed filesystem snapshots instead of repeatedly paying `git clone` + dependency installation on every physical cold container generation, while keeping GitHub as the durable source of truth and making project templates an explicit extensible product concept.

Target model:

```text
Cloudflare runtime image
= template-neutral execution environment
= Sandbox + Node + pnpm + git + VibeEasy runtime tools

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
  → restore to /workspace/project
  → attach/verify generated Project Git identity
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

## Verified external basis — September 26, 2026

Official Cloudflare documentation currently establishes:

```text
- Sandbox `createBackup()` snapshots an allowed directory to R2 and returns a serializable `DirectoryBackup` handle.
- `restoreBackup()` restores that handle; production uses a squashfs/FUSE copy-on-write overlay.
- restored mounts disappear when the physical container sleeps/restarts, so the handle must be stored durably and restored again.
- Cloudflare explicitly positions backup/restore as the way to avoid repeating expensive git clone + npm install setup.
- backup TTL defaults to 3 days unless explicitly set; R2 lifecycle cleanup is separate.
- generated caches such as node_modules/.vite must be excluded or removed because overlay cross-device renames can fail with EXDEV.
- Sandbox SDK 1.0 preview (`@cloudflare/sandbox@next`) retains storage and backup functionality, but implementation must still inspect the exact pinned package/types before coding.
- Containers use globally distributed/pre-fetched images; cold starts are often ~1–3s but depend on image size and entrypoint work.
```

Official GitHub documentation establishes that repositories generated from a template start with their own single commit/history rather than sharing the template repository's Git history. Therefore a template filesystem snapshot must not carry the template repository's `.git` identity into a generated Project.

Authoritative references to re-check in executable tasks:

```text
https://developers.cloudflare.com/sandbox/api/backups/
https://developers.cloudflare.com/sandbox/guides/backup-restore/
https://developers.cloudflare.com/sandbox/concepts/backup-restore/
https://developers.cloudflare.com/sandbox/1-0-preview/
https://developers.cloudflare.com/sandbox/1-0-preview/lifecycle/
https://developers.cloudflare.com/containers/concepts/architecture/
https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-repository-from-a-template
```

## Current repository facts

Current cold path in `apps/platform/src/sandbox/workspace.ts` is:

```text
physical container becomes available
→ configure scoped GitHub access
→ GitManager.hydrateWorkspace()
→ git clone when /workspace/project/.git is absent
→ pnpm install when node_modules/fingerprint is not ready
→ start pnpm dev
→ wait for port 5173
```

Current Docker image pre-fetches starter packages into `/pnpm/store`, but it does not preserve an installed starter working tree/node_modules across physical container replacement.

Current configuration uses one `GITHUB_STARTER_TEMPLATE`; project creation always generates from that single GitHub template. The data model does not yet store template identity/version on Projects.

No `BACKUP_BUCKET`/Sandbox backup storage integration currently exists in the repository.

## Locked decisions / invariants

```text
- Do NOT create one Cloudflare container image per project template.
- Keep the runtime image template-neutral and reasonably small.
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
6. [`127-workspace-cold-start-cloud-acceptance.md`](127-workspace-cold-start-cloud-acceptance.md) — prove new/existing cold paths in real Cloudflare, quantify latency improvement, verify failure fallback, and tune the interactive sleep policy from evidence.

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
127 real-cloud cold-start acceptance
```

Tasks 125 and 126 use the same backup primitive but intentionally remain separate because new-project restore has template/Git-identity semantics while existing-project restore has checkpoint/exact-revision durability semantics.

## Parent completion condition

Task 121 is complete only when Tasks **122–127** are complete and all are true:

```text
- new Projects may choose an explicit template; omitted selection resolves to starter;
- template selection is stored as an immutable template version on the Project;
- template snapshots are versioned, validated, and published independently of the runtime image;
- a normal new-Project cold boot does not require clone + pnpm install when its template snapshot is valid;
- a normal existing-Project cold boot does not require clone + pnpm install when its exact-revision snapshot is valid;
- stale/missing/expired/corrupt/incompatible snapshots safely fall back to GitHub + install;
- GitHub remains durable source truth and PostgreSQL remains control-plane truth;
- real-cloud evidence demonstrates materially improved cold-start latency and records p50/p95 timings;
- corepack pnpm check remains green.
```

Do not implement this parent directly.