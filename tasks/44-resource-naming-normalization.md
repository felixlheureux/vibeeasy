# Task 44 — Resource Naming Normalization

**Priority: P0.5 — execute after Task 43 and before new provider resource classes expand**

## Goal

Normalize VibeEasy-managed provider resources to the authoritative naming contract in [`../docs/resource-naming.md`](../docs/resource-naming.md), without replacing correctly scoped resources, orphaning live infrastructure, or reintroducing redundant `vibeeasy-` prefixes inside already-VibeEasy-owned provider scopes.

This task is a **migration, convergence, and enforcement task**.

When complete:

```text
provider account/org/project carries ownership
resource name carries semantic role + scope only
existing correctly named services such as api-dev / sandbox-dev are preserved/adopted
canonical environment codes are used consistently
runtime-created app resources use stable app identity
E2E resources use explicit e2e lifecycle naming
stale naming examples are removed from active code/config/docs/tasks/tests
future naming drift is covered by deterministic checks
```

---

# Required context

Read before editing:

- `docs/resource-naming.md` — authoritative naming contract
- `docs/platform-infrastructure.md`
- `docs/code-architecture.md`
- `docs/testing.md`
- `docs/external-dependency-research.md`
- `tasks/43-centralized-secrets-and-configuration.md`
- `tasks/45-production-workers-for-platforms-activation.md`
- `AGENTS.md`

Task 43 owns environment/config topology (`dev / test / prd`). Task 45 owns paid WfP activation timing. This task owns provider-visible naming and convergence only.

---

# Locked naming principles

## Provider scope carries ownership

Do not prefix child resources with `vibeeasy-` when they already live inside a dedicated VibeEasy Cloudflare account, Neon scope, GitHub organization, Doppler project, or other provider namespace.

For example:

```text
api-dev.vibeeasy.workers.dev
sandbox-dev.vibeeasy.workers.dev
```

means:

```text
api / sandbox = service role
dev           = environment
vibeeasy      = owning Cloudflare account/subdomain
workers.dev   = provider
```

Do not turn those into:

```text
vibeeasy-api-dev.vibeeasy.workers.dev
vibeeasy-sandbox-dev.vibeeasy.workers.dev
```

A product prefix is allowed only for a genuinely shared/global provider namespace where ownership would otherwise be ambiguous.

## Environment codes

```text
dev
test
prd
stg  # reserved
```

## Scope before suffix

Classify each resource before naming it:

```text
environment-scoped
app-scoped across environments
nested under an environment-scoped parent
E2E-run-scoped
```

Environment suffixes are scope discriminators, not decoration.

## Locked current service/resource targets

```text
Cloudflare API Worker
  api-dev
  api-prd

Cloudflare sandbox/preview Worker/service
  sandbox-dev
  sandbox-prd

Workers for Platforms dispatch Worker
  dispatch-prd when enabled
  dispatch-dev only if later explicitly required

Workers for Platforms dispatch namespace
  apps-prd
  no dev/stg namespace merely for symmetry

Neon control-plane project
  control-db-dev
  control-db-prd

Cloudflare Hyperdrive
  control-db-dev
  control-db-prd

R2 snapshot bucket when required
  snapshots-dev
  snapshots-prd
```

Existing deployed resources named `api-dev` and `sandbox-dev` are **desired canonical names**, not drift to rename away from.

## Stable app resources

```text
GitHub source repo:
  project-<full_app_token>

User Worker nested under environment-scoped dispatch namespace:
  project-<full_app_token>

Production D1:
  appdb-<provider_app_token>-prd

Preview hostname label:
  project-<full_app_token>
```

The GitHub source repository is app-scoped across dev/prd because `vibeeasy/dev` and `main` coexist in one repo.

## E2E naming

```text
run id:
  e2e-<12 random lowercase hex chars>

provider resource created by trusted E2E harness:
  e2e-<run-token>-<role>
```

Do not prefix these with `vibeeasy-` inside dedicated VibeEasy provider accounts.

