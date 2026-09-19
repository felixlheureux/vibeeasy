# VibeEasy Remote Source Mutation Specification

**Status:** Proposed normative specification  
**Scope:** Remote source workspace reads and mutations for REST, MCP, future CLI, Git import/export, and agent workflows  
**Target:** Replace ambiguous file-edit semantics with one deterministic, agent-first source mutation contract

---

## 1. Decision Summary

VibeEasy source workspaces SHOULD expose **named-path file operations over immutable revisions**, not a generic remote filesystem and not opaque whole-workspace uploads.

The canonical mutation model is:

```text
source workspace src_
      │
      ├── immutable base revision rev_N
      │
      ▼
ordered atomic changeset
      │
      ├── write
      ├── delete
      ├── rename
      └── chmod
      │
      ▼
new immutable revision rev_N+1
```

The recommended rules are:

1. **Paths are explicit.** Every mutation names the exact workspace-relative path it affects.
2. **`write` is the canonical create-or-replace operation.** The client does not need to choose between `create` and `modify` unless it wants to assert that intent with a precondition.
3. **Normal text files are sent inline as UTF-8.** This is optimized for source code, configuration, Markdown, JSON, CSS, SQL, and similar agent-edited files.
4. **Large or binary files are referenced by content-addressed blobs.** Binary data is not Base64-stuffed into the normal changeset JSON.
5. **Every changeset is based on an exact immutable `base_revision_id`.** If workspace head moved, the entire changeset is rejected; VibeEasy never silently merges or overwrites another actor's changes.
6. **Per-file preconditions are optional but supported.** Agents may assert that a path exists, is missing, or still has a specific blob hash.
7. **Changesets are ordered and atomic.** Operations are evaluated in request order against an in-memory tree; if any operation fails, no new revision is committed.
8. **Only regular files are part of the initial source model.** Directories are implicit. Modes are limited to `0644` and `0755`. Symlinks and special files are rejected.
9. **Full-file writes are the authoritative MVP editing primitive.** Partial text patches may be added later as a transport optimization, but revisions always resolve to complete file bytes.
10. **Source edits never imply execution.** Creating `rev_...` never starts, wakes, or retargets a preview.

This model is deliberately closer to a **versioned content tree** than to a remote POSIX filesystem.

---

## 2. Why This Model

### 2.1 Agent-first editing favors explicit named paths

The normal agent workflow is:

```text
source.search
→ source.read exact file(s) at rev_N
→ reason/edit
→ source.apply_changes(base_revision_id=rev_N)
→ rev_N+1
```

A mutation such as:

```json
{
  "type": "write",
  "path": "src/routes/dashboard.tsx",
  "text": "..."
}
```

is easier to inspect, audit, retry, diff, authorize, and replay than an opaque filesystem upload.

The operation says exactly what the caller intends the resulting source tree to contain.

### 2.2 Exact-base concurrency is more important than create/update verbs

GitHub's repository contents API requires the current blob SHA when updating an existing file. GitLab exposes `last_commit_id` for guarded updates and supports multiple file actions in a single commit. HTTP conditional request semantics use the same general idea: state-changing writes should carry a precondition to avoid the lost-update problem.

VibeEasy already has a stronger workspace-level primitive:

```text
base_revision_id == current head
```

Because a revision is immutable, `base_revision_id` identifies the complete tree the caller edited against. That makes separate mandatory `create` and `modify` verbs unnecessary for concurrency correctness.

The simpler canonical verb can therefore be:

```text
write path := exact new bytes
```

with optional intent assertions such as `exists: false` for create-only behavior.

### 2.3 Blob references are the right escape hatch for non-agent-sized content

Git's tree model separates a path/mode entry from the content blob it names. Git LFS similarly keeps small references in version control while storing large content separately.

VibeEasy should use the same general separation without adopting Git LFS as its internal protocol:

```text
manifest entry
  path
  mode
  sha256 blob
  size

blob storage
  exact bytes
```

This avoids making every JSON changeset carry Base64-encoded images, fonts, archives, generated lockfiles, or other large content.

---

## 3. Normative Source Tree Model

### 3.1 Workspace

A source workspace is mutable only through creation of immutable revisions.

```text
src_
├── app_id
├── head_revision_id → rev_
└── metadata
```

There is exactly one authoritative head revision for a workspace at a time.

### 3.2 Revision

A revision is immutable and describes the complete source tree.

