# Task 76 — TypeScript Definition and References

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: expose bounded semantic definition/reference lookup on top of the Task-75 TypeScript runtime.

```text
- protocol/service/MCP for definition + references only
- <=2 milestones
- one semantic-location failure model
- no diagnostics synchronization work
```

## Goal

Add `code.definition` and `code.references` that return bounded workspace-relative semantic locations without source bodies or provider/LSP internals.

## Why now / dependency

Depends on Task 75. Task 77 adds diagnostics/edit synchronization separately.

## Required context

Read:

```text
tasks/29-typescript-code-intelligence.md
tasks/75-typescript-semantic-runtime-and-outline.md
docs/agent-interface.md
current semantic runtime/service
packages/protocol code schemas
```

## Current implementation / starting map

Reuse Task-75 runtime/session/path normalization and bounded-result conventions.

## Locked decisions / invariants

```text
- results are semantic, never grep fallbacks mislabeled as semantic;
- locations are workspace-relative;
- source bodies are not returned by default;
- zero/multiple definitions are represented truthfully;
- references are bounded/paginated;
- source-derived names/text remain untrusted result data;
- both tools are READ operations.
```

## Implementation decisions still open

```text
- exact position input shape compatible with current semantic runtime;
- exact cursor/continuation representation for references;
- exact default/max result bounds.
```

## Scope

### Expected to change

```text
protocol semantic schemas
IDE semantic service/runtime adapter methods
MCP tool registration
focused definition/reference tests
```

### Do not change in this task

```text
semantic runtime lifecycle
code.diagnostics
source editing
multi-language support
```

# Implementation playbook

## Milestone 1 — definition normalization

Add precise position input, normalize zero/one/multiple provider results to bounded workspace-relative locations, and expose `code.definition`.

**Gate:** imported/aliased symbol fixtures resolve semantically and outside-workspace paths fail closed.

## Milestone 2 — bounded references

Add `code.references` with explicit limit/cursor/truncation semantics and no source excerpts. Verify unrelated textual matches are excluded.

# Failure / recovery cases to implement

```text
zero definitions
multiple definitions
outside-workspace provider location
large reference set
stale/lost semantic process handled by Task-75 recovery path
```

# Tests

```text
import/alias definition
multiple-definition truthfulness
semantic references exclude textual false positives
pagination/bounds
workspace-relative paths
READ annotations/retry semantics
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check
```

# Documentation impact

Update agent-interface/architecture docs only for implemented semantic-tool guidance.

# Acceptance criteria

- [ ] definition returns truthful bounded semantic locations;
- [ ] references are semantic, bounded, and paginated;
- [ ] no source bodies/provider IDs/absolute paths leak;
- [ ] tools use Task-75 runtime and READ metadata;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when definition/references are stable; do not add diagnostics or rename/completion.

# Non-goals

```text
- No diagnostics.
- No semantic rename.
- No grep fallback presented as semantic data.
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
