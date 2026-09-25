# Task 07 — Integrate Sandbox Serialization

## Goal

Use `ProjectCoordinator` to serialize all SandboxService operations that may mutate or hydrate the physical workspace.

## Files in scope

- `apps/platform/src/sandbox/service.ts`
- a small coordinator client/helper if useful
- `apps/platform/src/env.ts` only if required by final typing
- focused service/concurrency tests

## Important rule

Serialization is not limited to obviously mutating public operations.

Cold-workspace hydration itself mutates the physical Sandbox checkout.

Therefore serialize operations that may hydrate:

```text
ensure
readFile
listFiles
writeFile
exec
checkpoint
```

Keep purely observational operations unlocked:

```text
state
logs
processes
```

## Required behavior

For a serialized operation:

1. authorize the app first
2. derive the internal app UUID
3. acquire the per-app coordinator lease
4. perform the whole hydration/operation sequence
5. release the lease in `finally`

Do not release before a nested Git/checkpoint/command operation is complete.

Do not hold a database transaction while waiting for the coordinator or while performing Sandbox/provider work.

## Keepalive

Where `withKeepAlive()` is appropriate, run it inside the serialized critical section so two operations cannot race `setKeepAlive(true/false)`.

Review `readFile`, `listFiles`, and `writeFile` and decide whether keepalive should cover hydration + file operation; preserve bounded operational semantics.

## Tests

Prove at service level that:

- concurrent `writeFile` calls for one app do not execute their critical sections concurrently
- `checkpoint` and `exec` cannot overlap for the same app
- a cold `readFile` is serialized because it hydrates
- `state`, `logs`, and `processes` do not acquire the coordinator
- lease is released when the underlying operation throws
- different app IDs can proceed independently

## Verification

Run:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

## Non-goals

- No REST/MCP expansion yet.
- Do not move business logic into the Durable Object.
- Do not add a generic distributed-lock framework.
