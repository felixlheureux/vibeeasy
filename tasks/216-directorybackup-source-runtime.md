# Task 216 — DirectoryBackup Project Capture and Atomic Restore Runtime

**Priority:** P0  
**Status:** Completed 2026-10-04. Task 217 is next; no checkpoint pairing, Project creation or cloud rollout changed.  
**Parent:** [214](214-r2-source-durability-github-removal.md)  
**Depends on:** [215](215-directorybackup-source-persistence.md)

## Task-size gate — must pass before implementation

One runtime outcome:

```text
capture a stable /workspace/project backup after local Git checkpoint preparation
and atomically restore that backup into a cold Project workspace
using DirectoryBackup, with no Git remote
```

Do not change HeadlessIdeService checkpoint orchestration or Project creation in this task.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Inspect:

```text
apps/platform/src/sandbox/git.ts
apps/platform/src/sandbox/workspace.ts
apps/platform/src/sandbox/ide-runtime.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/sandbox/project-sandbox.ts
apps/platform/Dockerfile
templates/starter/.gitignore
Task 215 DirectoryBackup provider seam
```

Current GitManager mixes local Git preparation with GitHub hydrate/publish.

This task extracts the local-only source checkpoint/validation behavior and connects it to DirectoryBackup.

## B. Known-good supported behavior

DirectoryBackup:

```text
backup()
→ reads directory without following symlinks
→ includes .git unless excluded
→ preserves regular files/dirs/links/permissions/mtime
→ is consistent only when no process writes during backup

restore()
→ verifies size + SHA-256
→ extracts beside target
→ atomic rename replacement
→ failure before replacement leaves target unchanged
→ repeated restore of same record converges
```

VibeEasy local Git:

```text
git add -A
git commit if dirty
exact HEAD
clean status validation
```

## C. State/race/retry model

Capture sequence must prove stable source:

```text
Project lease held by caller
controlled source writers quiesced by caller
git add/commit
verify exact HEAD + clean worktree
DirectoryBackup.backup(/workspace/project)
verify HEAD + clean worktree again
→ only then accept backup as representing that Git commit
```

If source becomes dirty/HEAD changes during backup, delete/retire the new backup record and fail; never pair it with a checkpoint.

Restore:

```text
cold container
parent /workspace exists
target /workspace/project absent
DirectoryBackup.restore(record)
verify .git
verify expected HEAD
verify branch/local Git invariants
verify clean worktree
```

Do not restore over an active/dirty Project directory.

## D. Trust/data boundary

Backup includes customer source and local Git metadata.

Use:

```text
gitignore: true
explicit generated-cache exclusions
```

so the durable source backup does not unexpectedly persist ignored secrets/caches that the previous Git checkpoint model would not have published.

Required exclusions must cover repository-local generated/dependency state such as:

```text
node_modules/
.wrangler/
dist/
known Vite/package-manager generated caches
```

Do not exclude `.git`.

Exact exclusion list must be based on starter/runtime behavior and documented.

## E. External guarantees

Recheck DirectoryBackup API and local-development constraint.

Critical constraint:

```text
under wrangler dev, restore cannot replace a directory that comes from the image layer
→ /workspace/project must NOT be created in the Docker image
```

The Dockerfile may create/use `/workspace`, but Project root must be runtime-created/restored.

## F. Configuration ownership

Reuse source-backup binding/prefix and backup policy from Task 215.

No new Git remote/config/secrets.

Local Git branch convention remains `vibeeasy/dev` until Task 221 removes obsolete remote naming if desired.

## G. Applicable rules

```text
runtime/provider boundary
→ ProjectSandbox/WorkspaceRuntime

path safety
→ fixed PROJECT_DIR, no caller-selected backup dir

unknown outcome
→ restore is either atomic replacement or unchanged per provider guarantee;
   RPC loss requires post-operation source inspection, not blind destructive cleanup
```

---

## Goal

Provide stable source capture and atomic cold restore of a full local Git Project directory using DirectoryBackup, with no GitHub or custom archive transfer code.

## Locked decisions

```text
- DirectoryBackup replaces the custom Git-bundle plan
- local Git remains for agent UX/history
- .git is backed up/restored
- ignored/generated files are excluded intentionally
- source backup is accepted only if Git HEAD/status are unchanged across backup
- restore target must be absent/cold
- restore is followed by exact Git validation
- no origin remote required
```

## Scope

### Expected to change

```text
apps/platform/src/sandbox/git.ts or narrow local-git helper
apps/platform/src/sandbox/ide-runtime.ts
apps/platform/src/ide/runtime.ts
apps/platform/src/sandbox/project-sandbox.ts
apps/platform/Dockerfile
native/provider tests
```

### May change

```text
starter .gitignore / generated cache documentation
docs/code-architecture.md
docs/testing.md
```

