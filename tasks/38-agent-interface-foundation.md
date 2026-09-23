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
current + legacy stateless MCP eras are served through one tool factory when verified safe
tool/schema/context shape is inspectable in deterministic tests
```

## Why now

The current MCP surface already contains the exact forms of drift we want to stop before adding more tools:

- Apps and IDE MCP adapters define their own Zod schemas inline.
- REST has separate validation/result construction.
- `McpToolRunner` JSON-stringifies every successful value into `content` and also returns it as `structuredContent`.
- `workspace.read` returns an entire UTF-8 file by default.
- `createMcpHandler` explicitly sets `legacy: "reject"` even though the current v2 SDK supports one stateless handler for both eras.
- Current tools have input schemas but no canonical output schemas.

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
```

## Current concrete problems

### MCP result duplication

`apps/platform/src/mcp/runner.ts` currently turns every success into:

```text
content: JSON.stringify(value)
structuredContent: value
```

That is the first result path to change.

### MCP compatibility

`apps/platform/src/mcp/server.ts` currently creates:

```ts
createMcpHandler(factory, { legacy: "reject" })
```

The current SDK v2 documentation states that `createMcpHandler(factory)` defaults to `legacy: "stateless"`: the same factory serves modern 2026-07-28 requests and 2025-era stateless requests.

### Inline schemas

Current schemas are declared directly in:

```text
apps/platform/src/apps/mcp.ts
apps/platform/src/ide/mcp.ts
```

while public resources such as `AppResource` still live in application code.

### Unbounded source read

`workspace.read({ app_id, path })` decodes and returns the entire file.

### Existing safe patterns to reuse

- `packages/protocol` already owns canonical public IDs/errors/source-revision helpers.
- REST and MCP already call the same application services; preserve that shape.
- Existing error normalization is one shared path; do not introduce tool-local error taxonomies.

---

# Current external research — 2026-09-23

Pinned repository versions include:

```text
@modelcontextprotocol/server ^2.0.0
zod                         ^4.5.4
```

Before implementation, confirm the actually installed lockfile versions and current official docs.

## MCP v2 protocol-era behavior

Current official MCP TypeScript SDK v2 guidance establishes:

```text
legacy era
  2024-10-07 through 2025-11-25
  initialize-style handshake

modern era
  2026-07-28+
  server/discover + per-request metadata
```

For HTTP servers:

```ts
createMcpHandler(factory)
```

serves modern requests and, by default, stateless legacy requests through the **same factory**. `legacy: "reject"` is an explicit modern-only posture.

Official references:

- https://ts.sdk.modelcontextprotocol.io/v2/protocol-versions
- https://ts.sdk.modelcontextprotocol.io/v2/migration/support-2026-07-28
- https://ts.sdk.modelcontextprotocol.io/v2/api/%40modelcontextprotocol/server/server/createMcpHandler.html

### Implementation consequence

Unless Better Auth/current target-client testing exposes a concrete incompatibility, remove the explicit `legacy: "reject"` and use the SDK's stateless dual-era serving through the same registered tools/services.

Do **not** build separate legacy and modern tool registrations.

## MCP schema behavior

Current SDK v2 expects Standard Schema objects such as Zod `z.object(...)` for `inputSchema` and `outputSchema`.

When `outputSchema` is declared, the SDK validates returned `structuredContent` before it leaves the server.

Official references:

- https://ts.sdk.modelcontextprotocol.io/v2/migration/upgrade-to-v2
- https://ts.sdk.modelcontextprotocol.io/v2/advanced/schema-libraries
- https://ts.sdk.modelcontextprotocol.io/v2/api/%40modelcontextprotocol/server/server/mcp.html

### Important compatibility detail

The SDK itself handles per-era structured-result wire representation. VibeEasy should define one semantic output contract and let the SDK codec serve both eras.

### Zod version check

The MCP v2 docs note that older Zod 4.x releases lacked the Standard Schema JSON conversion property used by current SDK types. The repo declares `zod ^4.5.4`, which should satisfy the current requirement, but verify the lockfile rather than adding casts/workarounds pre-emptively.

