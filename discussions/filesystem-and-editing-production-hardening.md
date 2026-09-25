# Filesystem and Editing Production Hardening

Status: **discussion / required pre-release research**

This document records filesystem and source-editing hardening questions that must be resolved before VibeEasy is treated as production-ready.

It is intentionally **not** an implementation task and it does not change the public `workspace.edit` contract. The current exact-edit primitive is a good first implementation; the remaining risk is primarily in the filesystem/runtime layer beneath it.

## Why this exists

VibeEasy now has a precise source-edit primitive:

```text
read current UTF-8 source
→ compare exact expected text
→ reject stale/ambiguous context
→ derive exact desired bytes
→ write the file
```

That is a strong agent-facing contract. It avoids fuzzy matching, line-number mutation identity, hidden whitespace repair, regex interpretation, and silent Unicode normalization.

However, production correctness depends on more than matching semantics. A remote development environment also needs defensible answers for:

```text
path confinement
symlink behavior
large-file handling
atomic replacement
metadata preservation
concurrent writers
unknown write outcomes
crash/interruption behavior
provider filesystem semantics
filesystem observability and recovery
```

Before release, these questions require a dedicated research pass against the actual Cloudflare Sandbox/Containers implementation and the filesystem semantics VibeEasy relies on.

---

# Current implementation strengths

The current `workspace.edit` implementation already gets several important things right.

## Exact, deterministic edit semantics

The edit algorithm is a pure function using literal non-overlapping substring matching and string slicing.

It deliberately does not use:

```text
regex
fuzzy matching
trim/whitespace repair
indentation repair
Unicode normalization
JavaScript replacement-string interpolation
```

That is the correct default for an optimistic agent edit: stale source becomes a visible conflict instead of an invisible guessed mutation.

## One VibeEasy mutation lease

The service holds one `ProjectCoordinator` lease across:

```text
read
→ match/validate
→ derive output
→ write
```

This prevents two VibeEasy-controlled mutations for the same app from interleaving between the expected-source comparison and write.

## Encoding preservation

The current implementation:

```text
- decodes UTF-8 strictly;
- rejects malformed UTF-8;
- preserves a UTF-8 BOM;
- preserves CRLF/LF because the file is not reconstructed by lines;
- preserves final-newline/no-final-newline state unless the edit changes it;
- rejects malformed JS strings containing lone surrogates;
- treats replacement content literally;
- bounds the resulting encoded file size.
```

These are good production-oriented properties and should remain invariants.

## Agent-facing conflict semantics

`edit.context_not_found` and `edit.context_ambiguous` are explicit inspect-first conflicts. The agent is instructed to re-read source rather than blindly replaying a stale mutation.

This is preferable to hidden best-effort repair.

---

# Current filesystem risks to investigate

## 1. Ordinary writes are not yet proven atomic

The current VibeEasy file helper ultimately performs an ordinary Sandbox `writeFile` operation.

A production-grade editor should establish what happens if the process/container/RPC fails while replacing an existing file:

```text
Can readers observe partial contents?
Can the target be truncated before all new bytes are durable?
What happens if the container dies during the write?
What filesystem guarantees does Cloudflare actually provide here?
```

Cloudflare's own streaming file-write implementation currently uses a temporary file followed by rename and preserves the existing mode before replacement. That is a useful signal, but VibeEasy must not assume the same guarantees for its current non-streaming `writeFile` path without verifying the exact pinned Sandbox SDK/runtime implementation.

### Research before release

Determine whether VibeEasy should use:

```text
A. provider writeFile as-is, if its atomicity is explicitly guaranteed;
B. write temporary file in the same directory + rename over target;
C. a new provider/runtime atomic-replace primitive;
D. another supported Cloudflare mechanism.
```

If temp + rename is chosen, research:

```text
same-filesystem rename guarantees
failure cleanup for abandoned temp files
filename collision strategy
permissions/mode preservation
ownership preservation
whether fsync is meaningful/available in the Sandbox environment
whether parent-directory fsync matters for the required durability model
```

Do not cargo-cult a local POSIX durability recipe without first defining what durability VibeEasy actually needs from an **ephemeral** development filesystem versus durable Git checkpoints.

---

## 2. Unknown write outcomes need a defined reconciliation policy

Distributed calls can fail after the remote side committed the mutation.

Example:

```text
VibeEasy sends write
→ Sandbox changes file
→ response is lost / Worker request fails
→ caller observes an error
```

For `workspace.edit`, a blind retry is intentionally unsafe because the expected `old_text` may no longer exist.

The current public `inspect_first` behavior is safe, but the runtime can potentially do better.

### Research before release

Evaluate a bounded reconciliation model after an uncertain write result:

```text
read current bytes

if current == desired bytes
    → operation converged; success may be recoverable

if current == original bytes
    → write apparently did not become visible; propagate/retry according to provider semantics

if current != desired && current != original
    → concurrent/partial/unexpected state; surface outcome unknown and require inspection
```

This must be reconciled with Task-48-style unknown-outcome principles and must never turn uncertain writes into blind duplicate mutations.

---