### Do not change

```text
HeadlessIdeService checkpoint pairing
ProjectsService
template schema/bootstrap
GitHub removal
D1 snapshot storage
```

---

# Engineering proof obligations

Prove:

```text
dirty workspace
→ local commit
→ stable clean backup tied to exact HEAD

clean workspace
→ no synthetic unnecessary commit
→ stable backup

source mutation during backup
→ backup rejected/deleted; no checkpoint use

ignored secret/cache
→ excluded according to locked policy

.git
→ included and functional after restore

cold restore
→ exact HEAD/clean worktree/local git log/status work

corrupt/mutated R2 object
→ provider integrity failure; target unchanged

restore cancellation before verification
→ target unchanged

restore cancellation after verification
→ provider finishes atomic replacement according to SDK contract; caller inspects result

local wrangler
→ no EXDEV because Project dir is not image-layer
```

---

# Implementation playbook

## Milestone 1 — local Git preparation + backup options

Refactor local Git preparation away from remote publication behavior.

Define one source-backup policy for:

```text
dir
gitignore
exclude
name
signal
```

Verify pre/post HEAD + status around backup.

## Milestone 2 — atomic cold restore

Remove image creation of `/workspace/project`.

Restore the exact DirectoryBackupRecord into fixed PROJECT_DIR before any dev/semantic role starts.

Validate local Git immediately after restore.

No remote setup.

## Milestone 3 — real native/local/provider proof

Round trip:

```text
source + .git history
→ backup
→ physical compute replacement / empty target
→ restore
→ exact source/history
→ subsequent edit/git status works
```

Include local wrangler Docker proof specifically for EXDEV.

---

# Failure / recovery cases

```text
backup inconsistent with post-backup HEAD/status
restore record missing/corrupt
restore ENOSPC/EBUSY/EXDEV
restore RPC response lost
target unexpectedly exists
Git validation after restore fails
```

Never overwrite an existing active Project to "recover" a restore failure.

# Tests

Run focused local-Git/DirectoryBackup/native tests, then:

```bash
corepack pnpm test:native
corepack pnpm check
```

Provider-specific DirectoryBackup proof must execute; skipped is not pass.

# Documentation impact

Document:

```text
DirectoryBackup source format
.git preservation
ignored/generated-file exclusion policy
runtime-created Project root requirement
no remote requirement
```

# Acceptance criteria

- [x] source backup uses DirectoryBackup, not Git bundle/custom archive code;
- [x] .git survives backup/restore;
- [x] ignored/generated content policy is explicit/tested;
- [x] HEAD/status stability brackets backup;
- [x] Docker image no longer creates /workspace/project;
- [x] cold restore is atomic and validates exact Git state;
- [x] no Git remote is required;
- [x] local wrangler EXDEV regression is covered;
- [x] native/full checks pass.

# Stop condition

Stop when source capture/restore works as a runtime primitive. Task 217 owns checkpoint pairing.

# Non-goals

```text
no checkpoint DB finalization
no Project creation changes
no GitHub cleanup
no custom archive implementation
```

# Completion report

Use the standard task report and include:

```text
Backup options/exclusions:
Pre/post Git consistency proof:
Restore atomicity proof:
Docker image/root change:
Local wrangler EXDEV proof:
```


## Completion evidence — 2026-10-04

**Implemented:** Extracted local-only Git preparation/validation into `LocalGitSource`, reused by the existing Git manager and ProjectSandbox. The internal source-runtime port exposes capture, receipt inspection, cold restore and exact source verification. Capture commits only dirty source, checks root/local `.git`, `vibeeasy/dev`, exact HEAD and clean status around DirectoryBackup, and rejects tracked files the backup policy would omit. Ready DO receipts contain both the validated provider record and Git SHA. A changed or unverifiable post-backup source is retired; its exact record is persisted before deletion, so an unknown delete retains an inspectable `retiring` receipt and durable fence instead of permitting recapture.

**State/race/retry model:** The caller owns authorization, one Project lease and quiescence of controlled writers. Capture and restore reject running dev/semantic roles. The receiver retains SDK helper exit across early cancellation; unknown launch/exit evidence still requires the established recovery fence. Settled source rejection, post-restore validation failure and a lost provider result after observed helper completion preserve source for inspection without requesting compute recycling. Restore requires an absent fixed Project root, rejects existing directories/symlinks, and never erases a target after a failed Git validation. Pending/retiring/failed operation identities cannot silently invoke another capture. PostgreSQL metadata/checkpoint orchestration and Project creation remain unchanged.

