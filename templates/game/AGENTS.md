# Game application engineering

- Read README.md and current source before editing. Use Node 24/Corepack pnpm
  12.5.1; keep exact pins and lockfile in sync. Run `corepack pnpm check`.
- Keep `pnpm dev --host 0.0.0.0 --port 5173` and strict port 5173.
- Keep gameplay rules testable outside Phaser scene glue; avoid giant scenes or
  one scene per object. Add entities/systems only when real reusable code exists.
- Keep one bootstrap/destroy seam; Phaser destruction is asynchronous. Preserve
  HMR teardown, outside-listener cleanup and `destroy(true, false)`.
- Verify keyboard and simultaneous touch on desktop/mobile, resize/orientation,
  deliberate pause/resume and fresh restart without held controls.
- Use ScaleManager for canvas fit; style the surrounding page with plain CSS.
- Assets stay local. Sound starts after a user gesture; no fake mute controls.
- localStorage is optional browser-local convenience only; never shared progress
  or secrets. Shared persistence goes through validated Worker endpoints.
- `src/server/index.ts` owns Hono `/health`; `src/server/env.ts` owns bindings.
  Keep exact read-only health, Worker-first APIs and SPA asset fallback.
- No baseline React, auth, DB, multiplayer, WebRTC, Durable Objects or editor.
- Vite owns HMR. Keep the Working bridge out of production. VibeEasy owns
  workspace recovery/checkpointing and Live publication.

## Database capability

- This starter begins without database source. For shared server-side persistence,
  inspect Project `database_enabled`; call `projects.database.enable` first if disabled.
- Enablement changes permission only; it does not edit source or create a Live database.
- Read [docs/database.md](docs/database.md) before integrating persistence into current source.
  Reuse existing DB setup; never add a second binding, ORM or migration system.
- Never create remote D1 or deploy with Wrangler from the workspace. VibeEasy owns
  Working persistence/checkpoints and Live D1/migrations/publication.
