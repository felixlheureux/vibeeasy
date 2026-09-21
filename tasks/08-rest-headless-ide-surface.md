# Task 08 — REST Headless-IDE Surface

## Goal

Expose the existing SandboxService capabilities through a clean REST API and define honest `workspace.exec` timeout semantics.

Do not add MCP tools in this task.

## Files in scope

- `apps/platform/src/index.ts`
- `apps/platform/src/sandbox/processes.ts` if the exec result contract needs updating
- `apps/platform/src/sandbox/service.ts` only as needed
- focused HTTP/service tests

## Required exec semantics

`workspace.exec` is **not** exactly once.

When a command times out after execution may have begun, return an explicit unknown outcome.

Recommended result shape:

```json
{
  "exit_code": -1,
  "stdout": "",
  "stderr": "Command timed out ...",
  "timed_out": true,
  "truncated": false,
  "execution_outcome": "unknown"
}
```

Successful/known failures should use:

```json
"execution_outcome": "completed"
```

Do not imply that retrying an unknown command is safe.

## REST routes

Add:

```text
POST /v1/apps/:appId/sandbox/exec
POST /v1/apps/:appId/sandbox/checkpoint
GET  /v1/apps/:appId/sandbox/files?path=...
PUT  /v1/apps/:appId/sandbox/files?path=...
GET  /v1/apps/:appId/sandbox/files/list?path=...
GET  /v1/apps/:appId/sandbox/logs
GET  /v1/apps/:appId/sandbox/processes
```

Keep the existing state/ensure routes.

## Validation

At the HTTP boundary validate at least:

- `argv` is a non-empty array of strings
- optional `cwd` is constrained to the workspace if supported; otherwise do not expose it yet
- checkpoint message length is bounded
- file path is present where required
- write body size is bounded reasonably

Use existing safe `AppError` handling and request IDs.

Do not duplicate path traversal logic already owned by the Sandbox file helpers.

## Service reuse

Every route calls `SandboxService`.

Do not put Git, database, provider, hydration, or coordinator business logic in Hono handlers.

## Tests

Add HTTP tests for:

- auth requirement
- validation failures
- correct service invocation/result mapping
- exec timeout returns `execution_outcome: "unknown"`
- bounded write behavior

## Verification

Run:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

## Non-goals

- No MCP changes.
- No deployment endpoint.
- No exactly-once shell execution claim.
