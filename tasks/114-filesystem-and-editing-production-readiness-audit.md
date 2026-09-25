# Task 114 — Filesystem and Editing Production Readiness — Parent Research/Audit

**Priority:** P0 — pre-beta release blocker

> **Parent research/audit — do not assign as one implementation PR.**
>
> This task converts `discussions/filesystem-and-editing-production-hardening.md` into an explicit release gate. Its outcome is an evidence-backed filesystem safety decision plus small executable remediation tasks where current behavior is not production-safe. Do not implement a broad filesystem rewrite inside this audit.

## Goal

Prove that VibeEasy's Project development filesystem/source-mutation layer has explicit, production-defensible semantics for confinement, symlinks, write atomicity/interruption, unknown outcomes, metadata, bounds, concurrency, and provider errors before real users depend on `workspace.write` / `workspace.edit`.

## Why now / dependency

Run after the final workspace/edit/runtime/checkpoint behavior is implemented and before Task 37 closes the complete public-surface audit or Task 35 final acceptance passes.

The current exact-edit algorithm is intentionally simple and strong. The unresolved release risk is the provider/filesystem layer beneath it.

## Required context

Read:

```text
discussions/filesystem-and-editing-production-hardening.md
tasks/TEMPLATE.md
tasks/39-agent-source-editing-and-ax-evals.md
tasks/48-distributed-runtime-correctness-and-cloud-safety.md
tasks/82-workspace-execution-and-output-bounds.md
docs/project-vocabulary.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/ide/**
apps/platform/src/sandbox/** current filesystem/runtime helpers
apps/platform/src/sandbox/processes.ts (`PROJECT_DIR = /workspace/project`)
pinned @cloudflare/sandbox version + generated types/source used by the repo
```

## Canonical workspace invariant

This audit starts from the post-Task-115 vocabulary/runtime contract:

```text
Project = VibeEasy-owned resource
Project development source root = /workspace/project
runtime constant = PROJECT_DIR
application/app = generated/executable software only
```

No finding may reintroduce `PROJECT_DIR`, `/workspace/project`, `ProjectCoordinator`, `app_id`, or other Project-as-App vocabulary as a shortcut.

## Audit principle

Do **not** start by designing a custom filesystem layer.

For every question, classify the evidence:

```text
official documented guarantee
pinned SDK/type/source behavior
actual real-Sandbox observation
POSIX/Linux guarantee applicable to the concrete implementation
VibeEasy product requirement
residual assumption / unresolved risk
```

Only add implementation complexity where it closes a concrete correctness/security gap relevant to the beta durability model.

Remember:

```text
active Sandbox filesystem = ephemeral Project working state
Git checkpoint + DB snapshot = durable recovery boundary
```

Do not demand full local-disk crash durability that the product does not need, but do demand that ordinary source mutation cannot silently escape `/workspace/project`, corrupt the target, or lie about an unknown outcome.

## Research tracks — all must produce explicit decisions

### 1. Path confinement and symlinks

Determine the actual Sandbox/provider behavior for path resolution and symlinks.

Decide and document one policy for all source mutations:

```text
- whether symlinks are followed;
- whether final canonical target must remain under PROJECT_DIR (`/workspace/project`);
- whether reads/writes differ;
- how TOCTOU/symlink replacement risk is handled if relevant;
- how future rename/delete operations must reuse the same policy.
```

A lexical `..` check alone is not sufficient evidence of confinement.

### 2. Existing-file write atomicity and interruption

Inspect the pinned Sandbox SDK/container file service for `writeFile`, streaming writes, rename behavior, temp-file behavior, and mode preservation.

Answer:

```text
Can an existing target be truncated/partially observed on interruption?
Is provider `writeFile` documented/implemented as atomic replacement?
If not, is same-directory temp + rename supported and appropriate?
What namespace-atomicity guarantee is needed vs crash-durability/fsync?
How are abandoned temp files identified/cleaned safely?
```

Do not infer guarantees from API method names.

### 3. Unknown write outcome / reconciliation

Model:

```text
write may have committed remotely
→ Worker/RPC response is lost
```

Decide whether the runtime should reconcile by reading current bytes/hash and classifying:

```text
desired bytes visible → converged success
original bytes visible → known not-applied / retry policy
neither → outcome unknown / inspect-first
read unavailable → outcome remains unknown
```

Do not convert uncertainty into blind retry.

### 4. Read-before-write error classification

Audit helpers that currently treat broad read failure as “file missing”.

Provider/runtime errors must distinguish at least:

```text
not found
vs
real read/provider/runtime failure
```

Only true not-found may fall through to creation semantics.

### 5. File-size and transfer bounds

Verify whether metadata/stat can reject oversized files before full transfer.

Define/enforce the appropriate boundaries for:

```text
HTTP/MCP request bytes
old_text/new_text bytes
existing source bytes transferred
resulting file bytes
provider/RPC transfer limits
```

Do not use JavaScript character count as a byte-size guarantee.

### 6. Metadata preservation

Determine current behavior for existing-file replacement:

```text
executable/mode bits
ownership where relevant
mtime/ctime expectations
symlink identity
hard-link implications if relevant
```

Define only the metadata VibeEasy actually promises to preserve. The executable bit requires an explicit answer.

### 7. Text/binary contract

Define the beta contract for `workspace.read/write/edit`:

