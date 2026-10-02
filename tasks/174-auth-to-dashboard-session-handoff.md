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

- [ ] Supported Auth-owned server session handoff extends the existing facade/adapter; no parallel identity authority or secret relocation.
- [ ] Audience/account/browser/destination binding and host-only HttpOnly cookies are enforced without browser-visible session/bearer credentials.
- [ ] Real PostgreSQL proves concurrent/replayed/expired redemption cannot grant duplicate or unauthorized access.
- [ ] Real browser proves Auth sign-in → exact dashboard return and host cookie isolation using distinct hosts.
- [ ] Malicious return, mismatched/revoked sessions, outage and lost-response recovery fail closed without loops; dashboard logout removes private access.
- [ ] Existing dashboard credential and OAuth browser journeys stay working while Task 173 remains queued.
- [ ] Focused checks, full deterministic check and same-change docs pass; external evidence is reported separately.

Stop after the handoff and its proof. No canonical UI migration/signup, consent redesign, OAuth client conversion, parent-domain cookies, social auth, production cutover or Project work. Report the completion fields required by TEMPLATE, including actual race/recovery evidence and documented guarantees versus pinned behavior versus browser observations.
