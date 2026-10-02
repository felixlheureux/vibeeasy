# Task 174 — Auth-to-dashboard session handoff

**Priority:** P0 prerequisite to [173](173-shared-dashboard-and-oauth-auth-ui.md), after operator-selected completion of [172](172-gemini-mcp-browser-oauth-recovery.md). Task 172's remaining hosted read/scope evidence stays separate.

## Outcome and sizing

Prove one server-mediated path from an authenticated Auth-origin browser session to a host-only HttpOnly dashboard session at the exact validated dashboard destination. Keep the existing dashboard credential flow until Task 173 switches entry and removes it.

One outcome, three tightly coupled boundaries (Auth session authority, Platform session facade, dashboard adapter), at most three milestones, one handoff consumption/recovery model. Apply [TEMPLATE.md](TEMPLATE.md), [task authoring](../docs/task-authoring.md), root/scoped AGENTS and active architecture/configuration/testing/frontend docs. If the researched mechanism requires an independently mergeable foundation beyond these boundaries, split before coding.

## Authoritative path and inspected starting state

Read the Task-173 preflight evidence. Current owners:

```text
apps/auth/src/auth.ts + options.ts + lifecycle.ts + pages.ts
  Better Auth identity, session, admission and native browser forms
apps/platform/src/http/session-facade.ts + session-verifier.ts
  narrow Auth service-binding facade and fresh Principal verification
apps/control-panel/src/worker.ts
  same-origin adapter and checked host-only cookie projection
packages/db/src/schema/auth.ts
  PostgreSQL Auth session/verification state
packages/contracts/src/auth.ts
  shared credential/identity contracts
```

The current sign-in facade creates a session from credentials and projects cookies. It has no authenticated Auth-origin handoff. Do not mistake cookie projection for an existing cross-origin protocol, mint a second identity credential, or give Platform `BETTER_AUTH_SECRET`.

## Research and design gate

