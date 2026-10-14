# Task 428 — Container Browser Verification with Dashboard Preview Retained

**Status:** In progress — 2026-10-13. **Priority:** P0 agent usability. **Parent plan, not executable.**
**Children:** [429 tooling](429-container-playwright-tooling.md) → [430 images](430-workspace-verification-images.md) → [431 local application origin](431-local-browser-app-origin.md) → [432 agent cutover](432-agent-browser-tool-retirement.md) → [433 provider retirement](433-browser-run-retirement.md) → [435 human preview lifecycle /436–440](435-human-controlled-preview-plan.md) → [434 acceptance](434-container-browser-hosted-acceptance.md). **Queue successor:** [339–345 cloud performance](338-cloud-e2e-performance-plan.md), then [418](418-versioned-agent-guidance-context.md).
**Planning baseline:** main `279892833168c9bd394729243c9b1a83a05510d2`. Source-integrity 413–416 is complete and deployed to development; 422–423 are complete locally; 424–426 are queued and superseded by this direction. Preserve completed evidence and settle already-admitted work without interference. Re-read current main before assignment.

## Human decision and outcome

Keep the authenticated human dashboard Working preview, including iframe, HMR, Project isolation and preview authorization. Remove the agent-facing MCP `browser.open/inspect/interact/screenshot/close` workflow. Agents verify their application with ordinary Playwright and Chromium inside the existing Project development container, using `workspace.exec`, bounded textual results and an explicit image-reading capability.

The subsequent human direction in [435](435-human-controlled-preview-plan.md) separates workspace activation from human preview startup: an already-active workspace makes Start preview available even without a dev server; only a click starts/reuses the application and opens the dashboard frame. The dashboard must never create, wake or hydrate a workspace. This requires runtime/admission/API/UI changes through436–440, not just a button. Agents retain explicit local application startup for native verification without human navigation authority.

The user reports that current agent inspection is unusable. That is motivation, not a proven cause of a particular historical failure. This plan implements a concrete replacement; it is not a benchmark campaign, exploratory prototype or source-recovery redesign.

## Current evidence and implementation consequence

- `apps/platform/Dockerfile` uses Node 24.21.0 on Debian Bookworm, Sandbox shim 1.0.0 and tini. Add pinned upstream Playwright/browser tooling here, outside /workspace/project; production build/migration images do not need Chromium.
- `packages/config/src/project-sandbox.ts` selects standard-2: one vCPU, 6 GiB memory, shared with development processes. Use one browser worker and finite commands; no automatic instance upgrade or performance/cost claim.
- Current `@cloudflare/playwright ^1.3.6`, BROWSER binding, BrowserService, observer and quota ledger control a separate Browser Run session. That remote lifecycle is the retirement target, not dashboard preview ingress.
- `workspace.exec` returns bounded stdout/stderr and uncertain-outcome metadata, not images. Reuse its authorization, source admission, Project lease and native process supervision. No second exec API, remote CDP endpoint, browser daemon or durable browser session registry.
- `templates/app/src/server/auth.ts` fixes baseURL/trustedOrigins to VIBEEASY_APP_ORIGIN. Localhost rendering alone does not prove authentication. Task431 owns deliberate development-only local-origin support while retaining the human preview origin.
- Existing source operations prepare cold source themselves. Runtime readiness still matters before local browser navigation; an exec call is not a promise to start the dev server. Reuse the existing managed startup path when necessary without making the external preview route a gate for local testing.
- Source continuity and lease fences remain authoritative. Chromium cannot bypass or repair source_continuity_unknown/recovery_required, and successful tests do not establish durable save or Live release.

## Research checked 2026-10-12

Official [Cloudflare sandbox environments](https://developers.cloudflare.com/sandbox/concepts/) allow Linux image packages/processes. [Playwright Docker](https://playwright.dev/docs/docker) documents browser/system dependency installation, matched package/browser versions, process reaping and Chromium shared-memory/root-user constraints. [Browser installation](https://playwright.dev/docs/browsers) allows Chromium-only installation. [Container limits](https://developers.cloudflare.com/containers/platform/limits/) confirm standard-2 resources. [Better Auth options](https://better-auth.com/docs/reference/options) document constrained dynamic base URLs; Task431 must verify the exact pinned 1.7.7 behavior before choosing that mechanism.

These establish a supported design direction, not proof that Chromium has already launched in VibeEasy's exact native container. Task429's implementation includes the focused real native launch/cleanup proof; Task434 owns one integrated matching development acceptance. A genuine platform incompatibility blocks cutover and gets a precise finding, not repeated speculative experiments or weakened isolation.

## Locked boundaries

1. Dashboard preview remains a first-class human feature. Keep apps/preview, preview host/cookie authorization, human-only preview URL issuance, embedding/CSP, HTTP/WebSocket/HMR and readiness distinctions.
2. One shared development image owns Playwright and its matching Chromium. Template guidance references the same supported command/library path; do not install browser binaries in every Project or at each wake. Make module resolution actually work from customer scripts.
3. Proposed `workspace.read_image` reads a bounded raster from one fixed Project-owned ephemeral verification directory outside source/D1. Task430 locks its exact schema and path contract. It returns MCP image content, never base64 model text, arbitrary URLs or a browser session. No generic artifact service or R2 persistence is needed.
4. Agent-authored Playwright runs with existing exec authority and may affect Working data. Its output is untrusted, commands keep inspect-first semantics, and tests must respect user constraints. Do not mislabel arbitrary execution as READ or pretend old Browser Run origin restrictions still constrain arbitrary shell commands.
5. Keep profiles/screenshots/traces outside source backups and production artifacts. Clean exact run-owned files/processes, with no blanket Project reset or source rewrite.
6. No new permanent remote-browser fallback. Remove the unused Browser Run implementation only after the replacement's local prerequisites exist; inventory REST/internal consumers and preserve human preview explicitly.
7. Existing Projects receive image tooling without source replacement. Origin-sensitive source upgrades require ordinary inspected, authorized edits; immutable templates use the existing new-version publication mechanism. Do not overwrite retained artifacts or silently migrate customer auth/data.
8. Only final implementation acceptance requires a matching development rollout. No production infrastructure, customer-incident reproduction, timeout increase, new paid service or testing-only exploratory workstream.

## Sequencing and completion

429 provisions usable finite native tooling; 430 delivers images; 431 makes App authentication locally testable; 432 cuts over discovery/guidance; 433 removes the unused provider lifecycle; 436–440 separate workspace observation/preparation, add an active-only start path and connect the explicit human action;434 proves native execution, supported-host image consumption and the revised human preview lifecycle together. Then execute 339–345 under parent 338 before resuming 418–421 against the new tool inventory. Task427 is already complete, not another pending prerequisite.

Do not call this plan implemented because tasks exist, a dependency installs, stdout says screenshot saved, or a mock launches a browser. Close only on Task434's exact evidence, cleanup and documented limitations. Preserve old task histories without presenting superseded 424–426 as passes.

## Local MCP cutover status — 2026-10-13

Tasks429–433 are locally complete.432 removes all five MCP browser tools and
advertises finite standard Playwright plus image reading; actual modern/legacy,
PostgreSQL, native PNG/cleanup and fresh32/32 gate passed. No rollout or named-host
image claim.433 removes the REST/provider/session/observer/quota path locally;
actual router/DO/PG/native preview+PNG proof and fresh32/32 gate passed. Its
ownership-safe drain recipe gates the isolated quota namespace deletion;434 owns
actual development drain/rollout.436–438 are complete locally with native/fresh
deterministic proof;439 is next.439–440 and434 remain required before parent completion.
