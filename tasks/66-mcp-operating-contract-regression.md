# Task 66 — MCP Operating-Contract Regression

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: freeze the post-Tasks-64/65 modern MCP operating contract with protocol-level and deterministic AX regression coverage.

```text
- actual platform MCP handler + normalized manifest + Task-53 harness
- <=2 milestones
- no production behavior redesign
- one regression model: public contract drift/agent confusion
```

## Goal

Prove the deployed modern MCP handler exposes the intended instructions, schemas, descriptions, effects/retry metadata, and bounded context through the actual transport rather than direct service/tool-definition tests.

## Why now / dependency

Depends on Tasks 64–65 and Task 53. It closes the Task-26 parent plan without adding new product behavior.

## Required context

Read:

```text
tasks/26-model-independent-mcp-operating-contract.md
tasks/64-mcp-server-operating-instructions.md
tasks/65-agent-tool-description-and-result-cleanup.md
tasks/53-deterministic-ax-harness-foundation.md
tasks/TEMPLATE.md engineering-quality gate
docs/testing.md
docs/agent-interface.md
docs/external-dependency-research.md
apps/platform/src/mcp/server.ts
apps/platform/src/mcp/registry.ts
current MCP integration tests
```

## Current implementation / starting map

Current VibeEasy uses:

```text
@modelcontextprotocol/server v2
createMcpHandler(..., { legacy: "reject" })
createMcpProtectedRequestHandler(...)
per-request McpServer composition
registerVibeEasyTool
normalized protocol manifest
```

The regression must exercise that exact composition path. Do not instantiate a second toy `McpServer` and call that proof of the deployed contract.

## Current upstream research — revalidate before implementation

For MCP TypeScript SDK v2 / protocol `2026-07-28`:

```text
- modern client/server discovery uses server/discover;
- the old initialize/initialized handshake and protocol-level session are removed from the modern profile;
- VibeEasy explicitly rejects legacy traffic;
- tool annotations are hints, while authorization/business invariants remain server-side;
- server/discover + tools/list/call results are the public protocol evidence this task should freeze semantically.
```

Re-check pinned client/server source/types before implementation so the test does not accidentally exercise a legacy compatibility API.

## Locked decisions / invariants

```text
- tests connect through the actual platform MCP handler/transport;
- client is pinned/negotiated to the modern 2026-07-28 profile used by the deployed server;
- no initialize/session-based test path is introduced;
- semantic assertions beat giant prose/provider snapshots;
- normalized manifest is reused rather than inventing a second contract inventory;
- deterministic AX is the required local regression layer;
- no external LLM/API key is required;
- provider/internal IDs, hidden current-project state, and caller-generated retry plumbing remain absent;
- context/discovery size is measured and bounded intentionally.
```

## Implementation decisions still open

```text
- exact stable discovery/context thresholds from the existing Task-53 baseline;
- exact semantic assertion helpers;
- whether handler test runs through direct Worker fetch harness or the existing integration helper, provided production composition is preserved.
```

## Scope

### Expected to change

```text
focused MCP protocol/integration tests
Task-53 scenario/result fixtures
normalized contract baseline data if already owned by tests
```

### Do not change in this task

```text
business logic
server instruction wording except a tiny regression-proven correction
Projects/IDE behavior
OAuth/project/runtime semantics
future Browser/Code/Deployment features
```

## External research questions

Before coding verify in pinned v2 client/server APIs:

```text
1. How to construct a modern client against the actual handler with protocol 2026-07-28?
2. What exact calls expose server discovery/instructions and tool definitions/results?
3. Which response metadata is stable semantic contract versus transport/internal noise that should not be snapshotted?
```

## Engineering proof obligations

Prove through the actual handler:

```text
- modern discovery succeeds without initialize/initialized/session state;
- server instructions are present and semantically match the current operating contract;
- tool list matches the normalized manifest for name/schema/scope/effect/retry/annotations;
- representative Projects and Workspace tool calls validate input/output schemas end to end;
- canonical public errors and next_action survive the transport mapping;
- provider/internal fields do not appear in discovery or representative structured results;
- context/discovery footprint stays within the explicit Task-53 budget;
- a deliberate contract drift fixture causes the regression test to fail rather than being normalized away.
```

# Implementation playbook

## Milestone 1 — actual-handler modern protocol contract

### Deliverable

A focused integration suite connects an official/current v2 client to the same `handleMcp`/Worker composition deployed by platform and semantically inspects discovery/tools/results.

### Implementation direction

Use deterministic auth/test composition already established by platform integration tests. Do not bypass `createMcpProtectedRequestHandler`, `createMcpHandler`, `registerVibeEasyTool`, or the runner unless the test is explicitly isolating one of those layers separately.

### Validate before continuing

Focused integration test proves modern discovery, representative tool calls, output-schema validation, and canonical error mapping.

**Gate:** if the test only reaches directly registered handlers/service methods, it is not sufficient.

## Milestone 2 — deterministic AX/context drift guard

### Deliverable

Task-53 scenarios plus normalized manifest/context metrics catch accidental guidance/schema/internal-field bloat.

### Implementation direction

Use semantic normalized evidence:

```text
required tool/instruction concepts
required/forbidden input fields
consequence/retry classes
bounded output flags
context/discovery size thresholds
representative recovery paths
```

Avoid exact snapshots of generated SDK internals, prose whitespace, timestamps, request IDs, or provider payloads.

### Validate before continuing

Run deterministic AX suite and a regression fixture proving an intentional internal-field/context/retry drift is detected.

# Prohibited shortcuts specific to this task

```text
- testing only `registerVibeEasyTool` objects without the public handler;
- using a legacy initialize/session client because examples are easier to find;
- giant exact JSON snapshots of SDK/provider structures;
- marking optional cloud smoke as the only proof of the local contract;
- weakening thresholds until current accidental bloat passes;
- adding model/provider API dependencies to make AX feel more realistic.
```

# Failure / recovery cases to implement

```text
missing instructions
schema/manifest drift
provider/internal field appears
retry/effect contradiction
canonical error/next_action lost in transport
context budget regression
legacy-only behavior accidentally reintroduced
```

# Tests

All required acceptance is deterministic/local. Optional cloud MCP smoke may be run separately but is not a substitute for actual-handler integration tests.

# Verification ladder

```bash
# focused modern MCP integration/contract tests
corepack pnpm --filter @vibeeasy/platform test:integration

# deterministic AX
corepack pnpm eval:ax

corepack pnpm check:architecture
corepack pnpm check
```

# Documentation impact

No doc change is expected unless regression work reveals an actual durable contract mismatch.

# Acceptance criteria

- [x] the deployed modern MCP handler—not a parallel test server—is exercised;
- [x] modern 2026-07-28 discovery/tool calls work without legacy session lifecycle;
- [x] normalized schemas/effect/retry/annotations agree with runtime registration;
- [x] representative success/error results preserve canonical structured contracts;
- [x] deterministic AX detects internal-ID/retry/context regressions;
- [x] no external LLM dependency is introduced;
- [x] `corepack pnpm check` is green.

# Stop condition

Stop when Task 26's operating contract is protected by deterministic public-boundary regression tests. Do not alter product behavior merely to make the regression harness easier.

# Non-goals

```text
- No feature implementation.
- No live-model certification.
- No alternate MCP framework/test server.
- No legacy MCP compatibility work.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- deployed handler path exercised:
- modern protocol lifecycle proven:
- drift fixture proven:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
