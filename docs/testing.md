# Testing architecture and conventions

This document owns durable testing conventions for `vibeeasy/platform`.

For naming, [`project-vocabulary.md`](project-vocabulary.md) is authoritative. Test fixtures that represent the VibeEasy-owned resource use **Project/project_id/prj_.../project-...** terminology. Application/app remains correct for executable generated software.

The testing goal is not to maximize test types or mocks. It is to make obvious:

```text
what boundary a test proves
where it belongs
what infrastructure it may use
what network/secrets it may access
how fixtures are isolated
which command runs it
```

Central rule:

> **Test at the lowest-cost, highest-fidelity boundary that proves the behavior. Make remote/provider tests explicit.**

Template publication tests use real PostgreSQL with a narrow fake Sandbox/backup runtime for activation, retry, and failure semantics. Cloudflare backup creation and restore must also be proven separately in a real provider environment before treating publication as cloud validated.
New-Project template bootstrap unit tests cover exact Project Git attachment, source mismatch rejection, prepared dependency reuse, and Git/install fallback. The production overlay and copy behavior require the real-cloud cold-start acceptance in Task 127.

Existing-Project snapshot tests cover exact GitHub branch SHA matching before restore and Git fallback for stale snapshots. The production R2 overlay and physical cold-generation behavior require Task 127 real-cloud acceptance.

`tests/cloud/workspace-cold-start.cloud.test.ts` is the explicit Task 127 acceptance suite. It destroys the physical Sandbox between trials, checks the new boot ID and exact Project Git/source identity, and uses Project-scoped PostgreSQL fault injection for missing, incompatible, and invalid snapshot handles. Its five optimized and five forced Git-fallback trials print client-observed p50/p95 latency. These numbers are evidence only after the suite runs against a deployed test environment; public `workspace.ensure` deliberately omits internal phase timings, which remain in `workspace.startup_phase` Worker telemetry. With cloud test variables injected, run `corepack pnpm test:cloud:run tests/cloud/workspace-cold-start.cloud.test.ts` to execute preflight and this suite.

