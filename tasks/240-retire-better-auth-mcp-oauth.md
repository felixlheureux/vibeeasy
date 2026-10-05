# Task 240 — Retire Better Auth MCP OAuth and PostgreSQL OAuth State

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

- [ ] Better Auth MCP/CIMD plugins are removed;
- [ ] custom CIMD/DCR OAuth code is removed;
- [ ] Platform has no Better Auth MCP OAuth dependency;
- [ ] Better Auth human identity/session remains functional;
- [ ] generated Auth schema contains only current retained owners;
- [ ] obsolete OAuth PostgreSQL tables are removed from current baseline;
- [ ] obsolete JWKS/OAuth config is removed;
- [ ] architecture/config checks prevent dead-stack reintroduction;
- [ ] focused/browser/fresh-DB/full gates pass.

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

~~~text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Better Auth retained surface:
Removed OAuth surface:
Generated schema/baseline:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
~~~