---

# Required inventory before changes

Inspect every provider-visible name and record:

```text
resource class
provider
current code/config path
current external name
provider ownership scope
resource scope
live provider ID/state known?
target name
already canonical? yes/no
rename/update/replacement semantics
migration/import/adoption strategy
```

At minimum include:

```text
API Worker
sandbox/preview Worker/service
dispatch Worker
dispatch namespace
Neon control-plane project
Hyperdrive
GitHub managed app repo
Sandbox/provider compute identity if externally named
preview host/base host
Task-12 E2E resources
future/implemented D1
future/implemented snapshot R2
User Workers
workers.dev URLs/custom-domain references
```

Also inspect active naming assumptions in:

```text
apps/platform/**
apps/dispatch/**
infra/**
tests/cloud/**
docs/**
tasks/**
.github/**
package.json
wrangler/config-generation scripts
```

Do not trust repository history over actual provider truth.

---

# Mandatory provider research

Before changing any already-live provider name, verify current official behavior for:

```text
Cloudflare Worker rename/deploy semantics
workers.dev naming and service-binding references
Cloudflare Container/Sandbox application naming where relevant
Workers for Platforms namespace rename/replacement semantics
Hyperdrive name update semantics
Neon project rename semantics
GitHub repository rename semantics + redirects/App permissions
D1 rename semantics when implemented
R2 bucket rename/replacement semantics when implemented
DNS/Worker Route/custom-domain changes when implemented
```

Names are not identity. Never assume changing a `name` field is safe/in-place.

---

# Implementation playbook

## Milestone 0 — reconcile existing provider truth

Determine which current provider resources already exist.

Important current operational expectation:

```text
api-dev
sandbox-dev
```

may already exist in the VibeEasy Cloudflare account and should be treated as canonical if provider truth confirms them.

If the repository still calls the implementation `platform` internally, do not rename the deployed Worker to `platform-dev`; make deploy/config tooling target the externally meaningful service name `api-dev`.

For every existing resource choose explicitly:

```text
already canonical → preserve/import/adopt by stable provider ID
safe rename       → migrate explicitly
unsafe rename     → grandfather stored provider identity
not live          → create later using canonical target
```

### Gate

No destructive rename/replacement merely to make names prettier.

---

## Milestone 1 — centralize semantic naming primitives

Create a small internal naming implementation with semantic functions, not a generic concatenator.

Conceptually:

```ts
workerServiceName("api" | "sandbox" | "dispatch", env)
controlDbName(env)
dispatchNamespaceName(env)
snapshotBucketName(env)
managedGitHubRepoName(appId)
userWorkerName(appId)
productionD1Name(appId, env)
previewHostLabel(appId)
providerAppToken(appId)
newE2ERunId()
e2eResourceName(runId, role)
```

Requirements:

- canonical environments typed/allowlisted;
- `workerServiceName("api", "dev") === "api-dev"`;
- `workerServiceName("sandbox", "dev") === "sandbox-dev"`;
- no helper automatically adds `vibeeasy-`;
- provider ownership prefix, if ever needed, must be an explicit provider-specific exception;
- app ID parsing reuses canonical protocol ID logic;
- constrained token exactly matches `docs/resource-naming.md`;
- no mutable app slug/name dependency;
- helpers for app-scoped resources must not accept irrelevant environment parameters.

### Focused tests

Prove:

```text
api-dev / api-prd exact outputs
sandbox-dev / sandbox-prd exact outputs
dispatch-prd / apps-prd exact outputs
control-db-dev / control-db-prd exact outputs
no redundant vibeeasy- prefix
determinism
character/length constraints
scope-correct environment inclusion
app rename independence
raw UUID not leaked
provider_app_token stability
E2E run/resource grammar
```

---

## Milestone 2 — normalize Worker deployment naming first

Make deployment/config generation resolve the existing external service contract:

```text
API:
  development → api-dev
  production  → api-prd

sandbox/preview service:
  development → sandbox-dev
  production  → sandbox-prd
```

