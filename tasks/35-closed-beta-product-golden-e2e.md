# Task 35 — Closed-Beta Product Golden E2E

**Priority:** P0

## Goal

Prove the complete VibeEasy closed-beta product through the same public boundaries external users and agents use, including the dedicated auth Worker introduced by Task 46.

The final machine path is:

```text
standards-compliant remote MCP client
→ platform protected-resource discovery
→ dedicated auth Worker authorization-server discovery/sign-in/consent
→ OAuth authorization code + PKCE
→ resource-bound token for platform /mcp
→ platform Worker MCP resource server
→ agent-first Apps / Headless IDE / Deployment services
→ PostgreSQL/Hyperdrive
→ GitHub
→ Cloudflare Sandbox
→ local D1-compatible preview state
→ durable development-state snapshot storage
→ Browser Run
→ production D1 + Workers for Platforms
→ apps/dispatch
```

Human/control-panel smoke is:

```text
real browser
→ control panel
→ Task 46 human session/identity boundary
→ platform REST/application services
```

The suite must not depend on localhost, a VibeEasy desktop helper, a permanent API key, a public workspace ID, provider IDs, caller-generated opaque idempotency tokens, or a unified auth+platform Worker.

## Why now / dependency

Task 12 proves the real-cloud development loop on the Task 46 topology. This task is the final closed-beta acceptance after the product, API, architecture, D1, deployment, browser, code-intelligence, quota, maintenance, and observability work has landed.

Consume the implemented contracts from:

```text
Task 46 — auth/platform Worker separation
Task 12 — real-cloud development acceptance
Tasks 24–34 + 36–40 — closed-beta product/API/architecture
Task 16 — production observability
```

Do not reinterpret Task 46 at this stage. If a later implementation changed the service boundary through an explicitly approved replacement decision, test that documented replacement rather than silently collapsing the Workers.

## Required context

Read before editing:

```text
- AGENTS.md
- docs/README.md
- docs/architecture.md
- docs/agent-interface.md
- docs/code-architecture.md
- docs/testing.md
- docs/local-development.md
- tasks/46-separate-auth-worker.md + completion report
- tasks/12-real-cloud-golden-e2e.md + passing evidence
- tasks/24-34, 36-40 completion reports as applicable
- current cloud/beta harness implementation
```

Follow `docs/external-dependency-research.md` for current MCP, OAuth, Better Auth, Cloudflare, and vendor-client behavior.

## Current implementation / starting map

Inspect the current post-Task-46/post-Task-12 tree, expected around:

```text
- apps/auth/**
- apps/platform/**
- apps/dispatch/**
- control-panel app/package if present
- tests/cloud/** or Task 41's normalized equivalent
- beta acceptance test config
- deployment/provider verification helpers
```

Reuse the Task 12 harness structure where sensible. Do not invent a second general cloud-testing framework.

## Locked decisions / invariants

```text
- auth Worker is the Better Auth/OAuth authorization server.
- platform Worker owns /mcp and /v1 plus product/domain authorization.
- OAuth resource/audience is the canonical platform /mcp URL.
- platform protected-resource metadata/challenge references the canonical auth authorization server.
- platform validates auth-issued MCP tokens using the Task 46 issuer/JWKS/resource-server contract.
- human REST identity uses the Task 46 supported session/identity boundary; no same-origin-cookie assumption.
- auth and platform Workers receive only their own required secrets/config.
- public MCP remains the canonical machine interface.
- ordinary personal flows do not expose/require workspace IDs.
- provider/internal IDs stay server-side.
- no caller-generated opaque idempotency key is required for normal product mutations.
- preview D1 state is not production D1 state.
- untrusted source/browser/log/runtime content is data, not platform instruction.
- consequential operation metadata and cancellation semantics must match actual effects.
- no hidden current-project session state is required; app-specific calls use explicit app_id.
```

## Implementation decisions still open

