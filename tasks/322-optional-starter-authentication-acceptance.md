# Task 322 — Optional Authentication Across Starter Families Acceptance

**Type:** Integrated acceptance/audit — failures route to small owning executable tasks.
**Status:** Conditional, queued only if Task 320 policy is approved and implemented, Task 321 is complete, and starter Tasks 287–294 have shipped.
**Priority:** P0 after those prerequisites.
**Parent:** [319 — Optional Authentication Capability and Recipe](319-optional-authentication-recipe-plan.md)
**Depends on:** Tasks 320–321 and Basic/Website/Game Tasks 287–294.

## Goal and task-size gate

One multi-system **acceptance** outcome, not one huge implementation. Prove an actual optional auth workflow on three *auth-less by default* families without regression to App. Preserve evidence and route architecture defects to narrow follow-ups rather than changing multiple frameworks in this task.

## Real scenarios

1. **Default and opt-in** — new Basic/Website/Game Project has database_enabled=false/accounts_enabled=false, no auth dependencies, no D1 or accounts. Authorized agent enables DB then Accounts using the two explicit ProjectsService operations; prove idempotency, archived/foreign refusal, no wake/provider/source effect and no automatic user creation.
2. **Source integration** — using actual generated docs/database.md and docs/auth.md, add canonical DB and Better Auth to a customized disposable Project; don't replace the existing product. Confirm schema/SQL/meta and exact pinned deps, source-owned signup policy, Hono or Astro-specific bindings.
3. **Working user** — real Cloudflare Workerd/D1 and ordinary App signup/login/session/logout. Register two normal users, prove same-email uniqueness, unverified email and no administrator/Project-owner association, and protect server-owned records. Closed-signup source variant rejects form/API registration while existing users sign in. Retired BFF/Platform/internal routes remain absent.
4. **Framework behavior** — Basic React stays lightweight, Phaser uses DOM inputs/server-owned data without secrets in scenes, Astro retains prerendered public SEO pages while private/auth pages are non-prerendered with no user-specific cache leakage. Browser keyboard/mobile/focus checks required.
5. **Working/Live release** — checkpoint/recovery retains Working D1 only; exact code release lazily provisions separate Live DB; derived session secrets/origins are correctly bound without value leakage; users register independently in Live after compatible current deployment. Old auth-less candidate stays healthy until replacement; later Live release retains its account/data.
6. **Security/negative** — missing DB/auth source/session secret, wrong target, absent Live, invalid password, public signup false, foreign Project and malformed identity all fail closed. No MCP credentials, root/derived session secret/cleartext in ProjectResources, logs/Sentry, URLs, checkpoint artifacts or published metadata.

## Proof ladder

Focused contracts/SDK/REST/MCP/PostgreSQL, real Worker/D1 and standalone tests, desktop/mobile browser, root corepack pnpm check, explicit disposable native and hosted Working/Live provider acceptance with receipt-owned cleanup. Fixture/mock outcomes do not substitute for hosted evidence. A failed or unavailable cloud suite is reported, not called passed.

## Acceptance criteria

- [ ] genuine optional Project capability, no-op default source and safe opt-in for all three starter types;
- [ ] real adapter-specific recipe integration, App auth regression still passes;
- [ ] ordinary browser signup/login/logout and separate Live registration operate end-to-end;
- [ ] Better Auth-owned sessions and server-authorized user data cannot be crossed;
- [ ] session/cookie/CSRF/uniqueness and uncertain-mutation security and no credential leaks proven;
- [ ] Working checkpoint and independently provisioned Live persistence/releases proven;
- [ ] browser/framework/cloud verification and owned cleanup documented without invented passes.

## Stop / non-goals

Stop at integrated proof. Do not implement a generic auth generator, force auth into starter defaults, alter App identity model, add general user management, email providers or social login.

## Completion report

~~~text
Human Accounts enablement approval:
Basic working/live proof:
Website Astro static/private proof:
Game DOM/Phaser proof:
DB and source recipe path:
Application signup/login/logout:
Security/concurrency/unknown:
Working/Live separation:
Browser/native/provider tests:
App regression:
Cleanup and blocking follow-ups:
~~~
