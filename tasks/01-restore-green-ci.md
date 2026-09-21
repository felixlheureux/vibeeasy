# Task 01 — Restore Green CI

## Goal

Restore a clean baseline before doing any more feature work.

The current `main` commit fails `pnpm check` during TypeScript compilation in `apps/platform/test/preview-security.test.ts`.

## Scope

Primary file:

- `apps/platform/test/preview-security.test.ts`

Only touch another file if the compiler exposes a directly related issue.

## Required change

Fix the Vitest mock typing around `sandbox.fetch.mock.calls[0]?.[0]`.

The mock is currently inferred as a zero-argument function, so TypeScript rejects indexing argument `0` from the recorded call tuple.

Use a correctly typed mock function that accepts a `Request` and returns `Promise<Response>`.

Do **not** change production preview behavior in this task.

## Acceptance criteria

- `apps/platform/test/preview-security.test.ts` typechecks.
- Existing preview-security tests still assert the same security behavior.
- No runtime behavior is changed merely to satisfy TypeScript.

## Verification

Run:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

All must pass before this task is complete.

## Non-goals

- Do not modify routing.
- Do not add new preview features.
- Do not touch deployment schema, MCP tools, OAuth, or Durable Objects.
