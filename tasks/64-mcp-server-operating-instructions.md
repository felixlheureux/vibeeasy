# Task 64 — MCP Server Operating Instructions

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: add one concise standards-based MCP server-instructions contract for cross-tool workflow guidance.

```text
- MCP server factory/composition + focused modern-protocol tests
- <=2 milestones
- no broad tool-description/result redesign
- deterministic AX evidence only
```

## Goal

Make the public MCP server teach cross-tool VibeEasy workflow through the standard MCP `instructions` capability discovered on the modern protocol path, without a private prompt mechanism or internal/provider coaching.

## Why now / dependency

Depends on Tasks 53 and 61–63. Task 65 can then refine local tool descriptions/results without duplicating cross-tool guidance.

## Required context

Read:

```text
tasks/26-model-independent-mcp-operating-contract.md
tasks/53-deterministic-ax-harness-foundation.md
tasks/TEMPLATE.md engineering-quality gate
docs/agent-interface.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/mcp/server.ts
apps/platform/src/mcp/registry.ts
Task-40 normalized tool manifest/registry
```

## Current implementation / starting map

Current platform code already uses:

```text
@modelcontextprotocol/server v2
createMcpHandler(..., { legacy: "reject" })
per-request McpServer factory
```

Preserve that modern stateless shape. Inspect pinned SDK types for the supported server `instructions` field; do not bolt a custom resource/prompt endpoint onto the server.

## Current upstream research — revalidate before implementation

MCP TypeScript SDK v2 / protocol `2026-07-28` currently establishes:

```text
- `createMcpHandler` is the HTTP entry for the modern protocol;
- VibeEasy already rejects legacy protocol traffic explicitly;
- 2026-07-28 removes the initialize/initialized handshake and protocol-level session;
- clients discover the modern server with `server/discover`;
- DiscoverResult includes `instructions?` plus capabilities/supported versions;
- client/server identity metadata is informational and must not drive security/behavior;
- one request may land on any platform instance; instructions therefore must be static/deterministic platform contract, not hidden per-session state.
```

Authoritative references to re-check:

```text
https://ts.sdk.modelcontextprotocol.io/v2/protocol-versions
https://ts.sdk.modelcontextprotocol.io/v2/migration/support-2026-07-28
pinned @modelcontextprotocol/server types/source
current MCP 2026-07-28 server/discover specification
```

## Locked decisions / invariants

```text
- use the standard server `instructions` field exposed through modern `server/discover`;
- preserve current `legacy: "reject"` modern-only endpoint unless a separate compatibility task changes it;
- instructions contain only stable cross-tool workflow guidance;
- schemas/errors/results remain authoritative machine-readable facts;
- tool-local descriptions own operation-specific constraints;
- no private VibeEasy prompt endpoint/resource;
- no vendor/model-specific instruction fork;
- no workspace/provider/internal ID coaching;
- no hidden current-project/session state;
- no untrusted source/DOM/log/provider content is interpolated into instructions;
- security, authorization, retries, and invariants remain server-side regardless of instructions;
- Task 36 DB durability must not be claimed before it exists.
```

## Implementation decisions still open

```text
- exact concise wording;
- whether instructions live inline in server composition or one small MCP-owned constant/module;
- exact size/context budget derived from current Task-53 baseline.
```

## Scope

### Expected to change

```text
apps/platform/src/mcp/server.ts or one tiny MCP-owned instructions module
focused MCP modern-protocol/contract tests
Task-53 deterministic AX baseline/fixtures only if needed to measure guidance
```

### Do not change in this task

```text
database/project semantics
per-tool schema/result redesign
OAuth/scopes
browser/code/deployment features
legacy protocol support
```

## External research questions

Before coding inspect pinned SDK types/source and verify:

```text
1. What exact McpServer/Server option supplies instructions to `server/discover` in @modelcontextprotocol/server v2?
2. How does a modern pinned client read DiscoverResult instructions?
3. Does the same field affect any legacy path despite VibeEasy's `legacy: "reject"` setting?
4. What stable normalized bytes/token/context metric does Task 53 already collect so the task does not invent a second measurement system?
```

