# Basic

A small React application for interactive tools, calculators, demos and stateless
products. The removable Temperature studio example runs entirely in the browser.
Choose App instead when you need its built-in database, authentication and larger
routing/data/form foundation. Basic starts without database or authentication source.

## Develop and verify

Use Node.js 24 and Corepack's pinned pnpm 12.5.1:

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm dev --host 0.0.0.0 --port 5173
corepack pnpm check
```

`typecheck`, `test` and `build` are independently available. `check` runs all three.
Vite owns HMR and requires port 5173. Cloudflare's Vite plugin runs the Hono Worker
locally. No Cloudflare credentials or auth secret are needed. VibeEasy owns
Working startup, checkpoint/recovery and Live deployment; do not deploy from the
workspace with Wrangler. The standalone package has no private monorepo imports.

## Source map

- `src/client/App.tsx`: the one-screen converter; replace it with your product.
- `src/client/components/ui/button.tsx`: the only Base UI primitive.
- `src/client/styles/theme.css`: semantic colors, radius and system fonts.
- `src/client/styles/globals.css`: Tailwind v4 mapping and accessibility defaults.
- `src/shared/contracts.ts`: Zod conversion inputs and a pure calculation.
- `src/server/index.ts`: Hono health and the optional stateless server seam.
- `src/server/env.ts`: server binding types; assets only at baseline.
- `public/favicon.svg` / `index.html`: replaceable mark and page metadata.
- `tests/`: Testing Library interaction, real local Worker and configuration checks.

Add focused components directly rather than installing a routing/state/form stack
for a one-screen feature. `components.json` configures source-owned shadcn/Base UI
components if more primitives are needed. Only used components and dependencies
belong in source. Colors, composition and identity are editable; no dashboard
visual style is required. The layout stacks at small widths, uses labeled native
inputs, keyboard controls, visible focus and polite result announcements.

## Server seam

`GET /health` returns exactly `{ "status": "ok" }`. The optional read-only example
`GET /api/convert?value=20&from=celsius` returns
`{ "value": 68, "unit": "fahrenheit" }`; invalid inputs return a fixed 400 error.
The UI uses the shared pure calculation without a network dependency. Keep future
server operations specific and independently validated. Do not add arbitrary URL
fetchers or generic proxies. `/api/*` and `/health` are Worker-first; other paths
use Cloudflare Workers Assets with SPA fallback. Production output comes from
`vite build`. The development-only Working bridge reports content-free HMR state
when VibeEasy supplies its dashboard origin; it is absent from Live builds.

## State and persistence

The example uses ephemeral React state and saves no history. If a product uses
`localStorage`, describe it as one-browser convenience state: it is not shared,
authoritative, account persistence or a VibeEasy database. Handle unavailable or
malformed storage, and never save credentials. Reloading this example resets it.

For shared server-side persistence, enable the Project database capability and
follow [docs/database.md](docs/database.md).
