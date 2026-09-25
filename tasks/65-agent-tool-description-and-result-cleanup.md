# Task 65 — Agent Tool Description and Result Cleanup

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: align existing Apps/Workspace tool-local descriptions, annotations, retry metadata, and compact results with the actual post-Task-64 operating contract.

```text
- typed tool registry + canonical protocol result schemas
- <=3 milestones
- no server-instruction redesign
- no business-semantics redesign hidden as wording cleanup
```

## Goal

Make existing Apps/Workspace tool contracts concise, truthful, provider-neutral, and optimized for the next agent decision without duplicating cross-tool server instructions.

## Why now / dependency

Depends on Task 64. Task 66 freezes the resulting public MCP contract with real-handler regression tests.

## Required context

Read:

```text
tasks/26-model-independent-mcp-operating-contract.md
tasks/64-mcp-server-operating-instructions.md
tasks/TEMPLATE.md engineering-quality gate
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
apps/platform/src/mcp/registry.ts
apps/platform/src/apps/mcp.ts
apps/platform/src/ide/mcp.ts
packages/protocol/src/** tool manifest/result/error schemas
```

## Current implementation / starting map

Current repository patterns to preserve:

```text
registerVibeEasyTool
  → canonical input/output Zod schemas
  → consequence + retry metadata
  → derived MCP annotations
  → McpToolRunner validates/sanitizes result/error

application service
  → safe product/domain result
  → MCP summary only formats that already-safe result
```

Do not move business logic into tool handlers or use tool descriptions to compensate for missing server-side semantics.

## Current upstream research — revalidate before implementation

MCP TypeScript SDK v2 / protocol `2026-07-28` currently establishes:

```text
- modern servers advertise tools/capabilities through server/discover + tools/list;
- tool annotations are hints for clients/models, not authorization/security enforcement;
- structured output schemas/results remain the machine-readable contract;
- server instructions should contain cross-tool guidance and should not duplicate tool-local descriptions;
- cache/discovery metadata can make stale contract text persist, so semantic contract drift must be caught by VibeEasy's normalized manifest/tests.
```

Authoritative sources:

```text
current MCP 2026-07-28 tool/server discovery specification
pinned @modelcontextprotocol/server v2 types/source
packages/protocol normalized VibeEasy agent contract manifest
```

## Locked decisions / invariants

```text
- Task-64 server instructions own cross-tool workflow;
- each tool description owns only operation-local intent/preconditions/recovery cues;
- canonical schemas/results/errors are authoritative facts;
- consequence/retry/annotations must reflect actual handler behavior, not aspirational semantics;
- descriptions/results omit workspace/provider/internal IDs unless a public stable selector is intentionally required;
- project_id remains explicit after project selection;
- workspace.edit exact conflict semantics remain unchanged;
- unknown-outcome operations never become "safe retry" merely to simplify agent behavior;
- structured result data is authoritative; text summary is concise and bounded;
- customer source/log/output is never interpolated into trusted tool descriptions;
- no future Browser/Code/Deployment behavior is documented before it exists.
```

## Implementation decisions still open

```text
- exact wording;
- smallest missing structured cue, if any, required for next-step clarity;
- exact summary byte/character budget derived from current manifest/Task-53 baseline.
```

## Scope

### Expected to change

```text
apps/platform/src/apps/mcp.ts
apps/platform/src/ide/mcp.ts
packages/protocol tool-definition/manifest data when the canonical contract itself is wrong
focused manifest/MCP tests
Task-53 deterministic scenarios only when needed to prove a changed agent-facing cue
```

### Do not change in this task

```text
Task-64 server instructions
AppsService/HeadlessIdeService business semantics except to report a discovered contract mismatch as follow-up
OAuth/scopes
browser/code/deployment tools not yet implemented
```

## External research questions

Before coding, inspect pinned MCP v2 types/spec and verify only the contract details needed here:

```text
1. Which annotation fields are standard hints in the current tool definition contract?
2. Which result/output-schema fields are validated by the current SDK/runner versus only exposed for discovery?
3. What modern discovery/list caching behavior means a contract change needs deterministic manifest/version evidence?
```

Do not add vendor-specific descriptions based on one model's prompt conventions.

## Engineering proof obligations

Prove:

