# Task 319 — Optional Authentication Capability and Recipe Plan

**Type:** Parent Plan / Architecture + Acceptance — do not assign implementation to this file.
**Status:** Planned, pending product decision on enabling Accounts beyond App.
**Priority:** P0 for proposed expansion of the beta scope.
**Related parent:** [286 — Basic, Website and Game Starter Expansion](286-starter-family-expansion-plan.md)

## Outcome

Provide an authentication counterpart to [Task 311 — Database Capability Recipe](311-database-capability-recipe-standard.md). A coding agent should be able to add application-user authentication to an existing customized Basic, Website or Game Project **when requested**, without reinventing D1, Better Auth, secure first-user creation and Working/Live lifecycle.

The App template already includes Better Auth, server-owned sessions, Notes protection, closed signup and dashboard-managed first-user credentials through Tasks 303–318 and 309. Do not rewrite that existing App baseline.

Initial lightweight starters intentionally remain auth-less and database-less. They must retain small source, no auth packages, no auth UI and no auth tables by default. Documentation is not itself proof that their missing Project Accounts capability can be enabled.

## Product-policy gate — do not silently override history

Task 303 explicitly excluded a Project Accounts enable operation in the original beta policy; App was the only Accounts-enabled starter. The request for an auth recipe motivates reviewing that restriction but does **not** by itself approve changing server authorization or MCP tools.

[Task 320](320-project-accounts-enable-api.md) proposes the narrow enable operation analogous to projects.database.enable. It is BLOCKED until the human explicitly approves opt-in Accounts for non-App Projects. Until approval and implementation, agents must honestly say this capability is unavailable for Basic/Website/Game and suggest using the App starter for authentication. Do not publish auth-capable claims or a nonfunctional enable instruction.

New-Project initial choices can continue to include Accounts only for App. If optional enablement is approved, it operates **after Project creation** on explicit request. App remains enabled by default; Basic/Website/Game remain disabled by default.

## Children and sequence

1. [320 — Optional Project Accounts Enablement API](320-project-accounts-enable-api.md) — product-decision gated. Add a safe monotonic Project flag operation, not auth source or users.
2. [321 — Authentication Capability Recipe Standard](321-authentication-capability-recipe-standard.md) — repository-owned source-authoring recipe, per-framework generated docs/auth.md contract and agent discoverability; no starter implementation.
3. [322 — Optional Starter Authentication Acceptance](322-optional-starter-authentication-acceptance.md) — conditional, separate post-starter real Working/Live proof across Basic, Website and Game; discovered defects become narrow executable follow-ups.

Suggested ordering **if policy approved**:

~~~text
310 App authentication acceptance
→ 311 database recipe
→ 320 optional Accounts enablement
→ 321 auth recipe standard
→ 287–294 Basic/Website/Game starters + catalog acceptance
→ 322 optional-auth integration acceptance
→ 297–302 dashboard Project creation
→ 37 final API audit
~~~

If enablement is not approved, authoring Task 321 may record the future recipe in the repository, but generated starter docs and agent instructions must not present it as actionable until the capability exists. Never make Tasks 287–294 ship phantom authentication claims.

## Locked security/product boundaries

- Application identity differs from VibeEasy human login. Agents may author auth source, but must never receive application passwords or create/reset the first account through MCP.
- For a Project with Accounts enabled, VibeEasy generates separate per-Project Working and Live auth secrets and origins; only verification-only material for the signed internal-account protocol reaches the generated runtime. The private signing key stays Platform-owned.
- Auth requires shared persistence. Enabling Accounts must require database_enabled=true first; the agent adds actual canonical DB and auth source using normal workspace edits. Enabling a capability never creates D1, modifies files, wakes a Sandbox, migrates or deploys.
- Default public signup is disabled in *source*. Intentional source edit/checkpoint/release can enable public signup. No dashboard signup toggle, no default credentials, no setup-code ceremony.
- Closed-signup first-user creation and password recovery must remain compatible with the actual existing App Ed25519-signed internal protocol and Better Auth, including D1 atomic admission/replay and reset uncertainty; no lookalike protocol, shared platform database or private signing key in source.
- First Working/Live users are created separately by the **human dashboard** only after compatible real target readiness/release. Existing Live candidates do not gain Accounts merely because a Project flag changes.
- Credential values never enter control-plane PostgreSQL, customer source, MCP/LLM, ProjectResource, provider metadata, logs/Sentry or URLs.
- No speculative shared templates/base, generic auth SDK, source injector or mandatory framework added to auth-less starters.

## Research and authority

Read AGENTS.md, docs/task-authoring.md, tasks/TEMPLATE.md, docs/app-standard.md, docs/agent-interface.md, docs/configuration.md, docs/testing.md, Task 311, Tasks 283/303–318 and templates/app/docs/internal-accounts.md before implementing children.

Official guidance examined 2026-10-07:
- https://better-auth.com/docs/integrations/hono
- https://better-auth.com/docs/integrations/astro
- https://better-auth.com/docs/adapters/drizzle
- https://better-auth.com/docs/reference/options
- https://developers.cloudflare.com/workers/configuration/compatibility-flags/

Reconcile every API with pinned Better Auth 1.7.7, @better-auth/drizzle-adapter 1.7.6, Drizzle and actual Cloudflare Workerd/Astro runtime; current upstream docs alone do not prove pinned behavior.

## Parent acceptance and stop condition

A recipe must result in a real, verified capability, not just a Markdown file: explicit human-approved enablement, Project truth, framework-specific source integration, signed App status/create/reset, human dashboard Working and independent Live first users, session/owner-isolated server data, migrations, checkpoint/release and no credential leaks. Distinguish deterministic, native Workerd/D1, browser and cloud tests.

This parent closes only when the enablement policy is resolved and the applicable children/acceptance are complete or explicitly declined with truthful queue state. No application code or production deployment belongs to parent planning.
