# Task 316 — Platform Working/Live App Account Provisioning Service

**Status:** Queued.
**Priority:** P0
**Parent:** [313 — Dashboard-Managed App Accounts](313-dashboard-managed-app-accounts-plan.md)
**Depends on:** Tasks 314–315.
**Successor:** [317 — Dashboard Accounts BFF/Contract](317-dashboard-app-account-api.md)

## Task-size gate

One dominant Platform service outcome: authorized account status/create/reset against one selected App environment. Scope to Project admission, target resolution/invocation and existing App signing/projection port. If adding a new provider abstraction or changing several independent runtime systems would be necessary, split first. No dashboard presentation, MCP or general account-management API.

## Engineering-quality preflight

**Authoritative path:** apps/platform/src/http/context.ts + projects/service.ts / scoped-service.ts for actor/project authorization, projects/generated-app-auth-secret.ts for existing target HKDF, current managed Working dev runtime and preview ingress, current production DeploymentService/active pointer/current candidate and WfP dispatch. apps/platform/src/http/api.ts owns route registration. apps/control-panel/src/worker.ts owns BFF and is **not** a service owner.

**Domain truth:** PostgreSQL owns Project/account capability, current deployment and authorization. Target **App D1** owns Better Auth user/bootstrap identity; do not create parallel Platform account records. Working and Live have distinct DB/secret/origin. Never return a new password, App secret, signing credential, raw D1/provider identity or bearer capability to browser/MCP.

**Race/retry:** Only App's Task-314 atomic status can confirm creation. Platform must classify request response loss as unknown, inspect the **same target** and match the operation's proof, never silently retry a create/reset or switch candidates. Reset cannot be confirmed by a generic first-user-present status. Preserve cleartext only during bounded current request, not as durable workflow/idempotency metadata.

**Trust and configuration:** The signer/authorizer must be Platform-private. Confirm the actual Task-314 verified request format, exact body canonicalization, key material and replay/TTL with official Cloudflare Workerd/crypto docs. A target's Better Auth secret is customer-server-readable and cannot be relied on as an exclusive Platform signing credential. Use verifier-only target material or prove strictly inaccessible ingress. New secret/public verifier projections, if indispensable, use existing @vibeeasy/config and the *managed* Working/Live binding builders; never inject private signing key into customer app/build, command output, template source, or dashboard. Keep provider/runtime flags exact rather than ambient. Resolve any disabled/unavailable state without provisioning resources on GET.

**Contracts:** Use the one narrow canonical @vibeeasy/contracts input/status/operation schema when exposed to BFF (Task 317 may own contract finalization), independently parse at Platform. Avoid public general bearer REST and all MCP registration/manifest changes. Dashboard-session-only authorization must be server-verifiable, not a forwarded boolean/cookie assumed sufficient.

## Goal and locked interface

Create a dedicated Project Accounts application service and narrow control-panel-only Platform route(s) that:
- inspect Working/Live separately, returning capability, first-user present/email or unavailable/unknown (not general users);
- create first user with exact name, email, browser-generated password (never generate it server-side);
- reset **recorded first user** password; never accept arbitrary application user ID;
- enforce Project membership/session/capability/archive and target validity on **every** read and write;
- select Working by canonical Project preview runtime and Live by verified current active deployment/candidate (not browser-supplied origin, ID, or eventually consistent KV as business truth);
- never create/ensure new Live infrastructure merely from Settings; distinguish not released, not ready, absent database, target mismatch and unknown availability;
- return no-store safe status/acknowledgement, no credential echo, no signed URLs.

## Implementation milestones

1. **Trusted target resolution and authorization**: trace current ProjectsService and deployment/Workspace runtime paths; implement target-typed read/eligibility without waking cold compute or creating D1. Reject archived/not-member/non-Accounts Projects; avoid treating an unavailable Working runtime as zero users.
2. **Bounded internal App invocation**: implement exact signer or proven isolated transport for Tasks 314–315, including verifier projection to managed Working/Live as required. Service calls App's internal status/create/reset. No customer-supplied host, private-header trust, generic URL fetch, platform DB credential import to App, or control-plane credential in source.
3. **Inspect-first mapping and focused proof**: route uses same service for dashboard reads/mutations. Inject committed-then-lost App response, concurrent callers, stalled Working and stale/non-current Live; verify no blind resend, no unintended wake/Live D1, no password in telemetry/error/outcome.

## Testing / verification

Actual authenticated Platform service + PostgreSQL authorization/capability/deployment-state proof with App invocation at narrow runtime port; native/Workerd proof where transport/secret projections are correctness-critical; deterministic lost-response classification, scope/target isolation. Run focused package + architecture + corepack pnpm check. Real cloud provider/hosted Live proof belongs to Task 310 (report skipped separately). Do not count mocks as cryptographic/SQLite/provider proof.

## Acceptance criteria

- [ ] every target/action independently session- and Project-authorized;
- [ ] status is no-wake/read-only and distinguishes unknown from zero-user;
- [ ] mutations reach only exact Working/confirmed-current Live App;
- [ ] private signing authority stays Platform-only; App gets verifier-only or proven isolated ingress;
- [ ] browser/agent cannot select target origin/candidate/credential user;
- [ ] unknown outcomes are inspected without auto-replaying password writes;
- [ ] no credential/log/control DB/MCP leakage and focused/root gates pass.

## Stop / non-goals

Stop with reusable Platform service + exact dashboard-only endpoint; no rendered dashboard/BFF edits, public REST/MCP tool, app user list, generic app-admin framework, new Project creation path, runtime redesign or Cloudflare deployment.

## Completion report

~~~text
Implemented:
Authoritative service/target/runtime paths:
Authorization/capability:
Signer/verifier trust and config ownership:
Atomic/unknown/retry model:
Provider/runtime guarantees researched:
Focused/architecture/root tests:
Working/Live eligibility/no-side-effect proof:
Secrets/telemetry proof:
Deviations and follow-ups:
~~~
