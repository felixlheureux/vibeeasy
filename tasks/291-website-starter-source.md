# Task 291 — Website Starter Source

**Status:** Complete — 2026-10-08. Standalone source and fresh deterministic gate passed; catalog/hosted acceptance remains Task 292.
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
- [x] templates/website is a complete standalone Astro package;
- [x] ordinary pages are prerendered/static-first;
- [x] Cloudflare on-demand /health seam works;
- [x] no React/shadcn/Hono/D1/Drizzle baseline dependencies;
- [x] canonical/OG/social metadata has one owner;
- [x] production canonical/sitemap consume trusted VIBEEASY_PUBLIC_URL;
- [x] robots/favicon/replaceable OG asset exist;
- [x] local image pipeline follows current Astro guidance;
- [x] no fake form/persistence exists;
- [x] `docs/database.md` conforms to Task 311 exactly for Astro/Cloudflare;
- [x] AGENTS.md contains the short Task-311 Database capability section;
- [x] README links to `docs/database.md` for future persisted forms;
- [x] pnpm check passes standalone;
- [x] root deterministic gate passes.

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

## Execution record — 2026-10-08

Docs impact: app-standard.md, README.md, testing.md, local-development.md and
standalone Website README/AGENTS/database recipe; source authoring only, no catalog
or public API change. PostgreSQL capability state and platform checkpoint/deployment
remain authoritative. This source adds no stateful mutation, retry or provider
resource. Source and endpoint inputs remain untrusted; tests own bounded build
output, temporary directories and disposable local runtimes.

Research: checked official Astro 6 configuration, on-demand, Cloudflare, sitemap,
images and Tailwind docs, pinned Astro 6.4.8 release, adapter changelog and installed
13.7.0 source. Retain the supported build profile's 6.4.8/13.7.0 rather than newer
adapter generations. Registry confirmed sitemap 3.7.4/check 0.9.10. Compile images
use build-time transforms and runtime passthrough; explicit memory session driver
avoids unused KV. Sitemap needs a public site coordinate; omit it entirely when
absent. Port behavior uses Vite strictPort through Astro's Vite config.

Focused first failure: Astro check passed (13 files, zero diagnostics); Node test
could not load Miniflare from the lexical Wrangler symlink path. Corrected to the
real package path. Actual isolated builds then proved HTML/SEO/images, but the
binding assertion rejected Wrangler's empty arrays/objects. Inspected the exact
build: d1_databases=[], kv_namespaces=[], vars={}, images absent. Assert zero entries,
not field absence; no product binding or production behavior change. All temporary
builds were removed in finally. Sandbox npm DNS/install attempts were stopped;
network-enabled installs completed. No timeout was changed.

Standalone validation checkpoint: question is whether frozen installation and
check work outside the monorepo, including its pinned Vite override/build approvals.
Focused repository tests cannot prove that dependency/config isolation. Target is
/tmp/vibeeasy-website-standalone.Q5tLMH; no credentials/provider resource; expected
cost is one package install and two isolated builds/local workerd checks. Resolve
the independent lockfile with its workspace settings, then frozen install/check.
Copy back only the independently validated lockfile; remove exact owned directory.

Final gate checkpoint (after focused/standalone proof): question is whether the
new package, scripts and lockfile preserve all deterministic repository contracts.
Prior full gates cannot cover this new source/package graph. Run fresh corepack
pnpm check with default zero-cache policy on the final candidate; local test DBs
and runtimes remain owned by existing teardown, no hosted provider mutation.

Health boundary diagnosis: built Worker /health returned 500 without ASSETS while
/health/ returned exact 200 JSON. The synthetic response identified asset fetch,
not a failed health handler. The global trailingSlash=always diverted the exact
platform health path. Use trailingSlash=ignore and normalize content canonical
paths only in Seo. Keep tests for both /health and /health/; no weaker health
contract, mock, timeout change or production routing patch.

Focused corrected build proof passed 2/2 (Live coordinate and absent coordinate),
with real built local workerd health and zero entries in DB/KV/Images/vars.
Standalone frozen install/check passed. Actual local Chromium proved development
/health JSON, source HMR and restored HMR, 320px reflow without horizontal overflow,
and About navigation. Reviewed desktop/mobile renders of neutral source-owned
illustration and responsive navigation. No browser/server or screenshot is retained
as product source. Strengthened social metadata assertions to match each exact
attribute/value and explicitly set CI in build-test children.

