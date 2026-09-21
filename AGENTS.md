# VibeEasy Platform — Agent Engineering Contract

This is the active contract for this TypeScript repository. Human instructions in the current task take precedence. Keep `dicussions/` intact unless a human explicitly asks to change it.

## Product and architecture

VibeEasy is an agent-first application platform. Agents build and operate apps; humans own workspaces, governance, approvals, billing, and oversight. The REST API is authoritative. MCP and REST call the same application services and enforce the same authorization rules.

The MVP has two Cloudflare Workers:

- `apps/platform` owns REST, MCP, Better Auth, PostgreSQL through Hyperdrive, managed GitHub repositories, direct Sandbox SDK operations, preview routing, and future deployment workflows.
- `apps/dispatch` only routes production requests to Workers for Platforms user Workers. It must not acquire Neon, GitHub, auth, or Sandbox bindings.

Customer source lives in managed private GitHub repositories. A Sandbox is a disposable physical container backed by the `vibeeasy/dev` branch. Production is built from an exact commit on `main`. The platform Worker calls `getSandbox()` directly; do not reintroduce a Sandbox Bridge HTTP service or client. Untrusted app code stays inside the Sandbox container. The Worker outbound Git handler restricts each container to its assigned repository and injects a scoped token.

`packages/db` owns PostgreSQL schema and Drizzle migrations. `packages/protocol` owns shared public IDs and production script naming used by platform and dispatch. `templates/starter` is the canonical customer app. OpenTofu owns long-lived Neon, Hyperdrive, and dispatch namespace infrastructure; runtime APIs manage app-specific resources.

## Implementation rules

- Use pnpm 10.17.1 via Corepack. Do not use npm for workspace installs, scripts, or lockfiles.
- Keep business rules in application services, not Hono or MCP handlers. Both surfaces must call the same service.
- Use explicit dependencies and narrow provider boundaries. Do not add packages or services for single-use code without a concrete reason.
- Keep provider credentials out of Sandbox containers, logs, responses, and source repositories.
- Mutations require idempotency keys and durable semantics. Do not expose a mutation as an MCP tool until its retry behavior is implemented.
- Preserve request IDs, structured safe errors, prefixed UUIDv7 public IDs, and workspace membership checks. Never accept a resource ID with the wrong prefix.
- Keep GitHub App tokens scoped to one repository for Sandbox Git operations. Never forward GitHub redirects with an authorization header.
- Keep CIMD metadata retrieval fail-closed until a Workers transport resolves and pins public IPs while verifying TLS for the original hostname.
- Do not claim cloud parity from local tests or Wrangler dry-runs. The real development loop and production dispatch fixture must pass in a configured cloud environment.
- Never run OpenTofu apply or deploy production resources as a side effect of ordinary tests.

## Repository workflow

- Read `docs/architecture.md` and `docs/rebuild-progress.md` before changing architecture or resuming incomplete work.
- Update `docs/rebuild-progress.md` after substantial work, failed checks, or new blockers. Record exact tests run and their limits.
- Run `corepack pnpm check` with `VIBEEASY_TEST_DATABASE_URL` pointing to an isolated PostgreSQL database for integration tests. Run `corepack pnpm --filter vibeeasy-starter build` when changing the starter.
- Keep the active docs aligned with code. Remove dead routes, scripts, dependencies, and docs when retiring an architecture path.
- Preserve unrelated user changes. Ask before changing `dicussions/`.