Do not introduce custom JSON Schema conversion if installed Zod already satisfies the SDK.

---

# Locked decisions / invariants

1. REST and MCP remain thin adapters over the same application services.
2. Canonical semantic public schemas live in `@vibeeasy/protocol` where they are shared product contracts.
3. Do not move internal authorization/provider state into `@vibeeasy/protocol`.
4. `structuredContent` is authoritative structured data; model-visible text is concise compatibility/human summary.
5. Ordinary agent reads are bounded by default.
6. One `/mcp` endpoint and one tool factory serve every supported MCP era.
7. No MCP-session-owned current app/workspace state.
8. Do not implement Task 40's deeper internal/public/provider refactor here.
9. Do not implement future Task 25 natural personal-workspace semantics prematurely; preserve current product behavior except where this task explicitly changes contract mechanics.

## Implementation decisions still open

- exact file subdivision under `packages/protocol` (`apps.ts`, `workspace.ts`, etc.);
- exact bounded source-read default/max after looking at current usage/tests;
- exact concise summary strings for each existing tool;
- whether a current list/log result needs pagination now or only a hard bounded result.

Keep choices small and repository-consistent.

---

# Expected touch points

## Expected to change

```text
packages/protocol/src/**
apps/platform/src/mcp/runner.ts
apps/platform/src/mcp/server.ts
apps/platform/src/apps/mcp.ts
apps/platform/src/apps/http.ts
apps/platform/src/ide/mcp.ts
apps/platform/src/ide/http.ts
apps/platform/src/ide/service.ts
apps/platform/tests/mcp-tools.test.ts
related protocol/apps/ide tests
```

## May change if needed

```text
apps/platform/src/apps/service.ts
apps/platform/src/ide/runtime.ts
packages/protocol/package.json/tests
```

Only make the minimum changes required for semantic shared schemas/bounded results.

## Do not change in this task

```text
database schema
Actor/Principal ownership
HeadlessIdeService Env injection
provider ports
Apps personal-workspace behavior
source editing
browser/code/deployment features
idempotency architecture
```

Those belong to later tasks.

---

# Implementation playbook

## Milestone 0 — verify installed MCP/Zod behavior

### Deliverable

Record implementation-relevant conclusions from the actual lockfile/current docs:

```text
installed MCP v2 package version
installed Zod version
outputSchema registration/validation behavior
createMcpHandler legacy fallback behavior
supported target protocol eras
```

Run/inspect a tiny focused current server test if needed rather than guessing from types.

### STOP-AND-FIX gate

Do not start schema refactoring until current installed SDK behavior is confirmed. If the lockfile contradicts this task, update the mechanism while preserving the invariant and report it.

---

## Milestone 1 — establish canonical existing public schemas

### Deliverable

Add explicit Apps/Workspace public schemas under `packages/protocol` for the **existing** surface only.

Start with:

```text
AppResource
existing app-create semantic input
app selector
workspace source-read request/result
workspace write result
workspace exec input/result
workspace logs/process summary if stable
workspace checkpoint result
```

Do not design Task 25/39/future Browser schemas yet.

### Implementation direction

1. Define schema + inferred TS types together.
2. Export them through `packages/protocol/src/index.ts`.
3. Keep transport framing out of protocol schemas where REST/MCP genuinely differ.
4. Add focused protocol tests for valid/invalid examples where value constraints matter.

### Validation

```bash
corepack pnpm --filter @vibeeasy/protocol test
corepack pnpm --filter @vibeeasy/protocol typecheck
```

Use the actual package scripts available in the repo; if a script does not exist, run the nearest focused package validation rather than inventing a script silently.

### STOP-AND-FIX gate

Do not migrate adapters while canonical schemas fail independently or contain internal/provider fields solely for current service convenience.

---

## Milestone 2 — migrate Apps REST/MCP first

### Deliverable

Apps REST and MCP consume the same semantic App schemas/validation for touched operations.

