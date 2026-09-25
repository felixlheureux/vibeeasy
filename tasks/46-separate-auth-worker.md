# Task 46 — Separate authentication into a dedicated Cloudflare Worker

**Priority:** P0

## Goal

Split the current unified platform Worker into two Cloudflare deployment units without splitting the VibeEasy product domains:

```text
auth Worker     → Better Auth, OAuth/MCP authorization-server endpoints, sessions, discovery/JWKS, sign-in/consent
platform Worker → MCP resource server, REST API, apps, workspace/Sandbox, GitHub, deployments
```

The platform Worker must authenticate MCP access tokens against the dedicated auth Worker using the current supported remote-resource-server mechanism, without HTTP self-fetches back into the platform Worker. Existing authenticated REST behavior must remain correct under the new boundary.

## Why now / dependency

Task 12 is the next real-cloud golden acceptance, but it currently exercises a deployment topology that has proven incorrect for Cloudflare: `apps/platform` serves both the Better Auth authorization server and the MCP resource server, while MCP authentication can resolve authorization-server/JWKS behavior through HTTP as though auth were a separate service.

Land this task before Task 12 so the real-cloud acceptance proves the intended production topology rather than hardening a temporary workaround.

This task supersedes only the **Better Auth ownership** part of `docs/archive/unified-platform-worker-decision-2026-09.md`. The rest of the unified control-plane decision remains intact: the platform Worker still owns REST, MCP resource handling, PostgreSQL-backed product services, GitHub integration, Sandbox development, preview coordination, and deployment workflows.

## Required context

Read only the task-relevant authoritative material before editing:

```text
- AGENTS.md
- docs/README.md
- docs/architecture.md
- docs/code-architecture.md
- docs/platform-infrastructure.md
- docs/local-development.md
- docs/testing.md
- docs/external-dependency-research.md
- docs/resource-naming.md
- docs/doppler-bootstrap.md
- docs/archive/unified-platform-worker-decision-2026-09.md  # historical decision being partially superseded
- tasks/11-mcp-oauth-pages.md
- tasks/12-real-cloud-golden-e2e.md
- tasks/13-standardize-worker-dev-vars.md
- current implementation paths below
```

Cloudflare, Better Auth, OAuth/MCP, Wrangler, cookies/session behavior, and Worker routing are fast-moving external behavior. Follow `docs/external-dependency-research.md` before coding.

## Current implementation / starting map

Inspect these current files/modules first:

```text
- apps/platform/src/http/api.ts                 # currently serves /mcp, /api/auth/*, /.well-known/*, and auth pages in one Worker
- apps/platform/src/http/context.ts             # REST actor resolution currently calls createAuth(...).api.getSession()
- apps/platform/src/mcp/server.ts               # currently constructs Better Auth and wraps MCP with requireMcpAuth(...)
- apps/platform/src/auth/auth.ts                 # Better Auth server construction
- apps/platform/src/auth/options.ts              # MCP/OAuth scopes, resource URL, JWT, CIMD configuration
- apps/platform/src/auth/pages.ts                # sign-in/consent HTTP pages
- apps/platform/auth-schema.config.ts            # Better Auth schema generation entry point
- apps/platform/wrangler.jsonc                   # platform Worker currently owns BETTER_AUTH_SECRET and BETTER_AUTH_URL
- apps/platform/scripts/wrangler-config.mjs      # generated local/deploy Worker configuration
- apps/platform/package.json                     # Better Auth + MCP dependencies and current test commands
- apps/platform/tests/http.integration.test.ts   # current combined discovery/resource/auth boundary assertions
- apps/platform/tests/oauth-pages.integration.test.ts
- tests/cloud/config.ts                          # currently models only one platform origin
- tests/cloud/oauth.ts                           # currently assumes authorization server and /mcp share one base URL
- tests/cloud/mcp.ts
- tests/cloud/golden.cloud.test.ts
- scripts/deploy-platform.mjs                    # currently deploys one platform Worker plus preview ingress
- package.json                                   # auth generation and deploy commands currently target @vibeeasy/platform
- infra/modules/cloudflare-platform/*            # long-lived Cloudflare infrastructure boundary
```

