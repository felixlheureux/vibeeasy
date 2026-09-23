# Task 42 — Harden Pending Task Runbooks

**Priority: P0 — execution reliability, perform before handing remaining major tasks to coding agents**

## Goal

Bring the remaining **unfinished substantial tasks** into the coding-agent-ready format defined by `docs/task-authoring.md` and `tasks/TEMPLATE.md`.

This task changes planning/runbook quality only. It does not implement product code.

The outcome is that each remaining substantial task gives a coding agent:

```text
clear starting files/modules
locked decisions
implementation decisions still open
expected/forbidden touch points
ordered implementation playbook
milestone validation gates
failure/recovery cases where relevant
verification ladder
explicit stop condition
completion-report format
```

without duplicating repository-wide architecture/testing rules already owned by active docs.

## Why now

Several current tasks are detailed requirements documents but still leave too much freedom around implementation order and ownership. Agents can satisfy individual bullets while introducing the wrong abstraction, touching the wrong layer, or accumulating failures before validating the foundational seam.

The repository now has an explicit task-authoring contract. Apply it to pending work before the implementation surface grows further.

## Required context

Read:

```text
- docs/task-authoring.md
- tasks/TEMPLATE.md
- tasks/README.md
- docs/README.md
```

For each task being hardened, read only the additional authoritative docs that task already requires.

## Scope

Harden unfinished substantial tasks in the current execution queue, prioritizing the next tasks before later work.

First pass order:

```text
41 → 38 → 40 → 39
→ 24 → 25 → 26 → 27 → 28 → 29 → 30 → 36 → 31 → 32 → 33 → 34 → 37
→ 16 → 35 → 17
```

Task 12 may be hardened only if it is still actively unfinished when this task runs; do not rewrite it after completion merely for formatting.

Do not rewrite completed Tasks 01–23 simply to match the new template.

## Locked decisions

- Existing task product invariants remain unchanged unless current code/upstream research proves a mechanism stale.
- This is not permission to reprioritize the queue.
- This is not permission to split every large task mechanically.
- Do not duplicate `AGENTS.md`, `docs/agent-interface.md`, `docs/code-architecture.md`, `docs/testing.md`, or `docs/external-dependency-research.md` into tasks.
- Preserve useful research already embedded in a task.
- Preserve historical completion evidence already recorded in pending task files.

## Implementation decisions still open

- Exact milestone boundaries per task.
- Whether a small task needs every template section.
- Exact starting-file list after inspecting current main.

## Expected to change

```text
tasks/*.md for unfinished substantial tasks
```

### May change if required

```text
tasks/README.md
```

only to clarify readiness/queue wording.

### Do not change

```text
production code
test code
active architecture docs
package dependencies
CI configuration
```

unless fixing a broken task link/reference requires a tiny documentation correction.

# Implementation playbook

## Milestone 1 — Harden the immediate foundation chain

Tasks:

```text
41
38
40
39
```

For each task:

1. Inspect current repository paths before writing the starting map.
2. Add `Implementation starting point` / current implementation map.
3. Mark settled product/architecture decisions as locked.
4. Mark genuinely local implementation choices as open.
5. Add `Expected to change / May change / Do not change` guidance.
6. Convert a flat requirement list into 2–6 ordered milestones when the task is large enough.
7. Give every milestone focused validation and a stop-and-fix gate.
8. Add explicit failure/recovery cases only where they matter.
9. Add verification ladder and stop condition.
10. Keep existing acceptance criteria; sharpen vague items rather than replacing them with implementation steps.

Validate before continuing:

```text
- every task links only relevant active docs;
- implementation path is consistent with current main;
- no new product decision was invented during runbook editing.
```

## Milestone 2 — Harden the closed-beta feature queue

Tasks:

```text
24, 25, 26, 27, 28, 29, 30, 36, 31, 32, 33, 34, 37
```

Use the same procedure.

For provider-heavy tasks, make the external research questions specific instead of merely saying “research provider first.”

For architecture-sensitive tasks, point to the exact existing pattern the implementation should imitate where one already exists.

For task sequences with dependencies, state what prior task output should already exist and must be reused rather than reimplemented.

## Milestone 3 — Harden release/observability tasks

Tasks:

```text
16, 35, 17
```

Make cloud/provider/observability evidence and stop conditions especially explicit.

Do not let an unavailable external suite become an implicit pass.

# Review checklist per task

A task is agent-ready only if a reviewer can answer yes to the applicable questions:

```text
Outcome
- Is the concrete done-state obvious?

Starting point
- Does the task name the smallest useful current file/module set to inspect first?
- Does it name a known-good existing pattern when one exists?

Decision clarity
- Are settled decisions visibly locked?
- Are open local implementation choices visibly open?

Scope
- Is it clear what may/should/not change?

Execution
- Is there an ordered path rather than only a flat requirements list?
- For large tasks, are there independently verifiable milestones?
- Does each milestone have a focused validation gate?

Failure behavior
- Are important non-happy paths explicit?

Verification
- Is the focused → package/tier → repository → external verification ladder clear?

Stopping
- Is there an explicit stop condition preventing opportunistic cleanup?

Context
- Does the task avoid copying irrelevant repository-wide rules?
```

## Acceptance criteria

- [ ] `docs/task-authoring.md` remains the authoritative task-writing contract.
- [ ] Every unfinished substantial task in the execution queue has an implementation starting map.
- [ ] Large unfinished tasks have ordered milestones with validation gates.
- [ ] Locked decisions and genuinely open implementation choices are distinguishable.
- [ ] Expected/forbidden touch points are clear enough to prevent obvious layer drift.
- [ ] Verification ladders distinguish deterministic tests from provider/cloud/AX evidence.
- [ ] Every hardened task has an explicit stop condition.
- [ ] Completed historical tasks are not rewritten for formatting alone.
- [ ] No product implementation is performed as part of this task.

# Stop condition

Stop when all unfinished substantial queued tasks are executable using `docs/task-authoring.md` without requiring the coding agent to invent the implementation sequence or broad architecture.

Do not use this task to change product scope or implement follow-up ideas discovered while editing task files.

# Non-goals

- No production-code changes.
- No new architecture framework.
- No rewriting completed task history.
- No requirement that every tiny task contain every template heading.
- No duplication of active architecture/testing documents into task files.

# Completion report

Report:

```text
Implemented: task files hardened
Research: task-authoring guidance used
Tests: documentation/link checks only
Provider/cloud/AX evidence: not applicable
Docs impact: task/runbook docs only
Deviations from task: ...
Follow-ups intentionally not done: ...
```
