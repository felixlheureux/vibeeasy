# Task 09 — MCP Headless-IDE Surface

## Goal

Expose the complete MVP remote-IDE toolset through MCP using the same application services as REST.

## Files in scope

- `apps/platform/src/mcp/server.ts`
- MCP-focused tests

## Required tools

Add:

| Tool | Scope | Notes |
|---|---|---|
| `workspace.ensure` | `workspace:write` | Full hydrate + dependencies + dev server |
| `workspace.write` | `workspace:write` | Whole-file replacement |
| `workspace.list` | `workspace:read` | Lists checkout files; may hydrate internally |
| `workspace.exec` | `workspace:exec` | May return unknown execution outcome |
| `workspace.logs` | `workspace:read` | Observation-only |
| `workspace.processes` | `workspace:read` | Observation-only |
| `workspace.checkpoint` | `workspace:write` | Durable dev checkpoint |

Keep existing:

```text
apps.list
apps.inspect
apps.create
workspace.status
workspace.read
```

## Service rule

All workspace tools must call `SandboxService`.

Do not duplicate:

- authorization
- hydration
- coordinator locking
- Git behavior
- path behavior

inside MCP handlers.

## Retry semantics in tool descriptions

Tool descriptions must be explicit:

- `workspace.write`: whole-file desired-state replacement; safe to retry when the same content is intended
- `workspace.ensure`: convergent ensure operation
- `workspace.checkpoint`: repeat on a clean tree returns the current durable head/no additional semantic change
- `workspace.exec`: not exactly once; `execution_outcome: "unknown"` requires inspection before retry

Do not make misleading exactly-once claims.

## Scope enforcement

Continue using Better Auth MCP claims/scopes.

Missing required scope must fail using the established insufficient-scope behavior.

## Tests

Prove:

- tools are registered
- correct scopes are required
- each tool calls the expected `SandboxService` method
- insufficient scope is rejected
- exec unknown-outcome result passes through without being rewritten as success
- internal exceptions are mapped through existing safe MCP error handling

## Verification

Run:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

## Non-goals

- Do not implement deployment tools yet.
- Do not create a second MCP service layer.
- Do not change OAuth UX in this task.
