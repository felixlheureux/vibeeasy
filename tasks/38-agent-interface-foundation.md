# Task 38 — Agent Interface Foundation Hardening

**Priority: P0 — early architecture hardening before beta surface expansion**

## Goal

Harden the existing VibeEasy MCP/REST agent-facing boundary before browser, code intelligence, deployment, and additional beta tools make the surface materially larger.

This task is a **small public-contract foundation pass**, not a broad internal architecture refactor. Task 40 owns the deeper structural changes immediately afterward.

When complete:

```text
shared public schemas have one semantic source of truth
structured MCP tools advertise/validate output schemas
MCP results no longer duplicate entire JSON payloads into text by default
existing large agent-facing reads are bounded
the deployed MCP transport matches the current Better Auth/MCP authorization profile intentionally
tool/schema/context shape is inspectable in deterministic tests
```

## Why now

The current MCP surface already contains the exact forms of drift we want to stop before adding more tools:

- Apps and IDE MCP adapters define their own Zod schemas inline.
- REST has separate validation/result construction.
- `McpToolRunner` JSON-stringifies every successful value into `content` and also returns it as `structuredContent`.
- `workspace.read` returns an entire UTF-8 file by default.
- Current tools have input schemas but no canonical output schemas.
- The repo deliberately uses Better Auth's MCP 2026-07-28 + CIMD profile and `legacy: "reject"`; this transport/auth posture must be verified rather than changed merely because the underlying MCP SDK can also serve legacy traffic.

---

# Required context

Read before editing:

- `docs/agent-interface.md`
- `docs/code-architecture.md`
- `docs/testing.md`
- `docs/task-authoring.md`
- `docs/external-dependency-research.md`
- `AGENTS.md`

Inspect current code before applying any path/example literally.

---

# Current implementation / starting map

## Inspect first

```text
apps/platform/src/mcp/runner.ts
apps/platform/src/mcp/server.ts
apps/platform/src/auth/options.ts
apps/platform/src/apps/mcp.ts
apps/platform/src/apps/http.ts
apps/platform/src/apps/service.ts
apps/platform/src/ide/mcp.ts
apps/platform/src/ide/http.ts
apps/platform/src/ide/service.ts
apps/platform/src/ide/runtime.ts
packages/protocol/src/**
apps/platform/tests/mcp-tools.test.ts
apps/platform/package.json
pnpm-lock.yaml
```

## Current concrete problems

### MCP result duplication

`apps/platform/src/mcp/runner.ts` currently turns every success into:

```text
content: JSON.stringify(value)
structuredContent: value
```

That is the first result path to change.

### MCP transport/auth compatibility must remain intentional

`apps/platform/src/mcp/server.ts` currently uses:

```ts
createMcpHandler(factory, { legacy: "reject" })
```

and `apps/platform/src/auth/options.ts` currently configures:

```ts
mcp({ resource, scopes, ... })
cimd({ metadataProfile: "mcp-2026-07-28", ... })
```

The MCP SDK is capable of serving legacy stateless traffic by default, but the current Better Auth 1.7 MCP upgrade/profile guidance explicitly recommends the v2 handler with `legacy: "reject"` for the 2026-07-28 MCP OAuth/CIMD profile.

SDK capability is therefore **not** itself a reason to enable a legacy wire era.

### Inline schemas

Current schemas are declared directly in Apps/IDE MCP adapters while public resources such as `AppResource` still live in application code.

### Unbounded source read

`workspace.read({ app_id, path })` decodes and returns the entire file.

### Existing safe patterns to reuse

- `packages/protocol` already owns canonical public IDs/errors/source-revision helpers.
- REST and MCP already call the same application services; preserve that shape.
- Existing error normalization is one shared path; do not introduce tool-local error taxonomies.

---

# Current external research — 2026-09-23

Pinned repository declarations include:

```text
@modelcontextprotocol/server ^2.0.0
@better-auth/mcp            ^1.7.5
@better-auth/cimd           ^1.7.5
better-auth                 ^1.7.5
zod                         ^4.5.4
```

Before implementation, confirm the actual lockfile versions and current official docs.

## MCP protocol-era behavior

Current official MCP TypeScript SDK v2 guidance establishes:

```text
legacy era
  2024-10-07 through 2025-11-25
  initialize-style handshake

modern era
  2026-07-28+
  server/discover + per-request metadata
```

`createMcpHandler(factory)` can serve modern requests and, by default, stateless legacy requests through one factory.

Official references:

- https://ts.sdk.modelcontextprotocol.io/v2/protocol-versions
- https://ts.sdk.modelcontextprotocol.io/v2/migration/support-2026-07-28

