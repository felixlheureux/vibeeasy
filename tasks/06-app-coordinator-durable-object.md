# Task 06 — Per-App Durable Object Coordinator

## Goal

Create the concurrency primitive used to serialize operations that can mutate or hydrate one app's Sandbox.

Do not integrate every Sandbox operation in this task. Build and test the coordinator first.

## Why a Durable Object

A Worker-isolate `Map<string, Promise<void>>` is not sufficient because requests for the same app can run in different Worker isolates.

One Durable Object instance per app gives VibeEasy a globally addressable coordination point for that app.

## Files in scope

- new `apps/platform/src/sandbox/coordinator.ts`
- `apps/platform/src/env.ts`
- `apps/platform/wrangler.jsonc`
- new coordinator tests
- export wiring required by Workers

## Required design

Create `ProjectCoordinator` Durable Object.

Use one DO instance per internal app UUID.

The coordinator must provide an explicit queue/lease primitive. Do not assume `await` alone serializes Durable Object request handlers.

A reasonable internal API is:

```text
POST /acquire
POST /release
```

but another narrow internal API is acceptable if it has the same semantics.

## Lock/lease requirements

- FIFO or otherwise deterministic serialization for waiting mutating operations
- unique opaque lease token
- only the matching token may release the active lease
- stale lease must eventually recover so a crashed caller cannot deadlock an app forever
- lease timeout must be safely above the longest currently supported bounded Sandbox operation
- queue state must not rely on a module-level Worker-isolate global
- invalid/double release must not release another caller's lease

Document the failure semantics clearly.

## Keepalive ownership

Do **not** move arbitrary Sandbox business logic into the coordinator.

The coordinator owns serialization/lease state. SandboxService remains responsible for performing application operations.

If keepalive coordination is added here, ensure the DO has the actual safe ability to manage the app's Sandbox binding and that failure semantics are tested. Otherwise leave keepalive in SandboxService and serialize the surrounding operation there.

Do not invent a second Sandbox service boundary.

## Wrangler

Add the `ProjectCoordinator` Durable Object binding and migration without disturbing the existing `Sandbox` DO binding/migration.

## Tests

Prove:

- two concurrent acquires are serialized
- waiter proceeds after release
- invalid token cannot release a lock
- double release is harmless/fails safely
- stale lease can recover

## Verification

Run:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

Also run the Worker/Wrangler dry-run used by the repository to ensure the new DO binding/migration bundles correctly.

## Non-goals

- No new REST routes.
- No MCP tool expansion.
- No deployment implementation.
- No isolate-global mutex.
