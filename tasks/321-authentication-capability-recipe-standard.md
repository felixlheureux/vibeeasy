# Task 321 — Authentication Capability Recipe Standard for Auth-Less Starters

**Status:** Queued for documentation; actionable non-App enablement depends on human approval and completion of Task 320.
**Priority:** P0 for proposed starter expansion.
**Parent:** [319 — Optional Authentication Capability and Recipe](319-optional-authentication-recipe-plan.md)
**Depends on:** [311 — Database Recipe](311-database-capability-recipe-standard.md), completed App auth baseline Tasks 303–318/309; Task 320 required for executable non-App Accounts opt-in.
**Successor:** Starter source Tasks 287/291/293, conditional acceptance Task 322.

## Task-size and engineering-quality gates

One documentation/agent-discovery outcome: specify a precise optional authentication recipe for *already-customized* Basic/Website/Game source. Follow docs/task-authoring.md and tasks/TEMPLATE.md: no starter implementation, generic scaffolder, copied App files or new MCP credential tool. Maximum three milestones; separate any provider/runtime defect.

Authoritative reference: templates/app/src/server/auth.ts, src/server/accounts/, src/server/routes/internal-accounts.ts, src/server/db/schema.ts, src/shared/auth-policy.ts, src/client/features/auth/, templates/app/docs/internal-accounts.md, App README/AGENTS, docs/app-standard.md, Task 311's DB recipe, Tasks 303–318 and exact managed Working/Live runtime binding composition. Better Auth and D1 own credential/session truth; Project flags live in PostgreSQL.

A flag allows runtime support; it does not prove source or a usable first-user API exists. Inspect database_enabled and accounts_enabled first. If DB false, use projects.database.enable, then docs/database.md; if Accounts false, use projects.accounts.enable **only after Task 320 is approved and shipped**. Until then, do not present non-App auth as available: recommend App. Neither operation edits source, provisions Live D1 or creates an account. A human creates first Working/Live users from Project Settings → Accounts after the compatible runtime exists.

Security trust: reuse the **exact compatible existing App** Ed25519 verifier-only internal first-user/status/reset protocol and D1 admission/replay/reset fences; do not invent similar signing code, expose private Platform signing material, rely on Better Auth secret as Platform caller authentication, or add public setup/admin routes. Never send passwords to agents or MCP. Public signup remains source-owned false by default. Platform injects separate derived target secrets/origins and public verifier-only material; these never appear in browser/build/source.

Research exact pinned Better Auth 1.7.7, @better-auth/drizzle-adapter 1.7.6, Drizzle 0.45.3, drizzle-kit 0.31.11, pinned Cloudflare Worker/Vite runtime and Astro 6. Official references to verify against pinned source:
- https://better-auth.com/docs/integrations/hono
- https://better-auth.com/docs/integrations/astro
- https://better-auth.com/docs/adapters/drizzle
- https://better-auth.com/docs/reference/options
- https://developers.cloudflare.com/workers/configuration/compatibility-flags/
Security bounds belong to the current App protocol, public schemas in contracts, root/runtime secrets in canonical config. Do not add ambient environment overrides or broad Vite env projections.

## Goal / deliverable

Create repository-owned **docs/generated-app-auth-recipe.md** as the authoritative authoring standard for conditional generated documentation:

~~~text
templates/basic/docs/auth.md
templates/website/docs/auth.md
templates/game/docs/auth.md
~~~

Task 321 defines these documents; Tasks 287/291/293 will create them if and only if optional Accounts is implemented by then. Do not burden fresh auth-less source with dependencies, routes or tables. If Task 320 is declined, keep recipe as future internal authoring guidance without misleading users or agents.

## Mandatory docs/auth.md sections, in order

