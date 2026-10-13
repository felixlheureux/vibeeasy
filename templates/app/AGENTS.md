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
- Signup is enabled for ordinary users; no first-user privilege or Project ownership.
  Set the source policy to false to close signup, retaining existing sign-in.
- This fresh schema is not a migration for existing Projects. Preserve their source,
  applied migrations, data and secrets; upgrades require a separate reviewed path.
- Emails are unverified. Verification/recovery need a configured Better Auth delivery
  integration; do not advertise an unavailable reset flow or elevate by email alone.

See the [application authentication responsibilities](https://github.com/vibeeasy/platform/blob/main/docs/app-standard.md#authentication-responsibilities) for platform versus application ownership.

- Native browser verification uses exactly `http://127.0.0.1:5173` during Vite serve.
  The fixed local capability and request-aware auth factory preserve the separate
  HTTPS human preview origin, cookie scopes and shared Working D1. Sign in separately;
  never copy platform cookies, replace the global origin or disable CSRF/proxy checks.
  See README's local verification and existing-Project compatibility limits.