Inspect pinned Better Auth 1.7.5 source/types, adapter implementation and current official [one-time-token](https://better-auth.com/docs/plugins/one-time-token), [cookies](https://better-auth.com/docs/concepts/cookies) and [release notes](https://github.com/better-auth/better-auth/releases/tag/v1.7.5), following [external research](../docs/external-dependency-research.md). Do not upgrade dependencies incidentally.

The optional one-time-token plugin is a candidate supported building block. Installed source consumes a verification value referring to an existing session and can set a session cookie; its bare token input provides no dashboard audience/destination/browser-intent binding. It is not configured today. Verify server-only issuance/redemption, cookie behavior, session expiry/revocation, admission revalidation and real Drizzle/PostgreSQL consumption semantics before selecting it. Never expose its returned session JSON or raw session token to the browser.

Record the selected flow, named owner of every step, cookie scope, destination validation, browser binding, atomic consume, expiry and lost-response recovery before coding. Explain whether dashboard and Auth share a server session or use separate supported sessions, and the resulting logout/account-switch semantics. Auth stays the identity authority; durable business intent belongs in PostgreSQL if required. No provider/network call inside a DB transaction.

Do not prescribe a token-in-URL workaround. Session/bearer credentials must never enter query, fragment, HTML, JS-readable cookies, storage or postMessage. Any browser-visible opaque correlation value must be non-authorizing alone, bound to the initiating browser and fixed dashboard audience, and handled without logging or referrer leakage. OAuth signed state stays wholly separate and SDK-owned.

## Milestones

1. **Server authority and consumption:** implement the narrow supported handoff through Auth and the existing facade. Fix canonical security bounds/TTL ownership; validate origin/audience/account/browser intent and internal relative return both when created and consumed. Prove concurrent redemption, replay, expiry, revoked/expired session and tampered destination at real PostgreSQL boundaries before caller wiring.
2. **Dashboard adapter and recovery:** project only checked host-only HttpOnly cookies through the existing Worker. Reject external/protocol-relative URLs, schemes, hosts, ports, backslashes, encoded escape tricks and unsupported fragments. Failed/mismatched/unknown outcomes fail closed with bounded recoverable behavior. Lost response requires authoritative session inspection or a fresh intent, never blind replay. Preserve current credential UI and private cache generation/account fencing.
3. **Browser proof:** extend existing Playwright/Testcontainers infrastructure with a fixture invoking the real new path from Auth sign-in. Prove fresh dashboard cookie establishment, exact deep-link return, already-authenticated Auth entry, browser/account mismatch, outage/expiry recovery, replay denial and dashboard logout. Exercise actual browser cookie scope across distinct hosts; localhost ports alone do not prove host isolation. Keep Task-172 real-form Origin/referrer/CSP behavior and OAuth regression green.

Production entry switching and UI deletion remain Task 173. A minimal integration seam/fixture is sufficient here; do not create an unused public auth API or runtime toggle just for tests.

## Trust, failure and cleanup obligations

- Auth/DB session and admission state are authoritative; no browser-supplied account, callback or boolean grants access. An attacker cannot force a victim's dashboard into the attacker's Auth account.
- PostgreSQL/SDK consumption must admit at most one successful redeemer across independent instances. A process-local lock is insufficient. Rejected intent must not install any cookie, including cookies accompanying an SDK error.
- Expiry, replay and account/browser mismatch are terminal for that intent. Unknown redemption outcome is inspect-first; navigation cancellation is not rollback. Session creation/redemption and response delivery are distinct events.
- Preserve fixed audience and destination through redirects, sign-in error redisplay and cold/restarted services. Bound requests and provider responses before buffering; keep all credential/handoff values out of telemetry, traces and artifacts.
- Logout removes dashboard private access truthfully. Prove stale Auth cookies cannot create an automatic re-entry loop. Do not claim global browser-cookie logout unless tested; independently necessary global logout is a follow-up.
- Tests own isolated DB actors, listeners and browser contexts and clean only their resources. No live OAuth clients, credentials or continuations in fixtures.

## Verification and documentation

Run focused schema/unit, real Auth/PostgreSQL integration and browser tests first, then architecture/docs checks and `corepack pnpm check`. Use existing runners; if the fixture requires a dedicated runner, wire and document it following `docs/testing.md`. Browser requests must generate their own Origin/Referer. Request-only or mocked Auth tests do not establish browser session proof.

Update active architecture, configuration, frontend, testing and local-development docs only for implemented contracts. Record exact commands, session/cookie semantics and safe recovery. Cloud deployment needs explicit operator authorization; unavailable hosted proof is not a pass. Do not reopen Task 172 or claim Task 173 complete.

## Acceptance

- [x] Supported Auth-owned server session handoff extends the existing facade/adapter; no parallel identity authority or secret relocation.
- [x] Audience/account/browser/destination binding and host-only HttpOnly cookies are enforced without browser-visible session/bearer credentials.
- [x] Real PostgreSQL proves concurrent/replayed/expired redemption cannot grant duplicate or unauthorized access.
- [x] Real browser proves Auth sign-in → exact dashboard return and host cookie isolation using distinct hosts.
- [x] Malicious return, mismatched/revoked sessions, outage and lost-response recovery fail closed without loops; dashboard logout removes private access.
- [x] Existing dashboard credential and OAuth browser journeys stay working while Task 173 remains queued.
- [x] Focused checks, full deterministic check and same-change docs pass; external evidence is reported separately.

Stop after the handoff and its proof. No canonical UI migration/signup, consent redesign, OAuth client conversion, parent-domain cookies, social auth, production cutover or Project work. Report the completion fields required by TEMPLATE, including actual race/recovery evidence and documented guarantees versus pinned behavior versus browser observations.

## Completion report — 2026-10-01

**Implemented:** Explicit dashboard `/api/auth/start` → Auth `/dashboard/sign-in` → dashboard `/api/auth/finish`, through the existing Platform session facade. Auth owns supported Better Auth server-only one-time-token issuance/redemption. PostgreSQL migration `0009_dapper_jimmy_woo.sql` adds the short-lived intent. Normal dashboard credential entry remains available.

**Engineering evidence:**

- **Authoritative path reused:** `packages/contracts/src/auth.ts` schemas → dashboard Worker → `apps/platform/src/http/session-facade.ts` → `apps/auth/src/dashboard-pages.ts` → `DashboardHandoffService` → existing Better Auth/Drizzle session/admission authority. Existing page, Origin, credential and checked host-only cookie helpers are reused. Platform gains no Auth secret or identity implementation.
- **Invariants/atomicity/concurrency model:** the configured dashboard audience, canonical relative return path, original dashboard account when present, and independent dashboard/Auth browser proofs are bound to durable intent. Completion uses a conditional PostgreSQL update; redemption uses `DELETE RETURNING` across instances, followed by SDK consumption and live session/admission/account validation. No provider call holds a DB transaction. Errors discard every SDK cookie. Auth and dashboard host cookies refer to the same server session; dashboard logout revokes it without claiming both browser cookies were erased.
- **Config/constant ownership:** contracts own 180-second TTL, 32-byte nonces, 4 KiB handoff framing and canonical return-path grammar. Auth owns bounded 100-row expired-intent cleanup. Existing `DASHBOARD_URL` and `BETTER_AUTH_URL` coordinates gain the required Auth/dashboard projections through `CONFIG_CONTRACT`; generated Worker types are updated. Invocation URL logs are disabled on Auth/dashboard to prevent retention of correlations; dashboard custom logs and Platform structured telemetry remain available.
- **Applicable contract/frontend/developer rules and proof:** actual consumers independently validate shared strict Zod contracts and bound encoded bytes before buffering. Auth uses native same-origin forms; no React/Form migration occurs. Existing dashboard account/cache fencing remains authoritative. The dedicated browser runner uses distinct hosts, real services, owned PostgreSQL and browser contexts, with cleanup and no credential/correlation artifacts. Normal local/cloud-backed credential workflows stay available; hosted handoff accepts only its configured audience.
- **Shortcuts explicitly avoided:** no parent-domain cookies, session credentials in URLs/HTML/browser storage, raw SDK session JSON, browser-selected callback/account authority, process-local consume lock, parallel Auth system, automatic redemption replay, or weakened OAuth/Origin/CSP assertions.

**Research:** Official [one-time-token documentation](https://better-auth.com/docs/plugins/one-time-token), [cookie documentation](https://better-auth.com/docs/concepts/cookies), [server API documentation](https://better-auth.com/docs/concepts/api), [options reference](https://better-auth.com/docs/reference/options) and [1.7.5 release](https://github.com/better-auth/better-auth/releases/tag/v1.7.5) were checked against installed Better Auth 1.7.5 plugin/adapter source and types. Documented server API and `disabledPaths` support provide issuance/redemption while blocking SDK HTTP endpoints. Pinned source shows the token references an existing session and can prepare cookies before rejecting expiry; the implementation discards error cookies and revalidates live state. The bare SDK token does not bind audience/browser/destination, so PostgreSQL intent supplies those invariants. Real PG tests establish the cross-instance single consumer; browser observations establish local host isolation and navigation, rather than a hosted-provider guarantee. Official Cloudflare [HTTP service bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/http/), [Worker practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) and [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) informed the existing facade and invocation-log exclusion. Installed Hono body-limit source confirmed explicit 413 handling. Dependencies were not upgraded.

**Tests:**

- `corepack pnpm --filter @vibeeasy/auth test:integration` — focused suite passed; final repository run passed 5 files / 29 tests, including all 6 new real-PG handoff tests.
- `corepack pnpm --filter @vibeeasy/auth test:unit` — 3 files / 12 tests passed, including foreign-origin denial and pre-DB 413 ingress bounds.
- Focused contracts and dashboard Worker tests passed; final full suites passed 38 contracts tests and 55 dashboard tests.
- `corepack pnpm test:auth:browser` — final 2 files / 5 tests passed: 4 handoff journeys plus the existing Task-172 OAuth native-form journey.
- `pnpm_config_workspace_concurrency=1 corepack pnpm check` — final exit 0, including all typechecks, tests, dashboard build, live starter D1, architecture/conventions, lint, docs, config and Sandbox parity checks. Existing lint/runtime dependency warnings remain. This is the documented serial workaround, not proof of Task-175 default parallel reliability.
- `git diff --check` — passed. Active docs and queue were checked again after recording completion.

**Failure/recovery evidence:** Independent DB clients/Auth instances admit exactly one concurrent completion and redemption; replay, wrong audience/proof/receipt/Auth browser, original-account mismatch, expired intent and modified stored destination fail closed. Real session deletion/expiry and admission revocation reject redemption; HTTP admission denial returns no cookie. Browser tests prove invalid-credential redisplay, foreign-browser denial, external-return confinement, outage/expiry restart, account-switch denial preserving the original dashboard scope, logout and stale Auth-cookie sign-in. A deliberately discarded committed redemption response leaves dashboard identity unauthorized and replay denied; a fresh intent from the retained Auth session succeeds. This is inspect-first/fresh-intent recovery, not rollback or exactly-once response delivery.

**Provider/cloud/AX evidence:** Local Chromium uses `auth.localhost` and `dash.localhost` with actual native forms, Auth/DB, dashboard Worker and Platform facade/identity at desktop/mobile viewports. The harness initiates native dashboard forms rather than rendering the React dashboard; only the unused Sandbox boundary is substituted. HTTPS integration checks cookie attributes, while HTTP localhost browser proof does not establish deployed TLS behavior. No cloud deployment, hosted acceptance, live Gemini read/scope proof or AX suite was performed for this task; rollout authorization was not provided.

**Docs impact:** Updated active architecture, code boundaries, configuration, frontend, testing and local-development docs with session sharing, destination/bounds ownership, configuration projection, privacy, exact runners and safe restart/logout semantics. Task 173 now records this completed prerequisite; Task 172 history and Task 175 scope remain intact.

**Deviations from task:** Browser evidence required fresh-document cross-origin navigation because the existing `form-action 'self'` CSP blocks a native POST redirect; CSP remains intact. Added explicit body-limit errors after a bounds test caught 413 being mapped to 503. Updated the migration-count/table proof for the new migration and repaired an existing MCP integration assertion that still expected pre-Task-172 legacy rejection; it now proves supported initialization and the same operating instructions over the pinned SSE framing. No MCP runtime behavior changed.

**Follow-ups intentionally not done:** Task 173 canonical UI/signup/entry switching and credential-surface removal; Task 175 default parallel-check reliability; hosted rollout/TLS acceptance and Task 172's remaining operator evidence; global browser-cookie logout, social auth, consent redesign and production cutover.