Local image readiness additionally passed after scrolling its lazy-loaded element:
actual Astro /_image response decoded at 1120x588. Final authoring build was admitted
and collected by the unchanged astro-cloudflare-v1 deployment profile. Desktop/mobile
screenshots, owned Chromium/server, scratch reference/lock copies and exact standalone
fixture were removed. Clean source check passed with strengthened assertions. No
catalog entry, hosted rollout, provider resource or optional Accounts recipe was added.

## Completion report — 2026-10-08

- Astro/Cloudflare: exact 6.4.8 / 13.7.0, sitemap 3.7.4, check 0.9.10,
  Tailwind 4.3.3; standalone override retains Cloudflare Vite plugin 1.57.0.
- Static/on-demand: Home/About/Contact and robots prerender. Exact `/health`
  and `/health/` return 200 JSON in actual local workerd; no database requirement.
- SEO: SiteLayout owns language/document, Seo owns explicit page metadata,
  canonical/OG/social tags. Public identity uses only VIBEEASY_PUBLIC_URL.
  Without it, omit canonical/absolute social URLs/sitemap and discourage indexing.
- Sitemap/robots: official integration uses canonical Live origin; robots is a
  prerendered endpoint so its discovery URL shares Astro.site. Neutral favicon/OG
  assets exist. No invented JSON-LD or false contact success.
- Images: local source-owned 1200x630 illustration, intrinsic dimensions, alt,
  lazy loading and compiled WebP widths 480/800/1200. No runtime Images/KV binding.
  Production content baseline has zero client scripts/hydration.
- Future persistence: all twelve Task-311 guide sections with exact Drizzle pins,
  local DB config/migration policy, server-only on-demand Astro env.DB access and
  explicit rejection of obsolete Astro.locals.runtime.env. Short AGENTS section
  and one README persistence link. Optional Accounts remains unsupported/absent.
- Standalone: isolated dependency resolution and frozen install/check passed;
  final source check passed with exact metadata assertions. All previous root
  lockfile importers/packages/snapshots/settings were compared and preserved.
- Local Chromium: actual strict-port dev startup, health, edit/restored HMR,
  image decoding, 320px reflow and navigation passed. Unchanged deployment profile
  admitted and collected the final authoring output.
- Root gate: fresh corepack pnpm check passed **31/31 tasks, zero cached** in
  2m59.596s, including the Website's two actual-build/local-workerd cases,
  retained starter/runtime/PostgreSQL proofs and static/docs/config checks.
- Provider tests: not executed; this source-only task authorizes no catalog or
  hosted rollout. Task 292 owns public catalog and hosted SEO/Working/Live proof.
- Deviations: Node's built-in runner is the smallest appropriate test tool;
  robots.txt is generated as a static asset instead of a hard-coded public file.
  These follow the task's supported-tooling/origin requirements.
- Debug residues: removed. Owned standalone directory, Chromium, Astro server,
  screenshots and scratch copies were removed; tests disposed local workerd and
  temporary builds. Redacted failure evidence remains only in this task. Normal
  ignored dependency/build/type outputs are development outputs, not debug probes.

Research references: [Astro 6 configuration](https://v6.docs.astro.build/en/reference/configuration-reference/),
[on-demand routes](https://v6.docs.astro.build/en/guides/on-demand-rendering/),
[Cloudflare adapter/migration](https://v6.docs.astro.build/en/guides/integrations-guide/cloudflare/),
[official sitemap](https://v6.docs.astro.build/en/guides/integrations-guide/sitemap/),
[images](https://v6.docs.astro.build/en/guides/images/),
[Tailwind](https://v6.docs.astro.build/en/guides/styling/#tailwind),
[pinned Astro release](https://github.com/withastro/astro/releases/tag/astro%406.4.8).
Documented upstream mechanisms were checked against installed pinned adapter
source, independently installed standalone output and observed local workerd/browser
behavior. Hosted behavior is not claimed.

Next executable: [Task 292](292-website-template-catalog-acceptance.md).
