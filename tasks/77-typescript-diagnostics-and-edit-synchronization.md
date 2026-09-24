# Task 77 — TypeScript Diagnostics and Edit Synchronization

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: expose bounded TypeScript diagnostics that reflect the current workspace after VibeEasy edits without returning an acknowledged older semantic version.

```text
- semantic runtime synchronization + diagnostics tool
- <=3 milestones
- one stale-result/recovery model
- no new semantic tools
```

## Goal

Add `code.diagnostics` with bounded `changed`/`workspace` scopes and a synchronization barrier so diagnostics after source mutation observe the intended current source state or report staleness truthfully.

## Why now / dependency

Depends on Tasks 75–76 and Task 39 `workspace.edit`.

## Required context

Read:

```text
tasks/29-typescript-code-intelligence.md
tasks/75-typescript-semantic-runtime-and-outline.md
tasks/76-typescript-definition-and-references.md
tasks/39-agent-source-editing-and-ax-evals.md
docs/testing.md
current semantic runtime + AppCoordinator/edit implementation
```

## Current implementation / starting map

Inspect how workspace writes/edits are serialized and how Task-75 semantic runtime observes file changes. Avoid globally serializing every semantic read unless evidence requires it.

## Locked decisions / invariants

```text
- diagnostics are observation/READ operations;
- default cheap scope should be changed files when feasible;
- workspace scope is bounded and explicitly more expensive;
- results include path/line/column/severity/code/message only;
- messages/counts are bounded;
- source/diagnostic strings remain untrusted data;
- an acknowledged edit followed by diagnostics must not silently return a known older file version;
- semantic state is disposable and recoverable.
```

## Implementation decisions still open

```text
- exact file-version/barrier mechanism supported by pinned semantic runtime;
- exact changed-file discovery mechanism using existing Git/runtime state;
- exact cursor/bounds.
```

## Scope

### Expected to change

```text
semantic runtime synchronization methods
IDE semantic service
protocol schemas/MCP tool for code.diagnostics
focused synchronization/diagnostic tests
```

### Do not change in this task

```text
workspace.edit public semantics
outline/definition/references contracts
multi-language support
full build/typecheck replacement
```

## External research questions

Verify current tsserver/language-server document synchronization/version acknowledgement capabilities relevant to post-write freshness.

# Implementation playbook

## Milestone 1 — edit-to-semantic synchronization barrier

After VibeEasy mutations, notify/reconcile the semantic runtime and expose a bounded way to wait for the relevant file version or restart/reopen state. Document any unavoidable stale-result semantics.

**Gate:** deterministic test proves post-edit diagnostic request cannot knowingly return the pre-edit version as fresh.

## Milestone 2 — bounded diagnostics normalization

Implement changed/workspace scopes, severity filtering if useful, limits/cursor, workspace-relative paths, and bounded messages.

**Gate:** fixture diagnostics are correct and bounded.

## Milestone 3 — public `code.diagnostics`

Expose through typed MCP/service path with READ consequence metadata and clear description that authoritative builds/tests may still be required.

# Failure / recovery cases to implement

```text
semantic process restart during sync
version acknowledgement timeout
very large diagnostic set
outside-workspace path
changed-file discovery failure
```

# Tests

```text
edit then diagnostics sees new error/fix
changed scope excludes unrelated errors per contract
workspace scope bounded
message/count limits
process loss recovery
READ metadata
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check
```

Run configured real Sandbox semantic smoke after normal edits.

# Documentation impact

Update code-intelligence docs for freshness/scope semantics.

# Acceptance criteria

- [ ] diagnostics after acknowledged edits are synchronized or explicitly stale/failed, never silently known-old;
- [ ] changed/workspace scopes are bounded and truthful;
- [ ] diagnostic paths/messages are normalized and safe;
- [ ] semantic process loss is recoverable;
- [ ] tool remains advisory and does not replace authoritative builds/tests;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when Task-29 semantic intelligence is complete for outline/definition/references/diagnostics; do not add completion/hover/rename.

# Non-goals

```text
- No hover/completion.
- No semantic rename.
- No multi-language support.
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