```text
strict UTF-8
BOM behavior
embedded NUL
binary files that happen to decode as UTF-8
line-ending/final-newline preservation
malformed input/source behavior
```

Preserve the exact-edit invariants already proven by Task 39.

### 8. Concurrency beyond ProjectCoordinator

Document what `ProjectCoordinator` proves and what it does not prove about processes inside the Sandbox.

Evaluate realistic races from:

```text
background generated-application process
watcher/code generator
package lifecycle hook
running application
future filesystem operations
```

Decide whether beta requires only VibeEasy-operation serialization or a stronger compare-and-replace/file-state guard. Do not add advisory/distributed locking without evidence that it solves a real supported race.

### 9. Provider preparation/read-write path

Measure/inspect repeated Project workspace `prepare` around read/write and decide whether it is merely overhead or a correctness/lifecycle problem.

If optimization is justified, preserve the `WorkspaceRuntime` provider boundary; do not leak `ISandbox` into the application service.

### 10. Dependency/prepared-state invalidation

Prove every source mutation path preserves dependency/runtime fingerprint invalidation for files such as:

```text
package.json
pnpm-lock.yaml
pnpm-workspace.yaml
```

and any later build/runtime configuration that the current prepare logic treats as authoritative.

### 11. Observability and operator diagnosis

Prove filesystem failures can be diagnosed through the existing typed error/telemetry layer without exporting source content or raw provider payloads.

At minimum distinguish:

```text
validation/path rejection
not found
provider/read failure
write failure
outcome unknown/reconciliation required
size/bound violation
```

## Modern implementation-pattern research

Re-check current engineering patterns from authoritative/current implementations where they materially inform a decision:

```text
Cloudflare Sandbox docs + pinned source/types
Linux/POSIX rename/path/symlink semantics actually relevant to the container filesystem
OpenAI Codex apply-patch/file-write implementation
Google Gemini CLI filesystem/edit helpers
Anthropic text-editor contract
Aider SEARCH/REPLACE implementation
```

Borrow implementation techniques only when they fit VibeEasy's actual provider/durability model. Do not copy vendor-specific patch syntax or fuzzy matching into the public contract.

## Required evidence artifact

Produce a concise checked decision matrix:

```text
area
current VibeEasy behavior
provider/OS guarantee actually verified
risk
chosen beta invariant
implementation required? yes/no
owning follow-up task ID / none
real test required before release
residual accepted risk
```

Do not close the audit with “looks fine” prose.

## Finding rule — mandatory

For every material implementation gap:

```text
1. record the exact evidence;
2. identify the smallest owning boundary (protocol/service/runtime/provider/test);
3. create a new numbered executable task using tasks/TEMPLATE.md;
4. give that child one dominant outcome and one failure model;
5. include exact provider/source facts discovered here;
6. require focused + real-provider proof where the behavior cannot be established locally;
7. do not implement unrelated findings inside this audit;
8. rerun the focused audit item after the child lands.
```

Typical child-task shapes might be:

```text
atomic existing-file replacement
symlink-safe workspace confinement
unknown-write reconciliation
provider file-error normalization
pre-read file-size guard
```

Only create those tasks if evidence says they are required.

## Prohibited audit shortcuts

```text
- assume writeFile is atomic because it has a simple API;
- assume ProjectCoordinator prevents in-container process races;
- treat lexical path normalization as symlink confinement proof;
- treat every read error as not-found;
- add read-after-write verification everywhere without a defined guarantee it buys;
- add fsync/distributed locks from generic POSIX folklore without matching the Sandbox durability requirement;
- use fuzzy source matching as a filesystem correctness fix;
- weaken exact edit conflict semantics;
- claim provider behavior from model memory instead of pinned docs/source/real evidence;
- reintroduce /workspace/project or PROJECT_DIR while hardening filesystem behavior;
- leave a release-critical unknown as a discussion note with no owner.
```

## Parent completion condition

Task 114 is complete only when:

```text
- every research track above has an explicit evidence-backed beta decision;
- current pinned Cloudflare Sandbox/provider behavior was inspected, not assumed;
- all release-critical implementation gaps became small executable tasks;
- all release-blocking child tasks are resolved and the affected evidence rerun;
- path/symlink policy explicitly confines Project source to /workspace/project;
- write interruption/atomicity semantics are explicit;
- unknown write outcomes have a truthful policy;
- read errors and file-size bounds are correctly classified/enforced;
- metadata/text/concurrency/preparation invariants are documented and tested at the owning boundary;
- `corepack pnpm check:architecture` still rejects legacy Project-as-App workspace vocabulary;
- no unresolved critical source-corruption/workspace-escape risk remains.
```

Task 37 and Task 35 must treat an incomplete Task 114 or unresolved release-blocking child as a beta blocker.

## Non-goals

```text
- No generic virtual filesystem framework.
- No full POSIX filesystem emulation.
- No distributed locking system without evidence.
- No new patch language.
- No fuzzy editing.
- No Git-per-edit storage engine.
- No pretending ephemeral Sandbox disk is the durable system of record.
```

## Completion report

Report exactly:

```text
Audited pinned versions/environment:
Decision matrix:
Provider/source/OS research:
Current-code evidence:
Real Sandbox evidence:
Release-blocking child tasks / none:
Resolved child tasks / none:
Residual accepted risks:
Docs impact:
```
