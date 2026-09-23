# Task 32 — Production Deployment Workflow and Public Surface

**Priority: P0 — closed-beta production blocker**

## Goal

Finish the existing deployment domain into a real production path:

```text
checkpointed development source
→ production.deploy
→ advance production-intended source
→ resolve exact SHA
→ clean build
→ provision/migrate standard resources
→ upload/stage Workers for Platforms version + assets/bindings
→ health verify
→ activate production
→ dispatch serves it
```

Do not redesign the deployment service from scratch. The current service already owns durable intent, exact-SHA verification, clean builder/publisher ports, staged verification, activation, and uncertain activation handling.

Follow `docs/agent-interface.md` and `docs/code-architecture.md` for consequence classification, durable-operation ownership, bounded public results, provider-leak prevention, and cancellation semantics.

## Existing service semantics to preserve

The current deployment model already establishes:

```text
deployments.status = queued | building | deploying | succeeded | failed | cancelled
apps.active_deployment_id = currently serving deployment
```

and provider steps happen outside DB transactions.

A failed new deployment must not move `apps.active_deployment_id` away from the previous successful version.

If provider activation may have succeeded but confirmation/persistence fails, do not mark the operation as definitely failed. Leave a reconcilable state.

The existing enum may be extended only if implementation evidence shows an additional durable state is required to model cancellation/reconciliation truthfully; do not add states merely for symmetry.

## 1. Production source transition

Add the product-level `production.deploy` operation that takes an app, not a caller-supplied arbitrary hidden repository/SHA.

Intended flow:

```text
authorize app
→ require durable development checkpoint
→ merge/advance vibeeasy/dev into main using trusted GitHub adapter
→ resolve exact resulting main SHA
→ create durable deployment intent for that SHA
→ start/queue execution
```

The public caller may optionally request deployment of the latest durable checkpoint but should not need to know Git branch names or raw repository identity.

Do not deploy uncheckpointed live workspace files.

Do not let a stale caller-provided SHA bypass the trusted source-transition policy unless a future explicit advanced API is designed for it.

### Merge/conflict behavior

Define the beta behavior if `main` and `vibeeasy/dev` cannot be fast-forwarded/merged cleanly.

Return a canonical source/deployment conflict requiring inspection/user action; do not force-reset either branch and do not lose development history.

## 2. Durable orchestration

Deployment execution is a long-running, provider-backed operation. Use Cloudflare Workflows or the existing approved durable orchestration primitive rather than relying on one request staying alive for build/provision/upload/health/activation.

Add the Workflow binding/class inside `apps/platform`; do not create a separate deployment service.

The public request must return durable deployment identity once intent is safely stored/queued.

Persist the Workflow instance identity on the deployment row where useful for recovery/diagnostics, using the existing schema field.

Workflow steps should be idempotent/resumable and should persist meaningful phase state in PostgreSQL rather than relying only on Workflow internal history.

Protocol-level task/progress state is an adapter over this durable VibeEasy deployment state, never the source of truth.

## 3. Clean exact-SHA builder

Implement the `DeploymentBuilder` with deployment-scoped clean compute.

Cloudflare Sandbox is acceptable build compute if it is a **separate deployment runtime**, not the interactive development workspace.

Build flow:

```text
create clean build compute
→ configure repo-scoped Git access outside container
→ fetch exact SHA
→ checkout detached/exact source
→ corepack/pnpm frozen install
→ canonical build command
→ collect Worker bundle/static asset artifact/migration bundle
→ destroy build compute on success/failure where possible
```

The build must fail if the exact SHA cannot be proven.

Do not build from mutable `main` after resolution.

Do not reuse a dirty dev checkout.

Bound build logs/output and expose useful safe phase errors.

## 4. Build artifact contract

Define a narrow internal artifact type consumed by the publisher.

It should represent what Workers for Platforms upload needs, for example:

```text
compiled Worker module(s)
metadata
static assets/manifest required by the canonical starter
resource binding descriptors from Task 31
source SHA/release metadata
```

Do not make the publisher parse arbitrary repository structure again.

Do not expose provider multipart payload types through the application service.

## 5. Concrete Workers for Platforms publisher

Implement `ProductionPublisher` against the current Workers for Platforms API.

Requirements:

