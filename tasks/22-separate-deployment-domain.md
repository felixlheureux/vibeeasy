# Task 22 — Separate Production Deployment as an Independent Domain

**Priority: P1 — execute after Task 21 and before production deployment implementation**

## Goal

Establish production deployment as a first-class product/domain boundary that can operate independently of the headless IDE.

The headless IDE and deployment platform are complementary but have different invariants:

```text
Headless IDE
- mutable
- interactive
- dirty state allowed
- HMR / long-running processes
- disposable compute
- checkpoint when desired

Deployment
- immutable
- exact source revision
- clean build
- durable/auditable operation
- health verification
- activation / rollback semantics
```

The only required handoff from IDE to deployment should be durable source identity, not a live Sandbox/workspace object.

Keep deployment inside the existing modular monolith for now. Do **not** create another Worker/service simply to reflect the product boundary.

## Independent-product invariant

After this task, the design should support both of these without forking implementation:

```text
VibeEasy Headless IDE
→ checkpoint to GitHub
→ deploy somewhere else
```

and

```text
GitHub / CI / external client
→ VibeEasy Deploy
→ production runtime
```

The integrated VibeEasy experience composes them, but neither product domain should require the other internally.

## Narrow handoff contract

Define a canonical immutable source-revision contract in `packages/protocol` or another existing authoritative shared contract location.

Conceptually:

```ts
interface SourceRevision {
  app_id: AppId;
  source_sha: string;
}
```

Internal deployment orchestration may also require trusted repository identity resolved from PostgreSQL, but provider repository IDs/names should remain internal rather than becoming ordinary public protocol fields.

The critical invariant is:

```text
deployment consumes an exact durable source revision
```

not:

```text
deployment consumes a live IDE workspace/Sandbox
```

If `production.deploy` advances/merges `vibeeasy/dev` to `main`, that source transition belongs to deployment/source-release orchestration. Once the exact resulting SHA is resolved, every later deployment phase is pinned to that SHA.

## Target code ownership

Create or reserve an explicit deployment domain under:

```text
apps/platform/src/deployments/
```

A reasonable future shape is:

```text
apps/platform/src/deployments/
├── service.ts
├── workflow.ts
├── build.ts
├── provider.ts
└── ...
```

Only create files required by current behavior. Do not scaffold an empty framework.

The deployment domain should own:

```text
deployment creation/idempotency
durable deployment status transitions
source revision resolution
clean deterministic build orchestration
production resource provisioning
Workers for Platforms upload
health verification
active-deployment activation
cancel/retry semantics
rollback/redeploy semantics later
```

## Dependency direction

Deployment may depend on:

```text
AppsService / app authorization
PostgreSQL deployment/app state
trusted source repository metadata
GitHub source operations needed to resolve exact production SHA
Cloudflare deployment provider adapter
canonical protocol IDs/errors/production naming
```

Deployment must **not** depend on:

```text
HeadlessIdeService / WorkspaceService
live workspace state
preview state
IDE file APIs
IDE process/log APIs
HMR
uncheckpointed Sandbox state
ProjectCoordinator IDE serialization
```

A production build may use an ephemeral clean Cloudflare Sandbox/container as build infrastructure, but that build environment is deployment-owned infrastructure and must not reuse the mutable developer workspace as its source of truth.

## Build Sandbox vs development Sandbox

If Cloudflare Sandbox is used for deployment builds, distinguish the two roles explicitly:

```text
Development workspace Sandbox
→ mutable
→ app-scoped interactive state
→ backed by vibeeasy/dev

Deployment build Sandbox
→ clean/ephemeral
→ deployment-scoped
→ checks out exact source SHA
→ no reliance on dirty IDE state
→ destroyed after build
```

Do not share a mutable checkout between these roles.

Do not make production deployment correctness depend on whether a developer Sandbox currently exists.

## Public product vocabulary

Use deployment/product language publicly:

```text
deployments.create / production.deploy
deployments.inspect
```

not provider-specific names such as:

```text
workersForPlatformsUpload
cloudflareDeployment
sandboxBuild
```

Provider/runtime identifiers stay in internal adapters/diagnostics.

## Protocol organization

As the canonical remote-development protocol expands, keep deployment contracts visibly separate from IDE contracts.

A reasonable package organization is:

```text
packages/protocol/src/
├── ids.ts
├── errors.ts
├── ide.ts or workspace.ts
├── deployments.ts
└── production.ts
```

Do not split `packages/protocol` into many workspace packages yet; it should remain one small cross-runtime package with explicit domain modules.

Deployment schemas should be reusable by REST, MCP/future agents, a future `@vibeeasy/client`, and tests.

## Transport independence

When deployment is exposed publicly later:

```text
REST ─┐
MCP  ─┼── DeploymentService
SDK  ─┘
```

No transport should implement deployment state transitions independently.

The deployment service must be callable without first invoking any IDE/workspace operation.

## Source ownership

Preserve the existing durable-source model:

```text
GitHub managed repository = source truth
vibeeasy/dev = durable development checkpoints
main = production-intended source
```

The IDE produces checkpoints. Deployment produces or resolves the exact production revision.

Do not move durable source ownership into deployment artifacts/object storage unless a later explicit architecture change replaces the GitHub source model.

## Deployment state

Preserve the existing database model established by Task 04:

```text
deployment.status = queued | building | deploying | succeeded | failed | cancelled
apps.active_deployment_id = currently serving successful deployment
```

A failed newer deployment must not replace the previous active deployment.

Do not encode "active" as an independent competing truth on both app and deployment rows unless database invariants enforce one source of truth.

## Tests

Add/adjust focused architecture/service tests that prove:

- deployment can be created/resolved from durable app/source state with no IDE service instance
- deployment input is pinned to an exact source SHA before build/upload
- no deployment module imports the IDE application service
- a build runtime receives exact source identity rather than live workspace state
- failed deployment leaves `apps.active_deployment_id` unchanged
- successful activation updates the app pointer only after health verification
- existing database constraints remain covered by real PostgreSQL 18 tests

Provider behavior itself remains subject to real cloud/provider acceptance rather than deep mocks.

## Documentation impact

Update:

```text
AGENTS.md
docs/architecture.md
docs/platform-infrastructure.md if runtime ownership wording changes
```

Architecture should explicitly show:

```text
Headless IDE ──checkpoint──> durable source revision
                                  │
                                  ▼
                              Deployment
```

and state that these are separately usable product domains inside one modular platform deployment.

## Verification

Run focused deployment/database tests, then:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test
corepack pnpm check
```

## Non-goals

- No new deployment Worker/service boundary.
- No microservices.
- No production deployment implementation beyond what is needed to establish the domain/contracts.
- No build artifact CAS unless concrete deployment implementation requires it.
- No headless-IDE feature changes.
- No SDK implementation.
