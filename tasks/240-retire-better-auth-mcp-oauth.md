# Task 240 — Retire Better Auth MCP OAuth and PostgreSQL OAuth State

**Status:** Complete — 2026-10-04; identity-only schema/baseline and local PostgreSQL/workerd/browser proof; no deployment or persistent database reset.

**Priority:** P0
**Parent:** [229 — ChatGPT-First CIMD OAuth Interoperability](229-chatgpt-first-class-cimd-auth.md)
**Depends on:** [239 — Platform Cloudflare OAuth Resource Server](239-platform-cloudflare-oauth-resource-server.md)
**Successor:** [241 — Cloudflare OAuth Development Cutover and ChatGPT Acceptance](241-cloudflare-oauth-development-cutover.md)

## Task-size gate — must pass before implementation

One outcome: delete the obsolete Better Auth MCP/OAuth implementation, dependencies, generated OAuth schema and config after issuance and validation have migrated.

~~~text
[x] Cloudflare provider owns public MCP OAuth
[x] Platform no longer consumes Better Auth OAuth tokens/JWKS
[x] Better Auth remains human identity/session authority
[x] pre-release OAuth data is disposable
[x] no provider rollout
[x] <=3 milestones
~~~

---

# Engineering-quality gate — mandatory before coding

## A. Current authoritative path

Retain:

~~~text
better-auth core + drizzle adapter
users/accounts/sessions/verification
email/password and future social identity
dashboard/Auth browser sessions
admission lifecycle hooks
~~~

Retire where no other owner exists:

~~~text
@better-auth/mcp
@better-auth/cimd
jwt() plugin if now unused
dcrPublicClientEnforcementPlugin
apps/auth/src/cimd.ts
Better Auth OAuth route forwarders
Better Auth OAuth/JWKS config used only by MCP
PostgreSQL oauth_* / jwks / oauth_client_assertion tables
Platform @better-auth/mcp dependency
~~~

## B. Known-good repository pattern

Use Task 226's clean pre-release schema discipline: every surviving table has one current owner. Run Better Auth schema generation after removing OAuth plugins; do not preserve dead compatibility tables.

## C. State, race, and retry model

~~~text
old Better Auth OAuth clients/grants/tokens → disposable development legacy
new Cloudflare OAuth state → OAUTH_KV only
human Better Auth users/sessions → retained
~~~

No dual-write or data-copy migration between PostgreSQL OAuth tables and OAUTH_KV.

## D. Trust and data-boundary model

`BETTER_AUTH_SECRET` remains if human sessions require it. OAUTH_KV/provider tokens never get mirrored into PostgreSQL.

## E. External guarantees vs observations

Re-run Better Auth 1.7.7 schema generation after plugin removal. Generated output, not guesses, decides which identity/session tables remain.

## F. Configuration and constant ownership

Expected removals when no longer used include `AUTH_JWKS_URL` and Better-Auth-specific issuer-path assumptions. Retain canonical Auth origin and MCP resource coordinates used by Cloudflare OAuth Provider.

## G. Applicable contract/developer rules

~~~text
Generated Auth schema → auth:generate
DB baseline → current Drizzle pre-release baseline discipline
Dependencies → package manifests/lockfile
Architecture checks → prevent @better-auth/mcp/cimd reintroduction
Config scan → remove obsolete JWKS/OAuth coordinates
~~~

## Goal

Remove every Better Auth component that existed only to implement MCP OAuth while preserving Better Auth human identity/session behavior.

## Why now / dependency

Tasks 237–239 make Cloudflare provider authoritative. Keeping Better Auth OAuth code/tables after that would create two misleading protocol stacks and future drift.

## Required context

~~~text
AGENTS.md
docs/architecture.md
docs/code-architecture.md
docs/configuration.md
tasks/226-canonical-postgres-schema-migration-baseline.md
tasks/237-cloudflare-oauth-provider-foundation.md
tasks/238-better-auth-identity-cloudflare-oauth-consent.md
tasks/239-platform-cloudflare-oauth-resource-server.md
apps/auth/src/auth.ts
apps/auth/src/options.ts
apps/auth/src/cimd.ts
apps/auth/src/index.ts
apps/auth/package.json
apps/platform/package.json
packages/db/src/schema/auth.ts
packages/config/src/contract.ts
package.json auth:generate
~~~