## Better Auth MCP profile governs VibeEasy's current compatibility posture

Current Better Auth 1.7 MCP guidance says:

```text
mcp() owns OAuth provider + RFC 9728 protected-resource metadata
CIMD with metadataProfile: "mcp-2026-07-28" is the recommended modern client-identity path
for the 1.7 MCP 2026 profile, use MCP SDK v2 createMcpHandler with legacy: "reject"
DCR is not enabled implicitly
```

DCR compatibility, when Task 24 enables it, is a **client registration/identity fallback** inside the OAuth architecture. It is not a reason to expose the older MCP protocol era.

Official references:

- https://better-auth.com/docs/plugins/mcp
- https://better-auth.com/docs/guides/1-7-upgrade-guide

### Implementation consequence

**Preserve `legacy: "reject"` as the expected current posture** unless implementation-time research proves a named target client actually requires a legacy MCP protocol era and that serving it remains correct with VibeEasy's authorization/resource-binding requirements.

Do not enable legacy merely because the SDK supports it.

If future evidence requires legacy support:

```text
named client requirement
→ current Better Auth/MCP security research
→ focused auth/protocol tests
→ explicit task/docs change
```

No separate tool registrations or separate business path are allowed.

## MCP schema behavior

Current SDK v2 accepts Standard Schema objects such as Zod for `inputSchema`/`outputSchema`; declared output schemas validate returned `structuredContent`.

Official references:

- https://ts.sdk.modelcontextprotocol.io/v2/migration/upgrade-to-v2
- https://ts.sdk.modelcontextprotocol.io/v2/advanced/schema-libraries

The repo's Zod declaration should support the current SDK, but verify the installed lockfile before adding casts or JSON Schema conversion code.

---

# Locked decisions / invariants

1. REST and MCP remain thin adapters over the same application services.
2. Canonical semantic public schemas live in `@vibeeasy/protocol` where they are shared product contracts.
3. Internal authorization/provider state does not move into `@vibeeasy/protocol`.
4. `structuredContent` is authoritative structured data; model-visible text is concise compatibility/human summary.
5. Ordinary agent reads are bounded by default.
6. VibeEasy has one public `/mcp` endpoint and one tool/business path.
7. The current beta auth profile is modern MCP 2026-07-28 + Better Auth OAuth/resource binding + CIMD, with `legacy: "reject"` unless later evidence explicitly changes that decision.
8. No MCP-session-owned current app/workspace state.
9. Do not implement Task 40's deeper internal/public/provider refactor here.
10. Do not implement Task 25 personal-workspace semantics prematurely.

## Implementation decisions still open

- exact file subdivision under `packages/protocol`;
- exact bounded source-read default/max after inspecting usage/tests;
- exact concise result summary strings;
- whether a current list/log result needs pagination now or only an explicit hard bound.

---

# Expected touch points

## Expected to change

```text
packages/protocol/src/**
apps/platform/src/mcp/runner.ts
apps/platform/src/apps/mcp.ts
apps/platform/src/apps/http.ts
apps/platform/src/ide/mcp.ts
apps/platform/src/ide/http.ts
apps/platform/src/ide/service.ts
apps/platform/tests/mcp-tools.test.ts
related protocol/apps/ide tests
```

## Inspect but do not change without research evidence

```text
apps/platform/src/mcp/server.ts
apps/platform/src/auth/options.ts
```

The default expected result is to **preserve** the modern-only auth/profile posture.

## Do not change in this task

```text
database schema
Principal ownership
HeadlessIdeService Env injection
provider ports
Apps personal-workspace behavior
source editing
browser/code/deployment features
idempotency architecture
```

---

# Implementation playbook

## Milestone 0 — verify installed MCP/Better Auth/Zod behavior

Record:

```text
installed MCP server version
installed Better Auth MCP/CIMD versions
installed Zod version
outputSchema validation behavior
current Better Auth MCP 2026 transport recommendation
named-client protocol-era evidence, if any
```

### Gate

Do not touch `legacy: "reject"` without current authoritative evidence that VibeEasy should support another wire era.

---

## Milestone 1 — establish canonical existing public schemas

Add explicit Apps/Workspace public schemas under `packages/protocol` for the **existing** surface only.

Start with stable existing inputs/results such as:

```text
AppResource/current app inputs
app selector
workspace source-read request/result
workspace write result
workspace exec input/result
workspace logs/process summaries
workspace checkpoint result
```

Define schema + inferred type together and export from the protocol package.

Do not design Task 25/39/Browser schemas here.

### Gate

