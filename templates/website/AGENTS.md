# Website engineering

- Read README.md and current source before editing. Use Node 24 and Corepack pnpm
  12.5.1; keep the standalone lockfile synchronized. Run `corepack pnpm check`
  for type and Project tests, and `corepack pnpm build` when validating production
  output. Update tests for the application's current behavior.
- Preserve static-first Astro pages. Add on-demand routes or client JavaScript only
  when the requested feature needs them; no default React, auth or database.
- SiteLayout owns the document, Seo owns metadata, and global.css owns semantic
  Tailwind tokens. Replace the example identity and composition freely.
- VIBEEASY_PUBLIC_URL is a platform-owned production build coordinate. Never infer
  public canonical identity from Working hosts or request headers.
- Keep read-only `/health`, strict port 5173 and Astro HMR. Use Astro Image for
  local source imagery with dimensions, responsive widths and meaningful alt text.
- Validate untrusted input at specific server endpoints; keep errors fixed and
  provider details private. Never add fake forms, generic proxies or empty APIs.
- VibeEasy owns checkpoint/recovery and exact Live publication. Do not deploy or
  add remote provider credentials from the workspace.

## Database capability

- This starter begins without database source. For shared server-side persistence,
  inspect Project `database_enabled`; call `projects.database.enable` first if disabled.
- Enablement changes permission only; it does not edit source or create a Live database.
- Read [docs/database.md](docs/database.md) before integrating persistence into current source.
  Reuse existing DB setup; never add a second binding, ORM or migration system.
- Never create remote D1 or deploy with Wrangler from the workspace. VibeEasy owns
  Working persistence/checkpoints and Live D1/migrations/publication.