## Current implementation / starting map

Better Auth 1.7.7 currently generates both human identity/session schema and OAuth-provider schema. The single PostgreSQL baseline contains both. Cloudflare OAuth state now belongs exclusively in OAUTH_KV.

## Locked decisions / invariants

~~~text
- Better Auth stays for human identity/session
- Cloudflare provider exclusively owns MCP OAuth
- no dual OAuth stack
- remove dead Better Auth OAuth PostgreSQL tables
- preserve active human auth tables/hooks
- remove unused @better-auth/mcp/cimd and Platform verifier dependencies
- no development rollout in this task
~~~

## Implementation decisions still open

~~~text
- whether Better Auth jwt() remains required by a non-MCP feature
- exact retained generated human-auth schema
- whether baseline regeneration is required by current Task-226 policy
~~~

## Scope

This task includes Better Auth OAuth code/dependency removal, generated schema cleanup, baseline coherence, config/docs cleanup and architecture guards.

### Expected to change

~~~text
apps/auth/src/auth.ts/options.ts/index.ts
delete apps/auth/src/cimd.ts and obsolete tests
apps/auth/package.json
apps/platform/package.json
packages/db/src/schema/auth.ts
packages/db migrations/baseline if required
packages/config/src/contract.ts
root auth:generate/tooling if needed
architecture/config tests/docs
pnpm-lock.yaml
~~~

### May change if required

~~~text
Auth schema generator config
development reset docs
testing docs
~~~

### Do not change in this task

~~~text
Cloudflare provider protocol implementation
Platform Project/tool authorization
dashboard authentication behavior
development deployment
production
~~~

## External research questions

1. What exact schema does Better Auth 1.7.7 generate with only retained identity/session plugins?
2. Is `jwt()` still needed anywhere outside old MCP OAuth?
3. Which config keys/routes are now dead versus still needed by Better Auth sessions?

# Engineering proof obligations

~~~text
signup/signin/session/logout stay green
admission/workspace lifecycle stays green
dashboard session facade stays green
no @better-auth/mcp or @better-auth/cimd
no custom CIMD/DCR code
no Better Auth OAuth/JWKS verifier in Platform
no PostgreSQL oauth_* tables without an active owner
auth:generate is stable
fresh PostgreSQL baseline applies cleanly
~~~

# Implementation playbook

## Milestone 1 — remove Better Auth OAuth code/dependencies

Delete plugin setup, OAuth route forwarders, custom DCR/CIMD code and unused dependencies while preserving identity/session behavior.

## Milestone 2 — regenerate clean Auth schema/baseline

Run Better Auth schema generation against identity-only configuration. Remove no-owner OAuth tables and reconcile the current Drizzle baseline according to pre-release schema policy.

## Milestone 3 — architecture/full validation

Add/adjust guards preventing the old MCP OAuth stack from returning, then run browser/fresh-DB/full checks.

# Cross-cutting implementation rules

~~~text
- no human auth regression
- no OAUTH_KV mirroring into PostgreSQL
- no compatibility dead code
- no production migration machinery for disposable pre-release OAuth state
- no unrelated schema cleanup
~~~

# Failure / recovery cases to implement

~~~text
auth generator still emits OAuth table unexpectedly
retained code imports removed OAuth schema
dashboard/session depended on removed jwt/OAuth plugin
fresh DB migration differs from generated schema
stale config still expects Better Auth JWKS issuer
~~~

# Tests

Use real PostgreSQL Better Auth identity/session integration and existing dashboard/browser journeys. Cloudflare provider OAuth tests from Tasks 237–239 must remain green.

# Verification ladder

~~~bash
corepack pnpm auth:generate
corepack pnpm db:generate
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm test:auth:browser
corepack pnpm test:dashboard:local
corepack pnpm check:architecture
corepack pnpm config:scan
corepack pnpm check
git diff --check
~~~

