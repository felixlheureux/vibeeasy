# Task 316 — Platform Working/Live App Account Provisioning Service

**Status:** Complete (2026-10-07).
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

- [x] every target/action independently session- and Project-authorized;
- [x] status is no-wake/read-only and distinguishes unknown from zero-user;
- [x] mutations reach only exact Working/confirmed-current Live App;
- [x] private signing authority stays Platform-only; App gets verifier-only or proven isolated ingress;
- [x] browser/agent cannot select target origin/candidate/credential user;
- [x] unknown outcomes are inspected without auto-replaying password writes;
- [x] no credential/log/control DB/MCP leakage and focused/root gates pass.

## Stop / non-goals

Stop with reusable Platform service + exact dashboard-only endpoint; no rendered dashboard/BFF edits, public REST/MCP tool, app user list, generic app-admin framework, new Project creation path, runtime redesign or Cloudflare deployment.

## Completion report

Implemented the dedicated `ProjectAccountsService`, canonical bounded account contracts and private `/v1/control-panel/projects/:projectId/accounts/:target` status/create/reset routes. The route independently verifies the dashboard session with Auth; bearer-only access is rejected. Mutations also require the configured dashboard Origin. App user IDs, credentials and provider identifiers never enter the safe no-store DTO.

PostgreSQL/ProjectsService authorize membership, archive state and capability before runtime access, again after mutation admission and before every invocation. Working selects only an already-running managed role with the exact generation/auth identity. Live selects only the confirmed active, succeeded, owned immutable candidate and ready matching production D1. Status acquires no mutation lease, wakes no compute and provisions no database. Working credential dispatch marks D1 activity dirty before sending so checkpoint-before-retirement preserves the source/database pair.

Signing uses Ed25519 with an independent HKDF domain derived from the existing Platform-only App root. Only the public verifier reaches the managed Working process/Vite binding and immutable Live binding builder. Exact body canonicalization interoperates with the actual standalone App verifier in workerd. The App's canonical Project-ID verifier was corrected to accept the platform's lowercase Crockford UUIDv7 encoding. No new secret, database migration, account persistence, general REST/MCP registration or dashboard/BFF implementation was added.

Each password write is sent once under Project coordination. A lost response triggers at most one read against the same freshly authorized role/candidate; even matching email or reset version remains an unknown credential outcome. Passwords are transient request data and never become durable intent, errors, telemetry or responses. App D1 remains account/bootstrap truth; its existing atomic create/reset/replay/version protocol owns races.

Research distinguished official Web Crypto Ed25519/HKDF and Node crypto support, exact-script dynamic dispatch and fixed-port Container capabilities from pinned Vite implementation and observed native behavior. Sources: [Web Crypto](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/), [Node crypto](https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/), [dynamic dispatch](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/dynamic-dispatch/), [Container class](https://developers.cloudflare.com/containers/api/container-class/). Pinned Vite 1.57 reconstructs the application URL from Host/forwarded protocol. Native proof showed the fixed TCP transport serializes Host from the Request URL, so the account-only forwarding path preserves the signed canonical origin in that URL while retaining the fixed local port capability.

Verification:

- Real PostgreSQL service/HTTP/authorization/deployment tests: **11 passed**, including reauthorization, disabled/absent/cold/unpublished targets, changed role/current Live pointer, committed-then-lost create/reset, conflict and safe private-session transport.
- Focused invocation and Live verifier-binding tests: **7 passed**, including exact candidate/role, stalled headers/body, abort cleanup, oversized/raw credential replies and missing/altered/duplicate verifier rejection.
- Actual App signer/verifier workerd interoperability: **1 passed**; actual ProjectSandbox/coordinator/maintenance workerd dirty-before-dispatch/passive-read proof: **1 passed**.
- Focused native Sandbox suite: **2 passed, 3 unrelated tests skipped**; warm signed status, passive warm/cold observation, stale role rejection, managed secret/verifier projection and lifecycle continuity. Owned cleanup verified **3 creations, zero residue**.
- Standalone App tests: **44 passed**. Architecture, documentation, formatting/typechecks and the final `corepack pnpm check` passed: **27 tasks / 1,791 tests**.

Earlier failures were retained during diagnosis: an oversized native fixture bundle was replaced with an independent minimal verifier, signed-origin failure was traced to native Host serialization, and cross-runtime BodyInit types were corrected to explicit ArrayBuffers. The extra dirty-state test initially used the wrong lease UUID format and then a fixture stub from a different Durable Object I/O context; both fixture defects were corrected and the focused proof passed. No product/test timeouts, blanket retries or concurrency caps were increased.

Hosted Live/provider acceptance was **not run** and remains Task 310. Catalog bytes/source selection remain Task 309. No Cloudflare deployment occurred. Task 317 is the next executable task.
