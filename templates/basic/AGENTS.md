# Basic application engineering

## Start here

- Read README.md and inspect current source before editing.
- Use Node 24 and Corepack pnpm 12.5.1; keep the lockfile in sync.
- Run `corepack pnpm check` after changes (typecheck, tests, production build).
- The dev command is `pnpm dev --host 0.0.0.0 --port 5173`; retain strict port 5173.

## Source owners

- `src/client/App.tsx` owns the removable one-screen example and React state.
- `src/client/components/ui/button.tsx` is the source-owned Base UI button.
- `src/client/styles/theme.css` owns semantic tokens; `globals.css` maps Tailwind.
- `src/server/index.ts` owns Hono composition, `/health` and stateless APIs.
- `src/server/env.ts` declares server bindings; never expose them to client code.
- `src/shared/contracts.ts` owns real shared inputs/calculation.
- Replace favicon, title, tokens and layout freely to fit the requested product.

## Keep it small

- Add only dependencies and components used by a real feature.
- Do not add App-scale routing/query/form/state frameworks without a user need.
- Validate untrusted input at the server; keep APIs specific and errors fixed.
- Never add generic proxy endpoints or arbitrary URL fetchers.
- Preserve exact read-only `/health`, Worker-first API routing and SPA fallback.
- Vite owns HMR. Keep the development-only Working bridge out of production.
- Use focused Testing Library tests and actual local Worker tests.
- React state is transient. localStorage is one-browser convenience, not shared,
  authoritative, account persistence or a VibeEasy database. Never store secrets.
- VibeEasy owns workspace recovery/checkpointing and Live publication.

## Database capability

- This starter begins without database source. For shared server-side persistence,
  inspect Project `database_enabled`; call `projects.database.enable` first if disabled.
- Enablement changes permission only; it does not edit source or create a Live database.
- Read [docs/database.md](docs/database.md) before integrating persistence into current source.
  Reuse existing DB setup; never add a second binding, ORM or migration system.
- Never create remote D1 or deploy with Wrangler from the workspace. VibeEasy owns
  Working persistence/checkpoints and Live D1/migrations/publication.
