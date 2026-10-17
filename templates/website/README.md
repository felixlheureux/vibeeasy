# Website

A static-first Astro website with a small Cloudflare server seam. Home, About and
Contact ship as prerendered HTML, with no client JavaScript or database requirement.
Fieldwork, the illustration, favicon, words and colors are replaceable examples.
The contact page deliberately has no form or invented working contact address.

## Develop and check

Use Node 24 and Corepack pnpm 12.5.1:

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm dev --host 0.0.0.0 --port 5173
corepack pnpm check
corepack pnpm build
```

Port 5173 is strict: if occupied, development fails rather than switching ports.
Astro owns HMR. `check` runs Astro/type validation and the Project's Node tests.
Run `build` explicitly to inspect production output before publication. VibeEasy's
platform acceptance separately certifies the unchanged starter with synthetic
public and local origins, built assets and a local Worker; Project tests may be
changed to match the application. A browser interaction check is useful after
adding client behavior, but is not required by `check`.

## Source map

- `src/pages/` owns routes: index, about and contact are ordinary static pages.
- `src/layouts/SiteLayout.astro` owns the document language and shared page shell.
- `src/components/Seo.astro` owns titles, descriptions, robots and social metadata.
  Pass each page's real title and description explicitly. Add structured data here
  only when real facts justify it; there is no invented Organization/Product schema.
- `src/components/Header.astro` and `Footer.astro` own responsive, script-free navigation.
- `src/styles/global.css` owns semantic Tailwind v4 tokens and the neutral composition.
- `src/assets/landscape.png` goes through Astro's `Image` component with alt text,
  intrinsic dimensions, responsive widths and lazy loading. Cloudflare `compile`
  image mode transforms static images during build; runtime images pass through.
  No production Images binding or remote stock image service is required.
- `public/favicon.svg` and `public/og-default.png` are replaceable identity assets.
- `src/pages/health.ts` opts out of prerendering for read-only JSON `/health`.
  Add a specific server endpoint only when a feature needs one; validate input at
  that boundary. Do not import Worker bindings into static pages or browser code.
- `src/env.d.ts` owns feature-specific Cloudflare Worker binding types.

Use Astro content collections when actual repeating structured content needs
schemas and queries. Small pages do not need an empty content abstraction. Add
client islands only for a real interaction; do not turn the entire site into an SPA.

## Public site identity

VibeEasy supplies `VIBEEASY_PUBLIC_URL` at production build time from the Project's
canonical Live URL. It is a platform-owned build coordinate, not a customer secret,
request origin, or Working URL. `astro.config.mjs` reads only that process variable.
With it, `Astro.site` owns canonical links, absolute social URLs, the official sitemap
and prerendered `robots.txt` with canonical sitemap discovery. Keep that one owner.

Without it, local/Working builds have no canonical link, absolute social URL or
sitemap and use noindex/nofollow plus Disallow in robots. These are crawler hints;
VibeEasy owns private Working access. A local build is not proof of hosted security.
For standalone SEO inspection, supply a synthetic HTTPS site origin only for that build.

Sessions are unused. The explicit memory driver avoids automatic session KV
provisioning; it is not a durable session feature. Authentication is absent.
Do not deploy with Wrangler inside the VibeEasy workspace: the platform owns exact
checkpoint builds, runtime bindings and Live publication.

## Contact and future persistence

A real email/phone/meeting link can remain static. An Astro endpoint can validate
server-side form input when a real sending or persistence feature exists. Never
return pretend success. For persisted submissions or shared records, enable the
Project database capability and follow [docs/database.md](docs/database.md).
