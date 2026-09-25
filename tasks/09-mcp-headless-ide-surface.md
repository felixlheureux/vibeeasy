# Task 09 — MCP Headless-IDE Surface

## Goal

Complete and verify the MVP remote-IDE toolset through MCP using the same application services as REST and the established domain-owned transport-adapter structure.

The implementation has already moved away from one monolithic `mcp/server.ts`:

```text
apps/platform/src/apps/mcp.ts
→ AppsService adapter

apps/platform/src/ide/mcp.ts
→ HeadlessIdeService adapter

apps/platform/src/mcp/runner.ts
→ shared scope/error/result transport helper

apps/platform/src/mcp/server.ts
→ OAuth/authentication + DB lifetime + service/server composition only
```

Do not collapse these back into one central tool-registration file.

## Files in scope

Primary:

```text
apps/platform/src/apps/mcp.ts
apps/platform/src/ide/mcp.ts
apps/platform/src/mcp/runner.ts
apps/platform/src/mcp/server.ts
MCP-focused tests
```

Touch application services only if a real transport-neutral capability is missing. Do not move MCP-specific behavior into `HeadlessIdeService` or `AppsService`.

## Required tools

The intended MVP surface is:

| Tool | Scope | Notes |
|---|---|---|
| `apps.list` | `apps:read` | Existing |
| `apps.inspect` | `apps:read` | Existing |
| `apps.create` | `apps:write` | Existing durable idempotency |
| `workspace.status` | `workspace:read` | Observation-only; no compute wake |
| `workspace.ensure` | `workspace:write` | Convergent hydrate + dependencies + dev server + preview |
| `workspace.read` | `workspace:read` | UTF-8 file read |
| `workspace.write` | `workspace:write` | Whole-file UTF-8 desired-state replacement |
| `workspace.list` | `workspace:read` | Lists checkout files; may hydrate internally |
| `workspace.exec` | `workspace:exec` | May return unknown execution outcome |
| `workspace.logs` | `workspace:read` | Observation-only |
| `workspace.processes` | `workspace:read` | Observation-only; no provider/runtime IDs in public result |
| `workspace.checkpoint` | `workspace:write` | Durable dev checkpoint |

## Application-service rule

All workspace tools call `HeadlessIdeService`.

All app tools call `AppsService`.

Do not duplicate inside MCP adapters:

```text
authorization
repository lookup
hydration
ProjectCoordinator locking
Git behavior
workspace runtime/provider behavior
retry/outcome semantics
```

MCP is a transport adapter, not a second application-service layer.

Do not call `CloudflareWorkspaceRuntime`, Sandbox SDK objects, GitHub provider clients, Drizzle queries, or Durable Objects from `apps/mcp.ts` or `ide/mcp.ts`.

Provider/service construction belongs in the MCP composition boundary (`mcp/server.ts`) or a future shared composition helper, not in individual tool definitions.

## Structured results

Successful tools should expose their normal JSON result through MCP `structuredContent` while retaining text content for compatibility/human inspection.

Do not require an agent to parse a JSON string when the MCP SDK supports a structured result.

Keep public results provider-neutral. In particular:

```text
workspace.logs
→ omit internal process_id

workspace.processes
→ omit internal process id / PID

workspace.checkpoint
→ do not expose repository branch/SHA merely because the underlying runtime returns them
```

## Tool annotations

Use MCP tool annotations when the semantics are known:

```text
readOnlyHint
destructiveHint
idempotentHint
openWorldHint
```

These are descriptive hints only. They do not replace OAuth scopes, VibeEasy authorization, durable idempotency, or canonical retry semantics.

Keep annotations consistent with real behavior. Do not mark `workspace.exec` idempotent.

## Retry semantics in tool descriptions

Tool descriptions must be explicit:

- `workspace.write`: whole-file desired-state replacement; safe to retry only when the same content is still intended
- `workspace.ensure`: convergent ensure operation
- `workspace.checkpoint`: repeating on an unchanged tree has no additional semantic effect
- `workspace.exec`: not exactly once; `execution_outcome: "unknown"` requires inspection before retry
- observation-only tools: safe to retry

Do not make misleading exactly-once claims.

## Scope enforcement

Continue using Better Auth MCP claims/scopes.

Missing required scope must fail using the established insufficient-scope behavior before the application service is invoked.

Expected scope mapping:

```text
apps.list / apps.inspect     → apps:read
apps.create                  → apps:write
workspace.status/read/list   → workspace:read
workspace.logs/processes     → workspace:read
workspace.ensure/write       → workspace:write
workspace.checkpoint         → workspace:write
workspace.exec               → workspace:exec
```

## Error behavior

Application/domain failures are MCP **tool failures**, not MCP protocol failures.

Use the canonical VibeEasy error contract and safe error IDs. Do not leak raw exceptions, provider payloads, source, credentials, or internal runtime identifiers.

OAuth/authentication and malformed MCP protocol traffic may still fail at the transport/protocol layer.

## Tests

Add focused MCP tests proving the real registration/result behavior. Prefer exercising the real MCP handler/server path where practical rather than testing a hand-reimplemented registry.

Prove at least:

- all required tools are registered
- each tool requires the expected scope
- insufficient scope is rejected before the application service call
- each workspace tool reaches the corresponding `HeadlessIdeService` operation
- app tools reach `AppsService`
- successful results expose `structuredContent`
- logs/processes/checkpoint results omit internal provider/repository identities
- `workspace.write` encodes the supplied UTF-8 desired content correctly
- `workspace.exec` preserves `execution_outcome: "unknown"` and `timed_out: true`
- internal/domain exceptions map through existing safe MCP tool-error handling
- tool descriptions/annotations do not claim `workspace.exec` is idempotent or exactly-once

Do not mock PostgreSQL in a test whose real path uses platform database state. Use the established PostgreSQL 18 Testcontainers path when database semantics are part of what is being proven.

A narrow fake `HeadlessIdeService`/provider boundary is acceptable for a focused transport-adapter test whose sole purpose is schema/scope/result mapping, but do not make those tests the only evidence that the real application path works.

## Documentation impact

If the final MCP surface or adapter structure changes, keep these aligned:

```text
docs/architecture.md
AGENTS.md only if a new durable engineering rule is introduced
```

Do not duplicate a volatile tool-status checklist across multiple docs.

## Verification

Run:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

Do not mark this task complete until the MCP-focused tests and full check pass.

## Non-goals

- Do not implement deployment tools yet.
- Do not create a second MCP business/service layer.
- Do not change OAuth UX in this task.
- Do not expose Cloudflare Sandbox concepts through MCP contracts.
- Do not move domain tool adapters back into `mcp/server.ts`.
- Do not create a generic transport/controller framework.