Known-good repository patterns to reuse:

```text
- apps/dispatch/*    # separate Worker package/config/src deployment-unit shape
- apps/preview/*     # separate Worker package/config/src deployment-unit shape
```

Current problem/gap:

```text
The source tree treats Better Auth and the product control plane as one deployable Worker even though OAuth authorization-server/JWKS behavior and MCP resource-server behavior are separate protocol roles.

apps/platform/src/mcp/server.ts currently creates Better Auth inside the MCP resource server and uses requireMcpAuth(auth, ...). apps/platform/src/http/api.ts also exposes Better Auth routes and discovery from the same Worker. In real Cloudflare routing this can force authorization/JWKS resolution through Worker HTTP routing in a way that does not behave like a local Node monolith.

REST authentication is also coupled to createAuth(...).api.getSession() in apps/platform/src/http/context.ts, so simply moving /api/auth/* is insufficient; the implementation must deliberately preserve the REST identity boundary.
```

Paths are starting points, not permission to overwrite newer correct code. Inspect current contents before editing.

## Locked decisions / invariants

These are already decided and should not be re-litigated during implementation:

```text
- Create a dedicated auth Cloudflare Worker deployment unit under apps/auth (or the equivalent current repository-standard app path if the tree has changed before implementation).
- Keep apps/platform as the product control-plane/resource-server Worker. Do not split apps, workspace, Sandbox, GitHub, deployments, or other domains into additional services in this task.
- Keep one monorepo and the existing modular-monolith/domain architecture.
- Keep the existing shared PostgreSQL truth. Do not create a second auth database merely because auth becomes a separate Worker.
- The auth Worker owns Better Auth server endpoints, OAuth authorization/token behavior, authorization-server discovery, JWKS, CIMD behavior, human sessions, and sign-in/consent pages.
- The platform Worker owns /mcp, /v1/*, product/domain authorization, app/workspace access, Sandbox orchestration, GitHub, and deployments.
- Authentication/token validity is not product authorization. workspace/project/deployment authorization remains in platform application services.
- MCP access-token verification in the platform Worker must use the current supported remote-resource-server pattern with explicit stable issuer/resource/audience/JWKS semantics. Do not keep a Better Auth authorization server inside the platform merely to reuse requireMcpAuth(auth, ...).
- MCP token verification must not require a synchronous auth-service/database round trip on every request when the supported JWKS/local-verification path can prove the token.
- Do not solve same-zone Worker routing with global_fetch_strictly_public, a workers.dev-only topology, or another compatibility escape hatch as the permanent architecture.
- Use stable VibeEasy-owned HTTPS service origins for deployed auth and platform roles using the current supported Cloudflare routing mechanism. These are platform service origins, not the post-beta customer custom-domain feature.
- Preserve current OAuth scopes, PKCE/resource binding, sign-in/consent semantics, CIMD safety invariant, and existing public behavior unless verified upstream behavior requires a compatible implementation change.
- Preserve authenticated REST semantics. Moving auth endpoints must not silently make /v1 routes unauthenticated or require the whole Better Auth authorization server to remain embedded in platform.
- BETTER_AUTH_SECRET or equivalent authorization-server signing/session secret must not remain in the platform Worker unless verified current Better Auth session validation absolutely requires it and the task documents why no narrower supported boundary exists.
- Do not change the database schema solely for service separation. A schema change is allowed only if current supported Better Auth behavior proves it necessary.
```

If current upstream behavior invalidates a listed mechanism, preserve the underlying product invariant and use the current supported mechanism.

## Implementation decisions still open

These may be chosen by the implementing agent using current code/research:

