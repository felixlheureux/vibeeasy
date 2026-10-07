# App agent guide

Read [README.md](README.md) first for commands, the source map and runtime assumptions.
Use the existing stack instead of adding competing frameworks without a concrete need.

## Code owners

- Routing: TanStack Router in `src/client/routes/`; Vite generates
  `src/client/routeTree.gen.ts`. Do not hand-edit the route tree.
- Server state: TanStack Query; feature API calls and query options live together
  under `src/client/features/`. Refresh authoritative reads after writes.
- Forms: TanStack Form + app-owned Zod schemas.
- API: the same-origin client in `src/client/lib/api/client.ts`, shared contracts
  in `src/shared/contracts/`, and Hono handlers in `src/server/routes/`.
- Database: Drizzle/D1 in `src/server/db/schema.ts`; generate migrations with
  `pnpm db:generate`, review and commit SQL plus metadata. Preserve applied files.

## Design

- shadcn source in `src/client/components/ui/` is owned and editable.
- Design freely for the user's requested product, including layout and variants.
  Do not default to dashboard/card/sidebar aesthetics merely because primitives exist.
- Prefer semantic tokens in `src/client/styles/theme.css` for app-wide changes.
  Preserve accessible interaction, keyboard focus and contrast.

## Boundaries and runtime

- Keep client/server/shared ownership clear. Shared code must be browser-safe;
  never expose Worker secrets or import server database code into the browser.
- Preserve `/health`, the `DB` binding, port 5173, Cloudflare/Vite configuration
  and Worker-first `/api/*` routing.
- Use the existing validated API transport and safe errors. An uncertain write
  acknowledgement needs inspection before another submission, not automatic replay.
- Use VibeEasy's checkpoint/release workflow; do not manually publish the workspace.

## Verification and authentication

- Run `pnpm check` (through Corepack) before considering work complete.
  Add focused behavior tests and inspect changed UI in the running application.
- Better Auth owns application-user authentication in `src/server/auth.ts`;
  VibeEasy login is separate. Never invent password/session cryptography.
- Keep `src/shared/auth-policy.ts` as the sole public-signup policy. Server sessions
  assign Notes ownership. Never accept user IDs from browser writes.
- Required secret and exact runtime origin use the narrow Wrangler/Vite contract;
  builds receive neither. Never log credentials or raw provider errors.
- Internal first-user trust/fencing belongs to `src/server/accounts/`; see
  [docs/internal-accounts.md](docs/internal-accounts.md). Preserve verifier-only
  keys, D1 fences and unknown outcomes; never expose a public setup/admin flow.
