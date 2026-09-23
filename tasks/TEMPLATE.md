# Task NN — <Concrete outcome>

**Priority:** <P0/P1/...>

## Goal

Describe the concrete state that must be true when this task is complete.

Keep this short and outcome-oriented.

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
- docs/<relevant>.md
- current implementation paths below
```

If fast-moving external behavior is involved, also follow `docs/external-dependency-research.md`.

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

## External research questions

_Omit if no material external dependency/protocol/provider behavior is involved._

Before coding, verify the current pinned implementation and official upstream answer to:

```text
1. ...?
2. ...?
3. ...?
```

Record concise implementation consequences before editing.

Do not research broadly without tying findings to a task decision.

# Implementation playbook

Follow this order unless current code proves a step is already correctly implemented.

## Milestone 1 — <small coherent deliverable>

### Deliverable

Describe what exists after this milestone.

### Implementation direction

```text
1. Add/change the authoritative type/schema/seam first.
2. Reuse <existing pattern> rather than inventing <bad abstraction>.
3. Migrate the first caller.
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

**Gate:** if this milestone is red, fix it before starting Milestone 2 unless the task explicitly documents a temporarily non-compiling migration sequence.

## Milestone 2 — <next coherent deliverable>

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

<!-- Add more milestones only when they materially reduce implementation ambiguity. -->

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

List important non-happy paths that must be designed and tested:

```text
- ...
- ...
```

Omit trivial exhaustive error catalogs.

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

# Documentation impact

Update only docs whose durable implemented contract changes:

```text
- docs/...
```

If no active doc changes, completion report must state why.

# Acceptance criteria

The task is complete only when all applicable statements are observably true:

- [ ] ...
- [ ] ...
- [ ] focused validation is green;
- [ ] `corepack pnpm check` is green unless explicitly exempted;
- [ ] required provider/cloud/AX evidence passed or is reported accurately as unavailable/failed;
- [ ] docs impact is handled;
- [ ] obsolete path/duplicate implementation owned by this task is removed;
- [ ] no unrelated cleanup is included.

# Stop condition

Stop when the acceptance criteria are proven.

Do **not** continue with opportunistic refactors, unrelated dependency upgrades, new abstractions, or adjacent feature work.

If additional work is valuable but not required, report it as a follow-up instead of implementing it silently.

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