```text
- every changed annotation/retry value matches actual service/runtime semantics;
- apps.create does not require or coach caller-generated opaque idempotency plumbing after Task 62;
- workspace.edit remains inspect-first and non-idempotent;
- workspace.exec remains inspect-first when outcome can be unknown;
- workspace.checkpoint retry semantics match the actual checkpoint convergence implementation;
- all bounded tools truly bound application/service output before MCP serialization;
- structuredContent validates against canonical output schema;
- text summaries do not duplicate large structured payloads or leak hidden fields;
- normalized manifest changes are intentional and reviewable.
```

# Implementation playbook

## Milestone 1 — Apps tool-local contract cleanup

### Deliverable

Existing Apps tools expose only natural project intent and accurate local recovery/effect cues.

### Implementation direction

Review the current post-Tasks-61–63 tools through `registerVibeEasyTool`. Fix canonical schemas first when a field is structurally wrong; fix description text only when prose is the problem. Do not leave stale workspace/idempotency/provider fields in schemas and hide them with nicer prose.

### Validate before continuing

Run focused protocol/manifest/MCP tests and assert no ordinary Apps tool requires workspace/provider/caller-generated retry plumbing.

**Gate:** if a semantic mismatch requires AppsService behavior changes, stop and report a follow-up instead of smuggling business logic into this task.

## Milestone 2 — Workspace tool-local contract cleanup

### Deliverable

Workspace tools expose accurate local operation/retry/effect semantics with compact results.

### Implementation direction

Review `status`, `ensure`, `read`, `write`, `edit`, `list`, `exec`, `logs`, `processes`, and `checkpoint` against the actual `HeadlessIdeService`/runtime behavior. Treat consequence/retry metadata as engineering claims that require tests.

### Validate before continuing

Focused tests prove edit/exec/checkpoint retry semantics, bounded output claims, and provider/internal-field exclusion.

## Milestone 3 — context/manifest regression

### Deliverable

The normalized public contract has an intentional bounded footprint and no duplicated guidance.

### Implementation direction

Measure Task-53/manifest discovery footprint before and after. Remove prose/summary duplication, not required semantics. Do not optimize token count by deleting recovery information that prevents unsafe retries.

### Validate before continuing

Deterministic AX/manifest tests stay within the agreed budget and expose the intended next action after representative errors.

# Prohibited shortcuts specific to this task

```text
- changing only descriptions while stale required schema fields remain;
- marking a tool `retry: safe` because duplicate calls usually seem harmless;
- declaring `bounded: true` when the service collects an unbounded provider/runtime result and truncates only in the MCP handler;
- adding provider/runtime identifiers to make debugging easier;
- embedding cross-tool workflow paragraphs in every tool description;
- serializing the full structured result again into text summary;
- direct service/business changes hidden inside MCP registration callbacks.
```

# Failure / recovery cases to implement

```text
description contradicts retry/effect metadata
schema still exposes obsolete internal field
result exposes provider/internal identity
bounded metadata contradicts implementation
summary duplicates oversized structured result
future behavior claimed as present
```

# Tests

Use normalized manifest/schema tests plus representative calls through the actual MCP runner/handler where result mapping matters. Run deterministic Task-53 scenarios. No external LLM execution is required.

# Verification ladder

```bash
# focused protocol/manifest/MCP unit tests
corepack pnpm --filter @vibeeasy/platform test:unit

# deterministic AX
corepack pnpm eval:ax

corepack pnpm check:architecture
corepack pnpm check
```

# Documentation impact

Update durable `docs/agent-interface.md` only when the public contract principle/shape actually changes. Do not duplicate every tool description into docs.

# Acceptance criteria

- [ ] Apps/Workspace descriptions are operation-local, concise, and truthful;
- [ ] canonical schemas—not prose—remove obsolete internal/retry plumbing;
- [ ] consequence/retry/annotation metadata is proven against actual handler semantics;
- [ ] bounded tools are bounded below the transport layer;
- [ ] structured results are provider-neutral and text summaries remain compact;
- [ ] normalized manifest/AX context stays intentionally bounded;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when current Apps/Workspace tool-local contracts are coherent and proven; do not extend into future Browser/Code/Deployment tools or alter business semantics opportunistically.

# Non-goals

```text
- No server-instruction redesign.
- No OAuth scope redesign.
- No live-model testing.
- No provider/debug identifiers in public tool results.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- canonical schemas/manifest changed:
- retry/effect claims verified against:
- bounded-output proof:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