Cloudflare's [production backup contract](https://developers.cloudflare.com/sandbox/concepts/backup-restore/) mounts a squashfs archive through FUSE overlayfs; local `wrangler dev` extracts it with `unsquashfs`, so local restore cannot validate this path. The pinned Sandbox image's Dockerfile installs `squashfuse` and `fuse-overlayfs`; our custom image must supply those binaries because it copies only the Sandbox server binary. A successful [Containers deploy](https://developers.cloudflare.com/containers/configuration/rollouts/) starts an image rollout but does not prove every physical instance has the target image. Before interpreting a backup failure, inspect the application image and the running instance version with Wrangler, then probe the binary through the actual Sandbox path. Cloudflare documents [cold starts](https://developers.cloudflare.com/containers/concepts/architecture/) as variable with image size, placement, and entrypoint work; its container startup estimate is not an end-to-end Project readiness target. The `@next` [Sandbox lifecycle](https://developers.cloudflare.com/sandbox/1-0-preview/lifecycle/) preserves the sandbox ID across physical replacement while local files and process handles disappear.

## 1. Test tiers

### Unit

Purpose:

```text
pure/domain/application logic
small transport mapping/validation
canonical error/result behavior
provider adapter logic provable with deterministic local inputs
```

Convention:

```text
*.test.ts
```

Rules:

```text
no PostgreSQL/Testcontainers
no real provider/network access
no browser
no workerd unless runtime semantics are actually under test
```

Use small explicit fakes for narrow VibeEasy-owned ports. Do not mock internal business logic merely to make the test look isolated.

### Local integration

Purpose:

```text
application service + real PostgreSQL
multiple local modules working together
OAuth/database behavior
whole-Worker HTTP integration when that boundary matters
```

Convention:

```text
*.integration.test.ts
```

Platform integration suites live under:

```text
apps/platform/tests/integration/
```

Use real PostgreSQL through Testcontainers for database-backed integration. Apply committed Drizzle migrations.

Do not contact real GitHub/Cloudflare/Neon/provider APIs from ordinary integration tests.

### Cloudflare runtime

Purpose:

```text
workerd-specific behavior
Durable Objects
Worker bindings/runtime APIs
host/routing/runtime behavior a Node test cannot prove faithfully
```

Convention:

```text
*.runtime.test.ts
```

Use `@cloudflare/vitest-plugin` under the owning application runtime test directory.

Do not move ordinary application logic to runtime tests solely because production happens to run on Cloudflare.

### Provider contract

Purpose:

```text
prove one narrow external-provider behavior that mocks/local runtime cannot establish
```

Potential convention:

```text
*.provider.test.ts
```

Provider tests are explicit and opt-in. They are not normal `pnpm check` work.

Use them only when a focused provider contract adds evidence beyond the broader real-cloud acceptance suite.

### Real-cloud acceptance

Purpose:

```text
prove the deployed VibeEasy product across public interfaces and real providers
```

Convention:

```text
*.cloud.test.ts
```

Placement:

```text
tests/cloud/
```

The public journey is black-box. Privileged provider/database helpers are fixture/operator code only; they may not substitute for product behavior.

## 2. Project-native fixture semantics

Any fixture representing the VibeEasy-owned resource uses Project terminology:

```text
project_id
prj_...
Project fixture
Project repository
Project workspace
Project deployment
```

Managed Project source repository fixtures follow the canonical naming helpers/conventions (`project-<Project token>`), not legacy `app-*` Project names.

The source checkout fixture root is:

```text
/workspace/project
```

Tests should use the canonical `PROJECT_DIR` constant/path contract where applicable rather than embedding `/workspace/project`.

Project coordination fixtures use `ProjectCoordinator` / `PROJECT_COORDINATOR`.

Do not rename true application fixtures such as a React/Hono/Vite generated application, application process, application HTTP response, or Workers-for-Platforms User Worker merely because the Project domain changed names.

## 3. Repository placement

Prefer colocated unit tests where practical.

Non-colocated tiers use plural `tests/`:

```text
apps/platform/
├── src/
│   └── ...foo.test.ts
└── tests/
    ├── integration/
    └── runtime/

tests/
├── cloud/
└── root-focused tests
```

Support code belongs beside the tier/domain that owns it rather than generic root dumping grounds.

Avoid generic:

```text
tests/helpers/
tests/utils/
test-utils.ts
```

unless there is a real cross-suite ownership case.

## 4. File naming

Use `.test.ts` consistently.

Tier suffixes:

```text
foo.test.ts
foo.integration.test.ts
foo.runtime.test.ts
foo.provider.test.ts
foo.cloud.test.ts
```

Describe behavior/outcome, not private method names, when a user/domain concept is clearer.

## 5. Library ownership

Use the smallest established tool matching the boundary:

```text
Vitest
@cloudflare/vitest-plugin
wrangler/createTestHarness where whole Worker behavior is needed
@testcontainers/postgresql
Playwright for browser-visible behavior
Official MCP TypeScript SDK
Octokit/official provider SDK where direct provider proof is required
MSW/@msw/cloudflare when deterministic outbound interception is required
```

Do not add overlapping test/mocking frameworks without a concrete unmet need.

## 6. Network policy

`corepack pnpm check` must be deterministic with respect to external SaaS availability.

Ordinary local/CI tiers must not call:

```text
GitHub API
Cloudflare remote API
Neon remote control/data plane
OpenAI/Anthropic/Google model APIs
arbitrary internet services
```

Real network/provider access belongs only to explicit provider/cloud acceptance commands with typed configuration/preflight.

If a command promises real provider acceptance, missing required configuration is a failing preflight—not a passing skip disguised as success.

## 7. Secrets and configuration

Keep domains separate:

```text
Local Worker runtime
  apps/auth/.dev.vars
  apps/platform/.dev.vars

Ordinary unit/integration/runtime tests
  deterministic dummy bindings/config; no provider-secret dotenv

Real-cloud acceptance
  .env.cloud locally / CI secret injection

Deployed Worker
  Cloudflare secret/binding/var management
```

Do not create a family of `.env.test` / `.env.integration` / `.env.runtime` secret conventions.

Remote/provider suites use one typed config loader; do not scatter raw `process.env` reads through fixtures/tests.

Never commit credentials, cookies, DB URLs with passwords, private keys, provider tokens, `.dev.vars`, `.env.cloud`, or generated secrets.

## 8. Fakes vs real dependencies

Rule:

> **Mock at a narrow boundary VibeEasy owns; use the real dependency when that dependency's behavior is the thing under test.**

Examples:

```text
application-service unit test
  → fake narrow WorkspaceRuntime / RepositoryProvisioner

PostgreSQL integration
  → real PostgreSQL Testcontainer

Worker runtime
  → real workerd binding/DO semantics

provider contract/cloud acceptance
  → real provider
```

Do not mock PostgreSQL/Drizzle for behavior whose correctness depends on transaction/constraint/isolation/query semantics.

Do not call real providers from a unit test merely because the adapter makes it easy.

## 9. PostgreSQL integration isolation

A suite may reuse one PostgreSQL Testcontainer for efficiency, but test data is not shared state.

Each test owns unique Project/user/deployment/etc. rows and must not depend on execution order.

Prefer unique fixture IDs/names and scoped cleanup rather than global truncate/reset patterns that make parallel tests fragile.

Migrations come from the committed migration directory.

The canonical schema uses `projects` / `project_id`; tests must not recreate legacy `apps` / `app_id` Project persistence.

## 10. Runtime isolation

Cloudflare runtime tests use the Workers Vitest isolation/storage model.

Use non-sensitive test bindings.

When testing Project workspace coordination, use the canonical `PROJECT_COORDINATOR` / `ProjectCoordinator` contract.

When testing Project source/runtime paths, use `/workspace/project`.

## 11. Async behavior and flake policy

Do not use arbitrary sleeps when a condition can be observed.

Prefer:

```text
expect.poll
Playwright web-first assertions
provider-specific bounded polling
real readiness/status events/endpoints
```

A timeout is a safety bound, not synchronization logic.

Do not add blanket retries to hide flakiness.

Provider eventual consistency may use bounded condition polling when the provider actually has eventual semantics.

## 12. Browser tests

Playwright is a capability, not a separate architecture tier.

Use it when browser-visible behavior is the invariant:

```text
rendered generated application
HMR behavior
preview origin/cookie isolation
Browser Run interactions/observation
control-panel behavior
```

Use isolated contexts and user-visible locators where practical.

Do not add a browser merely to call HTTP APIs that Vitest/fetch can test more cheaply.

Browser artifacts may contain customer/application data, cookies, tokens, or URLs. Treat traces/screenshots/videos as sensitive; keep/upload only in trusted access-controlled debugging contexts.

## 13. Real-cloud fixture ownership and safety

Real-cloud acceptance can create/mutate external resources. It must fail closed before destructive work unless the selected environment explicitly permits destructive tests and is not production.

Every real run uses a unique run identity and registers ownership as resources are created.

Provider cleanup uses recorded stable identities/ownership—not names alone.

Project-owned fixtures should be recognizable through canonical Project/E2E naming, for example an E2E-run-specific Project whose managed repo still uses the production `project-<Project token>` convention when created through the product path.

Trusted fixture helpers that directly create provider-only test resources follow `docs/resource-naming.md` (`e2e-<run-token>-<role>`).

Do not create legacy names such as:

```text
app-cloud-...
vibeeasy/project-<uuid>
```

for Project resources.

### Failure diagnostics before cleanup

If a cloud test fails, capture safe bounded diagnostics **before** destructive teardown where the ephemeral resource contains needed evidence.

Redact secrets/tokens/cookies/DB credentials/source/customer data according to observability policy.

Then guarantee teardown in `finally`/equivalent cleanup paths. Cleanup failure is reported separately and never silently ignored.

## 14. Real-cloud Project journey

The final development-loop acceptance is Project-native:

```text
create/select Project
verify managed Project repository
ensure real Sandbox for that Project
hydrate /workspace/project from vibeeasy/dev
start generated application
load rendered preview
edit Project source
observe updated application/HMR
checkpoint
verify durable remote development source
destroy physical Sandbox
recover Project workspace
verify checkpointed source restored
```

Destructive recovery proof:

```text
make uncheckpointed source edit
→ verify it is visible
→ destroy physical Sandbox
→ recover same Project
→ uncheckpointed edit is gone
```

Do not call local Wrangler, Docker build, bundle success, or mocked tests “real cloud acceptance.”

## 15. Production acceptance

Before production deployment is considered complete, real acceptance proves the implemented production architecture:

```text
exact durable Project source selection
clean exact-SHA build
production resource/migration behavior
immutable WfP candidate publication
health exact candidate
atomic projects.active_deployment_id cutover
production dispatch to the selected application candidate
failed deployment preserves previous active production application
unknown/lost-response cases converge without duplicate/destructive effects
```

## 16. Deterministic Agent Experience evaluation

AX is an interface regression layer, not a requirement for paid/local model inference.

The normal AX harness uses deterministic scripted/reference clients against the public MCP path and stable fixtures.

Representative scenarios:

```text
Project list/search/select
Project create convergence/recovery
read → edit
stale edit → inspect → retry
ambiguous edit recovery
edit → exec/test
edit → checkpoint
whole-file fallback
avoid unnecessary write
unknown-outcome recovery
```

Normal AX/`pnpm check` must not require OpenAI/Anthropic/Gemini/local-model credentials.

Real hosted-client interoperability is a separate deployed acceptance concern when eligible clients/accounts/environments exist.

## 17. Assertions

Assert the contract at the boundary under test:

```text
public/domain result
state transition
HTTP/MCP schema
real DB constraint/transaction behavior
runtime binding/DO behavior
user-visible browser result
provider truth in provider-only assertions
```

Avoid giant unstable snapshots of provider payloads/DOM.

Prefer stable error codes/retry classifications/structured recovery metadata over exact error prose unless prose itself is the UX contract.

## 18. Commands and CI

Package-local deterministic tiers should remain explicit (`test:unit`, `test:integration`, `test:runtime` or their current package equivalents).

`corepack pnpm check` remains the deterministic repository gate and includes architecture/documentation/convention checks as currently configured.

Real provider/cloud suites remain explicit and outside ordinary checks.

When test architecture, fixture policy, runtime tiering, cloud acceptance behavior, or commands change, update this document in the same change.