```text
rev_
├── parent_revision_id
├── tree_digest
├── manifest_key
├── created_by
├── message
└── created_at
```

### 3.3 Manifest

The canonical manifest remains path-to-blob metadata:

```json
{
  "format_version": 1,
  "files": {
    "package.json": {
      "blob": "sha256:7f83...",
      "size": 842,
      "mode": "0644"
    },
    "scripts/build.sh": {
      "blob": "sha256:c129...",
      "size": 491,
      "mode": "0755"
    }
  }
}
```

The manifest is canonicalized before hashing.

### 3.4 Supported file types

V1 supports only regular files:

```text
0644  regular non-executable file
0755  regular executable file
```

V1 does not support:

```text
symlinks
hard links
FIFOs
Unix sockets
devices
submodules
special filesystem entries
```

Directories are implied by file paths and are not stored as independent source resources.

Empty directories therefore do not exist in the canonical source tree.

This maps naturally to Git interoperability, where normal and executable files are represented distinctly and Git primarily preserves the executable bit for ordinary files.

---

## 4. Canonical Mutation Operations

V1 SHOULD have exactly four canonical mutation operations:

```text
write
delete
rename
chmod
```

`create` and `modify` may temporarily remain accepted as compatibility aliases, but they should normalize internally to `write` plus a precondition.

---

## 5. `write`

### 5.1 Meaning

`write` means:

> After this operation, `path` contains these exact bytes and the specified/effective mode.

If the path does not exist, it is created.

If the path exists, its content is replaced.

This is intentionally upsert-like.

### 5.2 Inline text form

For normal source files:

```json
{
  "type": "write",
  "path": "src/routes/dashboard.tsx",
  "text": "export function Dashboard() {\n  return <main />;\n}\n"
}
```

Rules:

- `text` MUST be valid UTF-8.
- The server stores the exact UTF-8 bytes provided.
- VibeEasy MUST NOT normalize line endings.
- VibeEasy MUST NOT add or remove a trailing newline.
- VibeEasy MUST NOT reformat source text.
- `text` and `blob` are mutually exclusive.

### 5.3 Blob form

For binary or larger content:

```json
{
  "type": "write",
  "path": "public/logo.webp",
  "blob": "sha256:4cac19622fc3ada9f0fdeadb33f88f367b541f38b89102a3f1261ac81fd5bcb5"
}
```

The blob MUST already exist in the same authorized source workspace namespace.

The server MUST verify that the referenced blob exists and is authorized before building the new manifest.

Knowing a digest MUST NOT grant cross-workspace blob access.

### 5.4 Mode behavior

`write` may include:

```json
{
  "mode": "0755"
}
```

Rules:

- New path + no mode → `0644`.
- Existing path + no mode → preserve existing mode.
- Explicit mode MUST be `0644` or `0755`.

### 5.5 Preconditions

Optional preconditions allow callers to express semantic intent:

```json
{
  "type": "write",
  "path": "src/auth.ts",
  "text": "...",
  "precondition": {
    "exists": false
  }
}
```

Create-only behavior:

```text
exists = false
```

Modify-only behavior:

```json
{
  "precondition": {
    "exists": true
  }
}
```

Exact-content behavior:

```json
{
  "precondition": {
    "exists": true,
    "blob": "sha256:abc123..."
  }
}
```

`blob` preconditions are checked against the tree produced by all preceding operations in the same changeset.

A failed precondition aborts the complete changeset.

---

## 6. `delete`

### 6.1 Meaning

```json
{
  "type": "delete",
  "path": "src/legacy_auth.ts"
}
```

Rules:

- The path MUST exist when this operation is evaluated.
- Deleting a missing path is an error rather than a silent no-op.
- The caller may optionally provide an expected blob hash.

Example:

```json
{
  "type": "delete",
  "path": "src/legacy_auth.ts",
  "precondition": {
    "blob": "sha256:abc123..."
  }
}
```

This exactness is preferable for agents because a typo should not silently succeed.

---

## 7. `rename`

### 7.1 Meaning

```json
{
  "type": "rename",
  "old_path": "src/util.ts",
  "new_path": "src/utils.ts"
}
```

Rules:

- `old_path` MUST exist.
- `new_path` MUST NOT already exist.
- The content blob and mode are preserved.
- V1 does not permit overwrite-on-rename.
- Rename may move a file between implied directories.

Example:

