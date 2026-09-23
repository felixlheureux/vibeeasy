# Task NN — <Concrete outcome>

**Priority:** <P0/P1/...>

## Task-size gate — must pass before implementation

This file is an **executable coding-agent task**, not an epic.

Before assigning it, verify:

```text
[ ] one dominant mergeable engineering outcome
[ ] approximately 30–90 minutes of focused human-equivalent work in the common case
[ ] roughly a few hundred lines of net implementation when practical
[ ] 1–3 tightly coupled implementation boundaries/modules
[ ] no more than 3 implementation milestones
[ ] one primary failure/recovery model
[ ] one reviewable PR-sized diff
[ ] acceptance criteria all prove this same outcome
```

**Mandatory split:** create separate numbered tasks instead if any of these is true:

```text
- 4+ independently meaningful implementation milestones;
- a milestone could ship independently as a valid green PR;
- 3+ architectural domains have different invariants;
- multiple unrelated provider/protocol research tracks drive separate code paths;
- independent portions require different external environments/credentials;
- acceptance criteria describe several distinct outcomes;
- the work would reasonably be reviewed as multiple PRs;
- the task is clearly larger than one focused agent session / roughly 90 minutes of normal human implementation effort.
```

Do not make an oversized task acceptable by adding more milestones or prose. Use a parent plan/queue entry for the broader objective and small numbered tasks for execution.

See `docs/task-authoring.md` for the authoritative sizing rules and the narrow unsplittable-migration exception.

Do not resize an already in-flight task; apply this gate before the next task begins.

## Goal

Describe the concrete state that must be true when this task is complete.

Keep this short, outcome-oriented, and singular.

A good test: the goal should fit in one sentence without using `and` to join unrelated engineering outcomes.

Example:

```text
Make all existing structured MCP tools advertise canonical output schemas and return compact structured results without duplicating full JSON into text.
```

## Why now / dependency

Explain why this task exists now and what it blocks/unblocks.

Do not repeat project history unless it changes implementation decisions.

## Required context

Read only the task-relevant authoritative material before editing:

```text
- docs/<relevant>.md
- current implementation paths below
```

If fast-moving external behavior is involved, also follow `docs/external-dependency-research.md`.

If this section needs many unrelated docs merely to understand the task, reconsider whether the task is too broad.

## Current implementation / starting map

Inspect these current files/modules first:

```text
- path/to/file.ts          # why it matters
- path/to/other.ts         # why it matters
```

Known-good repository patterns to reuse:

```text
- path/to/example.ts       # pattern to imitate
```

Current problem/gap:

```text
Describe what is wrong today using concrete current behavior.
```

Paths are starting points, not permission to overwrite newer correct code. Inspect current contents before editing.

**Sizing alarm:** if the core `Expected to change` set grows beyond roughly 8–10 implementation files across multiple subsystems, re-run the task-size gate. Tests/docs supporting the same outcome are not equivalent to an independent architectural boundary.

## Locked decisions / invariants

These are already decided and should not be re-litigated during implementation:

```text
- ...
- ...
```

If current upstream behavior invalidates a listed mechanism, preserve the underlying product invariant and use the current supported mechanism.

## Implementation decisions still open

These may be chosen by the implementing agent using current code/research:

```text
- exact local helper name
- exact small file split
```

Do not put major product/architecture decisions here unless the task is explicitly a research/design task.

## Scope

This task includes:

```text
- ...
- ...
```

### Expected to change

```text
- path/module
- path/module
```

### May change if required

```text
- adjacent path/module
```

### Do not change in this task

```text
- unrelated domain/behavior
- stable public contract not owned by this task
```

If scope naturally divides into several independently shippable groups, stop and split the task before implementation.

## External research questions

_Omit if no material external dependency/protocol/provider behavior is involved._

Before coding, verify the current pinned implementation and official upstream answer to the few questions that directly affect this outcome:

```text
1. ...?
2. ...?
```

Record concise implementation consequences before editing.

Do not research broadly without tying findings to a task decision. Several unrelated research tracks are a task-split signal.

# Implementation playbook

Follow this order unless current code proves a step is already correctly implemented.

## Milestone 1 — <small coherent deliverable>

### Deliverable

Describe what exists after this milestone.

### Implementation direction

```text
1. Add/change the authoritative type/schema/seam first.
2. Reuse <existing pattern> rather than inventing <bad abstraction>.
3. Migrate the caller(s) owned by this outcome.
4. Remove/disable the obsolete parallel path when safe.
```

### Expected touch points

```text
- path/file.ts
- path/file.test.ts
```

### Validate before continuing

```bash
<focused command>
```

Also assert:

```text
- observable invariant
```

**Gate:** if this milestone is red, fix it before starting the next milestone unless the task explicitly documents a temporarily non-compiling migration sequence.

## Milestone 2 — <next tightly coupled deliverable, if needed>

### Deliverable

...

### Implementation direction

...

### Expected touch points

...

### Validate before continuing

```bash
...
```

**Gate:** fix failures before continuing.

## Milestone 3 — <final tightly coupled deliverable, only if needed>

...

<!-- Normal maximum: 3 implementation milestones. If you need Milestone 4+, split into separate numbered tasks. -->

# Cross-cutting implementation rules

Include only rules specific to this task, for example:

```text
- application service owns semantics; transports remain adapters
- no public provider IDs
- no raw process.env outside the typed config loader
- no new generic framework/package
```

Do not paste repository-wide instructions already owned by `AGENTS.md` or active docs.

# Failure / recovery cases to implement

List the important non-happy paths for this one outcome:

```text
- ...
- ...
```

Omit trivial exhaustive error catalogs.

If several unrelated failure models are needed, split the task.

# Tests

Add/adjust the smallest tests that prove the behavior at the correct boundary.

Required focused coverage:

```text
- ...
- ...
```

Follow `docs/testing.md` for tier/folder/secrets/network conventions.

# Verification ladder

Run in this order so failures remain local and diagnosable:

```bash
# 1. focused tests
...

# 2. affected package tier(s)
...

# 3. architecture/contract checks when relevant
...

# 4. full deterministic repository gate
corepack pnpm check
```

If the task requires a real cloud/provider/AX suite, list it separately:

```bash
...
```

A skipped/unconfigured external suite is **not** a pass; report it accurately.

Several unrelated external suites are a sizing warning.

# Documentation impact

Update only docs whose durable implemented contract changes:

```text
- docs/...
```

If no active doc changes, completion report must state why.

# Acceptance criteria

The task is complete only when the small set of statements proving this single outcome are observably true:

- [ ] ...
- [ ] ...
- [ ] focused validation is green;
- [ ] `corepack pnpm check` is green unless explicitly exempted;
- [ ] required provider/cloud/AX evidence passed or is reported accurately as unavailable/failed;
- [ ] docs impact is handled;
- [ ] obsolete path/duplicate implementation owned by this task is removed;
- [ ] no unrelated cleanup is included.

**Sizing alarm:** if you need more than roughly 8 independent behavioral acceptance criteria, reconsider whether this is several tasks disguised as one checklist.

# Stop condition

Stop when the acceptance criteria for this one outcome are proven.

Do **not** continue with opportunistic refactors, adjacent fixes, dependency upgrades, new abstractions, or newly discovered follow-up work.

If additional work is valuable but independently mergeable, create/report a follow-up task instead of expanding this one.

# Non-goals

Explicitly exclude plausible but unwanted work:

```text
- No ...
- No ...
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
