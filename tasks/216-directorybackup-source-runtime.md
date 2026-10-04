# Task 216 — DirectoryBackup Project Capture and Atomic Restore Runtime

**Priority:** P0  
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

- [ ] source backup uses DirectoryBackup, not Git bundle/custom archive code;
- [ ] .git survives backup/restore;
- [ ] ignored/generated content policy is explicit/tested;
- [ ] HEAD/status stability brackets backup;
- [ ] Docker image no longer creates /workspace/project;
- [ ] cold restore is atomic and validates exact Git state;
- [ ] no Git remote is required;
- [ ] local wrangler EXDEV regression is covered;
- [ ] native/full checks pass.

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