```text
- exact stable auth/platform hostnames per environment, consistent with docs/resource-naming.md and current Cloudflare/DNS ownership
- exact current Better Auth remote resource-server helper/API name (at task authoring, research indicated createMcpProtectedRequestHandler or its current equivalent)
- exact narrow shared package/module, if any, for scope constants or auth contracts that both Workers genuinely need
- exact supported mechanism for platform REST session/identity verification after auth-server extraction; prefer a narrow locally verifiable/session capability and avoid a network hot path when current Better Auth supports one
- whether a narrow Service Binding is useful for a non-hot-path internal auth operation; it must not become a generic service RPC layer
- exact deployment-script split/naming, provided one command can deterministically deploy the required auth + platform topology for an environment
```

Do not put major product/architecture decisions here unless the task is explicitly a research/design task.

## Scope

This task includes:

```text
- create the dedicated auth Worker deployment unit
- move Better Auth server/routes/pages/discovery ownership out of apps/platform
- make apps/platform a true MCP resource server against the auth issuer/JWKS
- preserve secure authenticated REST actor resolution across the new service boundary
- split Worker secrets/vars so each deployable receives only what it needs
- update local/deploy Wrangler configuration and generated Worker types
- update deployment tooling for auth + platform ordering and configuration
- update cloud acceptance configuration/helpers to model separate auth and platform origins
- add focused local/runtime/integration tests for the service boundary
- add real-cloud evidence that OAuth on auth origin produces a token accepted by /mcp on platform origin
- update active architecture/infrastructure/local-development/configuration docs to the implemented boundary
```

### Expected to change

```text
- apps/auth/**
- apps/platform/src/auth/** (move/remove server ownership as appropriate)
- apps/platform/src/http/api.ts
- apps/platform/src/http/context.ts
- apps/platform/src/mcp/server.ts
- apps/platform/wrangler.jsonc
- apps/platform/scripts/wrangler-config.mjs
- apps/platform/package.json
- apps/platform/tests/** auth/MCP/HTTP boundary tests
- tests/cloud/config.ts
- tests/cloud/oauth.ts
- tests/cloud/mcp.ts
- tests/cloud/golden.cloud.test.ts
- scripts/deploy-platform.mjs or a clearly named replacement deployment orchestrator
- package.json
- pnpm-lock.yaml
- pnpm-workspace.yaml only if current workspace globs do not already include apps/auth
- generated Worker type files/config artifacts according to current repository policy
- active docs named in Documentation impact
```

### May change if required

```text
- packages/db/** for import/schema ownership wiring, but not a service-split-driven schema redesign
- packages/protocol/** only if a genuinely public auth/resource contract belongs there
- infra/modules/cloudflare-platform/** and environment modules for stable service routing/DNS resources if those are infrastructure-owned today
- doppler-template.yaml / docs/doppler-bootstrap.md for auth-specific secret/config ownership
- tests/cloud/preflight.ts
```

### Do not change in this task

```text
- apps/dispatch production request semantics
- Workers for Platforms customer-script behavior
- Sandbox/container architecture beyond configuration needed to keep platform deployable
- app/workspace/deployment domain semantics
- public MCP tool schemas unrelated to authentication
- OAuth scope meaning
- closed-beta admission/personal-workspace product behavior owned by Task 24
- D1 preview/production work owned by Tasks 36/31
- customer custom domains
- unrelated framework/dependency upgrades
```

## External research questions

Before coding, verify the current pinned implementation and official upstream answer to:

```text
1. For the pinned Better Auth/@better-auth/mcp versions, what is the supported pattern for a remote MCP resource server validating access tokens issued by a separate Better Auth authorization server? Confirm issuer, resource/audience, JWKS URL, protected-resource metadata, WWW-Authenticate, caching, and rotation behavior from official docs/source/types.
2. After moving the authorization server to another origin, what exact Better Auth URL/basePath and OAuth metadata must remain stable for authorization, token exchange, PKCE, resource binding, CIMD/DCR compatibility, and JWKS discovery?
3. How does the pinned Better Auth version support secure session validation from a separate resource server? Determine the narrowest supported design that preserves current REST authentication without embedding authorization-server HTTP ownership in apps/platform or adding an unnecessary network/database hot path.
4. What are Cloudflare's current rules for same-zone Worker fetches, Custom Domains/routes, Service Bindings, Worker-to-Worker calls, and workers.dev? Confirm which routing design is supported for a public auth issuer/JWKS consumed by the platform Worker.
5. What Wrangler configuration is currently supported for the chosen auth/platform public origins, generated types, secrets, Hyperdrive, and local multi-Worker development?
6. What cookie Domain/SameSite/Secure/origin behavior applies to the current sign-in/consent/session flow when auth moves to its own origin? Prove the selected flow rather than assuming browser cookie sharing.
```