If current code packages API + preview behavior together, distinguish **internal package/module names** from **deployed external service names**. Do not rename TypeScript modules merely to mirror provider labels unless it improves architecture independently.

Do not make local `wrangler dev` accidentally create or target a deployed Worker.

Update any service bindings, container application IDs, cloud-test coordinates, deploy scripts, Worker references, or `workers.dev` URLs that depend on old names.

### Gate

Task-12 target resolution must point to the actual intended development resources and must not invent a duplicate `platform-dev` Worker.

---

## Milestone 3 — normalize E2E/test naming

Change cloud fixture run IDs from:

```text
cloud-<8 hex>
```

to:

```text
e2e-<12 hex>
```

Directly created provider fixture names use:

```text
e2e-<run-token>-<role>
```

No `vibeeasy-e2e-` or `ve-e2e-` inside dedicated VibeEasy accounts.

Register cleanup by provider identity/ownership, never prefix alone.

---

## Milestone 4 — normalize runtime-created per-app naming

### GitHub

For newly provisioned repositories:

```text
project-<full_app_token>
```

Do not silently rename existing repositories in `ensureRepository()`.

Persisted provider repository ID/full name wins for already-managed apps.

### User Worker / D1 / preview

If Tasks 27/31/32 are implemented, migrate callers to canonical helpers. If they are not yet implemented, update their active runbooks so they consume these helpers and do not introduce stale `vibeeasy-` prefixes later.

---

## Milestone 5 — normalize long-lived OpenTofu names safely

Canonical provider-visible targets:

```text
control-db-dev
control-db-prd
apps-prd            # only when Task 45 enables paid WfP
snapshots-dev/prd   # when required
```

Do **not** provision `apps-dev` solely for naming symmetry; Task 45 explicitly defers WfP activation/cost until production readiness.

Before changing any live `name`:

1. inspect provider truth/state;
2. research update/replacement behavior;
3. choose safe rename/import/adoption/grandfathering;
4. inspect `tofu plan` for destructive changes.

The infra docs historically said the stack was unapplied; verify current reality instead of assuming it.

---

## Milestone 6 — provider metadata/tags

Where useful and supported, retain ownership in metadata rather than name prefixes:

```text
managed-by = vibeeasy
environment = dev | test | prd
resource-role = <role>
app-id = <public app id>
e2e-run = <run id>
```

Do not block the task on providers without useful metadata support.

---

## Milestone 7 — repository-wide stale-name sweep

Search all active code/config/docs/tasks/tests for stale target assumptions, including:

```text
vibeeasy-platform-dev
vibeeasy-platform-prd
vibeeasy-dispatch-dev
vibeeasy-dispatch-prd
vibeeasy-apps-dev
vibeeasy-apps-prd
vibeeasy-control-db-dev
vibeeasy-control-db-prd
vibeeasy-snapshots-*
vibeeasy-e2e-*
ve-e2e-*
```

For every match classify it as:

```text
legacy/current drift example → may remain clearly labeled as legacy
active target/command/config → update
legitimate ownership semantic → keep
```

Legitimate uses that must **not** be blindly removed include:

```text
vibeeasy.dev
vibeeasy.workers.dev
GitHub org `vibeeasy`
branch `vibeeasy/dev`
repository `vibeeasy/starter`
metadata `managed-by=vibeeasy`
```

Update Task 45 and any future provider task so their targets use the canonical contract.

---

## Milestone 8 — regression enforcement

Add deterministic checks proving at minimum:

```text
api-dev/api-prd naming
sandbox-dev/sandbox-prd naming
no active generated long-lived name begins with vibeeasy- inside dedicated provider scopes
apps-prd is the WfP production namespace target
no mandatory apps-dev namespace
no raw-UUID new GitHub repo naming
GitHub repo has no environment suffix
E2E uses e2e-<12 hex>
no vibeeasy-e2e-/ve-e2e- fixture naming
provider_app_token algorithm stability
per-app names are slug-independent
D1/R2/DNS generated names stay within provider limits
canonical environment codes only
```

