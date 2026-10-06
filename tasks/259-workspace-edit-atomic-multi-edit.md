# Task 259 — Atomic Multi-Edit workspace.edit

**Status:** Ready — execute after Task 258.

**Priority:** P0

**Depends on:** [258 — MCP Development Readiness and Release Follow-Up Clarity](258-mcp-development-readiness-and-release-clarity.md) and completed Task 178.

**Successor:** [111 — Auth + Platform Sentry Defect Capture and Source Maps](111-sentry-defect-capture-and-source-maps.md).

## Task-size gate — must pass before implementation

This is one executable coding-agent task.

~~~text
[x] one dominant outcome:
    existing workspace.edit accepts one bounded list of exact replacements
    and applies them atomically to one file
[x] one public contract change
[x] one pure edit-planning algorithm
[x] one serialized file-write path
[x] <=3 milestones
[x] one conflict/atomicity failure model
[x] no second MCP tool
~~~

Mandatory split if implementation grows into multi-file transactions, fuzzy patching, AST transforms, or a second edit protocol.

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Current behavior:

~~~text
workspace.edit
input:
  project_id
  path
  old_text
  new_text
  replace_all=false

→ HeadlessIdeService.editFile
→ AdmittedIdeOperations.editFile
→ one ProjectCoordinator lease
→ runtime.readFile
→ planExactEdit(current, old, new, replace_all)
→ lease.advance
→ runtime.writeFile
~~~

Current exact-edit guarantees already include:

~~~text
literal matching only
no regex replacement semantics
no fuzzy matching
no whitespace normalization
no Unicode normalization
well-formed Unicode required
missing target → edit.context_not_found
ambiguous target → edit.context_ambiguous
final file-size bound checked before write
one source-generation advance for one successful write
~~~

Primary files:

~~~text
packages/contracts/src/workspace.ts
apps/platform/src/ide/mcp.ts
apps/platform/src/ide/service.ts
apps/platform/src/ide/admitted-operations.ts
apps/platform/src/ide/exact-edit.ts
apps/platform/src/ide/exact-edit.test.ts
packages/contracts/src/workspace.test.ts
apps/platform/src/mcp/tools.test.ts
current AX edit/conflict scenarios
docs/agent-interface.md
~~~

## B. Target public contract

Keep the tool name exactly:

~~~text
workspace.edit
~~~

Replace single replacement fields with:

~~~text
{
  project_id,
  path,
  edits: [
    {
      old_text,
      new_text,
      replace_all?: false
    }
  ]
}
~~~

One edit entry is the ordinary single-edit case.

Do not add workspace.edit_many.

Because the product is still closed beta, prefer the clean single contract over a permanent legacy/new union. If current deployed-host compatibility genuinely requires a temporary bridge, keep it narrowly transitional and remove it within this task where practical.

## C. Public bounds

Add:

~~~text
MAX_WORKSPACE_EDITS_PER_CALL = 32
owner: @vibeeasy/contracts
~~~

This is a public wire/API bound, not RuntimeConfig or an environment variable.

Existing MAX_FILE_BYTES remains authoritative.

Each old_text remains non-empty.

## D. Atomic semantics — locked

All edit entries are resolved against the same original file content.

Example:

~~~text
original: A B C

edit 1: A → X
edit 2: X → Y

edit 2 does not match, because X did not exist in the original content.
The entire operation fails and writes nothing.
~~~

Algorithm:

~~~text
1. read the file exactly once under the Project lease
2. validate/decode once
3. resolve every edit against original content
4. if any edit is missing/ambiguous/invalid:
     write nothing
     advance no source generation
5. reject overlapping planned source ranges
6. render one final string from original content + ordered replacements
7. check final byte bound
8. lease.advance exactly once
9. write exactly once
~~~

Never apply edit N and then search the result for edit N+1.

## E. Per-edit match rules

~~~text
replace_all=false:
  zero matches → context_not_found
  multiple matches → context_ambiguous
  one match → one planned source range

replace_all=true:
  zero matches → context_not_found
  one or more exact non-overlapping matches → all planned ranges
~~~

Preserve current literal/index-based semantics.

## F. Cross-edit overlap

Any source range overlap between different edit entries rejects the entire operation.

Examples:

~~~text
original: abcdef

edit A targets abc
edit B targets bc
→ reject

edit A targets ab
edit B targets ef
→ valid
~~~

Two edit entries resolving to the same range also conflict.

Do not resolve overlap by array order.

Prefer one typed edit-domain overlap error if the existing taxonomy cannot express this clearly. Safe public details may include path, edit_index and match_count where relevant, but never raw source snippets.

## G. Result semantics

Return a compact bounded result such as:

~~~text
path
edits_applied
replacements
changed
~~~

Recommended meaning:

~~~text
edits_applied
= number of edit entries that produced at least one actual replacement

replacements
= total source ranges replaced

changed
= replacements > 0
~~~

An old_text == new_text entry must still prove its target exists but does not by itself force a write.

## H. Retry / lost-response / concurrency model

Keep inspect_first semantics.

~~~text
concurrent requests
→ existing ProjectCoordinator serialization remains authoritative

response lost after write
→ write may have committed
→ re-read file before any replay

sub-edit failure before write
→ no file write
→ no source-generation advance
~~~

Do not add caller-generated idempotency keys.

## I. Trust boundary

Project source/edit text is untrusted customer data.

Never:

~~~text
log old_text/new_text
attach edit contents to telemetry
return source snippets in public errors
place source text in MCP descriptions/instructions
~~~

## J. MCP ergonomics

Update the workspace.edit tool description to explicitly say:

