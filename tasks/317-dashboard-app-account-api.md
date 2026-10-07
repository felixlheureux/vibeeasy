# Task 317 — Dashboard App Accounts Contract and Same-Origin BFF

**Status:** Queued.
**Priority:** P0
**Parent:** [313 — Dashboard-Managed App Accounts](313-dashboard-managed-app-accounts-plan.md)
**Depends on:** Task 316.
**Successor:** [318 — Dashboard Project Accounts UI](318-dashboard-project-accounts-ui.md)

## Task-size gate / engineering-quality preflight

One transport/contract outcome: the browser can call the existing session-only Project Accounts Platform facade through the narrow dashboard Worker. No form/UI/domain service. Keep <=3 milestones and the BFF+shared contracts+browser API seam. Re-run size gate if this becomes an authentication redesign.

**Authoritative path:** apps/control-panel/src/worker.ts explicit mappings → Platform /v1/control-panel/... / service from Task 316; packages/contracts/src/... Zod; apps/control-panel/src/features/projects/api.ts and lib/api/client.ts own browser transport patterns.

**Trust:** The BFF validates exact path/Project ID/method/target, Origin/Fetch Metadata and bounded JSON bodies, and forwards only VibeEasy host-only session cookies through the Platform binding. Platform independently authenticates/authorizes. Do not proxy arbitrary URLs, expose service signing material, return App credentials or forward upstream Set-Cookie, redirects, raw provider errors, headers or JSON bodies with password echoes.

**State/retry:** Network loss after a POST is outcome_unknown, not automatic retry. Explicit read-only status inspection is the recovery path; only App/Platform may determine committed first-user identity. The BFF must not assert reset success from account existence or convert unknown to not-found. App target and Project scope are canonical schemas, not browser trust. Credentials cannot enter Query/mutation state or logs.

**Guarantees/config:** Canonical public field/request limits in @vibeeasy/contracts; security no-store, same-origin and safe error mapping in existing Worker owner. Keep exact current CSP/session handling and supported @vibeeasy/config/browser exports. No new BFF service credential/env flags.

## Goal

Add strictly scoped dashboard API shapes for:
~~~text
GET  /api/projects/:projectId/accounts/{working|live}
POST /api/projects/:projectId/accounts/{working|live}/first-user
POST /api/projects/:projectId/accounts/{working|live}/reset-password
~~~
These are illustrative names: preserve Task-316 actual endpoint convention. Browser POST contains exact email/name/password for create or fresh password for reset; never a caller-chosen userId, provider coordinate or admin role. GET has no password fields.

Use one canonical Zod input/status/result contract shared with Platform, with independently enforced server parsing. Bound body, normalize email/name only (not password), keep status names consistent. Status may return initial user's email/name when authenticated/authorized, no user list. Mutation response should be bodyless on success or safe no-credential status, not echo the password.

## Milestones and proof

1. Define/export exact contract (status, create/reset, target) and direct invalid-input server tests. Classify unknown/read-only status explicitly; no fake missing-user state on error.
2. Add Worker exact route/method mapping with Origin/Fetch Metadata, checked session forwarding, bounded body, no-store, bodyless success and fixed safe failure mapping. Do not duplicate Project service rules.
3. Add feature-local browser API functions outside Query mutation caches for password POSTs, with AbortSignal and canonical validation. Test allowed/disallowed routes, malicious payload/target, CSRF, session cookie handling, lost response, no secret reflection. Run dashboard/control-plane affected gates + corepack pnpm check.

## Acceptance criteria

- [ ] contract and Platform/Worker independently reject invalid targets/fields/bounds;
- [ ] same-origin BFF only, session-only routes, no arbitrary proxy/MCP;
- [ ] status safe/no-store; mutation never echoes password or raw upstream body;
- [ ] unknown outcome remains inspect-first; no automatic credential resend;
- [ ] feature API avoids Query password storage and supports abort;
- [ ] browser/account-scope isolation and focused/root gates pass.

## Stop / non-goals

Stop at tested transport/contract. Task 318 owns UI/Web Crypto, Task 310 owns hosted acceptance. No App admin UI, BFF second domain logic, new auth provider, Project creation flow.

## Completion report

~~~text
Implemented:
Contract owner and independent server validation:
Exact BFF route/cookie/CSRF mapping:
Credential/response boundary:
Unknown-response behavior:
Affected/architecture/root tests:
Docs impact:
Deviations / excluded work:
~~~