### Why Apps first

It is the smaller surface and proves the pattern before the broader IDE migration.

### Implementation direction

1. Replace inline Apps MCP Zod definitions with protocol schemas.
2. Update REST parsing to converge into the same semantic validated inputs/results.
3. Add `outputSchema` to structured Apps tools.
4. Return `structuredContent` that satisfies the schema.
5. Do **not** remove `workspace_id`/idempotency fields yet if they remain part of the current Task-12-era behavior; Tasks 25/37 own that semantic cleanup.

### Focused validation

Run Apps/MCP/REST unit/integration tests and protocol tests.

### STOP-AND-FIX gate

REST and MCP must reject/accept the same semantic values before moving to IDE tools.

---

## Milestone 3 — replace MCP result duplication centrally

### Deliverable

Refactor `apps/platform/src/mcp/runner.ts` so success handling explicitly separates:

```text
structured data
concise summary text
```

### Preferred API direction

Keep it small, conceptually:

```ts
run(scope, action, summarize)
```

or:

```ts
run(scope, async () => agentResult({ data, summary }))
```

Choose the smaller shape that works naturally with the current registrations.

Requirements:

- no automatic full `JSON.stringify(value)` text duplication;
- successful structured output remains present;
- canonical error path remains unchanged;
- summary text is bounded;
- tool handlers do not manually rebuild error handling.

Do not create the full typed effect/retry registry here; Task 40 owns it.

### Validation

Update `mcp-tools.test.ts` so it explicitly proves a representative structured result is **not** fully duplicated into text.

### STOP-AND-FIX gate

Do not migrate all IDE tools until the central runner behavior has focused passing tests.

---

## Milestone 4 — migrate existing IDE tool schemas/results

### Deliverable

Existing `workspace.*` tools use canonical input/output schemas and concise structured result mapping.

### Implementation direction

Migrate one tool category at a time:

```text
read-only state/list/log/process tools
→ write/exec/checkpoint tools
```

For each structured tool:

- declare `outputSchema` when result shape is stable;
- ensure returned `structuredContent` matches it;
- preserve current scope/annotation behavior for now;
- do not expose provider/runtime IDs to satisfy a schema.

### Provider-leak caution

Current `ide/mcp.ts` strips process IDs itself. Do not expand this into a broad service-layer refactor here. Preserve safe output now; Task 40 moves the firewall deeper.

### Validation

Run MCP tool tests after each category rather than migrating all tools before testing.

---

## Milestone 5 — make existing large reads bounded

### Deliverable

`workspace.read` no longer returns an entire file by default, and existing potentially large IDE outputs are reviewed for explicit bounds.

### Preferred source-read contract

Conceptually:

```ts
workspace.read({
  app_id,
  path,
  start_line?: 1,
  max_lines?: DEFAULT
})
```

returns:

```ts
{
  path,
  start_line,
  end_line,
  total_lines,
  truncated,
  content
}
```

### Implementation direction

Put the semantic slicing/bounding in the application/public contract, not only MCP adapter code.

A simple implementation may decode the current runtime byte result and slice lines in `HeadlessIdeService` if that is the smallest safe change now. Do **not** redesign the underlying Sandbox file API unless necessary.

Review:

```text
workspace.logs
workspace.processes
workspace.list
workspace.exec stdout/stderr
```

Current exec/log runtime results already include truncation behavior; preserve it and make the public result explicit rather than adding arbitrary new pagination systems.

### Validation

Tests must prove:

```text
default read is bounded
explicit later range works
truncated metadata is correct
small file returns naturally
large output is not duplicated into MCP text
```

### STOP-AND-FIX gate

Do not continue while any ordinary default MCP file read can return an arbitrarily large file.

---

## Milestone 6 — enable the researched stateless MCP compatibility posture

### Deliverable

Serve both current modern and prior stateless legacy MCP eras through one server/tool factory when the installed SDK/auth path confirms the documented behavior.

### Implementation direction

Preferred current change:

```ts
createMcpHandler(factory)
```

