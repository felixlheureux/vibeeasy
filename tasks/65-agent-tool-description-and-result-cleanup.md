# Task 65 — Agent Tool Description and Result Cleanup

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: align existing Apps/Workspace tool-local descriptions and compact results with the actual post-Task-64 operating contract.

```text
- typed tool registry + canonical result schemas
- <=3 milestones
- no server-instruction redesign
- no business-semantics changes unless a tiny direct contract bug is found
```

## Goal

Make existing Apps/Workspace tool descriptions and structured results concise, truthful, and optimized for the next agent decision without duplicating server instructions or leaking internal/provider state.

## Why now / dependency

Depends on Task 64. Task 66 then freezes the complete operating contract with protocol/context regression tests.

## Required context

Read:

```text
tasks/26-model-independent-mcp-operating-contract.md
tasks/64-mcp-server-operating-instructions.md
docs/agent-interface.md
Task-40 typed registry/manifest
packages/protocol/src/**
apps/platform/src/apps/mcp.ts
apps/platform/src/ide/mcp.ts
```

## Current implementation / starting map

Inspect the normalized manifest, Task-64 instructions, and current result schemas. Prefer fixing contract facts in canonical schemas rather than prose.

## Locked decisions / invariants

```text
- server instructions own cross-tool workflow;
- tool descriptions own operation-local guidance only;
- structured data is authoritative;
- descriptions/results omit workspace/provider/internal IDs;
- app_id remains explicit after project selection;
- workspace.edit exact conflict semantics remain unchanged;
- result surfaces stay bounded and compact.
```

## Implementation decisions still open

```text
- exact wording;
- smallest missing structured cue, if any, required for next-step clarity.
```

## Scope

### Expected to change

```text
apps/platform/src/apps/mcp.ts
apps/platform/src/ide/mcp.ts
Task-40 tool registry/manifest data
packages/protocol result schemas only for small direct contract gaps
focused contract tests
```

### Do not change in this task

```text
server instructions
project lifecycle behavior
workspace runtime behavior
OAuth/scopes
browser/code/deployment tools not yet implemented
```

# Implementation playbook

## Milestone 1 — Apps tool-local contract cleanup

Review list/search/inspect/create/rename/archive descriptions/results that exist after Tasks 61–63. Remove cross-tool duplication and provider/idempotency plumbing.

**Gate:** normalized contract tests pass.

## Milestone 2 — Workspace tool-local contract cleanup

Review ensure/read/edit/write/exec/logs/processes/checkpoint descriptions/results. Ensure effect/retry annotations agree with actual behavior and current source-durability semantics only.

**Gate:** edit/exec/checkpoint contract tests pass.

## Milestone 3 — compact-result/context check

Measure changed discovery/result schema footprint and remove prose/fields that do not help the next decision. Do not minify away required semantics.

# Failure / recovery cases to implement

```text
description contradicts retry/effect metadata
result exposes provider/internal field
compatibility text duplicates large structured payload
future behavior claimed as present
```

# Tests

Use normalized manifest/schema tests and deterministic AX scenarios from Task 53. No external model execution is required.

# Verification ladder

```bash
# normalized contract tests
# deterministic AX scenarios
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm check
```

# Documentation impact

Update durable agent-interface docs only if a public contract principle changes.

# Acceptance criteria

- [ ] Apps/Workspace descriptions are operation-local and concise;
- [ ] results are compact and provider-neutral;
- [ ] effect/retry metadata agrees with handler semantics;
- [ ] no future behavior is falsely documented;
- [ ] deterministic context/AX checks remain within budget;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when current tool-local contracts are coherent; do not extend to future Browser/Code/Deployment tools.

# Non-goals

```text
- No server-instruction redesign.
- No OAuth scope redesign.
- No live-model testing.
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