- use canonical production script naming from `packages/protocol`;
- target the configured shared dispatch namespace;
- upload the built Worker and static assets using current supported API semantics;
- attach the standard D1 `DB` binding from Task 31;
- stamp immutable release/source metadata where supported/appropriate;
- stage/update provider state without switching database active pointer prematurely;
- never expose account IDs/API tokens to customer code.

Keep Cloudflare API types inside the deployment/provider adapter.

## 6. Health verification

Before activation, verify the staged candidate using a defined health contract from the app standard.

The starter already exposes:

```text
/health
```

Health check must:

- target the exact staged candidate rather than accidentally checking the old active production route;
- use bounded retries/backoff;
- require an expected successful semantic response/status;
- record safe failure classification;
- not send platform credentials into user code.

If Workers for Platforms API shape makes pre-activation candidate addressing different from the conceptual current `stage(url)` interface, adapt the internal port while preserving the business invariant: **candidate verified before active production changes**.

## 7. Activation + dispatch

Activation must result in:

```text
<canonical app host on apps domain>
→ apps/dispatch
→ canonical user Worker
→ newly verified version
```

The dispatch Worker remains database-free and only performs canonical app host → script resolution.

After provider activation succeeds, update deployment success + `apps.active_deployment_id` transactionally as already intended.

If provider activation outcome is uncertain, leave deployment reconcilable and let Task 34 resolve provider/database state.

## 8. Public REST + MCP surface

Add one application-service path with REST and MCP adapters.

MCP minimum:

```text
production.deploy
production.status or deployments.inspect
production.history or deployments.list
```

Use coherent naming; do not expose Workflow/provider concepts.

`production.deploy` description must tell agents:

```text
- deploys durable checkpointed source, not dirty workspace state
- operation is asynchronous/durable
- returns deployment identity/status
- previous production remains serving when a pre-activation deploy fails
```

REST should support the same semantics for control panel/future clients.

Add `deployments:read` scope only if read operations cannot cleanly fit an existing safe scope; keep permission model understandable.

Every deployment tool must use Task 40's typed consequence/retry metadata. `production.deploy` is a `PRODUCTION_WRITE`, not an ordinary development mutation.

Do not add `confirm: true`, `approved: true`, or similar caller-controlled fields to represent human approval. Host/user approval, when desired, belongs outside the deployment intent payload.

## 9. Deployment resource/results

Public deployment state should be human/agent useful and bounded:

```text
id
app_id
status
created_at/started_at/finished_at
production_url when available
current/active boolean or separate production summary derived authoritatively
safe error { code, detail, error_id? }
```

History/list endpoints must use the canonical bounded pagination/result conventions from Tasks 38/40.

Do not expose:

```text
raw source SHA in ordinary UI unless diagnostically useful
repository identity
Workflow instance ID
Cloudflare worker/version IDs
account/namespace IDs
provider payloads
```

Raw SHA may remain in advanced REST/internal evidence where architecture already treats it as a deployment invariant, but it should not be required for normal agent interaction.

## 10. Cancellation is intent to stop, never rollback

Support cancellation only where the chosen orchestration/provider APIs can model the outcome truthfully.

The invariant is:

```text
cancel requested
≠ operation never happened
≠ prior side effects rolled back
≠ provider activation definitely did not occur
```

At minimum queued/not-started deployments may be cancellable if the durable orchestrator can prevent execution reliably.

For running work, a cancellation request is cooperative: stop future phases where safe, but preserve any already-completed provider/resource effects and the truthful durable deployment state.

If cancellation races with provider upload/activation/completion:

```text
→ do not mark a deployment cancelled merely because cancel was requested
→ determine/reconcile actual provider outcome
→ preserve previous active deployment unless successful activation truly occurred
```

If the implementation needs an intermediate durable state such as `cancel_requested` or `reconciling`, add it only when it reflects a real persisted state transition and update migrations/contract tests accordingly.

If honest cancellation cannot be supported for a running phase, leave that phase non-cancellable in the beta rather than fabricating semantics.

Protocol/MCP Tasks cancellation, if supported, adapts onto this VibeEasy deployment model. It never becomes the authoritative cancellation state.

## 11. Failure semantics

Define stage-specific internal telemetry while mapping external failures to stable VibeEasy codes.