```json
{
  "type": "rename",
  "old_path": "src/api/user.ts",
  "new_path": "src/features/users/api.ts"
}
```

Because operations are ordered, rename-then-edit is supported naturally:

```json
{
  "operations": [
    {
      "type": "rename",
      "old_path": "src/util.ts",
      "new_path": "src/utils.ts"
    },
    {
      "type": "write",
      "path": "src/utils.ts",
      "text": "...updated contents..."
    }
  ]
}
```

---

## 8. `chmod`

### 8.1 Meaning

```json
{
  "type": "chmod",
  "path": "scripts/build.sh",
  "mode": "0755"
}
```

Rules:

- Path MUST exist.
- Mode MUST be `0644` or `0755`.
- File bytes remain unchanged.
- Changing mode changes the revision tree digest.

A separate `chmod` operation is useful because Git and GitLab both model executable state independently from file contents.

---

## 9. Ordered Atomic Changesets

### 9.1 Request

Canonical request:

```json
{
  "base_revision_id": "rev_01k...",
  "message": "Add dashboard filtering",
  "operations": [
    {
      "type": "write",
      "path": "src/lib/filter.ts",
      "text": "export function filterItems() { ... }",
      "precondition": {
        "exists": false
      }
    },
    {
      "type": "write",
      "path": "src/routes/dashboard.tsx",
      "text": "...",
      "precondition": {
        "blob": "sha256:0123..."
      }
    },
    {
      "type": "delete",
      "path": "src/legacy-filter.ts"
    }
  ]
}
```

REST:

```text
POST /v1/sources/{app_id}/changesets
Idempotency-Key: <required>
```

MCP:

```text
source.apply_changes(
  app_id,
  base_revision_id,
  idempotency_key,
  message,
  operations
)
```

### 9.2 Evaluation semantics

Operations are evaluated sequentially against an in-memory mutable copy of the base manifest:

```text
base rev_N manifest
      ↓
operation[0]
      ↓
intermediate tree 1
      ↓
operation[1]
      ↓
intermediate tree 2
      ↓
...
      ↓
final tree
```

However, external visibility is atomic:

```text
all operations succeed
→ one new rev_

any operation fails
→ no new revision
→ head unchanged
```

This follows the same general principle used by HTTP PATCH and JSON Patch: an ordered set of changes is evaluated as a unit, and a failure must not expose a partially modified result.

### 9.3 No automatic merging

If the workspace head no longer equals `base_revision_id`, VibeEasy returns:

```text
SOURCE_REVISION_CONFLICT
```

VibeEasy MUST NOT:

```text
automatically merge
silently rebase
apply against latest head
last-write-wins overwrite
```

The caller must inspect the new head, re-read affected files or diff revisions, and submit a new changeset.

---

## 10. Concurrency Model

### 10.1 Workspace-level compare-and-swap

The principal lost-update protection is:

```text
WHERE workspace_id = ?
  AND head_revision_id = base_revision_id
```

This is the source-workspace equivalent of an `If-Match` or expected-SHA precondition.

If zero rows update, the mutation loses the race and fails with `SOURCE_REVISION_CONFLICT`.

### 10.2 Per-file preconditions

Per-file preconditions do not replace `base_revision_id`.

They provide additional semantic protection and diagnostics.

For example, an agent may say:

```text
I intend to replace exactly the auth.ts file I read.
```

by sending its blob digest.

### 10.3 Idempotency

Every changeset mutation requires an idempotency key.

Same key + same normalized request:

```text
→ return original rev_
```

even if workspace head has subsequently advanced.

Same key + different normalized request:

```text
→ IDEMPOTENCY_PAYLOAD_MISMATCH
```

Idempotency resolution MUST happen before current-head conflict evaluation for a replayed request.

---

## 11. Inline Content vs Blob Content

### 11.1 Recommended provisional limits

Keep the existing VibeEasy logical limits:

```text
maximum files/workspace             5,000
maximum single logical file         10 MiB
maximum total logical workspace     50 MiB
maximum uncompressed changeset       5 MiB
maximum retained revisions          1,000
```

Add these transport defaults:

```text
maximum one inline UTF-8 file        1 MiB
recommended inline file             <= 256 KiB
maximum aggregate inline text        4 MiB
```

These are transport limits, not source-tree limits.

A 4 MiB binary image can therefore exist in a revision, but it should arrive through blob upload rather than inline JSON.