Schemas must validate independently and must not contain provider/internal fields solely for application-service convenience.

---

## Milestone 2 — migrate Apps REST/MCP first

Use canonical protocol schemas for touched Apps values, add `outputSchema` for structured tools, and prove REST/MCP semantic validation agrees.

Do not remove current `workspace_id`/idempotency inputs yet if they remain part of the pre-Task-25 behavior.

### Gate

Apps REST/MCP focused tests pass before IDE migration starts.

---

## Milestone 3 — replace MCP result duplication centrally

Refactor `mcp/runner.ts` so success explicitly separates:

```text
structured data
concise bounded summary text
```

No automatic full `JSON.stringify(value)` duplication.

Preserve the canonical error path. Do not build Task 40's typed effect/retry registry here.

### Gate

A focused MCP test proves a representative structured result is not fully duplicated in text.

---

## Milestone 4 — migrate existing IDE tool schemas/results

Migrate existing `workspace.*` tools in small categories:

```text
read-only status/list/log/process
→ write/exec/checkpoint
```

Declare stable output schemas, validate structured results, and preserve current safe stripping where necessary until Task 40 moves provider normalization deeper.

### Gate

Run focused MCP tests after each category.

---

## Milestone 5 — make existing large reads bounded

Change `workspace.read` to a bounded application/public result, conceptually:

```ts
workspace.read({ app_id, path, start_line?, max_lines? })
→ { path, start_line, end_line, total_lines, truncated, content }
```

A simple service-level decode/slice is acceptable if it is the smallest safe implementation; do not redesign the Sandbox file API without need.

Review logs/process/list/exec output for explicit existing bounds and truncation semantics.

### Gate

No ordinary default MCP file read can return an arbitrarily large file.

---

## Milestone 6 — verify and preserve the MCP auth/profile posture

Run focused auth/protocol tests proving the deployed modern profile works with:

```text
RFC 9728 protected-resource discovery
Better Auth OAuth/resource-bound token
MCP 2026-07-28 handler/discovery
current CIMD profile
representative official MCP client pinned/negotiated to the modern era
```

Expected implementation result:

```ts
createMcpHandler(factory, { legacy: "reject" })
```

remains in place.

If a named beta client cannot connect because it genuinely speaks only the legacy MCP protocol era, stop and document the evidence before broadening support. DCR alone is not such evidence.

---

## Milestone 7 — add normalized tool/context baseline

Add deterministic inspection of the actual tool surface:

```text
tool names
required inputs
output-schema presence
annotations
description size
schema/discovery payload size
obvious prohibited provider/internal fields
```

Keep this baseline small enough for Task 40 to extend into the normalized typed manifest.

---

## Milestone 8 — docs + full validation

Update implemented truth only after final behavior is known. Use protocol-era-neutral language where possible, while documenting the current supported MCP profile accurately.

---

# Verification ladder

Use post-Task-41 test paths/commands if Task 41 changed them.

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check
```

Also run focused modern MCP/OAuth handler tests.

---

# Acceptance criteria

- existing shared Apps/Workspace semantic contracts have canonical schemas under `@vibeeasy/protocol`;
- touched REST/MCP adapters consume those semantic contracts;
- structured tools advertise stable `outputSchema` values and returned `structuredContent` validates;
- MCP success handling does not duplicate full structured JSON into text;
- `workspace.read` is bounded by default with explicit range/truncation metadata;
- existing large Workspace outputs have intentional bounds;
- the current Better Auth/MCP 2026-07-28 authorization profile is verified and `legacy: "reject"` remains unless explicit current evidence justifies another protocol era;
- DCR/client-registration compatibility is not confused with legacy MCP wire compatibility;
- deterministic tool/schema/context baseline exists;
- no Task-40-scale structural refactor is hidden here;
- `corepack pnpm check` is green.

# Stop condition

Stop when every acceptance criterion is proven, focused/full validation is green, active docs match implementation, and no unrelated internal/provider refactor remains in the diff.

Do not continue into Task 40 automatically.

# Non-goals

- No personal/default workspace redesign.
- No caller-idempotency redesign.
- No `workspace.edit`.
- No Browser/Code/Deployment tools.
- No Principal move.
- No broad `Env` refactor.
- No generic API/MCP framework.
- No model-evaluation infrastructure.
- No legacy MCP support merely because the SDK offers it.

# Completion report

Report:

```text
Implemented:
Research:
- installed MCP / Better Auth / Zod versions
- outputSchema behavior
- supported MCP protocol/profile conclusion
Tests:
- focused MCP/auth
- unit
- integration
- pnpm check
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