# Documentation impact

Update docs to the final split: Better Auth = human identity/session; Cloudflare OAuth Provider = MCP OAuth; OAUTH_KV = OAuth protocol state; PostgreSQL = human identity/session + VibeEasy domain.

# Acceptance criteria

- [x] Better Auth MCP/CIMD plugins are removed;
- [x] custom CIMD/DCR OAuth code is removed;
- [x] Platform has no Better Auth MCP OAuth dependency;
- [x] Better Auth human identity/session remains functional;
- [x] generated Auth schema contains only current retained owners;
- [x] obsolete OAuth PostgreSQL tables are removed from current baseline;
- [x] obsolete JWKS/OAuth config is removed;
- [x] architecture/config checks prevent dead-stack reintroduction;
- [x] focused/browser/fresh-DB/full gates pass.

# Stop condition

Stop when one MCP OAuth stack remains: Cloudflare provider. Do not deploy/reset development; Task 241 owns cutover.

# Non-goals

~~~text
- No human identity migration
- No provider reimplementation
- No development rollout
- No production compatibility migration
~~~

# Completion report

Implemented:
- Better Auth options retain email/password, PostgreSQL session rate limiting and trusted IP-header settings. The core, Drizzle adapter, secret and admission/workspace hooks remain unchanged.
- Removed MCP/CIMD/JWT plugins, custom DCR enforcement, fail-closed legacy CIMD transport, root OAuth registration/OpenID discovery forwarders and catch-all Better Auth well-known routing. Unknown legacy API endpoints return 404 from the actual identity-only handler.
- Removed Auth MCP/CIMD dependencies, lockfile entries, obsolete legacy protocol tests/egress lane and its lane-ownership import. Platform's MCP dependency/verifier was already removed by Task 239. Final audit also removed its remaining `better-auth/oauth2` scope-error helper and unused direct Better Auth/utils dependencies; the runner throws canonical `auth.insufficient_scope` while preserving the exact tested SDK required-scope message. Auth's unused direct utils dependency is removed; core/adapter retain their own transitive dependencies. Removed dead PostgreSQL OAuth cleanup from the local LLM fixture.
- Architecture guards reject retired dependencies/imports, custom transport/enforcement, OAuth/JWKS schema tables and JWKS config coordinates. Failure-detection tests cover those guards.

Engineering evidence:
- Authoritative path reused: Better Auth human identity/session → existing admission/workspace hooks → PostgreSQL; Cloudflare protocol issuance/validation → Auth-only OAUTH_KV and existing private Auth RPC. No new auth, consent, Project/tool or provider semantics.
- State/concurrency/retry: no OAuth copy/dual-write, compatibility state, network transaction or shared request state. Human-session and Project authorization behavior is preserved; obsolete development protocol state has no owner.
- Configuration: `BETTER_AUTH_SECRET` remains Auth-only and its description now identifies human sessions. Auth origin/resource and OAUTH_KV remain provider composition coordinates; human options/schema generation no longer receive the MCP resource. JWKS config was already retired by Task 239 and is now guarded against return.
- No provider rollout, persistent reset, production migration, timeout increase, arbitrary sleep/retry or test-policy weakening.

