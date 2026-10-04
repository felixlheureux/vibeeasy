# Task 225 — Simplify Native File Boundaries Around Cloudflare Files

**Priority:** P0  
**Parent:** [222](222-sandbox-runtime-simplification.md)  
**Depends on:** [224](224-managed-role-linux-supervision.md)

## Task-size gate — must pass before implementation

One cleanup outcome:

```text
remove redundant file wrappers where Cloudflare Files already owns the mechanism
while retaining VibeEasy's stronger path-confinement and bounded-output helpers
```

Do not weaken source security or turn this into a broad filesystem rewrite.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Inspect:

```text
apps/platform/src/sandbox/native-files.ts
apps/platform/sandbox-native/file-pin.mjs
apps/platform/src/sandbox/project-sandbox.ts
apps/platform/src/sandbox/files.ts
apps/platform/src/sandbox/directory-list-script.ts
apps/platform/src/sandbox/native-io.ts
```

Classify every helper as:

```text
generic Files operation
security boundary
resource-bound producer
D1 artifact transport
legacy workaround
```

Only generic duplication is a deletion target.

## B. Known-good Cloudflare primitives

Current Files provides:

```text
readFile streaming Response
writeFile
stat/lstat
readDirectory
mkdir
rename
remove
AbortSignal
SandboxFileError
```

Cloudflare documents temp-write + rename for atomic replacement.

## C. State, race and retry model

Keep stronger custom behavior where Files alone is insufficient:

```text
source read/write
→ descriptor pin / O_NOFOLLOW containment
→ protects symlink/path mutation races

directory listing
→ public output must be producing-side bounded
→ readDirectory materializing a whole hostile directory is not automatically acceptable

D1 artifact transfer
→ keep its bounded transfer path until its owning persistence task changes it
```

Simple internal operations should use Files directly.

## D. Trust/data boundary

Customer-controlled source paths are untrusted.

Files follows normal Linux symlinks and does not establish a Project-root sandbox by itself.

Therefore do not replace file-pin with prefix checks plus Files.

## E. External guarantees

Verify pinned Files behavior for:

```text
AbortSignal
rename/EXDEV
remove symlink behavior
stat vs lstat
readDirectory materialization
stream errors
```

Official reference:

```text
https://developers.cloudflare.com/sandbox/reference/files/
```

## F. Configuration ownership

No new configuration.

Reuse canonical Project root, file size and output bounds.

## G. Applicable rules

```text
path confinement
→ keep file-pin

bounded output
→ keep producing-side directory bound unless replacement is equivalently bounded

generic mechanism
→ prefer Files over forwarding wrappers
```

---

## Goal

Reduce the native file layer to Cloudflare Files plus the small VibeEasy-specific security and bounds helpers that are actually necessary.

## Locked keep/remove direction

Keep unless proven obsolete:

```text
file-pin.mjs
pinnedSource
Project-root/internal path validation
bounded directory producer
atomic replacement semantic helper
D1 artifact transfer until its owner changes
```

Candidates to simplify:

```text
exists/mkdir/remove/stat forwarding wrappers
manual error normalization already covered by SandboxFileError
duplicate cancellation glue
helpers that only proxy one Files call with no trust/semantic boundary
```

## Scope

### Expected to change

```text
apps/platform/src/sandbox/native-files.ts
apps/platform/src/sandbox/project-sandbox.ts
apps/platform/src/sandbox/native-io.ts
focused tests
```

### May change

```text
apps/platform/src/sandbox/files.ts
directory listing only if equal bounds are proven
docs/code-architecture.md
```

### Do not change

```text
public workspace file schemas
Project authorization
DirectoryBackup persistence
OperationDeadline
preview WebSocket bridge
```

---

# Engineering proof obligations

Prove:

```text
symlink swap/traversal
→ still confined

interrupted source write
→ no weaker destination atomicity/certainty

simple mkdir/remove/exists/stat
→ same observable semantics with Files

late abort after completed Files operation
→ no spurious mutation/error

huge directory
→ public list bounded before unbounded serialization/materialization

D1 artifact stream
→ existing bounds/integrity preserved
```

---

# Implementation playbook

## Milestone 1 — helper inventory

Before editing, add a task completion-note table locally/in the eventual report:

```text
helper | category | keep/replace/delete | reason
```

Do not code until every targeted wrapper is classified.

## Milestone 2 — remove generic duplication

Use Files directly at the provider boundary for simple operations.

Retain narrow VibeEasy normalization only where it owns a real semantic/trust boundary.

## Milestone 3 — dead-code/regression cleanup

Delete obsolete wrappers/tests/imports.

Do not touch file-pin or the bounded directory producer unless replacement proof is equal or stronger.

---

# Failure / recovery cases

```text
ENOENT
symlink source
rename EXDEV
stream error
abort during write
huge directory
partial recursive remove
```

Do not turn partial file mutation into retry-safe success.

# Tests

Run focused file/source tests, native aggregate and full repository check.

# Documentation impact

Document why descriptor-pinned source access remains even with Cloudflare Files.

# Acceptance criteria

- [ ] generic file mechanics use Files where safe;
- [ ] file-pin confinement remains;
- [ ] bounded directory listing remains producing-side bounded;
- [ ] D1 artifact bounds remain intact;
- [ ] no new file utility dependency;
- [ ] redundant wrappers/dead tests are removed;
- [ ] native and full deterministic checks pass.

# Stop condition

Stop after file plumbing is materially smaller. Task 214 owns DirectoryBackup persistence.

# Non-goals

```text
no source persistence migration
no public file API redesign
no generic VFS abstraction
```

# Completion report

Use the standard task-template report and include the keep/replace/delete helper inventory.
