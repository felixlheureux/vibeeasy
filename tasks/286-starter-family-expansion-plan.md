# Task 286 — Basic, Website, and Game Starter Expansion Plan

**Type:** Parent Plan / Architecture + Acceptance — assign children, not this file.

**Status:** Complete — 2026-10-09 UTC. Required starter children are complete; optional Accounts and multiplayer remain deferred.

**Priority:** P0 — execute after App authentication Tasks 303–310 and Task 311, before the late Task 37 API audit.

## Outcome

Add three first-class Starter types beside the completed App starter:

~~~text
app      = existing full-stack product app; remains default; DB enabled
basic    = lightweight interactive React SPA; DB disabled
website  = content/SEO-first Astro site; DB disabled
game     = browser-first 2D Phaser game; DB disabled
~~~

Do not design or implement Cron in this parent.

## Children

0. [311 — Database capability recipe standard for DB-less starters](311-database-capability-recipe-standard.md)
0a. [319 — Optional Authentication Recipe Plan](319-optional-authentication-recipe-plan.md) — proposed parent; Tasks 320/321 before starter source only if optional Accounts policy approved, otherwise do not advertise non-App support.
1. [287 — Basic starter source](287-basic-starter-source.md)
2. [288 — Basic template catalog and Working/Live acceptance](288-basic-template-catalog-acceptance.md)
3. [289 — Supported Astro production build profile](289-astro-production-build-profile.md)
4. [290 — Canonical public site-origin build coordinate](290-public-site-origin-build-coordinate.md)
5. [291 — Website starter source](291-website-starter-source.md)
6. [292 — Website template catalog and SEO/Working/Live acceptance](292-website-template-catalog-acceptance.md)
7. [293 — Game starter source](293-game-starter-source.md)
8. [294 — Game template catalog and Working/Live acceptance](294-game-template-catalog-acceptance.md)

Deferred:
- [295 — Game multiplayer rooms capability](295-game-multiplayer-rooms.md) — post-v1 Durable Objects/WebSocket capability, not Game v1.

## Immutable catalog rules

Each new starter receives its own immutable version, source_ref and initial Git SHA.

Initial database capability:
~~~text
app v1      true
basic v1    false
website v1  false
game v1     false
~~~

Do not mutate retained App/starter artifacts. Do not resolve historical versions from mutable templates directories.

App remains the default public template. Basic/Website/Game are explicit template choices.

## No speculative shared base

Do not create templates/base or a generic starter framework. Duplication is acceptable until all families exist and a measured maintenance problem proves what is truly common.

Runtime code must branch on real capability/build contracts, never template names.

## Basic direction

~~~text
React + TypeScript + Vite + Cloudflare Vite plugin
Hono + Zod
Tailwind v4 + source-owned shadcn/Base UI + Lucide where actually used
Vitest + Testing Library
no D1/Drizzle/migrations
no TanStack Router/Query/Form/Zustand by default
~~~

One-screen-first. localStorage is allowed only for browser-local convenience state, never presented as authoritative shared persistence.

## Website direction

Use Astro 6, static-first.

Planning research confirms Astro defaults to static output and allows individual on-demand routes when an adapter is installed. Cloudflare is an official adapter. Re-check current official docs during implementation.

Website v1:
~~~text
Astro + TypeScript + Tailwind v4
static-first pages
Cloudflare adapter only as required for health/on-demand endpoints
SEO/layout primitives
canonical URL + robots + social metadata
sitemap + robots.txt
responsive image pipeline
content-collection-ready structure
no React/shadcn by default
no D1/Drizzle by default
~~~

Persistent forms can be added later after Project database enablement. Do not ship a fake contact backend or empty DB.

Official references:
- https://v6.docs.astro.build/en/guides/on-demand-rendering/
- https://v6.docs.astro.build/en/reference/configuration-reference/
- https://v6.docs.astro.build/en/guides/integrations-guide/sitemap/
- https://v6.docs.astro.build/en/guides/integrations-guide/cloudflare/

## Website platform prerequisites

The production builder now selects strict Vite or Astro/Cloudflare profiles from exact source and normalizes both into the existing BuildArtifact (Task 289 complete). Astro static generation uses the documented Node prerender mode; on-demand output remains a Cloudflare Worker. Arbitrary build commands remain rejected.

Task 290 provides one public-safe production build coordinate:
~~~text
VIBEEASY_PUBLIC_URL = canonical Live URL of the Project being built
~~~

This exists so static Astro output can generate correct canonical/social URLs without hard-coding Project identity into immutable source. It must expose no preview capability, provider ID, database ID or control-plane URL.

## Game direction