Record concise implementation consequences before editing.

Do not research broadly without tying findings to a task decision.

# Implementation playbook

Follow this order unless current code proves a step is already correctly implemented.

## Milestone 1 — Establish the auth deployment unit and canonical service contract

### Deliverable

A dedicated auth Worker can run independently and owns the current Better Auth authorization-server behavior without importing platform business domains.

### Implementation direction

```text
1. Inspect pinned Better Auth/Cloudflare behavior and write down the implementation-relevant conclusions.
2. Create apps/auth using the repository's existing Worker package/config/src conventions.
3. Move Better Auth construction/options/pages/schema-generation ownership to the auth deployment unit or to the narrowest shared module justified by two consumers.
4. Keep the shared @vibeeasy/db adapter/PostgreSQL truth; do not fork auth persistence.
5. Give auth only its required secrets/vars/bindings and a minimal health route if current deployment conventions require one.
6. Preserve current auth/OAuth pages, scopes, CIMD safety behavior, discovery, and JWKS behavior.
7. Add focused auth Worker tests before removing the old platform routes.
```

### Expected touch points

```text
- apps/auth/**
- apps/platform/src/auth/**
- apps/platform/tests/oauth-pages.integration.test.ts or migrated equivalent
- package.json
- pnpm-lock.yaml
```

### Validate before continuing

```bash
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm --filter @vibeeasy/auth test
```

If the final package name differs, use the equivalent focused commands.

Also assert:

```text
- auth Worker serves the expected authorization-server discovery/JWKS/auth endpoints and pages
- auth Worker does not own /mcp or /v1 product routes
- auth tests use the existing real PostgreSQL integration-test policy where persistence behavior is under test
```

**Gate:** if this milestone is red, fix it before starting Milestone 2 unless current tooling requires a documented temporarily non-compiling move sequence.

## Milestone 2 — Turn platform into a true resource/control server

### Deliverable

`apps/platform` no longer serves Better Auth authorization-server routes and `/mcp` validates auth-issued tokens across the service boundary using the current supported remote-resource-server mechanism.

### Implementation direction

```text
1. Remove /api/auth/*, authorization-server /.well-known/* ownership, and sign-in/consent page routing from platform.
2. Replace requireMcpAuth(createAuth(...), ...) with the current supported remote-resource-server validator using explicit canonical issuer/resource/audience/JWKS configuration.
3. Keep MCP claims → actor/scopes mapping and all product authorization in platform.
4. Preserve correct protected-resource metadata/WWW-Authenticate behavior for /mcp. Do not accidentally move resource metadata to the wrong protocol role if the current MCP/OAuth specs require it on the resource server.
5. Remove Better Auth server dependencies/secrets from platform that are no longer needed.
6. Add negative tests for missing/invalid/expired/wrong-issuer/wrong-resource tokens at the correct boundary where supported by the current library.
```

### Expected touch points

```text
- apps/platform/src/http/api.ts
- apps/platform/src/mcp/server.ts
- apps/platform/wrangler.jsonc
- apps/platform/package.json
- apps/platform/tests/http.integration.test.ts
- apps/platform/tests/mcp-tools.test.ts or a focused auth-boundary test
```

