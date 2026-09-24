# Task 64 — MCP Server Operating Instructions

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add one concise standards-based MCP server-instructions contract for cross-tool workflow guidance.

```text
- MCP server composition + focused protocol tests
- <=2 milestones
- no broad tool-description/result redesign
- deterministic AX evidence only
```

## Goal

Make the public MCP server teach cross-tool VibeEasy workflow through standard server instructions without a private prompt mechanism or internal/provider coaching.

## Why now / dependency

Depends on Tasks 53 and 61–63. Task 65 can then refine local tool descriptions/results without duplicating cross-tool guidance.

## Required context

Read:

```text
tasks/26-model-independent-mcp-operating-contract.md
tasks/53-deterministic-ax-harness-foundation.md
docs/agent-interface.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/mcp/server.ts
Task-40 typed tool manifest/registry
```

## Current implementation / starting map

Inspect current MCP server construction, normalized tool manifest, and deterministic AX baseline. Do not assume pre-foundation SDK shapes.

## Locked decisions / invariants

```text
- use standard MCP server instructions;
- instructions contain cross-tool workflow only;
- schemas/errors/results remain authoritative facts;
- no private VibeEasy prompt endpoint/resource;
- no vendor-specific instruction fork;
- no workspace/provider/internal ID coaching;
- security/correctness remains server-side;
- Task 36 DB durability must not be claimed before it exists.
```

## Implementation decisions still open

```text
- exact concise wording;
- exact size/context budget derived from current Task-53 baseline.
```

## Scope

### Expected to change

```text
apps/platform/src/mcp/server.ts or current composition equivalent
focused MCP protocol/contract tests
Task-53 deterministic AX baseline/fixtures only if needed to measure guidance
```

### Do not change in this task

```text
database/project semantics
per-tool schema/result redesign
scopes/consent
browser/code/deployment features
```

## External research questions

Verify the pinned MCP SDK/spec mechanism for server instructions and official client access/discovery. Use current supported profile language.

# Implementation playbook

## Milestone 1 — freeze current contract/context baseline

Record current tool names, required fields, description size, discovery payload size, and deterministic AX failures attributable to missing cross-tool guidance.

**Gate:** do not author instructions from imagination.

## Milestone 2 — add concise standard instructions + protocol proof

Cover only cross-tool rules such as discovery-before-create, explicit `app_id` after selection, workspace ensure/edit/checkpoint usage, shell as general coding tool, and inspect-first retry semantics. Prove through the actual MCP handler/official client path that instructions are discoverable and within the agreed budget.

# Failure / recovery cases to implement

```text
instructions unavailable through actual handler
instructions exceed context budget
instructions claim future behavior
instructions expose internal/provider concepts
```

# Tests

Use semantic assertions, not giant exact prose snapshots. Run deterministic Task-53 scenarios; no external LLM access is required.

# Verification ladder

```bash
# focused MCP protocol tests
# deterministic AX scenarios
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

# Documentation impact

Update architecture docs to state that standard MCP server instructions are part of the public operating contract.

# Acceptance criteria

- [ ] server instructions use the supported standard MCP mechanism;
- [ ] cross-tool guidance is concise and discoverable;
- [ ] no private prompt mechanism exists;
- [ ] no internal/provider IDs or future Task-36 semantics are taught;
- [ ] deterministic AX/context baseline improves or remains stable;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when cross-tool workflow guidance is discoverable through standard MCP without broad per-tool redesign.

# Non-goals

```text
- No vendor-specific prompts.
- No live-model evaluation requirement.
- No scope/result redesign.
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