Use Phaser 4. Planning research confirms Phaser v4.2.1 was released July 9, 2026. Arcade Physics is intended for lightweight platformer/top-down/puzzle use; Phaser has unified pointer/touch input and a ScaleManager for canvas sizing.

Game v1:
~~~text
Phaser 4 + TypeScript + Vite + Cloudflare Vite plugin
Hono health/stateless API seam
Arcade Physics
responsive canvas
keyboard + pointer/touch
pause/visibility handling
audio/mute baseline
HMR-safe Phaser teardown
primitive/local assets
no React
no DB
no multiplayer
~~~

Official references:
- https://phaser.io/download/phaser4
- https://docs.phaser.io/phaser/concepts/scenes
- https://docs.phaser.io/phaser/concepts/physics/arcade
- https://docs.phaser.io/phaser/concepts/input

## Multiplayer decision

Do not put P2P/WebRTC in Game v1. The first maintained multiplayer capability should use WebSockets coordinated by one Durable Object room, with the Hibernation WebSocket API. Cloudflare explicitly documents multiplayer games as a Durable Objects/WebSocket coordination use case.

Task 295 owns this later capability.

## Every starter must include

~~~text
README.md
lightweight AGENTS.md
docs/database.md for Basic / Website / Game, conforming to Task 311
neutral replaceable identity/favicon where applicable
committed lockfile
one obvious check command
truthful runtime/capability guidance
~~~

No starter inherits VibeEasy dashboard branding as its required visual identity.

## Required sequence

~~~text
285
→ App authentication 303–310
→ 311
→ 287 → 288
→ 289 → 290 → 291 → 292
→ 293 → 294
→ 297–302 dashboard-only Project creation
→ Task 37 late API audit
→ Sentry
~~~

Task 295 is non-blocking unless explicitly promoted.

## Parent acceptance

Fresh explicit template Projects must prove:

Basic:
~~~text
DB disabled
docs/database.md + AGENTS Database capability guidance
Working SPA + stateless Worker
source-only checkpoint/recovery
Live with no D1/binding
~~~

Website:
~~~text
DB disabled
docs/database.md + AGENTS Database capability guidance
static-first Astro pages
SEO/canonical/sitemap/robots/image basics
on-demand health/server seam
Working
Live with canonical public origin
no D1/binding
~~~

Game:
~~~text
DB disabled
docs/database.md + AGENTS Database capability guidance
responsive Phaser game
keyboard + touch
pause/restart
Working HMR
Live
no D1/binding
~~~

## Non-goals

~~~text
No Cron starter
No shared starter framework
No App redesign
No auth baseline
No Website CMS
No persisted form recipe system
No Game multiplayer in v1
No P2P/WebRTC baseline
No 3D engine/editor
~~~

## Completion report

~~~text
Basic immutable version and acceptance:
Astro build profile:
Public site-origin coordinate:
Website immutable version and SEO acceptance:
Game immutable version and acceptance:
No-DB provider evidence:
App regression:
Deferred multiplayer:
Next: Task 297 (parent 296), then late Task 37 after 302
~~~

## Optional authentication recipe addendum — 2026-10-07

Task 311 remains the first prerequisite and Task 321 specifies a matching optional `docs/auth.md` authoring standard. Task 320's proposed `projects.accounts.enable` is a **human-decision-gated expansion** beyond Task 303's original App-only policy. Until approved/implemented, all new Basic/Website/Game starters remain without Accounts and must not advertise usable opt-in auth. If approved, follow 311 → 320 → 321 before source tasks 287/291/293, and run conditional [322](322-optional-starter-authentication-acceptance.md) after catalogs/Working/Live proof. Never turn optional auth into default dependencies or a generic starter framework.

## Completion evidence — 2026-10-09 UTC

Basic v1 Working/Live/no-D1 proof is recorded in [288](288-basic-template-catalog-acceptance.md); canonical Astro build/site-origin and Website v1 SEO/Working/Live/no-D1 proof in [289](289-astro-production-build-profile.md), [290](290-public-site-origin-build-coordinate.md), and [292](292-website-template-catalog-acceptance.md). [294](294-game-template-catalog-acceptance.md) completes immutable Game v1 with real keyboard/touch gameplay, HMR teardown, physical source-only recovery, exact Live release and no D1. App remains default.

Fresh final deterministic gate: 33/33, zero cached. Native exact-backup builds passed Vite DB/no-DB, Astro and actual Game; hosted Game passed with exact cleanup. No App redesign, default auth, shared starter framework or multiplayer added. The current queue proceeds to Task 297; proposed optional Accounts requires its separate human decision.