### 11.2 Why not Base64 in normal changesets

Base64 is useful as an interchange encoding, but it is a poor default mutation representation because it:

- expands payload size,
- obscures human/agent review,
- encourages large opaque JSON requests,
- duplicates the purpose of content-addressed object storage.

V1 SHOULD therefore keep `text` and `blob` separate and explicit.

---

## 12. Blob Upload Contract

### 12.1 Logical operation

Before referencing large/binary content, upload it to the workspace blob namespace.

A simple REST shape is:

```text
PUT /v1/sources/{app_id}/blobs/{sha256}
Content-Type: application/octet-stream
Content-Length: <bytes>

<raw bytes>
```

The `{sha256}` path component is lowercase hexadecimal SHA-256 of the exact body bytes.

### 12.2 Server behavior

The server MUST:

1. authorize access to the app/workspace,
2. enforce maximum file size,
3. stream bytes while hashing,
4. verify declared digest and actual byte count,
5. store immutably under the workspace namespace,
6. return the existing object if the same workspace blob already exists.

Success response:

```json
{
  "blob": "sha256:4cac19622fc3ada9f0fdeadb33f88f367b541f38b89102a3f1261ac81fd5bcb5",
  "size": 8497795
}
```

A future direct-to-R2 presigned upload flow may replace transport mechanics without changing the logical `blob` reference used by changesets.

### 12.3 Garbage collection

Uploading a blob does not itself create a revision.

Unreferenced uploaded blobs are orphan candidates and MUST be retained for a grace period before garbage collection so in-flight changesets cannot race deletion.

---

## 13. Path Contract

Every path MUST satisfy all of the following:

- valid UTF-8,
- relative to workspace root,
- POSIX `/` separator,
- no leading `/`,
- no trailing `/`,
- no NUL,
- no empty path components,
- no `.` component,
- no `..` component,
- no backslash path separators,
- no path that resolves outside workspace root,
- no file/directory collision such as both `a` and `a/b.ts`,
- maximum path length: **1024 UTF-8 bytes**,
- maximum component length: **255 UTF-8 bytes**.

VibeEasy SHOULD reject non-NFC Unicode paths rather than silently normalizing them. This keeps canonical hashing deterministic without invisibly changing caller intent.

Paths are case-sensitive.

VibeEasy SHOULD reserve at least:

```text
.git/
.vibeeasy/
```

for platform interoperability and metadata.

Runtime-only data such as `.data/` MUST NOT be made authoritative by preview execution; whether `.data/` is rejected at source-mutation time can remain an App Standard policy rather than a core source protocol rule.

---

## 14. Content and Hash Semantics

### 14.1 Blob hash

For every file:

```text
blob_hash = SHA-256(exact file bytes)
```

No newline, Unicode, or encoding normalization occurs before hashing.

### 14.2 Tree digest

Tree digest is computed from the canonical manifest, not from archive bytes and not from runtime filesystem metadata.

This means:

```text
same paths + same blob hashes + same modes
→ same tree digest
```

### 14.3 Snapshot generation

Sandbox/build snapshots MUST reproduce the manifest's explicit mode.

The snapshot generator MUST NOT guess executable state from file names such as:

```text
*.sh
scripts/*
bin/*
```

The manifest is authoritative.

---

## 15. Read Contract for Editing

Agents need enough metadata from reads to safely construct writes.

Recommended `source.read` response:

```json
{
  "revision_id": "rev_01k...",
  "path": "src/index.ts",
  "kind": "text",
  "text": "export default ...",
  "blob": "sha256:abc...",
  "mode": "0644",
  "size_bytes": 1420
}
```

For binary or large files:

```json
{
  "revision_id": "rev_01k...",
  "path": "public/logo.webp",
  "kind": "blob",
  "blob": "sha256:def...",
  "mode": "0644",
  "size_bytes": 822391
}
```

REST may additionally expose a raw/download representation.

The agent-facing API should never require an agent to Base64-decode ordinary source code before editing it.

---

## 16. Partial Text Editing

### 16.1 MVP decision

Do **not** make patch operations the primary source mutation primitive.

The initial editing contract is:

```text
read complete relevant file
→ produce complete replacement bytes
→ write
```

This is simple to validate and deterministic across REST, MCP, CLI, and Git synchronization.

### 16.2 Why JSON Patch is not the source-file patch format