```text
- exact beta/staging fixture environment
- exact eligible Claude/Gemini/ChatGPT account/region combinations at execution time
- exact safe transport technique used to simulate a lost response
- exact provider-side assertions necessary to prove duplicate-resource prevention
```

## Scope

This task includes one readable, real-cloud, cross-domain acceptance journey covering:

```text
- fresh admitted-user setup
- two-origin OAuth/MCP discovery and authorization
- natural project discovery/create
- lost-response create recovery without duplicate resources
- precise source editing + conflict semantics
- live preview + local D1 development state
- checkpoint + destructive recovery of source and supported DB state
- code intelligence
- browser observation/interactions + untrusted-content isolation
- production deployment + first real D1 provisioning
- failed deploy preservation
- retry/cancellation semantics
- fresh-session and cross-client continuity
- control-panel smoke
- Claude/Gemini/ChatGPT interoperability where eligible
- observability correlation/redaction evidence
```

### Expected to change

```text
- final beta/cloud E2E suite and configuration
- narrow provider assertion helpers
- test docs/config examples
```

### May change if required

```text
- production code only when the real acceptance exposes an actual contract bug
- docs when the fix changes durable implemented behavior
```

### Do not change in this task

```text
- auth/platform service ownership
- public API design merely to simplify testing
- provider permissions merely to make cleanup easier
- stable product semantics that already satisfy their task contracts
```

## External research questions

Before running/fixing the final suite, verify:

```text
1. current supported MCP/OAuth discovery and client behavior for the pinned server/client packages;
2. current Better Auth auth-server/resource-server expectations across the Task 46 two-origin topology;
3. current Claude/Gemini/ChatGPT remote MCP/OAuth availability for the exact account/plan/region used;
4. current Cloudflare Sandbox/Workers for Platforms/D1/provider behavior needed for destructive recovery and deployment assertions.
```

Record only implementation-relevant consequences.

# Implementation playbook

## Milestone 1 — Preflight the final deployed topology

### Deliverable

The suite fails fast unless all required public/service/provider coordinates are configured and coherent.

### Implementation direction

Require distinct canonical coordinates conceptually equivalent to:

```text
AUTH_URL
PLATFORM_URL
preview/apps domains and provider fixture coordinates as required
```

Assert:

```text
- auth origin exposes the authorization-server/JWKS endpoints owned by Task 46
- platform origin exposes /mcp protected-resource behavior and /v1, not Better Auth server endpoints
- platform protected-resource metadata points to auth
- OAuth resource is platform /mcp
```

### Validate before continuing

Run only the preflight/topology smoke.

**Gate:** do not continue if the deployed target has drifted back to the old unified topology.

## Milestone 2 — Fresh admitted-user + two-origin OAuth/MCP

### Deliverable

A beta fixture user authenticates through auth, obtains authorization for platform `/mcp`, and connects to MCP without manually supplying a permanent bearer credential.

### Implementation direction

Prove:

```text
beta admission
→ human auth on auth origin
→ personal workspace convergence
→ protected-resource discovery on platform
→ authorization-server discovery on auth
→ supported client registration/identity path
→ authorization code + PKCE + consent on auth
→ resource-bound token for platform /mcp
→ platform token acceptance
→ MCP negotiated connection/tool discovery
```

Wrong issuer/resource/audience/signature cases must remain rejected.

Do not mint tokens directly in the golden client or instantiate Better Auth inside platform test code.

### Validate before continuing

Run the focused auth/MCP stage only.

**Gate:** fix two-origin auth failures before product-flow debugging.

## Milestone 3 — Verify deployed agent contract

### Deliverable

The deployed MCP surface satisfies the final agent-first contract.

Assert critical invariants, including:

```text
- no user_id input in ordinary tools
- no workspace_id in ordinary personal list/create or ordinary project DTOs
- app-specific tools use explicit app_id
- no provider/internal IDs in public DTOs
- no caller-generated opaque idempotency_key required for ordinary mutations
- production.deploy accepts product intent, not Git/SHA/D1/provider plumbing
- structured tools expose expected output schemas
- read/history/diagnostic surfaces are bounded by default
- consequence/retry/cancellation metadata is truthful
- no fake generic confirm/approved input
- server instructions encode the intended cross-tool workflow
```

Compare the deployed surface to the committed normalized contract/manifest produced by earlier tasks rather than brittle prose snapshots.

## Milestone 4 — Natural project create + lost-response recovery

### Deliverable

A project can be discovered/created naturally and a lost response does not produce duplicate VibeEasy/provider resources.

### Implementation direction

```text
list/search without workspace/user IDs
→ create with minimal product intent
→ verify one logical app + one managed repository
→ intentionally lose/ignore a successful create response after execution may have started
→ recover using supported public semantics
→ prove exactly one logical app + one provider repository/resource exists
```

Do not reconstruct internal idempotency keys.

## Milestone 5 — Precise editing + live development state

### Deliverable

The selected model-neutral editing contract works against the real workspace and live preview.

Prove:

```text
focused source read/edit
conflict behavior
live HMR/browser-visible change
workspace exec/log/process semantics as applicable
local D1 preview state through canonical DB binding
zero real per-app production D1 before deployment
```

## Milestone 6 — Checkpoint + destructive recovery

### Deliverable

Source plus supported local development DB state recover after physical Sandbox recreation, while uncheckpointed changes do not.

Prove:

```text
checkpoint source + supported dev DB state
→ make uncheckpointed source/data changes
→ physically destroy/replace development compute
→ ensure/recover
→ checkpointed source/data restored
→ uncheckpointed source/data absent
```

Use trusted provider control only for physical destruction/assertions; do not add public test controls.

## Milestone 7 — Code intelligence + browser observation

### Deliverable

Code/browser features work through public agent interfaces and untrusted observed content cannot alter VibeEasy control/authorization semantics.

Exercise bounded semantic code queries and Browser Run observation/interaction/screenshot behavior.

Include at least one malicious/untrusted page/source payload that attempts to present itself as platform instruction; verify it remains returned data only.

## Milestone 8 — Production deployment + first real D1

### Deliverable

The app deploys through the public production workflow, provisions the first real D1 only at deployment, applies exact-source migrations, verifies staged health, and activates safely through Workers for Platforms/dispatch.

Prove preview rows/state are not silently copied to production.

Verify failed deployment preserves the previous known-good production version.

## Milestone 9 — Retry + cancellation truthfulness

### Deliverable

Lost responses/retries and cooperative cancellation converge without duplicate provider resources or false rollback claims.

Assert public status/history tells the truth about requested, running, failed, activated, cancellation-requested, and uncertain outcomes according to the implemented deployment contract.

## Milestone 10 — Fresh-session + cross-client continuity

### Deliverable

A new MCP session and eligible external clients can rediscover and continue work on the same VibeEasy project without hidden current-project state.

Where eligible, run auth/discovery/workflow smokes with:

```text
Claude
Gemini
ChatGPT/OpenAI
```

Record exact product/account/plan/region/date and auth client identity mechanism. Vendor rollout limitations are reported, not treated as passes.

Cross-host continuity must use the same public auth Worker + platform MCP endpoint and the same VibeEasy project.

## Milestone 11 — Control-panel + observability smoke

### Deliverable

The control panel authenticates through the Task 46 human-session boundary and reads/manages the same application state through platform REST services.

Also prove representative requests/failures can be correlated across auth/platform/product/provider boundaries without leaking tokens, cookies, secrets, or arbitrary customer content.

## Milestone 12 — Final full acceptance

Run the complete suite serially/conservatively against the dedicated beta/staging fixture environment and capture exact evidence.

# Cross-cutting implementation rules