**Backup options/exclusions:** Fixed `/workspace/project`, `gitignore: true`, no mutable name/TTL/remote credentials, and exclusions for `node_modules/`, `.wrangler/`, `.vite/`, `.cache/`, `dist/`, `.data/`, `.pnpm-store/` and `.turbo/`. Directory patterns cover nested instances. These cover starter dependencies/build output, local generated data, Vite and package-manager/build caches. Repository ignore rules protect ignored environment files/logs; `.git` is retained. `/pnpm/store` and the canonical development D1 persistence root are outside Project source.

**Pre/post Git consistency proof:** Real native Git commits dirty source, keeps unchanged clean HEAD without an extra commit, and verifies clean exact source before/after capture. Deterministic mutation at the real upload-completion boundary changes either worktree bytes or HEAD; both reject/delete the artifact and record failed intent. Tracked generated/ignored source is rejected before any backup object is published. Real DO storage proves receipt durability, duplicate refusal, lost completed-record writes and unknown retirement identity.

**Restore atomicity proof:** Real DirectoryBackup/local R2 restores source, `.git` history, executable permissions and symlinks through physical compute replacement. Exact SHA, branch and clean status are verified, with no Git remote. Later edits and Git status work. Existing targets and wrong expected SHA fail while preserving the restored directory. A real completed restore with an injected lost provider response remains inspectable and does not request recycle. Corrupted R2 bytes fail SDK integrity validation with the target unchanged. Pinned shim acknowledgement injection proves cancellation before replacement leaves the target unchanged, while cancellation after verification acknowledgement completes atomic replacement.

**Docker image/root change:** The image creates only `/workspace`; `/workspace/project` is runtime-created/restored. Native fixtures create source roots explicitly, including after authoritative recycle, and retain cold observation assertions. The required linux/amd64 image was rebuilt with the matching pinned 1.0.0 shim; local manifest digest `sha256:3af1bd4755793657b74fc0ddd756838def0cb475b30bc437aaaa23934df10c7a`.

**Local Wrangler EXDEV proof:** Actual Docker/workerd restore succeeds into the absent fixed Project root after physical destruction. The same SDK operation against image-layer `/opt/vibeeasy-runtime` fails with `EXDEV`, and the original tooling remains present. This uses the local container runtime underlying Wrangler, not an emulated filesystem.

**Research:** Checked the current [DirectoryBackup reference](https://developers.cloudflare.com/sandbox/reference/directory-backups/) and [Sandbox 1.0 release notes](https://developers.cloudflare.com/changelog/post/2026-09-30-sandbox-sdk-1-0/), plus installed 1.0.0 source/types and Wrangler 4.136.2 configuration. Confirmed non-following archive traversal, repository-local ignore semantics, size/SHA-256 checks, restore acknowledgement/cancellation behavior, helper cleanup after early abort and the image-layer EXDEV limitation. The skill catalog still describes the older stable/preview split; pinned stable 1.0.0 and current official docs govern the implementation. Provider guarantees and actual native observations are distinguished above; no custom archive/upload or obsolete Sandbox API was introduced.

**Validation:** `corepack pnpm check` passed all 25 uncached Turbo tasks: 1,055 tests across 129 files, including real PostgreSQL, workerd, starter/local-D1, type generation/typechecks, builds, architecture, docs, config and Sandbox parity checks. `corepack pnpm test:native` passed 41 tests (37 foundation + four PostgreSQL/fencing), retry zero; both lanes verified owned cleanup (77 and ten creations, zero residue). The source file contributes 12 real native/provider tests. Focused Git/workspace unit checks passed 47 tests; four receipt tests passed with real DO storage. No real-cloud rollout or hosted-agent acceptance was performed; later migration tasks own those gates.

**Failure evidence:** Initial sandboxed test attempts could not access Docker/listeners/Wrangler logs and were rerun with approved access. An initial image build omitted linux/amd64 and was canceled/rebuilt correctly. Early fault fixtures wrapped native Fetcher grants in JavaScript proxies; preserving real transfer grants corrected the callback seam without weakening assertions. A native output assertion was corrected to decode the documented byte result. Aggregate runs exposed fixture assumptions about image-created roots after recycle and before cold role startup; explicit fixture creation fixed them while preserving all source/fencing/observation assertions. A cross-realm injected provider error exposed an `instanceof Error` limitation in the invocation-local settlement marker; object identity now preserves that failure correctly. Earlier failed runs are not counted as acceptance.

**Docs impact:** Updated architecture, code architecture, testing and local development docs for capture/restore ownership, `.git`/exclusion policy, receipts/unknown outcomes and runtime-created roots. Task queue and parent sequencing now identify Task 217 as the next executable task.

**Stop condition:** Stable capture/atomic cold restore is complete as an internal runtime primitive. Task 217 owns source + D1 checkpoint pairing; Tasks 218–221 own bootstrap, normal hydration, retained development migration and GitHub removal. No deployment, retained Project migration, schema reset or public tool change was performed.
