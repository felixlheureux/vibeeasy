# Task 38 — Agent Interface Foundation Hardening

**Priority: P0 — early architecture hardening before beta surface expansion**

## Goal

Harden the VibeEasy machine interface before browser, code-intelligence, deployment, and additional beta tools make the public surface much larger.

This is intentionally a **small foundation pass**, not a rewrite. Preserve the existing modular TypeScript monolith, domain services, provider boundaries, auth model, and durable state architecture.

The task makes the agent-facing boundary an intentional subsystem by implementing the durable rules in `docs/agent-interface.md` where they can be established now.

## Required research before implementation

Follow `docs/external-dependency-research.md`.

Research the exact pinned versions and current official guidance for:

```text
@modelcontextprotocol/server
MCP 2026 transport/discovery behavior
legacy/stateless MCP compatibility behavior in the pinned SDK
MCP tool input/output schema support
MCP tool annotations
structuredContent/content behavior across target clients
```

Also verify current Claude, Gemini, and ChatGPT/OpenAI remote-MCP compatibility requirements before changing protocol-era support.

Do not implement from model memory.

Record:

```text
pinned SDK version
modern protocol behavior
legacy compatibility mechanism
outputSchema support/shape
known target-client constraints
```

## 1. Introduce canonical public protocol schemas

Move shared public semantic schemas/resources into explicit domain-owned modules under `packages/protocol`.

Start with the existing Apps and Workspace surface rather than designing every future contract up front.

At minimum centralize where semantically shared:

```text
AppId / WorkspaceId public parsers already owned by protocol
AppResource / AppSummary
apps.create semantic input
workspace app selector
workspace file path/content value constraints where shared
workspace exec argv/result contract
workspace checkpoint result
canonical pagination/result structures when introduced by Task 25
```

REST and MCP may retain different transport framing but should reuse these semantic contracts.

Do not build a generic API framework, code generator, or universal DTO layer.

## 2. Remove REST/MCP validation drift for touched contracts

Refactor the touched Apps/Workspace adapters so semantically equivalent validation comes from the canonical protocol definitions rather than one Zod schema in MCP and separate handwritten validation in REST.

Examples currently needing convergence include app creation and app resource output.

Keep adapter-specific parsing where framing genuinely differs, such as:

```text
REST path/query/header
MCP tool argument object
```

but converge into the same semantic validated input before calling services.

## 3. Add MCP output schemas for structured tools

For MCP tools with structured outputs, declare the supported `outputSchema`/equivalent mechanism from the pinned SDK.

At minimum cover the existing Apps and Workspace tools where a stable result contract exists.

Requirements:

- output schemas reuse canonical protocol definitions when appropriate;
- tests verify successful `structuredContent` satisfies the advertised output contract;
- no provider IDs are introduced merely to make results look richer;
- avoid over-specifying unstable provider-derived diagnostic payloads.

## 4. Stop mechanically duplicating full structured JSON into text

Refactor `McpToolRunner` so structured results do not automatically become an identical full JSON blob in `content` unless current real-client compatibility evidence requires it.

Preferred semantics:

```text
structuredContent = authoritative typed machine result
content = concise compatibility/human summary
```

Implement a small explicit result mapping mechanism that lets tools provide a concise summary without duplicating business logic.

Avoid a generic templating framework.

Tests must prove:

- structured data remains available;
- compatibility text remains useful;
- sensitive/provider-internal data is not added;
- large structured payloads are not duplicated into text by default.

## 5. Support current + legacy stateless MCP profiles during beta when the pinned SDK supports it safely

The current server explicitly uses:

```text
legacy: "reject"
```

Research the pinned SDK and target clients. If the current SDK provides one shared server factory that safely supports both the modern protocol generation and the prior stateless generation, enable that compatibility for beta.

Requirements:

```text
same /mcp endpoint
same OAuth/business services
same tool semantics
no protocol-specific Apps/IDE service fork
no stateful current-project session
```

If research shows that dual support is unsafe/incompatible with the current auth/profile, preserve `reject` and document the evidence instead of forcing compatibility.

Update tests to exercise every supported protocol generation through the public handler.

## 6. Use protocol-era-neutral terminology in active planning/docs

Where active docs/tasks incorrectly hard-code a handshake sequence such as:

```text
initialize → tools/list
```

replace it with durable language such as:

```text
connect/authenticate
→ discover capabilities/tools according to the negotiated MCP profile
```

Do not rewrite historical/archive material.

The executable server/tests remain authoritative for exact protocol mechanics.

## 7. Add public tool-schema regression inventory

Add a deterministic test/helper that enumerates the actual registered MCP tool contracts and records/checks agent-facing characteristics.

At minimum make it possible to assert:

```text
tool names
required input fields
input schema size/shape
output schema presence when expected
descriptions
annotations
prohibited provider/internal field names
```

This should become the foundation for Task 37's later complete-surface audit.

Do not snapshot giant opaque SDK payloads if targeted assertions are more maintainable.

## 8. Establish a context/tool-surface budget baseline

Serialize the actual current MCP instructions/tool metadata through the supported protocol path and record approximate engineering metrics, for example:

```text
tool count
required input-field count
description bytes/characters
schema bytes/characters
full discovery payload size
```

The goal is a baseline and regression visibility, not an arbitrary hard token target.

Add a conservative regression guard against accidental dramatic growth while allowing intentional reviewed changes.

## 9. Preserve existing architecture boundaries

Do not refactor:

```text
AppsService / HeadlessIdeService domain ownership
REST/MCP thin-adapter model
AppCoordinator serialization
GitHub durability model
Sandbox runtime boundary
PostgreSQL state model
canonical error/retry architecture
```

except for small changes needed to consume canonical public protocol schemas.

This task is successful when the public boundary becomes cleaner without expanding infrastructure or domain indirection.

## Tests

Prove at least:

- REST and MCP app-create validation converge through canonical semantic schemas;
- MCP tool structured results validate against advertised output schemas;
- no ordinary successful structured result is automatically duplicated as full JSON text unless explicitly required;
- public tool inventory contains no accidental provider IDs;
- supported MCP protocol generations use the same application-service path;
- unsupported protocol generations fail intentionally;
- schema/context baseline test runs deterministically;
- existing authorization/scopes/errors continue to fail closed.

## Documentation impact

Update in the same implementation change:

- `docs/architecture.md` — canonical agent-interface protocol layer and supported MCP compatibility boundary;
- `docs/agent-interface.md` only if implementation research changes a durable principle;
- `docs/local-development.md` for any new protocol test commands;
- `AGENTS.md` if the hard coding-agent rules need a concise pointer/invariant addition.

## Verification

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Plus protocol-generation interoperability tests against the public MCP handler.

## Acceptance criteria

- canonical semantic public contracts exist under `packages/protocol` for the existing agent surface;
- REST/MCP touched contracts no longer maintain competing validation definitions;
- structured MCP tools advertise output schemas where supported/stable;
- full structured results are not mechanically duplicated into text by default;
- beta MCP endpoint supports the researched safe compatibility profile without business-logic forks;
- active docs use protocol-era-neutral architecture language;
- an MCP tool-schema inventory/regression test exists;
- context/tool-surface baseline metrics exist;
- no broad backend/domain refactor was introduced.

## Non-goals

- No browser/code/deployment surface redesign yet.
- No complete Task 37 audit.
- No patch editing in this task.
- No model-eval infrastructure in this task.
- No generic API framework/code generator.
- No owned agent or model-specific prompt.
