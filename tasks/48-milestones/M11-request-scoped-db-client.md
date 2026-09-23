# Milestone 11: Request-Scoped PostgreSQL Client Lifecycle

## Status
**Pending**

## Objective
Prevent connection pool exhaustion or socket leaks in Cloudflare Workers using Hyperdrive. In serverless edge environments, each incoming request should use a request-scoped `Client` (or clean per-request lifecycle) connected via Hyperdrive's accelerated connection string.

## Architectural Context
- In `packages/db/src/client.ts`, database connections are currently initialized using `pg.Pool`.
- In Cloudflare Workers, long-lived global pools across invocations can hold stale TCP sockets when isolates are frozen or evicted.
- Hyperdrive already provides pooling and connection multiplexing at Cloudflare's edge.
- The Worker needs a clean request-scoped client lifecycle: `new Client({ connectionString })` with Drizzle, ensuring connections are closed or managed predictably without leaking sockets.

## Target Files
- [`packages/db/src/client.ts`](file:///Users/felix/Workspace/vibeeasy/platform/packages/db/src/client.ts)
- [`packages/db/src/index.ts`](file:///Users/felix/Workspace/vibeeasy/platform/packages/db/src/index.ts)
- [`packages/db/tests/`](file:///Users/felix/Workspace/vibeeasy/platform/packages/db/tests/)
- Consumers in `apps/platform/src/` and `apps/auth/src/`.

## Next-Agent Instructions
1. Inspect `packages/db/src/client.ts` to see current Drizzle / `pg` setup.
2. Ensure `createDatabaseClient(connectionString)` creates an appropriate client instance and provides clean disposal/ending if needed.
3. Verify all existing database tests and integration tests continue to pass.
4. Run:
   ```bash
   corepack pnpm --filter @vibeeasy/db test
   corepack pnpm test
   ```
