# Task 313 — Dashboard-Managed App Accounts Beta Plan

**Type:** Parent Plan / Architecture + Acceptance — assign children, not this file.
**Status:** In progress — Tasks 314–318 complete; Task 309 retained artifact cutover is next, followed by Task 310 hosted acceptance.
**Priority:** P0
**Parent:** [278 — App Authentication Beta Plan](278-app-authentication-recipe.md)

## Outcome and human decision (2026-10-07)

Replace the cancelled agent/bootstrap-code protocol with **human-dashboard-managed initial application credentials**. App v1 retains Better Auth 1.7.7, email/password, login/logout/sessions, user-owned Notes, protected routes, and source-owned PUBLIC_SIGNUP_ENABLED=false from completed Task 306. No App v2, default password, hosted email, new account-management product, or deployment in this planning work.

The human creates a Project; an agent builds its App; the human later opens Project Settings → Accounts and creates the first **Working** user with a locally generated password. After an actual Live release, the human may independently create the first **Live** user. Creation never occurs as part of Project creation, checkpoint, deployment, or an MCP call.

~~~text
Human dashboard session
→ same-origin dashboard BFF
→ authorized Platform application service
→ target-specific trusted internal App request
→ Better Auth createUser / setUserPassword on that App's D1

Agent → develops App and may change PUBLIC_SIGNUP_ENABLED in source
Agent → never handles account passwords or creates first users
~~~

## Historical disposition and prerequisites

- [303](303-app-accounts-capability-secret-derivation.md), [304](304-working-app-auth-runtime.md), [305](305-live-app-auth-runtime.md), [306](306-app-v1-better-auth-source.md) are complete. Task 304's native aggregate was expressly waived; do not rewrite its evidence.
- [307](307-app-first-user-setup-flow.md) is *historical/superseded*. Its implementation commit d0778f12b393fc11a9bf1b3c1aae3085cdd9ad5e was intentionally removed by a lease-protected reset of main to ad073a45da47d7bb93ba77cdd6c53aff647fc707. Do not restore or cherry-pick it.
- [308](308-agent-first-user-bootstrap.md) is cancelled. No projects.accounts.bootstrap, signed setup codes, /setup ceremony, or MCP credential path.
- [309](309-app-v1-auth-artifact-cutover.md) remains a separate **zero-Project-reference-gated** retained App v1 catalog cutover; [310](310-app-authentication-acceptance.md) is the integrated Working/Live acceptance. Do not duplicate Task 310 as a new giant executable task.

## Executable children — in order

1. [314 — Generated App authenticated first-user primitive](314-app-first-user-internal-provisioning.md): target-bound internal request verification, read-only bootstrap status, atomic first-user creation through Better Auth, inspect-after-unknown; remove Task 306's reserved /setup placeholder. No Platform/UI work.
2. [315 — Generated App initial-user password recovery](315-app-first-user-password-recovery.md): narrow trusted password reset for the recorded first user, using Better Auth; explicit unknown reset outcomes. No general account admin.
3. [316 — Platform account provisioning service](316-platform-app-account-provisioning.md): authorized target selection, Working/Live inspection/mutations, signing or equivalent cryptographic dispatch, canonical runtime/release routing. No MCP/UI.
4. [317 — Dashboard Accounts BFF and contract](317-dashboard-app-account-api.md): exact session-only BFF mappings, strict shared schemas and no-secret transport. No rendered UI.
5. [318 — Dashboard Project Accounts UI](318-dashboard-project-accounts-ui.md): email/name, Web Crypto password generation, one-time display/copy/reset, inspect-first recovery, accessibility. No backend business logic.

Then [309](309-app-v1-auth-artifact-cutover.md) → [310](310-app-authentication-acceptance.md) → Task 311 → starter expansion → dashboard-only Project creation Tasks 297–302 → late Task 37.

## Locked product and security invariants

