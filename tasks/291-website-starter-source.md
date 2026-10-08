# Task 291 — Website Starter Source

**Status:** Queued — execute after Tasks 289–290.
**Priority:** P0
**Parent:** [286 — Basic, Website, and Game Starter Expansion Plan](286-starter-family-expansion-plan.md)
**Depends on:** optional DB foundation, App authentication Tasks 303–310, [311 — Database Capability Recipe Standard](311-database-capability-recipe-standard.md), Astro build profile, and canonical public site-origin build coordinate.
**Successor:** [292 — Website Template Catalog and SEO/Working/Live Acceptance](292-website-template-catalog-acceptance.md)

## Task-size gate
```text
[x] one dominant outcome: create templates/website as a static-first SEO-ready Astro starter
[x] Astro source/tooling only
[x] no catalog activation
[x] no DB/form persistence implementation
[x] <=3 milestones
```

## Goal
Create a fast, content/SEO-first Website starter for public websites that should ship mostly prerendered HTML and minimal client JavaScript, while retaining a small Cloudflare server seam for health and future on-demand features.

## Framework — locked
Use Astro 6 generation current at implementation, with exact compatible first-party Cloudflare integration after official research.

Planning facts from current official docs:
- Astro output defaults to static;
- pages/routes/endpoints are prerendered by default;
- individual routes can opt into on-demand rendering when an adapter is present;
- Cloudflare is an official adapter;
- sitemap is an official integration.

Re-check:
- https://v6.docs.astro.build/en/reference/configuration-reference/
- https://v6.docs.astro.build/en/guides/on-demand-rendering/
- https://v6.docs.astro.build/en/guides/integrations-guide/cloudflare/
- https://v6.docs.astro.build/en/guides/integrations-guide/sitemap/

Do not migrate to Astro 7 simply because latest docs mention it; choose a compatible pinned generation intentionally and record versions.

## Locked baseline stack
```text
Astro
TypeScript
@astrojs/cloudflare
@astrojs/sitemap
Tailwind CSS v4
Astro built-in image tooling
Vitest or smallest appropriate test tooling
```

Do NOT include by default:
```text
React
React DOM
shadcn/Base UI
TanStack Router/Query/Form
Hono
D1
Drizzle
migrations/
auth
CMS SDK
analytics
```

Astro components own the base website. React islands remain available later if a real feature needs them.

## Static-first rendering
Ordinary content pages must be prerendered.

Include a minimal on-demand Cloudflare endpoint for the platform health contract:
```text
GET /health
→ JSON { status: "ok" }
→ HTTP 200
→ prerender = false
```

This establishes the supported server seam without making the whole site SSR.

Do not create an empty generic API layer.

## Canonical site origin
Astro config consumes only the trusted production build coordinate from Task 290:
```text
VIBEEASY_PUBLIC_URL
```

Production build:
```text
site = canonical Live Project URL
```

Local/Working where coordinate is absent:
```text
safe local development fallback or omitted public canonical behavior
private/development pages must not pretend their Working URL is public canonical
```

Choose the exact implementation based on current Astro site/sitemap requirements and prove it.

Do not hard-code Project IDs/domains in template source.

## SEO component/layout
Create one clear owner, e.g. SiteLayout.astro / Seo.astro, for:
```text
html lang
title
meta description
canonical link when public site origin exists
robots/index behavior
Open Graph title/description/url/image
Twitter/social card metadata
theme-color if used
```

Page-specific metadata is passed explicitly.

Do not add fake Organization/Product/Article JSON-LD containing invented business facts. Provide a documented extension point for structured data when real content exists.

## Sitemap / robots
Configure official sitemap integration using canonical production site origin.

Include a clear robots.txt baseline suitable for the public Live site. Working/private preview remains protected by VibeEasy; do not create a second public preview sitemap/canonical family.

Generated sitemap URLs on production must use canonical Live origin, not localhost/Working.

## Images
Use Astro's current image component/pipeline for local source images where the starter demonstrates imagery.

Goals:
```text
explicit dimensions / layout stability
responsive output where supported
lazy loading where appropriate
alt text required by composition
no remote stock image dependency
```

Starter identity/OG image must be neutral and replaceable, not VibeEasy branding.

## Content structure
Suggested small structure:
```text
src/
  pages/
    index.astro
    about.astro
    contact.astro   # informational/contact methods only; no fake persisted form
    health.ts
  layouts/
    SiteLayout.astro
  components/
    Seo.astro
    Header.astro
    Footer.astro
  styles/
    global.css
  assets/
public/
  favicon.svg
  robots.txt
  og-default.<appropriate format>
```

Use Astro content collections only if actual starter content needs them. Otherwise document how to add them; do not create empty abstraction directories solely to say the starter supports content collections.

## Visual design
Use semantic tokens / Tailwind v4 for a polished neutral website foundation.

Do not copy dashboard/App UI composition.