JSON Patch is designed to address locations in JSON documents using JSON Pointer. It is useful evidence for ordered atomic mutation semantics, but it is not a general code-file editing protocol.

VibeEasy SHOULD NOT use RFC 6902 JSON Patch to modify arbitrary TypeScript, Go, Markdown, CSS, SQL, or binary files.

### 16.3 Future `text_patch`

A future optimization may support:

```json
{
  "type": "text_patch",
  "path": "src/index.ts",
  "expected_blob": "sha256:abc...",
  "patch": "..."
}
```

Requirements if introduced:

- valid only for UTF-8 text,
- MUST require exact expected blob hash,
- MUST produce deterministic full resulting bytes,
- patch failure aborts the entire changeset,
- result is stored exactly like a normal `write`,
- the durable source model remains full blobs/manifests, never patch chains.

This makes patching a bandwidth/token optimization, not a persistence model.

---

## 17. Response Contract

Successful `source.apply_changes`:

```json
{
  "revision_id": "rev_01k...11",
  "parent_revision_id": "rev_01k...10",
  "tree_digest": "sha256:d41d8cd98f00b204e9800998ecf8427e...",
  "created_at": "2026-09-18T14:00:00Z",
  "operations_applied": 4,
  "files_changed": 3
}
```

`files_changed` counts unique paths whose final content or mode differs from the base revision.

---

## 18. Error Contract

Recommended source-mutation errors:

| Code | HTTP | Meaning | Suggested next action |
|---|---:|---|---|
| `SOURCE_REVISION_CONFLICT` | 409 | Workspace head no longer equals base revision | Inspect head, diff/re-read, resubmit |
| `SOURCE_INVALID_PATH` | 422 | Path violates canonical path rules | Correct path |
| `SOURCE_FILE_NOT_FOUND` | 404 | Required source/rename/delete path missing | Inspect base revision |
| `SOURCE_PATH_EXISTS` | 409 | Create-only precondition or rename target collided | Inspect target path |
| `SOURCE_FILE_PRECONDITION_FAILED` | 409 | Expected existence/blob did not match | Re-read path |
| `SOURCE_BLOB_NOT_FOUND` | 404 | Referenced workspace blob does not exist | Upload blob |
| `SOURCE_BLOB_HASH_MISMATCH` | 422 | Uploaded bytes do not match declared digest | Recompute/reupload |
| `SOURCE_UNSUPPORTED_MODE` | 422 | Mode is not `0644`/`0755` | Correct mode |
| `SOURCE_FILE_TOO_LARGE` | 413 | File exceeds logical per-file limit | Reduce/remove file |
| `SOURCE_CHANGESET_TOO_LARGE` | 413 | Inline/request payload exceeds limit | Upload blobs / split logical edit |
| `SOURCE_WORKSPACE_LIMIT_EXCEEDED` | 422 | Final tree exceeds file/size limits | Reduce tree |
| `IDEMPOTENCY_PAYLOAD_MISMATCH` | 422 | Key was reused with different request | Generate new key |

Errors SHOULD include machine-readable details where safe:

```json
{
  "error": {
    "code": "SOURCE_FILE_PRECONDITION_FAILED",
    "message": "source file no longer matches the requested precondition",
    "details": {
      "operation_index": 1,
      "path": "src/index.ts",
      "expected_blob": "sha256:abc...",
      "actual_blob": "sha256:def..."
    },
    "next_actions": [
      "source.read",
      "source.diff"
    ]
  }
}
```

---

## 19. Upload-First / Commit-Second Algorithm

The existing VibeEasy source storage protocol remains correct.

For an inline-text changeset:

```text
1. authenticate + authorize
2. resolve idempotency replay
3. load base manifest
4. validate base_revision_id / request shape
5. apply operations to an in-memory manifest
6. hash inline bytes and upload missing immutable blobs
7. verify referenced blobs
8. canonicalize + upload final manifest
9. enter short PostgreSQL transaction
10. re-resolve idempotency
11. CAS source_workspaces.head_revision_id against base_revision_id
12. insert rev_
13. update workspace head
14. persist idempotency result
15. enqueue source.revision_created
16. commit
```

Storage upload happens before the database commit because immutable orphan objects are safe and can be garbage-collected later; holding a PostgreSQL transaction open while uploading remote objects is not acceptable.

---

## 20. Git Interoperability

This model translates cleanly to Git without requiring Git to be VibeEasy's internal persistence engine.

### 20.1 File mapping