- Working user != Live user; Working D1 != Live D1; Working Better Auth secret != Live secret. A development checkpoint never imports users into Live. Do not create Live D1 until an actual release.
- Human-facing App Accounts requires the existing authenticated VibeEasy dashboard session and **independent** authorization on Platform for this exact Project/target/action. VibeEasy account and application user identities are distinct.
- Only Accounts-enabled Projects participate. Never infer capability from browser values or source. Archived/inaccessible Projects fail closed. Live requires an **authoritatively confirmed current Live release** and valid App database/runtime; showing Settings performs no provisioning.
- Browser generates a **new unique 24-byte Web Crypto random password**, encoded as unpadded base64url (~32 characters), for create and reset. Browser retains cleartext only in transient memory. The cleartext crosses the strictly bounded HTTPS BFF → Platform → trusted App endpoint → Better Auth path. It is never returned by Platform, persisted by the control plane, or echoed by logs/errors.
- Password, token or password-bearing body never enters MCP, LLM messages, ProjectResource, PostgreSQL control data, URLs/query strings, PROJECT.md, deployments, checkpoints, provider metadata, telemetry or Sentry. No password through Query/mutation cache, analytics, durable browser storage or debug output. One-time display intentionally disappears on refresh/navigation.
- Form has editable name/email; default email may come from the logged-in VibeEasy account for convenience only. Do not assume identities are linked.
- No public App signup bypass. PUBLIC_SIGNUP_ENABLED=false stays an App source constant, not a dashboard toggle/Platform override. Human-directed agent edits to source can later allow public registration.
- Better Auth owns all credential hashing and session semantics through its pinned server API. Platform must never manually insert/update Better Auth password/account rows.
- A public-addressable internal App route **must cryptographically authenticate the platform operation**. Do not trust headers/booleans/path names; authenticate exact target, origin/Project, operation, body, timestamp and replay identity. A target-held Better Auth secret is also accessible to generated App server code; it is **not by itself evidence of a Platform-only caller**. Prefer a verifier-only public key or proven non-public trusted ingress, with signing authority kept at Platform. Verify the smallest workable mechanism against actual Cloudflare runtimes before implementation. No generic admin API/auth framework.
- The first-user invariant is owned by target App D1 and must be **atomic under simultaneous requests, crash/lease expiry and uncertain Better Auth completion**: at most one first user. Inspect real target state before retry; distinguish same attempted creation from a competing winner, no-user, and unknown.
- Initial user identity must be durably re-identifiable **within the App database** for its later password reset (no Platform copy or user list). Reset status is not proved by mere account existence. Unknown reset outcomes require real credential verification or an explicit unknown state, never false success or blind replay.
- Do not promise password-reset session revocation unless the pinned Better Auth behavior and an explicit implementation prove it.
- Keep bounded input/response and no-store caching, exact origin/session/CSRF controls, and per-human-account/per-Project scoped cancellation. Failure feedback contains safe categories only.

## Research to resolve before coding

Read AGENTS.md, docs/task-authoring.md, tasks/TEMPLATE.md, docs/app-standard.md, docs/control-panel-frontend.md, docs/agent-interface.md, docs/configuration.md, docs/testing.md; refresh main and trace Tasks 303–306, current Hono App routes, ProjectsService, runtime invocation/publisher, selected Live release, dashboard Worker BFF, TanStack Form/Query.

Check official Better Auth 1.7.7 plugin source/types and docs for auth.api.createUser({body:{email,name,password}}), auth.api.setUserPassword({body:{userId,newPassword}}), disableSignUp, hashing, user lookup and reset/session behavior. Current docs: https://better-auth.com/docs/plugins/admin ; https://better-auth.com/docs/authentication/email-password ; https://better-auth.com/docs/reference/options . Confirm signatures against **pinned** source, not docs from a later release.

Independently verify Cloudflare request-signature primitives, runtime verifier material, D1/SQLite atomicity/transactions and what can still run after a lease expires. State guarantees versus inference and reject an unsafe check-then-create shortcut.

Configuration: security version/expiry/replay bounds belong to owning code/contracts; provider/private key coordinates to canonical environment config; public wire field caps to contracts; do not create an environment setting for each literal.

## Shared acceptance and failure routing

Task 310 must prove fresh Working and Live creation from dashboard, login/logout/Notes, lost-response outcomes, same-email competitor rejection, concurrent first-user race, password reset, source-owned closed signup, no MCP bootstrap tool, exact Working/Live D1 and auth-secret isolation, checkpoint and later Live release continuity, no credential disclosures, keyboard/mobile states and owned cloud cleanup.

Capture failures, identify owning child boundary, create the smallest follow-up, rerun Task 310; do not convert acceptance into multi-domain implementation. Neither this plan nor task authoring proves runtime behavior.

## Non-goals

No multiple-user management, invite/list/ban/roles/impersonation, generic admin API, managed email, forgot-password email, email verification, OAuth providers, public-signup toggle, App v2, setup-code flow, automatic creation at Project creation/release, default passwords or extra auth infrastructure merely for beta.

## Stop condition

Parent is complete only after children 314–318, catalog cutover 309, and real acceptance 310 meet their own proof gates. Continue using the original completed Tasks 303–306 evidence without reopening them.