Distinguish internally:

```text
source transition
build/install
migration/resource
upload/stage
health verification
activation
reconciliation-needed
```

The public error should be safe and actionable without containing provider response bodies.

A build/migration/upload/health failure before activation:

```text
→ deployment failed
→ previous active production remains live
```

An uncertain activation or cancellation/provider race:

```text
→ do not lie
→ preserve durable reconciliation-needed state
→ Task 34 resolves it
```

## 12. Tests

PostgreSQL integration tests:

- public deploy uses authorized app and durable source transition;
- exact resulting SHA is persisted once;
- idempotency retries return same deployment;
- different payload/intent conflicts correctly;
- failed pre-activation execution does not move active pointer;
- activation + DB success updates deployment/pointer atomically;
- activation unknown outcome does not become false failed state;
- deployment history is app-authorized, ordered, and bounded/paginated;
- concurrent deployments respect Task 30 guardrails;
- queued cancellation prevents execution when the contract says it can;
- cancellation requested during running work never fabricates rollback/cancelled completion;
- cancellation racing with activation remains reconcilable until actual outcome is established.

Provider/build contract tests:

- exact-SHA clean build from managed repo;
- frozen install/build of canonical starter;
- Workers for Platforms upload including static assets and D1 binding;
- candidate health verification;
- dispatch route serves activated worker;
- broken candidate preserves previous live deployment;
- provider cancellation/termination behavior is tested where the beta exposes running cancellation.

Do not rely solely on mocked `DeploymentBuilder`/`ProductionPublisher` for completion.

## 13. Real production acceptance

Add/extend explicit cloud test coverage for:

```text
create/checkpoint fixture
→ production.deploy through public MCP
→ wait/poll through public status
→ real clean build
→ real D1 migration/binding
→ real Workers for Platforms upload
→ health verify
→ dispatch URL returns expected app
→ persist/read D1 data
→ create intentionally broken next checkpoint/deploy
→ deployment fails before activation
→ previous production URL/version still works/data remains
```

If running cancellation is exposed, add a real cancellation race fixture proving the final public state matches actual provider outcome rather than the request to cancel.

Clean up disposable beta-test resources safely without weakening product paths.

## Documentation impact

Update:

- `docs/architecture.md` with implemented production orchestration/adapters/public semantics;
- `docs/agent-interface.md` only if implementation changes durable consequence/cancellation semantics;
- `docs/code-architecture.md` only if implementation changes durable-operation/provider enforcement;
- `docs/app-standard.md` with the actually supported production build/resource expectations;
- `docs/platform-infrastructure.md` for Workflow/bindings and runtime-vs-OpenTofu ownership;
- `docs/local-development.md` for cloud-test/deploy configuration and provider permissions;
- Wrangler config/generated types for Workflow/provider bindings.

## Verification

Run:

```bash
corepack pnpm --filter @vibeeasy/platform types
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm --filter vibeeasy-starter build
corepack pnpm check
```

Then run configured real production acceptance. Report exact environment and provider steps; skipped provider tests are not success.

## Acceptance criteria

- public `production.deploy` deploys latest durable/checkpointed source without requiring Git/SHA knowledge;
- source transition resolves and records one exact immutable production SHA;
- execution is durable via Workflow/orchestration;
- build is clean and deployment-scoped;
- canonical starter assets + Worker + D1 binding deploy to Workers for Platforms;
- candidate health is verified before active production changes;
- dispatch serves the verified production app;
- failed pre-activation deployment preserves previous production;
- uncertain activation remains reconcilable rather than falsely failed/succeeded;
- cancellation is modeled as cooperative stop intent, never rollback or proof of non-execution;
- queued/running cancellation semantics are explicit and tested for every exposed phase;
- deployment public tools declare truthful `PRODUCTION_WRITE`/read consequence metadata and no fake approval field;
- REST/MCP share one DeploymentService path;
- real provider production acceptance passes.

## Non-goals

- No custom domains.
- No canary/percentage rollout product.
- No multi-region deployment controls.
- No Git UI/branch selection.
- No build farm/microservice.
- No deployment from dirty/uncheckpointed workspace.
- No R2/KV/email/payments capabilities.
- No automatic database rollback.
- No promise that a cancellation request reverses completed external effects.
