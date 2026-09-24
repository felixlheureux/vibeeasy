# Task 82 — Workspace Execution and Output Bounds

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: enforce Task-78 command-duration and stdout/stderr/log bounds at the Headless IDE runtime/application boundary without weakening unknown-outcome semantics.

```text
- workspace runtime/service result bounds
- <=3 milestones
- one execution timeout/truncation failure model
- no browser/code/deployment quota work
```

## Goal

Make workspace commands/log reads explicitly bounded in time and output size while preserving `execution_outcome=unknown` when timeout/disconnect means side effects may have occurred.

## Why now / dependency

Depends on Task 78 and the existing exec/logs runtime.

## Required context

Read:

```text
tasks/30-closed-beta-quotas-and-guardrails.md
tasks/78-beta-quota-policy-foundation.md
docs/agent-interface.md
apps/platform/src/ide/service.ts
workspace runtime/process helpers
protocol exec/log result schemas
```

## Locked decisions / invariants

```text
- command duration/output limits come from Task-78 policy;
- timeout never implies command did not run;
- unknown outcomes remain inspect-first;
- truncation is explicit, never silent;
- bounded stdout/stderr/log content is not copied into platform telemetry by generic paths;
- no arbitrary kill/retry loop is added.
```

## Scope

Expected: workspace process/runtime/service/protocol tests; do not change browser/code/deployment surfaces.

# Implementation playbook

## Milestone 1 — command duration + outcome semantics

Wire configured command timeout through the authoritative runtime path and preserve typed timeout/outcome mapping.

**Gate:** timed-out side-effectful command fixture returns unknown/inspect-first semantics.

## Milestone 2 — stdout/stderr bounds

Bound captured command output at the lowest practical layer and expose `truncated` truthfully through service/protocol.

## Milestone 3 — workspace logs bounds

Apply explicit byte/line bounds to logs using current product result shape, with cursor/continuation only if the existing contract requires it.

# Failure / recovery cases to implement

```text
command exceeds timeout
process result arrives after timeout
stdout/stderr exceeds bound
logs exceed bound
runtime/provider disconnect with uncertain command outcome
```

# Tests

```text
timeout unknown outcome
bounded stdout/stderr with truncated=true
bounded logs
no silent truncation
retry metadata remains inspect-first when needed
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check
```

# Acceptance criteria

- [ ] command duration is bounded by central policy;
- [ ] timeout preserves unknown-outcome semantics;
- [ ] command/log outputs are explicitly bounded;
- [ ] truncation is surfaced truthfully;
- [ ] generic telemetry does not ingest customer output;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when workspace execution/output cost is bounded; do not touch browser/code/deployment limits.

# Non-goals

```text
- No command scheduler.
- No browser/code quotas.
- No automatic retry of uncertain commands.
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