Prefer semantic focused tests over a giant fragile snapshot.

---

# Migration safety rules

1. **Names are not identity.** Persisted provider IDs/provider records are authoritative.
2. Existing correctly named resources (`api-dev`, `sandbox-dev`, etc.) must not be replaced merely because old repo configuration used another name.
3. Never adopt/delete solely because a name matches.
4. Existing resources may be grandfathered when rename risk is disproportionate.
5. New resources after Task 44 must use canonical helpers.
6. App rename never renames provider resources.
7. Environment cloning creates separate resources only when the resource itself is environment-scoped.
8. No paid WfP resource is provisioned as part of this naming task merely to prove the naming contract.

---

# Verification ladder

Run in order:

```text
focused naming tests
Worker deploy/config-generation tests
provider adapter tests
cloud fixture tests
OpenTofu fmt/validate
OpenTofu development plan when provider migration is involved
Task-12 cloud acceptance if relevant credentials/resources are available
corepack pnpm check
```

No production deploy/apply solely to validate naming.

---

# Acceptance criteria

- `docs/resource-naming.md` remains authoritative;
- provider account/org/project scope carries ownership by default;
- active generated child resources do not redundantly prefix `vibeeasy-` inside dedicated VibeEasy scopes;
- canonical environments are `dev`, `test`, `prd`, reserved `stg`;
- Cloudflare API Worker target is `api-dev` / `api-prd`;
- Cloudflare sandbox/preview service target is `sandbox-dev` / `sandbox-prd`;
- existing canonical `api-dev` / `sandbox-dev` resources are preserved/imported/adopted rather than duplicated under `platform-*` names;
- WfP dispatch Worker target is `dispatch-prd` when enabled;
- WfP namespace target is `apps-prd` and no dev namespace is created merely for symmetry;
- control-plane Neon + Hyperdrive names are `control-db-dev` / `control-db-prd`;
- snapshot bucket names are `snapshots-dev` / `snapshots-prd` when those resources exist;
- GitHub managed repo is `project-<full_app_token>` across dev/prd;
- User Worker is `project-<full_app_token>` under its environment-scoped namespace;
- production D1 follows `appdb-<provider_app_token>-prd`;
- E2E run ID is `e2e-<12 hex>` and direct fixture resources use `e2e-<run-token>-<role>`;
- one tested implementation owns constrained provider tokens;
- active stale naming assumptions across code/config/docs/tasks/tests are corrected;
- legitimate `vibeeasy` ownership/domain/org/branch uses remain intact;
- naming alone is never cleanup/adoption proof;
- long-lived migrations are safe/explicit;
- `corepack pnpm check` is green.

---

# Stop condition

Stop when canonical naming is centralized/enforced, existing provider identities have explicit convergence decisions, active repository references are consistent, required plans/tests are green, and no unrelated provider architecture changes remain.

Production mutation and paid WfP activation are not required to complete this task.

---

# Non-goals

- No generic provider naming framework.
- No public API exposing provider names.
- No destructive rename for aesthetics.
- No production apply/deploy solely to prove naming.
- No WfP purchase/activation.
- No mutable app slug/name in provider identity.
- No blind replacement of every occurrence of the word `vibeeasy`.

---

# Completion report

Report:

```text
Implemented:
- naming helpers
- Worker/service targets
- provider callers migrated
- stale-reference sweep
- convention checks

Research:
- provider rename/replacement constraints checked
- existing provider live/state status

Migration decisions:
- API Worker
- sandbox/preview service
- dispatch Worker/namespace
- Neon
- Hyperdrive
- GitHub repo
- D1/R2 if present

Tests:
- focused naming tests
- Worker config/deploy tests
- provider tests
- infra validate/plan
- cloud acceptance if available
- pnpm check

Docs impact:
Deviations from contract:
Follow-ups intentionally not done:
```
