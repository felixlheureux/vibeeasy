# Task 317 — Dashboard App Accounts Contract and Same-Origin BFF

**Status:** Complete.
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

- [x] contract and Platform/Worker independently reject invalid targets/fields/bounds;
- [x] same-origin BFF only, session-only routes, no arbitrary proxy/MCP;
- [x] status safe/no-store; mutation never echoes password or raw upstream body;
- [x] unknown outcome remains inspect-first; no automatic credential resend;
- [x] feature API avoids Query password storage and supports abort;
- [x] browser/account-scope isolation and focused/root gates pass.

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


## Implementation and verification — 2026-10-07

Implemented the exact dashboard Accounts GET/create/reset mappings through the
existing Platform binding and `ProjectAccountsService`. Existing Task-316 Zod
schemas remain the single semantic owner; create/reset schema-derived types now
support feature API calls. BFF and Platform independently parse inputs. Direct
Platform tests exposed Hono percent-decoding a target alias; private Accounts
routes now reject encoded selectors in addition to unknown targets.

The BFF checks canonical Project/target/method/query, Origin/Fetch Metadata,
JSON/4 KiB byte framing and a unique session token before forwarding. HTTPS
selects the Secure-prefixed Better Auth token; localhost also supports that token
for cloud-backed development. Unrelated cookies, bearer credentials and caller
control headers are discarded. Platform independently verifies the human session,
then performs current PostgreSQL authorization. Manual redirects keep credentials
on the exact Platform path. The existing private decoder bounds status/operation
responses at 2 KiB, validates strict canonical schemas and checks the target;
acknowledged create/reset returns empty 204. Fixed canonical errors replace raw
upstream bodies/headers/cookies. No business intent, user identity or credentials
are persisted by the BFF.

Feature-local API functions call the established same-origin client outside Query
mutation state and carry AbortSignal. JSON non-success results preserve unknown,
conflict and unavailable states. Missing/malformed/lost/cancelled mutation
acknowledgements are inspect-first without automatic resend. Account existence
or ready recovery version cannot establish a reset acknowledgement.

Research: checked current Cloudflare HTTP Service Binding, Request and Workers
best-practice docs, generated RequestInit/Fetcher types, and pinned Better Auth
1.7.7 cookie source plus Auth options. Service binding calls use fully qualified
URLs; newly constructed Requests default to following redirects, so this route
explicitly sets manual. Better Auth uses its Secure prefix for HTTPS base URLs,
without cross-subdomain issuance; the BFF forwards only the needed token.
No provider API, SDK upgrade, environment flag or configuration value was added.
Sources: [HTTP service bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/http/),
[Request redirect rules](https://developers.cloudflare.com/workers/runtime-apis/request/),
[Worker best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/).

Focused verification: 44 dashboard Worker/feature API/client tests passed; 12
Accounts PostgreSQL integration tests passed, including actual BFF → Hono →
service → PostgreSQL authorization composition with narrow Auth/App fixture
ports. Dashboard strict typechecks passed. Initial sandbox runs failed Docker
socket/local listener permissions; rerunning with required access restored the
real tests. Initial target-alias assertion and optional Worker body typing failed
and were corrected without weakening tests or changing timeouts.

Docs impact: updated architecture.md, control-panel-frontend.md and testing.md
for the implemented transport and its proof boundary. UI/Web Crypto remains
Task 318; hosted/browser Working/Live App acceptance remains Task 310. No cloud
publication, App source/catalog change or provider-resource creation occurred.


Final repository verification passed: `corepack pnpm check` completed all 27
Turbo tasks with 1,800 tests, including 180 dashboard tests and 462 Platform
integration tests. Build, all typechecks, real local Worker/App/D1 lanes,
architecture, test conventions, lint, docs, config scan and Sandbox parity passed.
The final success supersedes the recorded initial failures; it does not claim
hosted account/browser/provider acceptance. No timeout or retry changed.
Task 318 is the next executable Accounts task.
