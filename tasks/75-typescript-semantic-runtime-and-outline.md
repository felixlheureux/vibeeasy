# Task 75 — TypeScript Semantic Runtime and Outline

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: establish the IDE-owned TypeScript semantic runtime and expose bounded `code.outline` as the first semantic capability.

```text
- IDE semantic runtime port + pinned TS language-server process + outline tool
- <=3 milestones
- one lifecycle failure model
- no references/diagnostics implementation
```

## Goal

Make one warm, disposable TypeScript semantic runtime available per live workspace and expose bounded workspace-relative symbol outlines without source bodies.

## Why now / dependency

Depends on the stable Headless IDE/runtime architecture. Tasks 76–77 build definition/references/diagnostics on this runtime.

## Required context

Read:

```text
tasks/29-typescript-code-intelligence.md
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/ide/**
Docker/Sandbox image tooling
canonical starter TypeScript config
```

## Current implementation / starting map

Inspect the current Sandbox process lifecycle, image/tool pinning, and IDE provider-port patterns before choosing language-server integration.

## Locked decisions / invariants

```text
- TypeScript-only beta support;
- semantic runtime belongs to Headless IDE domain;
- MCP/REST never see LSP/provider protocol objects;
- use a standard pinned TypeScript language-server/tsserver path rather than custom semantic analysis;
- keep semantic process warm while physical workspace lives;
- semantic state is disposable/reconstructable and never source of truth;
- workspace-relative paths only;
- source-derived symbol names remain untrusted result data;
- shell remains the default for broad text/file/Git operations.
```

## Implementation decisions still open

```text
- exact pinned language-server integration;
- exact process/session ownership within the Sandbox runtime;
- exact outline symbol kinds/ranges and bounds.
```

## Scope

### Expected to change

```text
IDE semantic runtime port/service
Sandbox semantic provider adapter/process lifecycle
protocol schemas/tool registration for code.outline
image/tool pinning if required
focused semantic runtime/outline tests
```

### Do not change in this task

```text
code.references
code.diagnostics
semantic rename/hover/completion
multi-language abstractions
```

## External research questions

Verify pinned TypeScript/typescript-language-server or tsserver APIs, process lifecycle, workspace/project initialization, and document-symbol/outline behavior.

# Implementation playbook

## Milestone 1 — warm semantic runtime boundary

Add a narrow IDE-owned semantic runtime interface and concrete pinned TypeScript provider that starts/reuses one process per physical workspace and recovers from process loss.

**Gate:** provider/LSP types do not leak above adapter; lifecycle tests pass.

## Milestone 2 — bounded outline normalization

Normalize symbols to workspace-relative path, kind/name/range/container fields with explicit max/truncation semantics and no source bodies.

**Gate:** deterministic fixture outline matches expected structure/bounds.

## Milestone 3 — public `code.outline`

Expose through typed service/MCP path with READ consequence/retry metadata and app authorization.

# Failure / recovery cases to implement

```text
language server start failure
semantic process dies and restarts
outside-workspace/absolute provider path
large symbol list
malicious-looking symbol/comment text
```

# Tests

```text
warm reuse
process-loss recovery
correct symbol ranges
bounded/truncated result
workspace-relative paths
no source body/provider ID leakage
untrusted strings remain result data
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check
```

Run a real Sandbox semantic-runtime smoke against the canonical starter when configured.

# Documentation impact

Update architecture/local-development/image docs for semantic runtime ownership and pinned tooling.

# Acceptance criteria

- [ ] warm disposable TypeScript semantic runtime exists behind an IDE-owned port;
- [ ] `code.outline` returns bounded semantic symbols without source bodies;
- [ ] paths are workspace-relative and provider-neutral;
- [ ] runtime recovers after process loss;
- [ ] shell remains the general-purpose coding surface;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when the semantic runtime and outline are stable; do not add references/diagnostics.

# Non-goals

```text
- No multi-language framework.
- No references/diagnostics yet.
- No completion/hover/rename.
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