## 3. Path confinement currently needs a symlink policy

Lexical path normalization rejects `..` traversal above the workspace, but lexical validation alone does not define what happens when a path component is a symlink.

Example:

```text
/workspace/project/config
→ symlink to another location in the container
```

Questions:

```text
Should read/write/edit follow repository symlinks?
Should symlinks be allowed only if the final resolved target remains under the app root?
Should writes through symlinks be rejected entirely?
Can a repository symlink reach sensitive container files, credentials, runtime metadata, or control sockets?
What does the Cloudflare Sandbox API itself follow or reject?
```

### Required release decision

VibeEasy needs an explicit policy, not an accidental provider default.

Possible policies to research:

```text
A. never follow symlinks for agent file mutations;
B. follow only when canonical target remains under workspace root;
C. allow reads but reject writes through symlinks;
D. another capability-based Sandbox mechanism.
```

The chosen policy must be enforced below all source mutation APIs so `workspace.write`, `workspace.edit`, future rename/move/delete operations, and internal tools cannot drift.

---

## 4. File-size enforcement currently happens after a full read

The public source contract has a 1 MiB limit, but today the runtime may fetch the whole file before the service rejects it as too large.

That leaves the system exposed to unnecessarily expensive reads of very large repository files.

### Research before release

Prefer a flow such as:

```text
stat / provider metadata
→ reject if file > MAX_FILE_BYTES
→ only then transfer/decode bytes
```

Research the cheapest supported Sandbox metadata/stat operation and whether it can be trusted without an additional read-time bound.

Also define independent limits for:

```text
input old_text bytes
input new_text bytes
resulting file bytes
HTTP/MCP request-body bytes
filesystem transfer bytes
```

Do not rely on JavaScript string length as a byte limit.

---

## 5. The existing write helper swallows too broad a read failure

Current inspect-and-converge behavior effectively does:

```text
try read existing file
if bytes equal desired bytes
    return
catch any read error
    assume file does not exist and continue to write
```

A failed read can mean much more than `ENOENT`:

```text
provider/RPC failure
workspace/container failure
permission problem
filesystem error
transient transport error
```

Treating all of those as "file does not exist" hides the original failure and can turn a read-side outage into an unintended write attempt.

### Required hardening

Before release, provider errors must be typed/classified sufficiently to distinguish:

```text
not found
vs
real read failure
```

Only not-found should fall through to file creation.

---

## 6. ProjectCoordinator serialization is necessary but not a complete OS-level concurrency guarantee

The app lease serializes VibeEasy-controlled operations, which is valuable.

It does **not automatically prove** that another process inside the container cannot mutate the same file concurrently.

Examples:

```text
background process started through exec
watcher/code generator
package-manager lifecycle hook
user application process
future collaborative/editor feature
```

A process may modify a file between VibeEasy's read and underlying filesystem commit even while the platform holds its logical lease.

### Research before release

Determine whether the required correctness level is:

```text
logical VibeEasy serialization only
```

or whether filesystem-level optimistic concurrency is necessary.

Potential stronger model:

```text
read bytes/hash
→ derive desired content
→ runtime performs conditional/compare-and-replace against the exact bytes/hash it read
→ fail conflict if target changed before commit
```

If Cloudflare does not expose conditional file replacement, research whether an in-container helper/process, temp-file protocol, inode/stat check, advisory lock, or other mechanism is justified.

Do not add a complex locking system unless realistic failure evidence shows it is needed.

---

## 7. Metadata preservation must be intentional

Replacing source contents should define what happens to:

```text
POSIX mode bits / executable bit
ownership
extended attributes, if any
mtime/ctime
symlink identity
hard links, if relevant
```

The executable bit is especially important for scripts.

### Research before release

Verify current Cloudflare Sandbox `writeFile` behavior for an existing file and define which metadata VibeEasy promises to preserve.

If VibeEasy moves to temp + rename, explicitly preserve the metadata that matters instead of assuming rename of a newly created temp file will inherit it.

---

## 8. Binary/text classification needs a deliberate contract

`workspace.edit` is intentionally a UTF-8 text primitive. Strict UTF-8 decoding rejects many binary files, but some arbitrary binary byte sequences are valid UTF-8.

Questions:

```text
Is strict valid UTF-8 sufficient to classify an editable text file?
Should embedded NUL bytes be rejected?
Should MIME/file metadata participate?
Should generated/minified files receive different size limits?
```

The default should remain simple, but the release behavior needs to be deliberate and tested rather than accidental.

---

## 9. Provider preparation happens separately for read and write

The current `WorkspaceRuntime` abstraction prepares the Sandbox for each `readFile` and `writeFile` call.

Therefore one logical edit may currently do:

```text
ProjectCoordinator lease
  → runtime.readFile
      → prepare
      → read
  → runtime.writeFile
      → prepare again
      → write
```

This is correct enough today and should **not** be optimized by leaking Cloudflare Sandbox objects into the IDE service.

Before release, measure whether repeated preparation materially affects latency or creates lifecycle edge cases.

If needed, introduce a narrow runtime capability such as a prepared filesystem operation/session instead of weakening the application/provider boundary.