Website starter should look like a modern public site, with strong typography, semantic HTML, reasonable content width, responsive navigation/footer, and accessible focus/contrast, but remain easy to rebrand radically.

No giant SaaS hero/metric cards by default.

## Forms / database-later guidance
Website v1 has database_enabled=false and no DB source.

README must explain:
```text
simple non-persistent contact method can remain static
server-side form validation can use an Astro endpoint
persistent form submissions/shared records require enabling Project database capability first
then follow `docs/database.md` and add the canonical DB binding/schema/migrations through normal source edits
```

Do not ship a form that pretends success without storing/sending anything.

Do not enable DB merely because many websites eventually have forms.

During implementation, follow Task 311's locked Astro recipe: `docs/database.md` must use server-only Astro code with `import { env } from "cloudflare:workers"` and `drizzle(env.DB)`, and must explicitly reject the obsolete `Astro.locals.runtime.env` pattern. Do not add dormant DB code.

## Dev/runtime contract
Generated Website must support VibeEasy development expectations:
```text
pnpm dev accepts --host 0.0.0.0 --port 5173
strict/canonical port behavior where Astro supports it
/health available
HMR works
no DB requirement
```

Production script:
```text
build = astro build
```
matching Task 289 trusted profile.

## Quality loop
Declare one clear:
```text
pnpm check
```
Expected to include:
```text
Astro/type validation
focused tests
production astro build
```

Tests/proof should inspect generated static HTML/build output for:
```text
title/description
canonical production URL under supplied test coordinate
OG/social metadata
semantic lang
sitemap canonical entries
robots asset
health endpoint server output
no unexpected client hydration for static baseline
```

Do not install Playwright inside every generated Website solely for this task.

## README / AGENTS / database recipe

Task 311 is authoritative.
Follow the durable [database recipe standard](../docs/generated-app-database-recipe.md)
for all twelve sections, exact pins, runtime access, AGENTS guidance and README link.

This starter MUST ship:
```text
docs/database.md
```

The guide must contain all Task-311 mandatory sections, including Astro-specific Cloudflare binding access, exact Drizzle package pins, canonical DB binding/config, migration workflow, Working/Live ownership, and verification checklist.

AGENTS.md MUST contain the concise Task-311 `## Database capability` section and point to `docs/database.md`. README links to the guide but does not duplicate it.

README covers:
```text
static-first mental model
pages/layout/components
SEO metadata owner
images
content collections when needed
on-demand endpoint pattern
adding persistent forms later with DB enablement
public Live URL build coordinate is platform-owned
testing/check
```

AGENTS stays short and tells agents to preserve static-first behavior unless a feature actually needs on-demand/client JS.

## Acceptance criteria
- [ ] templates/website is a complete standalone Astro package;
- [ ] ordinary pages are prerendered/static-first;
- [ ] Cloudflare on-demand /health seam works;
- [ ] no React/shadcn/Hono/D1/Drizzle baseline dependencies;
- [ ] canonical/OG/social metadata has one owner;
- [ ] production canonical/sitemap consume trusted VIBEEASY_PUBLIC_URL;
- [ ] robots/favicon/replaceable OG asset exist;
- [ ] local image pipeline follows current Astro guidance;
- [ ] no fake form/persistence exists;
- [ ] `docs/database.md` conforms to Task 311 exactly for Astro/Cloudflare;
- [ ] AGENTS.md contains the short Task-311 Database capability section;
- [ ] README links to `docs/database.md` for future persisted forms;
- [ ] pnpm check passes standalone;
- [ ] root deterministic gate passes.

## Stop condition
Stop when Website source is independently production-buildable through the supported Astro profile. Do not add public template catalog entry yet.

## Non-goals
```text
No catalog activation
No CMS
No database
No auth
No React islands by default
No persisted contact form
No custom domains
No analytics platform
```

## Completion report
```text
Astro/Cloudflare versions:
Static/on-demand behavior:
SEO ownership:
Canonical URL behavior:
Sitemap/robots:
Image pipeline:
Client JS baseline:
Future DB/form guidance:
README/AGENTS:
Standalone check:
Root gate:
Deviations:
```

## Conditional optional authentication documentation (Task 321)

If and only if Task 320 was explicitly approved and implemented **before authoring this starter**, require the auth-less starter's `docs/auth.md` to conform to [Task 321](321-authentication-capability-recipe-standard.md), add its short `AGENTS.md` Authentication capability pointer and a single README link. The recipe is documentation for *opt-in integration by agents*, not Better Auth libraries/UI/DB/schema in default source. Source and Project accounts_enabled remain off. Existing `docs/database.md` remains mandatory. If Task 320 remains blocked or unsupported, do not claim Accounts can be enabled, and do not ship a misleading actionable auth guide. No extra starter implementation or standalone auth acceptance is added to this task; Task 322 owns integration proof.
