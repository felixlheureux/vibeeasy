# Task 320 — Optional Project Accounts Enablement via REST and MCP

**Status:** BLOCKED — requires explicit human approval to expand the original App-only Accounts beta policy.
**Priority:** P0 after approval.
**Parent:** [319 — Optional Authentication Capability and Recipe](319-optional-authentication-recipe-plan.md)
**Depends on:** completed Tasks 283 and 303–318; Task 309 retained App auth source.
**Successor:** [321 — Auth Recipe Standard](321-authentication-capability-recipe-standard.md)

## Task-size gate and engineering-quality preflight

One dominant mergeable outcome: authorized, idempotent Project-level opt-in of accounts_enabled. Follow the existing Task 283 path, not a parallel provider or capability system:

~~~text
packages/db.projects.accountsEnabled
→ apps/platform/src/projects/service.ts (ProjectsService)
→ projects/scoped-service.ts
→ projects/http.ts + projects/mcp.ts
→ @vibeeasy/contracts ProjectResource
→ projects.inspect / SDK / agent discovery
~~~

No starter source changes, no UI, no Sandbox calls, no auth credential creation, no release, no Cloudflare or D1 provisioning. Split out runtime/build defects if this task would otherwise cross independent provider domains.

## Proposed public operation

~~~text
projects.accounts.enable({ project_id })
POST /v1/projects/:projectId/accounts/enable
~~~

Project identifier from the URL or one exact MCP input; strict server validation rejects additional fields, body passwords, user IDs, provider coordinates, role, admin flags and approval booleans.

Use projects:write, consequence DURABLE_DEVELOPMENT_WRITE, retry safe, and truthful readOnlyHint/destructiveHint/idempotentHint and openWorldHint. Task 283 is the measured pattern; no claim of production write when no production side effect occurs.

The durable Project accounts_enabled boolean already exists and is copied from the immutable template at Project creation. This task allows authorized monotonic false→true after creation, **not** a template default change. App remains true, Basic/Website/Game default false.

## Authoritative state, concurrency and preconditions

- Authorize membership and require active nonarchived Project on every call.
- Require database_enabled=true. On false return a safe, discoverable next step: projects.database.enable; do not enable DB automatically.
- Conditional PostgreSQL UPDATE false→true under current authorization/archive predicates. Repeated true→true is success without mutation or activity drift. Two simultaneous enablers converge; archive/revocation races reject.
- Do not add an accounts_enabled_at column without a real product/operational need. No new provider intent, external lock, generic capability records or separate state owner.
- Return the authorized ProjectResource with accounts_enabled boolean (and existing database_enabled); update all schema consumers, REST/MCP output and content-only summaries consistently. The flag is permission, not proof that source has auth/schema or the first user exists.
- Lost response is inspect-first (projects.inspect), followed by safe idempotent retry if necessary. No blind provider mutation.

## Credential/runtime/security boundaries

Existing Task-303 HKDF root and Task-316 Platform Ed25519 signer are **not** made visible by this API. Runtime injection of derived Working/Live Better Auth secrets, exact origin and verification-only internal-account material follows existing Task-304/305/316 managed-runtime and release paths only *when Accounts is enabled*.

Do not send the platform signing key to source, browser, MCP or app runtime. The public operation never takes a password, creates a Better Auth user, calls the signed provisioning endpoint or supplies a general admin privilege. The first user remains a human-dashboard-only action.

An already published Live candidate remains unchanged when accounts_enabled is flipped. Dashboard Account reads cannot claim it is auth-ready based only on the Project flag; they must confirm a **current compatible Live candidate** and App provisioning endpoint. If the current service incorrectly infers readiness, make a narrowly scoped follow-up rather than bypassing this invariant.

Auth needs a real DB source and migrations, not just Project database_enabled=true. If no DB source/runtime is available, first-user readiness must be unavailable/unknown, not "no user yet". Preserve App, preview, HMR, lifecycle and legacy source behavior.

## Configuration/trust/research

Security-version/replay bounds remain in the proven App contract. Schema limits in contracts; product capability state in PostgreSQL; secrets with canonical typed Platform environment config; no new env switch. Verify pinned workerd/Cloudflare runtime behavior and existing Vite/Astro build modes before asserting non-App readiness. Avoid redundant nodejs_compat flags on compatible 2026-08-04+ Workers.

## Implementation playbook (max 3 milestones)

1. Real-PostgreSQL service + ProjectResource capability read; direct tests for active/member/DB guard, idempotency, concurrent calls and archive/revocation races.
2. REST/MCP schemas, exact route, SDK and one measured tool manifest + AX update. Tool success and recovery say "capability only; no source/users; read docs/auth.md if present; setup credentials from dashboard after runtime readiness". Do not have a tool read docs or wake workspace.
3. Verify no provider/network/Sandbox/source/release effects; test stale/old Live readiness behavior and unaffected App dashboard Accounts. Run focused contract, SDK, REST/MCP, architecture, AX tests and root corepack pnpm check.

## Failure model and proof obligations

- foreign/archived/DB-disabled Project → no mutation;
- repeated/concurrent calls → one authoritative true state without duplicate side effects;
- lost acknowledgement → inspect ProjectResource before retry;
- no auth source/migration or missing target verifier → dashboard must not claim account can be created;
- prior Live candidate exists without auth → unchanged until compatible release;
- missing runtime root secret → current error owner fails closed, never reports readiness.

## Acceptance criteria

- [ ] explicit human policy approval recorded before code changes;
- [ ] one Project-level REST/MCP operation with canonical contract and ProjectResource truth;
- [ ] real PostgreSQL concurrency/idempotency, active/member/DB requirement and race checks pass;
- [ ] no source, Sandbox, Cloudflare, Live D1 or default template mutation;
- [ ] no MCP application passwords/first-user creation/secret material or generic admin access;
- [ ] previous Live deployment unchanged and target readiness truthful;
- [ ] MCP consequence/manifest/AX measured and focused/root gates pass.

## Stop condition and non-goals

Stop with provider-free Accounts opt-in. Do not implement the auth recipe (321), generated app auth code, human-dashboard UI, password/reset flow, App v2, multi-user admin, Social OAuth, email delivery or production rollout.

## Completion report

~~~text
Human policy approval:
Implemented service/schema/REST/MCP:
Atomicity and Project DB guard:
Runtime/provisioning readiness boundary:
No-source/provider/wake proof:
Static consequence and tool/AX measurements:
Focused/full tests:
Docs and deferred provider evidence:
Deviations:
~~~