---

## 10. Read-after-write verification policy

A successful provider write response may still merit selective verification for high-value mutations if provider semantics are weak or poorly documented.

Research whether normal writes should:

```text
trust provider acknowledgement
```

or whether VibeEasy should verify the target bytes/hash after certain mutations.

Avoid unconditional extra I/O unless it buys a concrete correctness guarantee.

---

## 11. Dependency/prepared-state invalidation must remain correct

The current file layer invalidates prepared dependency state when important dependency files are written, including:

```text
package.json
pnpm-lock.yaml
pnpm-workspace.yaml
```

All future mutation paths must preserve this invariant.

If editing moves into a new atomic-replace runtime primitive, do not bypass preparation fingerprint invalidation.

The same review should cover future files that influence environment preparation, schema generation, runtime versions, or build configuration.

---

## 12. Future filesystem operations need one coherent policy

Before adding richer agent tools such as:

```text
rename
move
delete
mkdir
multi-file edit
patch application
```

VibeEasy should first establish one shared filesystem safety model for:

```text
path resolution
symlinks
atomic replacement
unknown outcomes
metadata
limits
provider error normalization
telemetry
```

Do not let each MCP tool independently invent filesystem semantics.

---

# Production research plan

Before public release, perform a focused research task against **pinned/current** provider/runtime versions.

## Cloudflare Sandbox / Containers

Inspect:

```text
- pinned @cloudflare/sandbox SDK version;
- Sandbox readFile/writeFile/renameFile/stat capabilities;
- sandbox-container FileService implementation;
- whether non-streaming writeFile is atomic or truncating;
- streaming write temp-file/rename behavior;
- symlink handling/path validation;
- file metadata behavior;
- request/response size limits;
- failure semantics when Worker↔Sandbox RPC disconnects;
- provider guarantees around acknowledged writes.
```

Use current official docs **and source/types for the pinned implementation**. Do not infer guarantees from method names.

## POSIX/Linux semantics

Research only the pieces relevant to the actual container filesystem:

```text
rename replacement atomicity
same-filesystem constraints
open-file behavior across rename
mode/ownership implications of temp-file replacement
fsync/file-vs-directory durability
symlink race/path canonicalization strategies
advisory locking limitations
```

Separate namespace atomicity from crash durability; they are not the same guarantee.

## Agent editing implementations

Re-check current implementations from serious coding agents/editors for engineering patterns, not vendor syntax:

```text
OpenAI Codex apply_patch
Google Gemini CLI replace/file utilities
Anthropic editor contract
Aider SEARCH/REPLACE implementations
other production editors only when they provide evidence for a concrete design choice
```

Useful patterns to compare:

```text
pure derivation vs filesystem commit
conflict detection
line-ending preservation
literal replacement handling
path/symlink policy
atomic file replacement
partial failure reporting
unknown-outcome reconciliation
```

VibeEasy should keep its own model-neutral public contract even when borrowing implementation techniques.

---

# Release gate

Before inviting real users to depend on VibeEasy for source mutation, all of the following need explicit answers and tests:

```text
[ ] exact supported filesystem/path root is defined
[ ] symlink policy is explicit and enforced
[ ] oversized files are rejected before expensive transfer where practical
[ ] write atomicity/interruption behavior is understood
[ ] metadata preservation policy is tested
[ ] provider not-found is distinguished from provider/read failure
[ ] unknown write outcomes have an inspect/reconcile strategy
[ ] logical ProjectCoordinator serialization assumptions are documented
[ ] concurrency with in-container processes has been threat-modeled/tested
[ ] UTF-8/text policy is explicit
[ ] dependency/prepared-state invalidation survives every mutation path
[ ] provider errors are normalized into safe actionable VibeEasy errors
[ ] filesystem telemetry is sufficient to diagnose failed/uncertain mutations
[ ] real Cloudflare failure tests cover interrupted/lost-response writes where feasible
[ ] current provider behavior has been verified against pinned versions, not model memory
```

This should become one or more **small executable tasks after the research**, not one giant filesystem rewrite.

---

# What not to do prematurely

Do not immediately add:

```text
custom distributed file locking
generic filesystem abstraction frameworks
fuzzy source repair
Git as an internal per-edit storage engine
multi-file transactions
provider-specific IDs in public APIs
full POSIX durability machinery without a defined requirement
```

The development Sandbox is disposable and Git/checkpoints are the durable source boundary. Filesystem hardening should protect source correctness during active development without pretending the ephemeral container disk is the system of record.

---

# Current direction

Keep the public editing model simple:

```text
workspace.read
→ workspace.edit exact expected text
→ inspect/re-read on conflict
→ workspace.checkpoint for durable source
```

Harden the runtime beneath that contract after evidence-driven provider/filesystem research.

The primary release question is not "can we make the edit algorithm more clever?"

It is:

> Can VibeEasy guarantee that the exact bytes it intended to replace are confined to the intended workspace file, committed without silent corruption, and recoverable/diagnosable when the provider outcome is uncertain?

That is the standard the production filesystem layer should meet.