~~~text
Apply one or more exact replacements atomically to one file.
All matches are resolved against the same original content.
Any missing, ambiguous, malformed, oversized, or overlapping edit rejects the whole operation.
Read first and re-read conflicts/unknown outcomes.
~~~

Do not echo the edit list in model text.

## K. External research

No provider research is required.

As a design reference only, inspect the current Language Server Protocol TextEdit/WorkspaceEdit rules around document-version edits and overlapping ranges. Do not claim LSP compatibility; VibeEasy owns its own explicit semantics.

---

# Prohibited shortcuts

Do not:

~~~text
add workspace.edit_many
apply edits sequentially
use regex replacement
add fuzzy matching
resolve overlaps by input order
partially write successful sub-edits
advance generation before all edits validate
read/write once per edit
call workspace.edit recursively per edit
allow unbounded edits
log edit/source content
add Python/sed/perl helper dependency
change workspace.write semantics
~~~

---

## Goal

Make the existing workspace.edit efficiently apply multiple exact replacements to one file atomically without weakening current conflict and inspect-first safety.

## Why now

Real MCP dogfood showed that several small UI/string changes require several round trips even though the exact-edit primitive is already safe and useful.

One bounded atomic multi-edit reduces:

~~~text
MCP round trips
repeated lease/read/write cycles
stale-context windows
agent latency
~~~

This is P0 because it improves the core development loop for ordinary app-building work.

## Required context

Read:

~~~text
AGENTS.md
docs/task-authoring.md
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
tasks/178-mcp-tool-usability-and-discovery.md
tasks/258-mcp-development-readiness-and-release-clarity.md
packages/contracts/src/workspace.ts
apps/platform/src/ide/mcp.ts
apps/platform/src/ide/service.ts
apps/platform/src/ide/admitted-operations.ts
apps/platform/src/ide/exact-edit.ts
apps/platform/src/ide/exact-edit.test.ts
apps/platform/src/sandbox/workspace.ts
packages/contracts/src/workspace.test.ts
apps/platform/src/mcp/tools.test.ts
current AX edit/recovery scenarios
~~~

## Locked decisions

~~~text
one tool only: workspace.edit
one file per call
1..32 edits
all edits match original content
all-or-nothing write
cross-edit overlaps rejected
one read
one source-generation advance
one write
no fuzzy matching
no source snippets in public failures
inspect-first semantics unchanged
~~~

## Scope

### Expected to change

~~~text
packages/contracts/src/workspace.ts
packages/contracts/src/workspace.test.ts
apps/platform/src/ide/exact-edit.ts
apps/platform/src/ide/exact-edit.test.ts
apps/platform/src/ide/admitted-operations.ts
apps/platform/src/ide/mcp.ts
focused MCP/application tests
AX edit scenario
docs/agent-interface.md
~~~

### May change if required

~~~text
packages/contracts/src/errors.ts
normalized MCP manifest/context budgets
~~~

### Do not change

~~~text
workspace.write
file size policy
ProjectCoordinator design
filesystem runtime implementation
preview/deployment/Sentry behavior
workspace.exec
~~~

# Engineering proof obligations

Prove:

~~~text
one edit
→ same current behavior

four disjoint edits
→ one read
→ one generation advance
→ one write
→ expected final file

same-original semantics
→ later edit cannot target text created by earlier edit

one missing edit
→ no write / no generation advance

one ambiguous edit
→ no write / no generation advance

overlap
→ no write / useful conflict

replace_all + another disjoint edit
→ valid

replace_all overlapping another edit
→ reject

final result >1 MiB
→ reject before write

malformed Unicode anywhere
→ reject all

BOM / CRLF / no trailing newline
→ preserve existing semantics

lost response after committed write
→ re-read reveals result
→ no blind replay guidance

concurrent calls
→ existing Project serialization remains authoritative

MCP discovery
→ same tool name/count
→ bounded edits array + accurate schema descriptions
~~~

## Implementation playbook

### Milestone 1 — pure atomic planner

Generalize the exact-edit pure algorithm so it resolves every requested source range against one original string, detects overlap, and renders one final string.

### Milestone 2 — contract + application path

Replace the public single-edit fields with the bounded edits array and preserve one file read, one source-generation advance and one write.

### Milestone 3 — MCP/AX proof

Update actual MCP discovery/minimal-call tests and AX so a realistic several-string change uses one workspace.edit call and conflicts still recover by re-read.

# Verification ladder

~~~bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm eval:ax
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm check
git diff --check
~~~

No provider deployment is required unless current public-contract rollout policy proves otherwise.

# Acceptance criteria

- [ ] workspace.edit accepts a bounded 1..32 edits array and no second edit tool exists;
- [ ] every match is resolved against the same original content;
- [ ] any missing, ambiguous, malformed, oversized or overlapping edit rejects the whole operation;
- [ ] successful multi-edit performs one read, one generation advance and one write;
- [ ] existing exact-match/Unicode/BOM/line-ending/file-size behavior is preserved;
- [ ] inspect-first unknown-outcome semantics remain unchanged;
- [ ] MCP discovery/AX proves several independent changes in one call;
- [ ] deterministic/full gates pass.

# Stop condition

Stop when workspace.edit safely replaces one or many exact regions in one file. Do not add multi-file transactions, fuzzy patches or shell-based editing.

# Non-goals

~~~text
No workspace.edit_many
No multi-file transaction
No unified diff parser
No fuzzy matching
No AST transform framework
No Python/sed helper
~~~

# Completion report

Append:

~~~text
Implemented:
Contract:
Planner semantics:
Atomicity/generation evidence:
Conflict/overlap evidence:
MCP/AX usability:
Tests:
Docs impact:
Compatibility handling:
Deviations:
Follow-ups intentionally not done:
~~~
