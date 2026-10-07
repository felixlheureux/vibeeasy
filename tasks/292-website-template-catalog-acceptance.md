# Task 292 — Website Template Catalog and SEO/Working/Live Acceptance

**Status:** Queued — execute after Task 291.
**Priority:** P0
**Parent:** [286 — Basic, Website, and Game Starter Expansion Plan](286-starter-family-expansion-plan.md)
**Depends on:** Tasks 289–291 and optional database foundation.
**Successor:** [293 — Game Starter Source](293-game-starter-source.md)

## Task-size gate — coordinated immutable-template promotion
```text
[x] one dominant outcome: publish Website v1 and prove real static/SEO/Cloudflare lifecycle
[x] immutable catalog + real Project acceptance are coupled for this version
[x] no Website source redesign
[x] <=3 milestones
```

## Goal
Add public template key `website`, freeze exact Website v1, and prove a fresh Website Project through Working, source-only checkpoint/recovery, Astro production build, SEO output, and Live with no database.

## Catalog
Create immutable Website v1:
```text
template key = website
database_enabled = false
active version = Website v1
source_ref = website/1/sha256:<exact digest>
initial Git SHA = exact retained Website source
```

App remains default. Do not alter Basic/App/starter retained artifacts.

## Public creation
Prove:
```text
projects.create({ name, template: "website" })
→ exact Website v1
→ database_enabled=false
```

Unknown/inactive keys retain existing validation behavior.

## Working acceptance
Fresh Website Project:
```text
hydrate exact immutable source
frozen install
pnpm check
Astro dev on canonical port 5173
home/about/contact pages render
navigation works
health endpoint works
HMR after focused content/style edit
no DB config/migration
```

Working/private preview must not become a public canonical origin. Prove the starter's chosen development SEO behavior matches Task 291 (e.g. canonical omitted or development-safe/noindex behavior) and does not expose signed preview URL as canonical metadata.

## Source-only checkpoint/recovery
Through public workspace path:
```text
manual checkpoint
snapshot_id=null
no DB snapshot
physical Sandbox destroy
restore source
Website works again
```

## Production build / Live acceptance
Release exact checkpoint using Astro production profile.

Build evidence:
```text
trusted astro build profile selected
VIBEEASY_PUBLIC_URL = exact canonical Live Project URL
normalized artifact accepted
```

Release steps:
```text
build succeeded
database skipped
migrate skipped
publish succeeded
health succeeded
activate succeeded
```

Live proof over canonical URL:
```text
HTML page served
assets served
/health served
navigation/pages served
```

## SEO acceptance — Live
Inspect actual built/served Live HTML and generated static files.

Prove at minimum:
```text
html lang present
unique page title
meta description
canonical points to exact Live URL/path
Open Graph URL/title/description/image are canonical/public
Twitter/social card metadata valid for chosen baseline
robots.txt reachable
sitemap reachable and uses Live origin
sitemap contains expected prerendered routes
favicon reachable
image dimensions/alt/layout behavior correct for starter sample
```

Do not use SEO scores as the only proof. Assert concrete metadata/output.

If a social image URL is absolute, it must use canonical public Live origin.

## Static-first proof
Prove ordinary content pages are prerendered and do not introduce unnecessary client hydration/runtime JS.

Do not require zero JavaScript as an absolute future product invariant; prove the v1 baseline is static-first.

## No-DB proof
Control-plane/provider evidence:
```text
no development DB snapshot
no production database row/provider D1
candidate has no DB binding
database/migrate skipped
```

## Astro build-profile regression
The acceptance should use the same exact profile Task 289 introduced, not a task-local special command.

Also rerun representative App/Basic Vite build regression so the additional framework support did not weaken those profiles.

## Accessibility/responsive
Use existing browser tooling to verify representative desktop/mobile:
```text
semantic landmarks/headings
keyboard navigation/focus
mobile nav/reflow
contrast in starter baseline
no page errors
```

## Cleanup
Follow exact Project/provider ownership cleanup conventions. Capture diagnostics before destructive cleanup.

## Acceptance criteria
- [ ] Website v1 immutable identity/source retained;
- [ ] public template selector works, App remains default;
- [ ] Project starts DB disabled;
- [ ] Working Astro pages/health/HMR pass;
- [ ] source-only checkpoint/recovery passes;
- [ ] Astro profile builds exact checkpoint using canonical public URL coordinate;
- [ ] database/migrate skipped and no D1 exists;
- [ ] Live HTML/assets/health pass;
- [ ] concrete canonical/meta/OG/social/sitemap/robots/favicon assertions pass;
- [ ] v1 baseline is static-first with no unnecessary hydration;
- [ ] responsive/accessibility checks pass;
- [ ] Vite App/Basic build regressions pass;
- [ ] owned cleanup verified.

## Stop condition
Stop when Website is a real public immutable SEO-ready starter with proven DB-less Working/Live lifecycle.

## Non-goals
```text
No DB enable in fixture
No persisted form
No CMS/auth
No custom domain
No SEO ranking claim
No Game work
```

## Completion report
```text
Website version ID:
Source_ref:
Initial SHA:
Fresh Project:
Working/HMR:
Source-only checkpoint/recovery:
Astro build profile:
Public URL coordinate:
Release steps:
No-D1 proof:
Live pages/health:
SEO assertions:
Static-first evidence:
Accessibility/mobile:
Vite regressions:
Cleanup:
```