### Validate before continuing

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
```

Also assert:

```text
- /mcp challenges unauthenticated callers correctly
- a token from the configured auth issuer is accepted when valid
- wrong issuer/resource/audience/signature is rejected
- platform no longer exposes Better Auth authorization-server endpoints/pages
```

**Gate:** fix failures before continuing.

## Milestone 3 — Preserve REST identity without rebuilding the auth monolith

### Deliverable

Authenticated `/v1/*` routes still derive a trustworthy VibeEasy actor after Better Auth server ownership leaves platform.

### Implementation direction

```text
1. Replace the current createAuth(...).api.getSession() coupling in http/context.ts with the narrow current-supported session/resource-server mechanism selected during research.
2. Keep identity derivation separate from AppsService/product authorization.
3. Do not make every MCP request synchronously call auth; MCP remains locally verifiable from issuer/JWKS.
4. If browser/session REST verification legitimately requires a narrow auth service call or shared verifier, expose only that capability rather than a generic internal auth RPC surface.
5. Ensure cookies/tokens are never forwarded to unrelated provider/runtime boundaries.
```

### Expected touch points

```text
- apps/platform/src/http/context.ts
- apps/platform/src/http/api.ts
- apps/platform/tests/http.integration.test.ts
- apps/auth/** only for a narrow supported identity/session capability if required
```

### Validate before continuing

```bash
corepack pnpm --filter @vibeeasy/platform test:integration
```

Also assert:

```text
- unauthenticated /v1 routes remain 401
- authenticated REST identity resolves to the same user semantics as before the split
- domain authorization remains in platform services
```

**Gate:** fix failures before continuing.

## Milestone 4 — Deploy two Workers with least-privilege configuration

### Deliverable

Development and production deployment tooling can configure and deploy auth + platform as separate Cloudflare Workers with stable service origins and least-privilege secrets/bindings.

### Implementation direction

```text
1. Split generated Wrangler configuration/env ownership so auth receives Better Auth secrets/database access and platform receives only the auth public-verification configuration it needs.
2. Preserve platform-only bindings: Sandbox container/DOs, GitHub credentials, preview/sandbox configuration, and other control-plane capabilities.
3. Give auth shared PostgreSQL/Hyperdrive access only if required by Better Auth persistence; do not give it GitHub, Sandbox, dispatch, or deployment capabilities.
4. Update deployment orchestration so required infrastructure is resolved once and auth/platform are deployed deterministically in a documented order.
5. Configure stable VibeEasy-owned HTTPS service origins using the current supported Cloudflare mechanism verified during research.
6. Regenerate/check Worker environment types according to Task 23 conventions.
7. Do not use global_fetch_strictly_public as the architectural fix.
```

### Expected touch points

```text
- apps/auth/wrangler.jsonc
- apps/auth/scripts/** if needed
- apps/platform/wrangler.jsonc
- apps/platform/scripts/wrangler-config.mjs
- scripts/deploy-platform.mjs or replacement
- package.json
- doppler-template.yaml as required
- infra/** only if stable routing/DNS is infrastructure-owned
```

### Validate before continuing

```bash
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm docs:check
```

Also assert:

```text
- auth deployment configuration contains no GitHub/Sandbox/Workers-for-Platforms capability
- platform no longer receives the authorization-server secret unless research proves a narrow unavoidable session-validation need and documents it
- local development has an explicit way to run both origins without collapsing them back into one Worker
```

**Gate:** fix failures before continuing.

## Milestone 5 — Prove the boundary in real Cloudflare before Task 12

### Deliverable

A focused real-cloud auth/MCP smoke proves the new topology before the larger Task 12 development-loop acceptance runs.

### Implementation direction

```text
1. Change cloud-test config to carry distinct authUrl and platformUrl origins.
2. Make OAuth helpers perform sign-up/sign-in/authorization/consent/token exchange against authUrl while binding the token to the platform /mcp resource.
3. Send MCP requests to platformUrl.
4. Verify authorization-server discovery/JWKS on authUrl and protected-resource metadata/challenge behavior on the correct platform resource URL.
5. Verify platform does not serve the auth endpoints and auth does not serve /mcp.
6. Exercise at least one successful authenticated MCP tools/list or existing minimal MCP call using a token minted by auth.
7. Keep the full Sandbox/HMR/checkpoint/destructive-recovery sequence in Task 12; this milestone only proves the new auth/resource topology needed for it.
```

### Expected touch points

```text
- tests/cloud/config.ts
- tests/cloud/oauth.ts
- tests/cloud/mcp.ts
- tests/cloud/preflight.ts if required
- tests/cloud/golden.cloud.test.ts or a smaller dedicated cloud auth-boundary test according to docs/testing.md
```

### Validate before continuing

```bash
corepack pnpm test:cloud
```

If the cloud suite has a focused selector after Task 41/current test conventions, run the smallest real-cloud auth-boundary target first, then the configured cloud command required by this task.

Also assert:

```text
- auth-origin OAuth → platform-origin MCP succeeds in real Cloudflare
- no Worker self-fetch/1042-style topology failure occurs
- skipped/unconfigured provider evidence is reported as unavailable, not passed
```

**Gate:** fix product/config failures before declaring the service split complete. External account/credential unavailability must be reported accurately.

# Cross-cutting implementation rules

```text
- Keep the split at the deployment/protocol boundary; do not turn VibeEasy into a microservice mesh.
- Product application services remain authoritative for product authorization.
- Auth owns identity/authorization-server semantics; platform consumes the narrow identity/token contract it needs.
- Share code only when it expresses one stable contract used by both Workers; do not create a generic shared dumping-ground package.
- No raw process.env outside existing typed/generated configuration seams.
- No public provider IDs or new agent parameters introduced by this task.
- No network call on the MCP happy path solely to ask auth whether a cryptographically verifiable access token is valid.
- Secrets/bindings are least privilege per Worker.
- Keep deterministic local repository checks free of required external SaaS/network access; real Cloudflare evidence stays in the explicit cloud tier.
```

# Failure / recovery cases to implement

```text
- auth issuer/JWKS is unavailable or misconfigured: platform fails authentication closed rather than bypassing verification
- token has wrong issuer/resource/audience/signature or is expired: /mcp rejects it without invoking tools
- token has valid identity but insufficient scope: existing tool authorization remains denied
- unauthenticated REST request: remains 401 after extraction
- stale/misconfigured auth/platform origins: startup/config/preflight fails clearly rather than silently falling back to the wrong Worker
- auth Worker deploy succeeds but platform deploy fails: deployment command reports partial state clearly and is safe to rerun
- platform deploy succeeds against an incompatible/missing auth origin: smoke/preflight catches it before Task 12 is considered runnable
- session/cookie attributes incompatible with the auth origin: focused browser/HTTP tests prove the failure instead of weakening cookie security
```

# Tests

Add/adjust the smallest tests that prove the behavior at the correct boundary.

Required focused coverage:

```text
- auth Worker routing: auth/discovery/JWKS/pages present, product/MCP routes absent
- platform routing: /mcp and /v1 present, authorization-server endpoints/pages absent
- MCP accepts a valid auth-issued token and rejects invalid issuer/resource/audience/signature/expiry as supported by the pinned stack
- MCP insufficient-scope behavior remains correct
- REST unauthenticated 401 remains correct
- REST authenticated actor/session behavior remains correct using the selected separate-service mechanism
- configuration/secrets tests or generated-type checks prove each Worker receives only required bindings
- cloud helper uses distinct authUrl/platformUrl and resource binds to platform /mcp
- real Cloudflare smoke proves auth-origin OAuth → platform-origin MCP
```

Follow `docs/testing.md` for tier/folder/secrets/network conventions.

# Verification ladder

Run in this order so failures remain local and diagnosable:

```bash
# 1. focused auth tests
corepack pnpm --filter @vibeeasy/auth test

# 2. affected platform tiers
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm --filter @vibeeasy/platform test:runtime

# 3. generated Worker/config/type checks
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm --filter @vibeeasy/platform typecheck

# 4. full deterministic repository gate
corepack pnpm check
```

If the final auth package exposes different focused script names, use their documented equivalents and report them exactly.

Real cloud/provider evidence, separately:

```bash
corepack pnpm test:cloud
```

A skipped/unconfigured external suite is **not** a pass; report it accurately.

# Documentation impact

Update active docs whose durable implemented contract changes:

```text
- docs/architecture.md                 # auth Worker vs platform/control-plane ownership
- docs/code-architecture.md            # deployment boundary and allowed dependency direction if represented there
- docs/platform-infrastructure.md      # two Worker service origins/deployment topology
- docs/local-development.md            # running/testing separate auth + platform origins
- docs/doppler-bootstrap.md            # secret/config ownership if names or deployment commands change
- docs/resource-naming.md              # only if new canonical auth/platform resource/domain names need durable rules
- docs/README.md                       # only if documentation ownership/index entries require adjustment
```

`docs/archive/unified-platform-worker-decision-2026-09.md` is historical context. Do not rewrite it as though it had never existed. If repository documentation policy supports supersession markers, add only the minimal pointer necessary; active docs must describe the new implemented contract.

Task 12 must remain the next real-cloud development-loop acceptance after this task and should consume the new two-origin topology rather than reintroducing the unified auth Worker.

# Acceptance criteria

The task is complete only when all applicable statements are observably true:

- [ ] `apps/auth` (or the repository-standard equivalent) is an independently deployable Cloudflare Worker owning Better Auth authorization-server/session/discovery/JWKS/pages behavior;
- [ ] `apps/platform` no longer serves Better Auth authorization-server endpoints or auth pages;
- [ ] `/mcp` remains on platform and verifies access tokens using the current supported remote-resource-server issuer/resource/JWKS contract;
- [ ] valid auth-issued tokens work against platform `/mcp`, and invalid issuer/resource/audience/signature/expiry fail closed;
- [ ] authenticated REST actor resolution remains correct without silently embedding the full authorization-server route surface back into platform;
- [ ] product authorization remains in platform application services;
- [ ] auth and platform use the existing shared PostgreSQL truth without introducing a service-split-only second database;
- [ ] Worker secrets/bindings are split by least privilege and platform does not retain `BETTER_AUTH_SECRET` or equivalent unless the completion report documents a verified current-library requirement;
- [ ] deployed auth/platform roles have stable VibeEasy-owned HTTPS origins using current supported Cloudflare routing, not a `workers.dev`/`global_fetch_strictly_public` architectural workaround;
- [ ] local development can run and test both service roles explicitly;
- [ ] cloud acceptance configuration models separate auth and platform origins;
- [ ] a focused real-cloud smoke proves auth-origin OAuth → platform-origin MCP before Task 12;
- [ ] focused validation is green;
- [ ] `corepack pnpm check` is green unless explicitly exempted;
- [ ] required provider/cloud evidence passed or is reported accurately as unavailable/failed;
- [ ] docs impact is handled and active architecture docs describe the new boundary;
- [ ] obsolete platform-owned auth route/server path owned by this task is removed;
- [ ] no unrelated cleanup is included.

# Stop condition

Stop when the acceptance criteria are proven.

Do **not** continue with opportunistic refactors, unrelated dependency upgrades, new service abstractions, or adjacent closed-beta feature work.

If additional work is valuable but not required, report it as a follow-up instead of implementing it silently.

# Non-goals

```text
- No general microservices migration.
- No separate auth database.
- No new identity provider/product login redesign.
- No change to VibeEasy MCP tool/product semantics beyond the auth/resource boundary.
- No generic service bus/RPC framework.
- No split of apps, IDE, Sandbox, GitHub, deployment, or preview domains into new services.
- No Task 24 closed-beta admission/personal-workspace implementation.
- No full Task 12 Sandbox/HMR/checkpoint golden-loop work beyond the focused auth-boundary cloud smoke required here.
- No customer custom-domain feature.
- No dependency upgrades unless current supported behavior forces a minimal, documented upgrade for this boundary.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