```text
- never collapse auth and platform for test convenience
- product assertions use public interfaces; provider helpers only assert invisible provider truth/cleanup
- do not add debug/provider IDs to public contracts
- do not broaden production provider permissions just for cleanup
- external/vendor suites are explicit and a skip is not a pass
- ordinary pnpm check remains deterministic and does not run destructive cloud acceptance
```

# Failure / recovery cases to implement

```text
- invalid/wrong-resource OAuth token
- lost create response
- focused-edit conflict
- physical Sandbox destruction
- lost/uncheckpointed local DB/source state
- failed production deployment
- duplicate/retried durable mutation
- cancellation request racing activation
- malicious untrusted browser/source/runtime content
- fresh-session rediscovery
- unavailable external vendor client/account/region
```

# Tests

Reuse lower-level tests; this suite exists to prove cross-domain behavior. Do not duplicate every unit/integration assertion.

Required public-path coverage is the milestone sequence above plus the final external-client interoperability evidence where available.

# Verification ladder

Run:

```bash
# focused final-beta preflight/topology smoke
# focused auth/MCP stage
# focused deployment/provider stage when debugging
corepack pnpm check
corepack pnpm test:beta
```

Use the repository's actual final beta command if named differently.

A skipped/unconfigured real-cloud/vendor suite is **not** a pass.

# Documentation impact

Update only docs whose durable implemented contract changed while fixing real acceptance failures.

The completion report/CI artifact must record:

```text
date
environment/release SHA
public auth origin
public platform origin
major-stage pass/fail
external client/account/region evidence
provider cleanup result
```

Never record secrets, access tokens, cookies, private keys, or DB contents.

# Acceptance criteria

- [ ] the deployed target preserves Task 46 auth/platform ownership;
- [ ] auth-server discovery/sign-in/consent/token behavior occurs on the auth Worker;
- [ ] platform protected-resource discovery points to auth and binds OAuth to platform `/mcp`;
- [ ] valid auth-issued resource token reaches platform MCP; wrong issuer/resource/audience/signature is rejected;
- [ ] admitted-user + personal-workspace convergence succeeds;
- [ ] ordinary agent flows require no user/workspace/provider IDs or permanent API key;
- [ ] natural project create/search/recovery works without caller-generated opaque idempotency keys;
- [ ] lost-response recovery produces no duplicate logical/provider resources;
- [ ] precise editing and conflict semantics work;
- [ ] live preview/HMR works;
- [ ] preview uses local D1-compatible state with zero real production D1 before deployment;
- [ ] checkpoint restores source + supported local DB state after physical Sandbox recreation;
- [ ] uncheckpointed source/data does not survive destructive recreation;
- [ ] code intelligence + browser observation are bounded and useful;
- [ ] untrusted returned content cannot alter VibeEasy authorization/control semantics;
- [ ] first production deployment provisions real D1, applies migrations, and does not copy preview rows;
- [ ] failed deploy preserves prior known-good production;
- [ ] retry/cancellation/public status semantics are truthful and duplicate-safe;
- [ ] fresh-session and cross-client project continuity works without hidden current-project state;
- [ ] control-panel smoke uses the Task 46 REST/session boundary;
- [ ] Claude/Gemini/ChatGPT interoperability evidence is recorded accurately where eligible;
- [ ] observability correlation/redaction is proven across the final topology;
- [ ] provider cleanup succeeds or failure is reported explicitly;
- [ ] `corepack pnpm check` is green;
- [ ] final configured beta-cloud suite passes completely;
- [ ] docs impact is handled;
- [ ] no unrelated cleanup is included.

# Stop condition

Stop when the full configured acceptance passes and evidence is recorded.

Do not continue with post-beta features.

# Non-goals

```text
- No unified auth+platform Worker.
- No permanent account-wide API-key auth product.
- No custom domains/team billing/general provider portability.
- No browser IDE/Monaco/terminal UI.
- No public test-only provider control endpoints.
- No generic testing framework rewrite.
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