or explicitly:

```ts
createMcpHandler(factory, { legacy: "stateless" })
```

Remove `legacy: "reject"` unless focused auth/protocol tests reveal a concrete incompatibility.

Do not build separate tool registrations.

### Tests

Exercise at least:

```text
modern negotiation/client path
legacy stateless client path
same tool names/contracts/business service behavior
unsupported/malformed versions fail intentionally
```

Use official MCP client/server test helpers rather than hand-building wire JSON when practical.

### STOP-AND-FIX gate

If Better Auth's MCP auth wrapper or current clients make stateless legacy serving unsafe, preserve `reject`, document the evidence, and do not force dual support merely to satisfy old wording.

---

## Milestone 7 — add normalized tool/context baseline

### Deliverable

Add deterministic inspection of the actual registered tool surface.

Record/assert high-signal properties:

```text
tool names
required inputs
output schema presence
annotations
description size
schema/discovery payload size
prohibited obvious provider/internal field names
```

This is the precursor to Task 40's typed manifest. Keep it simple enough to delete/extend later.

Do not snapshot giant unstable raw SDK payloads.

### Validation

The test should fail on deliberate local fixture changes such as adding a prohibited provider field or dropping an expected output schema.

---

## Milestone 8 — docs and full validation

Update implementation truth only after behavior is final:

```text
docs/architecture.md
docs/local-development.md if commands changed
agent-interface/code-architecture docs only if research changed durable principles
```

Use protocol-era-neutral wording in active docs.

Run the full verification ladder below.

---

# Verification ladder

Fix each stage before continuing:

```bash
# focused protocol tests/typecheck
corepack pnpm --filter @vibeeasy/platform test:unit
# relevant MCP/app/IDE focused tests
corepack pnpm --filter @vibeeasy/platform test:integration
# supported protocol-era handler tests
corepack pnpm check
```

If Task 41 has changed paths/commands, use the post-Task-41 commands rather than stale ones in this file.

---

# Acceptance criteria

- existing shared semantic Apps/Workspace contracts have canonical schemas under `@vibeeasy/protocol`;
- touched REST/MCP adapters consume those semantic contracts rather than maintaining competing definitions;
- structured MCP tools advertise `outputSchema` where stable;
- SDK validation proves successful `structuredContent` satisfies advertised output schemas;
- `McpToolRunner` no longer automatically duplicates full structured JSON into text;
- ordinary `workspace.read` is bounded by default with explicit range/truncation metadata;
- existing large Workspace outputs have intentional application/public bounds;
- one MCP endpoint/tool factory serves the researched safe modern + stateless legacy profile, or a documented current incompatibility justifies strict mode;
- active docs use protocol-era-neutral language;
- deterministic tool/schema/context inventory exists;
- no Task-40-scale internal architecture refactor is hidden inside this task;
- `corepack pnpm check` is green.

---

# Stop condition

Stop when every acceptance criterion is proven, required focused/full validation is green, active docs match implemented behavior, and no unrelated internal/provider refactor remains in the diff.

Do not continue into Task 40 automatically.

---

# Non-goals

- No personal/default workspace redesign.
- No caller-idempotency redesign.
- No `workspace.edit` implementation.
- No Browser/Code/Deployment tools.
- No Principal move.
- No broad `Env` injection refactor.
- No generic API/MCP framework.
- No model-evaluation infrastructure.

---

# Completion report

Report:

```text
Implemented:
- canonical schemas migrated
- MCP result/bounds/compatibility changes

Research:
- installed MCP/Zod versions
- modern/legacy serving conclusion
- outputSchema behavior

Tests:
- focused protocol/MCP: pass/fail
- unit: pass/fail
- integration: pass/fail
- pnpm check: pass/fail

Protocol evidence:
- modern: pass/fail
- stateless legacy: pass/fail/not-supported-with-reason

Docs impact:
- exact active docs changed

Deviations from task:
- none or concise explanation

Follow-ups intentionally not done:
- Task 40/39 semantic/structural work
```