```text
VibeEasy mode 0644 → Git mode 100644
VibeEasy mode 0755 → Git mode 100755
VibeEasy blob      → Git blob
VibeEasy manifest  → Git tree-equivalent
VibeEasy revision  → Git commit-equivalent lineage point
```

### 20.2 Operation mapping

```text
write   → create/update Git tree entry
delete  → remove tree entry
rename  → delete old path + add same blob/mode at new path
chmod   → change tree-entry mode
```

GitHub's low-level tree API similarly creates new trees by applying path/content-or-blob entries over a base tree, and allows deletion by making an entry null.

### 20.3 Git is interoperability, not the source-domain API

VibeEasy clients should continue to use:

```text
source.read
source.search
source.apply_changes
source.diff
source.history
```

Git synchronization may translate those semantics to/from commits later.

---

## 21. Migration from the Current VibeEasy API

Current code accepts operation names including:

```text
create
modify
write
delete
rename
```

Recommended migration:

### Phase 1 — Normalize internally

```text
create
→ write + precondition.exists=false

modify
→ write + precondition.exists=true

write
→ canonical write
```

Keep old request forms temporarily if needed for tests or internal clients.

### Phase 2 — Make documentation canonical

Update REST/MCP docs so generated clients and agents emit only:

```text
write
delete
rename
chmod
```

### Phase 3 — Add blob upload/reference support

Add `blob` as a mutually exclusive alternative to inline `text`.

### Phase 4 — Remove aliases before external API stability commitment

If VibeEasy has no external users depending on `create`/`modify`, remove those aliases before declaring the v1 source API stable.

---

## 22. Agent Usage Examples

### 22.1 Add a new file

```json
{
  "base_revision_id": "rev_10",
  "message": "Add auth middleware",
  "operations": [
    {
      "type": "write",
      "path": "src/auth.ts",
      "text": "export const auth = ...;\n",
      "precondition": {
        "exists": false
      }
    }
  ]
}
```

### 22.2 Safely modify a file that was read earlier

Agent reads:

```json
{
  "path": "src/index.ts",
  "blob": "sha256:oldhash",
  "text": "..."
}
```

Agent writes:

```json
{
  "base_revision_id": "rev_10",
  "message": "Register auth middleware",
  "operations": [
    {
      "type": "write",
      "path": "src/index.ts",
      "text": "...new exact file...",
      "precondition": {
        "blob": "sha256:oldhash"
      }
    }
  ]
}
```

### 22.3 Rename and edit atomically

```json
{
  "base_revision_id": "rev_10",
  "message": "Rename util module",
  "operations": [
    {
      "type": "rename",
      "old_path": "src/util.ts",
      "new_path": "src/utils.ts"
    },
    {
      "type": "write",
      "path": "src/utils.ts",
      "text": "...updated source..."
    }
  ]
}
```

### 22.4 Add a binary asset

```text
PUT /v1/sources/app_.../blobs/4cac...
<raw webp bytes>
```

then:

```json
{
  "base_revision_id": "rev_10",
  "message": "Add application logo",
  "operations": [
    {
      "type": "write",
      "path": "public/logo.webp",
      "blob": "sha256:4cac19622fc3ada9f0fdeadb33f88f367b541f38b89102a3f1261ac81fd5bcb5"
    }
  ]
}
```

---

## 23. What V1 Explicitly Does Not Do

Do not add these to the initial mutation contract:

```text
generic remote filesystem syscalls
mkdir/rmdir operations
symlinks
POSIX ownership/group bits
arbitrary chmod modes
server-side auto-merge
last-write-wins behavior
implicit preview synchronization
binary Base64 as the normal edit path
patch-chain persistence
CRDT collaborative source state
Git as mandatory internal storage
```

They are not needed to make remote agent editing correct.

---

## 24. Acceptance Tests

The source mutation implementation is not complete until it proves at least:

### Correctness

- `write` creates a missing path.
- `write` replaces an existing path.
- write without explicit mode preserves existing mode.
- new write defaults to `0644`.
- `chmod` toggles only `0644`/`0755`.
- delete missing file fails.
- rename missing source fails.
- rename existing target fails.
- rename then write destination works in one changeset.
- any failed operation leaves head unchanged.

### Concurrency

- stale `base_revision_id` returns `SOURCE_REVISION_CONFLICT`.
- two concurrent changesets against the same head produce exactly one winning head transition.
- idempotent replay returns the original revision after head has advanced.
- reused idempotency key with different payload fails.

