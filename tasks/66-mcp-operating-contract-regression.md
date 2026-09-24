# Task 66 — MCP Operating-Contract Regression

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: freeze the post-Tasks-64/65 MCP operating contract with protocol-level and deterministic AX regression coverage.

```text
- protocol tests + Task-53 harness only
- <=2 milestones
- no production behavior redesign
- one regression model: public contract drift/agent confusion
```

## Goal

Prove the deployed MCP handler exposes the intended instructions, schemas, descriptions, effects/retry metadata, and bounded context without relying on direct application-service tests.

## Why now / dependency

Depends on Tasks 64–65 and Task 53. It closes the Task-26 parent plan without adding new product features.

## Required context

Read:

```text
tasks/26-model-independent-mcp-operating-contract.md
tasks/64-mcp-server-operating-instructions.md
tasks/65-agent-tool-description-and-result-cleanup.md
tasks/53-deterministic-ax-harness-foundation.md
docs/testing.md
current MCP protocol tests
```

## Current implementation / starting map

Use the actual platform MCP handler and official/current MCP client APIs. Reuse the normalized agent-contract manifest rather than creating a second inventory.

## Locked decisions / invariants

```text
- tests exercise public MCP transport/handler, not direct services;
- semantic assertions beat giant prose snapshots;
- deterministic AX is the required local regression layer;
- no external LLM/API key is required;
- provider/internal IDs and hidden current-project state remain absent;
- context budget is measured and bounded.
```

## Implementation decisions still open

```text
- exact stable budget threshold from current baseline;
- exact semantic assertion helpers.
```

## Scope

### Expected to change

```text
focused MCP protocol/contract tests
Task-53 scenario/result fixtures
normalized contract baseline data if already owned by tests
```

### Do not change in this task

```text
business logic
server instruction wording except tiny test-proven corrections
OAuth/project/runtime semantics
future Browser/Code/Deployment features
```

# Implementation playbook

## Milestone 1 — actual-handler protocol assertions

Connect through the supported MCP client path, inspect instructions/tools/output schemas/effect/retry metadata, and call representative Apps/Workspace tools.

**Gate:** the test must use the same handler/composition deployed by the app.

## Milestone 2 — deterministic AX/context regression

Run representative Task-53 scenarios and record tool selection/retry/context metrics. Set a stable regression threshold that catches accidental bloat or internal-field reintroduction without freezing irrelevant byte-for-byte text.

# Failure / recovery cases to implement

```text
missing instructions
schema/manifest drift
provider/internal field appears
retry/effect contradiction
context budget regression
```

# Tests

All required acceptance is deterministic/local. Optional cloud MCP smoke may be run separately but is not a substitute for protocol tests.

# Verification ladder

```bash
# focused MCP protocol tests
# Task-53 deterministic AX suite
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

# Documentation impact

No doc change is expected unless the regression work reveals an actual durable contract mismatch.

# Acceptance criteria

- [ ] actual MCP handler exposes canonical instructions and typed tools;
- [ ] normalized schemas/effect/retry metadata agree with runtime registration;
- [ ] representative tool calls work through protocol transport;
- [ ] deterministic AX scenarios pass without internal-ID/retry-token coaching;
- [ ] discovery/context footprint is intentionally bounded;
- [ ] no external LLM dependency is introduced;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when Task 26's operating contract is protected by deterministic public-boundary regression tests.

# Non-goals

```text
- No feature implementation.
- No live-model certification.
- No alternate MCP test framework.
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
