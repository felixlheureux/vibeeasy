# Milestone 11: Request-Scoped PostgreSQL Client Lifecycle

## Status
**Completed**

## Objective
Prevent connection pool exhaustion or socket leaks in Cloudflare Workers using Hyperdrive. In serverless edge environments, each incoming request should use a request-scoped `Client` (or clean per-request lifecycle) connected via Hyperdrive's accelerated connection string.

## Completed Work
1. **Request-Scoped Client Implementation**:
   - Replaced `pg.Pool({ max: 1 })` in [`packages/db/src/client.ts`](file:///Users/felix/Workspace/vibeeasy/platform/packages/db/src/client.ts) with `RequestScopedClient` extending `pg.Client`.
   - Implemented lazy connection logic: `RequestScopedClient` does not open a TCP connection to Hyperdrive/PostgreSQL until the first query is actually dispatched. Calling `await client.end()` on an uninitiated client resolves immediately without error or socket allocation.
   - Implemented query serialization: Chained queries sequentially over the single client connection to prevent node-postgres deprecation warnings when queries run concurrently (e.g., `Promise.all`), ensuring forward-compatibility with `pg` 9.0.
   - Exported `createDatabaseClient(connectionStringOrConfig)` and updated `createDb(input)` to support `{ HYPERDRIVE: HyperdriveBinding }`, `HyperdriveBinding`, or direct connection string `string`.
   - Re-exported `RequestScopedClient`, `createDatabaseClient`, and related types in [`packages/db/src/index.ts`](file:///Users/felix/Workspace/vibeeasy/platform/packages/db/src/index.ts).
2. **Dedicated Test Suites**:
   - Added unit test suite in [`packages/db/tests/client.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/packages/db/tests/client.test.ts) covering lazy connect, uninitiated clean disposal, query serialization, and connection failure handling.
   - Added request lifecycle test suite in [`apps/platform/tests/db-lifecycle.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/db-lifecycle.test.ts) proving:
     - Successful request closes/releases handle (`withActor` and `/ready`).
     - Thrown service error closes/releases handle (`withActor` and `/ready`).
     - MCP handler closes/releases handle (`handleMcp` in try/finally).
     - No service closes a shared handle it does not own (`AppsService`).
   - Added auth lifecycle test suite in [`apps/auth/tests/auth-lifecycle.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/auth/tests/auth-lifecycle.test.ts) proving auth request handler closes/releases handle.

## Target Files
- [`packages/db/src/client.ts`](file:///Users/felix/Workspace/vibeeasy/platform/packages/db/src/client.ts)
- [`packages/db/src/index.ts`](file:///Users/felix/Workspace/vibeeasy/platform/packages/db/src/index.ts)
- [`packages/db/package.json`](file:///Users/felix/Workspace/vibeeasy/platform/packages/db/package.json)
- [`packages/db/tests/client.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/packages/db/tests/client.test.ts)
- [`apps/platform/tests/db-lifecycle.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/platform/tests/db-lifecycle.test.ts)
- [`apps/auth/tests/auth-lifecycle.test.ts`](file:///Users/felix/Workspace/vibeeasy/platform/apps/auth/tests/auth-lifecycle.test.ts)

## Verification
```bash
corepack pnpm --filter @vibeeasy/db test
corepack pnpm --filter @vibeeasy/platform test:unit tests/db-lifecycle.test.ts
corepack pnpm --filter @vibeeasy/auth test:unit tests/auth-lifecycle.test.ts
corepack pnpm check
```

## Next Milestone
- [M12: Sandbox Runtime Compatibility & Version Parity Check](file:///Users/felix/Workspace/vibeeasy/platform/tasks/48-milestones/M12-sandbox-version-parity.md)