### Preconditions

- `exists:false` rejects an existing path.
- `exists:true` rejects a missing path.
- expected blob mismatch fails atomically.
- a precondition sees the result of earlier operations in the same changeset.

### Blob handling

- blob upload verifies SHA-256.
- blob upload verifies size.
- same blob upload is idempotent within workspace.
- cross-workspace digest knowledge does not grant access.
- changeset referencing missing blob fails.
- binary file round-trips byte-for-byte.

### Paths and security

- reject absolute path.
- reject `..` traversal.
- reject backslash separators.
- reject NUL.
- reject file/directory collisions.
- reject reserved `.git/` and `.vibeeasy/` paths.
- reject unsupported mode.

### Determinism

- same final path/blob/mode tree produces same tree digest.
- snapshot materialization preserves manifest mode.
- no newline normalization.
- no text encoding transformation.

---

## 25. Recommended Final Contract

The core contract should be small enough to memorize:

```text
READ
source.read(rev_, path)
→ exact bytes/text + blob hash + mode

UPLOAD LARGE/BINARY
source.blob.upload(app_, sha256, bytes)
→ workspace-scoped immutable blob

MUTATE
source.apply_changes(
    app_,
    base_revision_id,
    idempotency_key,
    operations[]
)

operations:
    write(path, text | blob, mode?, precondition?)
    delete(path, precondition?)
    rename(old_path, new_path, precondition?)
    chmod(path, mode, precondition?)

RESULT
→ one new immutable rev_
→ or no change at all
```

That is the recommended VibeEasy remote source editing model.

---

## 26. Research Basis

The design above is informed by established source-control and HTTP mutation patterns, but intentionally simplifies them for an agent-first API.

1. **GitHub REST Repository Contents API** — updating a file requires the existing blob SHA, demonstrating guarded writes against a known prior state.  
   https://docs.github.com/en/rest/repos/contents

2. **GitHub Git Trees API** — tree entries are path + mode/type + content/blob identity, can be applied over a base tree, and deletion is represented explicitly.  
   https://docs.github.com/en/rest/git/trees

3. **GitLab Repository Files API** — exposes file SHA/content hash, executable mode, and optional `last_commit_id` for guarded updates.  
   https://docs.gitlab.com/api/repository_files/

4. **GitLab Commits API** — supports ordered multi-file create/delete/move/update/chmod actions in one commit, demonstrating a practical atomic structural-changeset surface.  
   https://docs.gitlab.com/api/commits/

5. **RFC 9110 — HTTP Semantics** — `If-Match` exists specifically to prevent lost updates on state-changing operations.  
   https://www.rfc-editor.org/rfc/rfc9110.html

6. **RFC 5789 — HTTP PATCH** — patch-like mutations should operate against a known base when collisions matter, and a server must not expose partially applied changes.  
   https://www.rfc-editor.org/rfc/rfc5789.html

7. **RFC 6902 — JSON Patch** — demonstrates ordered operation evaluation and all-or-nothing patch failure semantics; VibeEasy borrows the transactional idea but not the JSON-specific patch format for arbitrary source files.  
   https://www.rfc-editor.org/rfc/rfc6902.html

8. **Git internal object/tree model** — regular and executable files map to distinct tree modes and content-addressed blobs; Git primarily tracks the executable bit for ordinary files.  
   https://git-scm.com/book/en/v2/Git-Internals-Git-Objects

9. **Git LFS specification** — separates large file content from a small content-addressed pointer, supporting the decision to keep large/binary bytes outside normal source mutation JSON.  
   https://github.com/git-lfs/git-lfs/blob/main/docs/spec.md

---

## 27. Final Recommendation

Adopt **explicit named regular files with whole-file `write` semantics** as the primary remote editing primitive.

Do not choose between "small special files" and "regular files" as separate source concepts. They are all regular source-tree entries. The distinction should exist only at the **transport layer**:

```text
regular text file, reasonably small
→ inline UTF-8 `text`

regular file that is large or binary
→ pre-uploaded content-addressed `blob`
```

The authoritative source model remains the same in both cases:

```text
path + blob hash + size + mode
```

This gives VibeEasy one simple source model, one atomic mutation protocol, strong concurrency guarantees, efficient handling of large assets, and clean interoperability with Git without making Git the internal persistence engine.
