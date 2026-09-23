# Task 44 — Resource Naming Normalization

**Priority: P0.5 — execute after Task 43 and before new provider resource classes expand**

## Goal

Normalize VibeEasy-managed provider resources to the authoritative naming contract in [`../docs/resource-naming.md`](../docs/resource-naming.md), without accidentally replacing or orphaning live infrastructure.

This task is a **migration and enforcement task**, not permission to rename every provider object immediately.

When complete:

```text
new provider resources use one deterministic naming grammar
long-lived platform resources use canonical environment codes
generated app resources use stable app identity, not mutable slugs/raw UUIDs
E2E resources have recognizable ownership/run names
provider-specific limits are centralized
existing live resources are migrated or explicitly grandfathered with evidence
future naming drift is covered by deterministic tests/checks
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
- `AGENTS.md`

If Task 43 has not completed, do not independently invent environment/config names. Use the Task-43 `dev / test / prd` topology.

---

# Current implementation / starting map

Inspect first:

```text
packages/protocol/src/ids.ts
apps/platform/src/github/client.ts
apps/platform/wrangler.jsonc
apps/dispatch/wrangler.jsonc
apps/platform/scripts/wrangler-config.mjs
infra/environments/development/**
infra/environments/production/**
infra/modules/cloudflare-platform/**
infra/modules/neon-postgres/**
tests/cloud/fixtures.ts
tests/cloud/providers/**
tasks/27-per-app-preview-origins.md
tasks/31-production-d1-and-migrations.md
tasks/32-production-deployment-workflow.md
tasks/34-maintenance-and-reconciliation.md
```

Known current drift includes:

```text
vibeeasy-platform
vibeeasy-dispatch
vibeeasy-development
vibeeasy-development-control-plane-db
vibeeasy-production
app-<raw UUID>
cloud-<8 hex>
```

Target examples are defined in `docs/resource-naming.md`.

---

# Current upstream research requirements

Before changing any already-provisioned resource name, verify the exact current provider behavior for:

```text
Cloudflare Worker rename / deployment naming
Workers for Platforms dispatch namespace rename support
Hyperdrive rename/update semantics
Neon project rename/update semantics
GitHub repository rename semantics + URL redirects + App permissions
D1 database naming/rename support when Task 31 exists
R2 bucket rename impossibility/replacement behavior when Task 36 exists
DNS/route update behavior for preview hosts
```

Do not assume a provider `name` change is in-place. Provider rename/replacement semantics are task-critical.

Use current official docs and pinned provider APIs per `docs/external-dependency-research.md`.

---

# Locked naming decisions

The following are already decided by `docs/resource-naming.md`:

## Environment codes

```text
dev
test
prd
stg  # reserved
```

## Scope before suffix

Do not append environment mechanically.

Classify resources as:

```text
environment-scoped
app-scoped across environments
nested under environment-scoped parent
E2E-run-scoped
```

Only resources whose own identity is environment-scoped receive the environment suffix.

The managed GitHub source repository is **app-scoped across environments** because development/production are branches in the same repository.

## Long-lived grammar

```text
vibeeasy-<role>-<env>
```

Current roles:

```text
platform
dispatch
apps
control-db
snapshots
```

## Stable app token

Use the 26-character payload from canonical public `app_<payload>` when provider limits permit it.

Do not use raw internal UUIDs for new names when the canonical app token is available.

## Constrained provider token

Use the single documented `provider_app_token` algorithm for tight provider names; do not hand-truncate strings.

## App resource grammar

```text
GitHub source repo (one per app across dev + production):
  app-<full_app_token>

User Worker inside environment-scoped dispatch namespace:
  app-<full_app_token>

Production D1:
  appdb-<provider_app_token>-<env>

Preview hostname label under environment-scoped domain:
  app-<full_app_token>
```

## E2E run ID

```text
e2e-<12 random lowercase hex chars>
```

Do not substitute timestamps, usernames, mutable slugs, or 8-character run IDs.

---

# Scope

## Expected to change

```text
internal naming helper/module
apps/platform/src/github/client.ts
OpenTofu external resource names where migration-safe
Worker/dispatch generated deployment names
cloud E2E fixture run IDs
provider provisioning code added by the time this task executes
focused tests
resource-naming-aware architecture/contract checks
relevant active docs/tasks
```

## May change after provider research

```text
OpenTofu state/moved/import blocks
CI/deploy scripts
DNS/route configuration
provider metadata/tags
existing provider reconciliation logic
```

## Do not change merely for aesthetics

```text
public app IDs
internal database UUIDs
human app names/slugs
Git branch name vibeeasy/dev
provider IDs already stored durably
```

---

# Implementation playbook

## Milestone 0 — inventory every provider-visible name

Create temporary implementation evidence containing:

```text
resource class
provider
current naming code/path
current external name grammar
resource scope
stable provider ID persisted?
live in provider? yes/no/unknown
target grammar
rename supported?
replacement risk?
migration strategy
```

At minimum include:

```text
platform Worker
dispatch Worker
dispatch namespace
Neon project
Hyperdrive
GitHub app repository
Sandbox/provider compute identity if externally named
preview hostname
Task-12 E2E provider resources
future/implemented D1
future/implemented R2 snapshot bucket
User Workers
```

### Gate

Do not edit long-lived names until live-state/provider migration behavior is known.

---

## Milestone 1 — implement deterministic internal naming primitives

Create a small internal naming module with semantic functions, not a generic string joiner.

Conceptually:

```ts
platformResourceName(role, env)
managedGitHubRepoName(appId)
userWorkerName(appId)
productionD1Name(appId, env)
previewHostLabel(appId)
providerAppToken(appId)
newE2ERunId()
```

Implementation requirements:

- canonical public app ID parsing must reuse `@vibeeasy/protocol` ID logic;
- provider token algorithm must exactly match `docs/resource-naming.md`;
- output must satisfy documented character/length constraints;
- no mutable app name/slug dependency;
- environment is typed/allowlisted to canonical codes where practical;
- environment must not be accepted by semantic helpers for app-scoped resources that intentionally span environments.

Do not make provider names public API contracts.

### Focused tests

Prove:

```text
determinism
character restrictions
length bounds
environment separation where environment is part of identity
app-scoped names remain identical across dev/prd where architecture owns one resource
app rename independence
raw UUID not leaked into new provider names
same app ID yields same provider token
nearby/random app IDs do not trivially collide in fixture sample
```

### Gate

Do not migrate callers until naming helpers and tests are stable.

---

## Milestone 2 — normalize E2E/test naming first

Change Task-12 cloud fixture run IDs from:

```text
cloud-<8 hex>
```

to:

```text
e2e-<12 hex>
```

Make all real provider fixtures derive their human-visible names from the same run ID.

Register and clean resources by provider identity/ownership; name prefix alone is never sufficient cleanup authorization.

### Gate

Cloud-test cleanup/reconciliation tests pass before touching long-lived resources.

---

## Milestone 3 — normalize runtime-created per-app naming for new resources

Migrate provider adapters to semantic naming helpers.

### GitHub

Replace raw UUID repo naming for **newly provisioned repositories** with:

```text
app-<full_app_token>
```

Do not add `-dev` / `-prd`: VibeEasy owns one source repository per app, with `vibeeasy/dev` and `main` branches representing development and production intent.

Do not silently rename an existing managed repo during ordinary `ensureRepository()`.

For existing repositories:

```text
stored provider ID/fullName wins
→ continue managing it
→ migration only through explicit migration path
```

### User Worker / D1 / preview

If the relevant Tasks 27/31/32 are implemented, normalize those callers to the contract. If not yet implemented, update their task runbooks so they must consume the naming helper later.

### Gate

Lost-response/retry paths continue converging to exactly one provider resource.

---

## Milestone 4 — normalize long-lived OpenTofu names safely

Target:

```text
vibeeasy-platform-dev / -prd
vibeeasy-dispatch-dev / -prd
vibeeasy-apps-dev / -prd
vibeeasy-control-db-dev / -prd
```

Before changing any `name` field:

1. determine whether the resource has ever been applied;
2. inspect current provider object/state;
3. research whether name updates are in-place or force replacement;
4. choose one of:

```text
safe in-place rename
state/import/moved migration
explicit replacement with dependent migration
keep current live name as grandfathered provider identity
```

The current infra docs say the stack has not yet been applied; verify that is still true rather than assuming it.

Do not destroy/recreate durable data infrastructure merely to satisfy naming aesthetics.

### Gate

`tofu plan` for development must show the expected safe migration/no unexpected destructive replacement before apply is considered.

---

## Milestone 5 — normalize Worker deployment configuration

Make platform/dispatch deployment wrappers from Task 43 resolve environment-specific Worker names:

```text
vibeeasy-platform-dev
vibeeasy-platform-prd

vibeeasy-dispatch-dev
vibeeasy-dispatch-prd
```

Do not make local `wrangler dev` accidentally target/create a deployed environment resource because of naming config.

### Gate

Development deploy target resolution is deterministic and production cannot fallback to development or vice versa.

---

## Milestone 6 — add metadata/tags where provider support adds value

For providers that support tags/metadata without large complexity, add operational ownership metadata consistent with `docs/resource-naming.md`.

Do not block this task on providers that do not support useful metadata.

Never put secrets/user email/mutable app names into provider tags.

---

## Milestone 7 — regression enforcement

Add a small deterministic naming-contract check/test suite proving:

```text
known long-lived target names
no raw-UUID GitHub naming for new provision path
GitHub repo naming has no environment suffix
no cloud-<8> E2E run IDs
provider_app_token algorithm stability
per-app names are slug-independent
D1/R2/DNS-relevant generated names remain within provider limits
canonical environment codes only
```

Do not hard-code every provider object name into a giant snapshot if semantic focused tests are clearer.

---

# Migration safety rules

1. **Names are not identity.** Persisted provider IDs/provider records remain authoritative.
2. Never adopt/delete a resource solely because its name matches the convention.
3. Existing provider resources may be grandfathered when rename would create destructive or disproportionate risk.
4. Grandfathered names must be recorded in durable provider state/reconciliation, not in a growing ad-hoc exception list.
5. New resources after Task 44 must follow the canonical naming helpers.
6. App rename never causes provider resource rename.
7. Environment migration/cloning creates environment-specific resources only for resource classes whose identity is environment-scoped; app-scoped source repositories remain one-per-app.

---

# Verification ladder

Run in order:

```text
focused naming unit tests
provider adapter unit/integration tests
cloud fixture tests
OpenTofu fmt/validate
OpenTofu development plan with provider credentials when migration is involved
Task-12 cloud acceptance if its fixture/provider naming changed and credentials are available
corepack pnpm check
```

Do not run a production apply/deploy merely to validate naming.

---

# Acceptance criteria

- `docs/resource-naming.md` remains authoritative;
- one internal semantic naming implementation owns runtime-generated provider names;
- canonical environment codes are `dev`, `test`, `prd`, reserved `stg`;
- new environment-scoped long-lived platform resources use `vibeeasy-<role>-<env>`;
- scope is determined before deciding whether an environment suffix exists;
- new per-app resources never derive identity from mutable app slug/name;
- new per-app provider names use canonical encoded app identity rather than raw UUIDs where specified;
- managed GitHub source repo is one app-scoped name `app-<full_app_token>` across dev/prd;
- constrained provider token has one tested deterministic implementation;
- cloud E2E uses `e2e-<12 hex>` run IDs;
- GitHub new-repo provisioning uses the canonical naming helper without silently renaming existing repos;
- D1/User Worker/preview naming uses the canonical helpers when those resource types exist;
- long-lived existing resources are migrated only after provider/state safety is proven;
- naming alone is never used as cleanup/ownership proof;
- naming regression checks are deterministic and part of normal validation;
- `corepack pnpm check` is green.

---

# Stop condition

Stop when new-resource naming is fully centralized/enforced, existing-resource migration decisions are safe and explicit, required development migration plans/tests are green, and no unrelated provider architecture change remains in the diff.

Production resource mutation is not required to complete this task unless explicitly authorized.

---

# Non-goals

- No provider-resource abstraction framework.
- No public API exposing provider names.
- No renaming resources merely for aesthetics when migration is unsafe.
- No production apply solely to prove naming.
- No mutable slug/name in provider identity.
- No replacement of canonical public VibeEasy IDs.

---

# Completion report

Report:

```text
Implemented:
- naming helpers
- callers migrated
- convention checks

Research:
- provider rename/replacement constraints checked
- existing resource live/state status

Migration decisions:
- each long-lived resource: migrated / not yet live / grandfathered + reason

Tests:
- focused naming tests
- provider tests
- infra validate/plan
- cloud acceptance if available
- pnpm check

Docs impact:
Deviations from contract:
Follow-ups intentionally not done:
```