Research:
- Checked official [Better Auth database/schema generation documentation](https://better-auth.com/docs/concepts/database), [1.7.7 release](https://github.com/better-auth/better-auth/releases/tag/v1.7.7), [Drizzle generation documentation](https://orm.drizzle.team/docs/drizzle-kit-generate), [pinned Kit release](https://github.com/drizzle-team/drizzle-orm/releases/tag/drizzle-kit%400.31.11) and [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/).
- Inspected installed Better Auth 1.7.7 schema assembly and PostgreSQL rate-limit implementation. Plugin tables derive from installed options; database rate-limit storage independently requires its retained table. Repository/source inspection found no non-MCP JWT owner. Inspected the pinned core scope-error helper: it constructed an APIError only; the SDK presentation does not require that provider type. Existing real scope-denial/no-mutation assertions remain unchanged.
- Generated output, rather than hand-pruning, establishes the retained five Auth tables: user, account, session, verification and rate_limit. Account provider-token columns remain legitimate human/social identity fields.

Generated schema/baseline:
- Auth CLI 1.7.7 generated the identity-only schema; Drizzle Kit 0.31.11 generated one fresh `0000_tense_madrox.sql`, matching snapshot and one-entry journal, using the existing unchanged template seed/trigger supplement.
- Removed eight no-owner OAuth/JWKS tables. All 16 current platform tables remain represented by the single baseline. No unrelated schema cleanup.
- Repeated `auth:generate` and `db:generate`: SHA-256 verification proved the Auth schema and all three baseline files byte-identical; Drizzle reports no changes and no second migration.
- Fresh PostgreSQL 18 integration fixtures apply this baseline. Platform's real catalog comparison checks every declared table/column/nullability/index/FK/check/unique constraint.
- Task 241/local-development docs record incompatible existing development journals and the required explicitly authorized reset/recreation before cutover. This task touches no persistent local/Neon database.

Tests:
- Auth unit: 10/10 passed; Auth real-PostgreSQL integration: 13/13 passed, including signup/signin/session/logout, denied/revoked admission, concurrent Workspace convergence, failure recovery and retired endpoints.
- Architecture failure-detection tests: 28/28 passed. Config scan and docs checks passed.
- `test:auth:browser`: Chromium actual-workerd/KV/PostgreSQL native CIMD and public/confidential DCR consent/code/token journey passed.
- `test:dashboard:local`: passed against an owned fresh PostgreSQL container plus actual local Auth/Platform/dashboard processes, at all existing desktop/mobile/zoom viewports. Signup/signin/logout, cookies/session isolation, Projects/onboarding and preview-error recovery assertions remained intact.
- Deterministic gate: 1,069 tests plus all build/typecheck tasks passed; final combined gate and static checks passed after the config-description formatting correction. No cache, retry or test scheduling changes.
- `git diff --check`: passed.

Failure/recovery evidence:
- Sandbox registry/Docker/workerd restrictions required approved external execution for dependency install and local validation.
- Initial Auth integration found the staging JWKS-presence assertion; it now proves retirement rather than preserving an obsolete handler.
- Initial full validation found the deleted egress-config import in lane-ownership tooling. Removed it while retaining exact one-lane ownership of all surviving tests.
- Dashboard smoke's five-second alert assertion initially expired because the old repository-free fixture now legitimately bootstraps its default immutable template and attempted compute hydration. Preserved failure evidence, cleaned up its owned processes/container and reran unchanged assertions using explicit incomplete checkpoint history. Real source selection fails closed before compute hydration; the subsequent full journey passed. Removed the exact Docker proxy left by the failed run; existing Docker/persistent DB resources were preserved. No timeout increase.
- The next full run passed tests/typechecks but caught one config-description formatting error. Corrected formatting, passed the static gate and reran combined validation. The final dependency audit found a remaining Better Auth OAuth scope-error constructor; replaced it with a canonical VibeEasy error, removed unused dependencies, strengthened the guard and repeated final validation.

Provider/cloud/AX evidence:
- Local actual provider/workerd/KV/private Auth Service Binding/PostgreSQL and Chromium evidence executed. External CIMD bytes remain bounded fixtures; no hosted/network CIMD claim.
- No cloud deployment, Neon reset, hosted ChatGPT acceptance or native Sandbox acceptance executed. Tool/business semantics are unchanged; no new AX scenario required.

Docs impact:
- Updated architecture, code architecture, configuration, testing, local development, infrastructure ownership and root overview for the final human-session/MCP-OAuth split, guards and clean baseline reset requirement. Queue/parent and Task 241 handoff updated.

Deviations from task:
- Minimal dashboard fixture correction was necessary to run the required real journey against the current DirectoryBackup/template architecture. Assertions were preserved; no product runtime change.

Follow-ups intentionally not done:
- Task 241 owns authorized development reset/account recreation, cloud fixture migration, coordinated Auth/Platform cutover and fresh hosted ChatGPT acceptance. Parent 229 remains open. No production or automatic-checkpoint work.