Do not implement an `initialize`-only test or session-scoped instruction state; that would test the retired protocol era rather than deployed VibeEasy.

## Engineering proof obligations

Prove:

```text
- modern client pinned to 2026-07-28 receives instructions from `server/discover`;
- no initialize/initialized or MCP session ID is required;
- instructions are identical for equivalent requests regardless of platform instance/request;
- instructions contain no dynamic customer/untrusted content;
- instructions do not introduce facts that conflict with current tool schemas, retry metadata, or server-side authorization;
- discovery/context size stays within the explicit Task-53 baseline/budget;
- removing instructions causes the targeted deterministic AX failures, or adding them measurably addresses the pre-recorded guidance gap.
```

# Implementation playbook

## Milestone 1 — freeze actual modern discovery/context baseline

### Deliverable

A test/evaluation baseline records the deployed handler's current modern discovery result, tool inventory size, description footprint, and Task-53 failures attributable to missing cross-tool guidance.

### Implementation direction

Use the official v2 client with protocol version pinned to `2026-07-28` against the same `handleMcp`/Worker composition path used by the platform. Do not direct-construct a separate toy McpServer solely for the test.

### Validate before continuing

Focused integration test proves the modern handler/discovery path and records semantic/bounded baseline data.

**Gate:** do not author instructions from imagination or against a legacy lifecycle.

## Milestone 2 — add concise standard instructions + protocol/AX proof

### Deliverable

The platform's per-request McpServer factory advertises concise standard instructions through `server/discover`.

### Implementation direction

Cover only durable cross-tool rules such as:

```text
- discover/search existing projects before creating when user intent is ambiguous;
- once selected, pass explicit project_id rather than relying on hidden current-project state;
- use workspace.read/edit/write/exec/checkpoint according to their actual contracts;
- use workspace.edit for focused exact edits and re-read on inspect-first conflicts;
- use the shell for general coding mechanics rather than requesting VibeEasy-specific wrappers;
- checkpoint is the durable source boundary;
- follow canonical retry/next_action data instead of blindly replaying unknown-outcome operations.
```

Do not mention GitHub branches, workspace internal IDs, Cloudflare Sandbox, provider resource IDs, or future capabilities.

### Validate before continuing

Modern protocol test reads instructions through official client discovery; Task-53 deterministic scenarios/context metrics improve or remain within the locked threshold.

# Failure / recovery cases to implement

```text
instructions missing from modern server/discover
instructions accidentally only appear through legacy initialize path
instructions exceed context budget
instructions claim future behavior
instructions expose internal/provider concepts
instructions contain dynamic/untrusted data
instructions contradict canonical tool retry/effect semantics
```

# Tests

Use semantic assertions, not a giant byte-for-byte prose snapshot. It is reasonable to assert required/forbidden concepts and a size bound.

Run deterministic Task-53 scenarios; no external LLM access is required.

# Verification ladder

```bash
# focused modern MCP protocol tests
corepack pnpm --filter @vibeeasy/platform test:integration

# deterministic AX suite
corepack pnpm eval:ax

corepack pnpm check
```

If the actual Task-53 command differs, use the current repository command and report it accurately.

# Documentation impact

Update `docs/agent-interface.md`/architecture docs to state that cross-tool workflow guidance is delivered through standard modern MCP server instructions if not already documented.

# Acceptance criteria

- [x] instructions use the supported `server/discover` MCP mechanism on the deployed modern handler;
- [x] no legacy handshake/session/private prompt mechanism is introduced;
- [x] cross-tool guidance is concise, static, truthful, and contains no untrusted/internal/provider data;
- [x] schemas/results/retry metadata remain authoritative and are not duplicated inconsistently in prose;
- [x] deterministic AX/context evidence shows the intended guidance gap is addressed within budget;
- [x] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when cross-tool workflow guidance is discoverable through the standard modern MCP contract without broad per-tool redesign.

# Non-goals

```text
- No vendor-specific prompts.
- No live-model evaluation requirement.
- No scope/result redesign.
- No legacy MCP compatibility work.
- No dynamic instructions built from customer content.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- modern MCP path exercised:
- instruction authority/trust model:
- context delta:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