1. **Applicability:** optional authentication for an existing Project, not included by default; App already includes it. Explicit stop condition when Project Accounts opt-in unsupported.
2. **Inspect existing source and capabilities:** Project database_enabled/accounts_enabled; inspect package.json, Wrangler/Vite or Astro, server routes, auth, DB schemas/migrations. If DB absent, follow docs/database.md first. Use available Project enable operations; avoid duplicate ORM/auth systems or replacing custom work.
3. **Pinned packages and source integration:** Better Auth 1.7.7, Drizzle adapter 1.7.6 and actual compatible ORM/Kit pins from App/Task 311. Keep lockfile consistent; do not bring wholesale App/TanStack/React libraries into smaller starters unless actually needed.
4. **D1/Drizzle and auth migrations:** exactly one local DB binding with remote=false/migrations_dir=migrations, canonical schema and generated immutable SQL/meta. Include required Better Auth user/session/account/verification/rate-limit/admin and internal first-user/reset state. Respect current beta Live migration restrictions; do not assume ALTER/RENAME/DROP/data backfill works. Never write password hashes manually.
5. **Runtime settings/trust:** BETTER_AUTH_SECRET required only in Worker runtime, exact VIBEEASY_APP_ORIGIN, verification-only VIBEEASY_INTERNAL_ACCOUNTS supplied by VibeEasy for eligible target. Distinct Working/Live secrets, origin and D1. No private signer/root material, arbitrary Host trust, broad process-env import, source secrets or build-time auth secrets.
6. **Better Auth factory/signup policy:** Drizzle SQLite adapter, existing strict trusted origin, email/password/session/cookies, database rate limit and safe provider-error handling; PUBLIC_SIGNUP_ENABLED=false code constant, direct public signup rejected. Intentional source edit/release can open registration, never dashboard flag.
7. **Dashboard first-user protocol compatibility:** exact App docs/internal-accounts.md and server/accounts reference; signed status/create/reset, verifier-only trust, D1 replay, atomic unique first-user fence, partial credential creation unknown, reset writer fences. If not fully ported/tested, account creation is not ready. No MCP password/code, setup page or public admin endpoint.
8. **Client/server login and authorization:** framework-native login/logout/session protection, resolve session before showing private content, server validates credentials/session and owns user scope; no browser-supplied user IDs, no protected-data flash, no localStorage credential/session hacks.
9. **User-owned data:** every protected server endpoint authorizes session, queries filter by current user, writes assign ownership server-side, no automatic browser/anonymous data import or speculative migration.
10. **Working vs Live lifecycle:** canonical local D1 on Working, snapshot checkpoint, first DB-backed Live release lazy provisions separate D1, no dev-user import; old unauthenticated Live release remains unchanged until compatible new publication. Human dashboard initializes first account separately per environment.
11. **Proof/failure model:** actual Worker/D1 protected-route/signup-closed/login/logout and two-user isolation, signed caller/replay/target, simultaneous create, lost response, reset unknown, cookie/CSRF, no logs/credentials. Browser mobile/keyboard and Live hosted evidence separate from mocks.
12. **Verification checklist:** current Project flags, real source migrations/bindings, exact protocol verified, no public signup/default passwords, no leaks, pnpm check, Working created/logged in by human dashboard, checkpoint restore; Live independently proven before claiming availability.

## Framework-specific supplements

**Basic / React+Vite+Hono:** mount raw Better Auth Request/Response before catchall in the existing Worker-first /api router; React client/session UI only where needed. Preserve starter's existing routing, do not mandate TanStack Router/Query/Form, and protect Hono feature endpoints through server session checks.

**Game / Phaser+Vite+Hono:** same Worker/Hono auth server; DOM/vanilla form or supported lightweight Better Auth client rather than React. Phaser scenes do not handle passwords, DB, tokens or secret keys; gameplay sends authorized requests to server endpoints for cloud saves/leaderboards. Retain touch/keyboard/canvas lifecycle.

**Website / Astro 6+Cloudflare:** use supported Better Auth Astro catchall auth endpoint and on-demand server route/middleware with Astro runtime bindings from the actual pinned Cloudflare adapter. Keep public pages prerendered; mark auth/private handlers prerender=false and never cache private HTML or leak sessions into static output. Do not install React/Hono merely for auth.

## AGENTS, README and agent discoverability

If optional Accounts exists, each generated light starter AGENTS.md gets a concise ~6–10-line "Authentication capability" section: opt-in, database requirement, inspect flags and docs/database.md + docs/auth.md, preserve existing source, human dashboard first-user, no MCP credentials, no manual Wrangler deploy. README has one docs/auth.md cross-link only; no duplicate tutorial.

The actual projects.accounts.enable tool, if shipped by Task 320, can mention reading docs/auth.md when present; the capability tool MUST NOT inspect or mutate source or wake compute. If Task 320 is blocked, do not add its name as an available tool to current MCP discovery or generated starter instructions.

## Milestones / verification

1. Research pinned source, create docs/generated-app-auth-recipe.md with twelve mandatory sections, framework-specific path/mount/runtime instructions and locked trust/failure contract.
2. Wire Tasks 287/291/293 and parent 286 to the *conditional* recipe, preserving auth-less default and keeping required generated docs honest. No starter code in this task.
3. Update model-facing instructions only if a real available capability warrants it. Run docs/static checks, applicable MCP output tests, then root corepack pnpm check. No hosted/provider work required for docs.

## Acceptance criteria

- [ ] one repo-owned source-authoring standard with twelve generated-doc sections and three framework-specific adaptations;
- [ ] pins/runtime/DB migration contract agree with current App/Task 311;
- [ ] Project enablement semantics and unsupported-until-approved fallback are explicit;
- [ ] dashboard-only first user and exact secure internal protocol are mandatory;
- [ ] sign-in/session, ownership, signup source policy, Working/Live and failures have verifiable instructions;
- [ ] starter tasks conditionally require docs/auth.md/AGENTS/README without shipping default auth;
- [ ] no non-existent tool is advertised and focused/docs/root checks pass.

## Stop / non-goals

Stop at the recipe contract and necessary task wiring. No Accounts API implementation, live runtime source injection, new App version, generic recipe engine, user-admin product, social login or email service.

## Completion report

~~~text
Auth recipe and pinned research:
DB prerequisite/Accounts eligibility:
Basic/Hono:
Game/Phaser:
Website/Astro:
Internal provisioning compatibility:
AGENTS/README and task wiring:
Agent/tool text (present or intentionally deferred):
Docs/focused/root validation:
Cloud/provider not claimed:
Deviations:
~~~
