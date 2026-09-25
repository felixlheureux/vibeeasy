# Resource naming conventions

This document owns the naming contract for VibeEasy-managed infrastructure and provider resources.

The goal is to make names **predictable, stable, compact, safe across provider constraints, easy to recognize in dashboards, and independent of mutable user labels**.

The central rule is:

> **Do not encode ownership in a resource name when the provider account, organization, project, namespace, or domain already encodes ownership. Name the resource by semantic role, then add environment only when the resource itself is environment-scoped.**

VibeEasy resources normally live inside dedicated VibeEasy provider scopes. Repeating `vibeeasy-` inside those scopes is redundant and is not the default convention.

Names are operational labels, not durable identity. Provider IDs and VibeEasy durable records remain authoritative.

---

## Research basis

Current provider constraints/guidance checked September 2026:

- Cloudflare Worker names support alphanumeric characters and dashes; their `workers.dev` host is already nested under the account subdomain, e.g. `api-dev.vibeeasy.workers.dev`.
- Cloudflare R2 bucket names use lowercase letters, numbers, and dashes, are 3–63 characters, and live in the selected Cloudflare account.
- Cloudflare recommends short descriptive D1 names using ASCII/dashes and including use case/environment where useful.
- GitHub repository names live under an organization/user namespace.
- Workers for Platforms uses dispatch namespaces inside the selected Cloudflare account.
- DNS labels are limited to 63 characters.

Authoritative references:

- https://developers.cloudflare.com/workers/wrangler/configuration/
- https://developers.cloudflare.com/workers/configuration/routing/workers-dev/
- https://developers.cloudflare.com/r2/buckets/create-buckets/
- https://developers.cloudflare.com/d1/get-started/
- https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/how-workers-for-platforms-works/
- https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-new-repository

Re-check provider constraints before changing a provider-specific naming adapter.

---

# 1. Canonical environment codes

Use these short environment codes in provider-visible names:

```text
dev   development
test  real-cloud test/E2E infrastructure only
prd   production
stg   reserved for future staging
```

Do not mix synonyms such as:

```text
development
production
prod
live
qa
```

inside provider resource names.

Human docs/UI may say “Development” or “Production”; generated provider names use the canonical short codes.

---

# 2. Character/style convention

Default provider-visible generated names to:

```text
lowercase-kebab-case
```

Common denominator:

```text
[a-z0-9-]
```

Do not use spaces, uppercase letters, punctuation, Unicode, timestamps, Git SHAs, usernames, ticket numbers, or mutable labels in durable generated names unless a provider-owned identifier requires it.

OpenTofu internal block labels remain normal code identifiers such as `control_plane_db`; only the provider-visible `name` follows this contract.

---

# 3. Provider-scope / ownership rule

Before constructing a name, identify the namespace that already scopes ownership.

Examples:

```text
Cloudflare account       → VibeEasy account
workers.dev subdomain    → vibeeasy.workers.dev
GitHub organization      → vibeeasy
Neon organization/account→ VibeEasy-owned scope
Doppler project          → platform
```

Inside those scopes, do **not** repeat `vibeeasy` in each child name.

Good:

```text
api-dev.vibeeasy.workers.dev
sandbox-dev.vibeeasy.workers.dev
control-db-dev
apps-prd
app-<token> under github.com/vibeeasy/
```

Avoid:

```text
vibeeasy-api-dev.vibeeasy.workers.dev
vibeeasy-sandbox-dev.vibeeasy.workers.dev
vibeeasy-control-db-dev
vibeeasy-apps-prd
```

A product/ownership prefix is allowed only when a resource genuinely lives in a namespace shared with unrelated products or when an exported/global name would otherwise be ambiguous. That exception must be deliberate and documented.

`vibeeasy` remains correct where it is actually the ownership namespace or semantic value, including:

```text
Cloudflare account/subdomain: vibeeasy.workers.dev
GitHub organization: vibeeasy
Git branch: vibeeasy/dev
Domain: vibeeasy.dev
provider metadata: managed-by = vibeeasy
repository references such as vibeeasy/starter
```

Never apply a blind repository-wide string replacement.

---

# 4. Resource-scope rule

Do not mechanically append environment to every resource. First classify it:

```text
environment-scoped
app-scoped across environments
nested under an already environment-scoped parent
E2E-run-scoped
```

Then name it accordingly.

Examples:

- API Worker is environment-scoped → `api-dev`, `api-prd`.
- Sandbox/preview ingress Worker is environment-scoped → `sandbox-dev`, `sandbox-prd`.
- Control-plane Neon project is environment-scoped → `control-db-dev`, `control-db-prd`.
- Managed GitHub source repository is app-scoped across environments because `vibeeasy/dev` and `main` coexist in one repo → no environment suffix.
- A User Worker nested inside `apps-prd` does not repeat `prd`.
- A preview hostname nested under an environment-specific preview domain does not repeat environment in its left-hand label.

Environment suffixes are scope discriminators, not decoration.

---

# 5. Long-lived resource grammar

For environment-scoped resources inside dedicated VibeEasy provider scopes, use:

```text
<role>-<env>
```

The role should describe the externally meaningful service/resource responsibility, not an internal implementation abstraction.

## Locked current roles

| Logical resource | Role | Target names |
| --- | --- | --- |
| Public platform/API Worker | `api` | `api-dev`, `api-prd` |
| Sandbox/preview Worker/service | `sandbox` | `sandbox-dev`, `sandbox-prd` |
| Workers for Platforms dispatch Worker | `dispatch` | `dispatch-prd` when enabled; `dispatch-dev` only if later explicitly needed |
| Workers for Platforms dispatch namespace | `apps` | `apps-prd`; dev/stg only if later explicitly justified |
| Control-plane Neon project | `control-db` | `control-db-dev`, `control-db-prd` |
| Control-plane Hyperdrive | `control-db` | `control-db-dev`, `control-db-prd` |
| Development DB snapshot R2 bucket, when required | `snapshots` | `snapshots-dev`, `snapshots-prd` |

Current Cloudflare `workers.dev` examples therefore read naturally:

```text
api-dev.vibeeasy.workers.dev
sandbox-dev.vibeeasy.workers.dev
```

The Cloudflare account subdomain already carries product ownership; the Worker name carries service + environment.

Neon project and Hyperdrive may intentionally share `control-db-<env>` because their provider/type already disambiguates them while their logical role is the same.

Do not create a development/staging WfP namespace merely for naming symmetry; Task 45 owns the paid production activation gate.

---

# 6. Stable per-project identity token

Generated project infrastructure must never depend on mutable project name/slug.

Canonical public project IDs are:

```text
prj_<26-char-lowercase-crockford-base32-payload>
```

Define:

```text
full_project_token = payload after `prj_`
```

Use the full token where the provider comfortably supports it.

Never put the raw internal UUID into a new provider resource name when the canonical encoded project token is available.

Project rename must not rename provider resources.

---

# 7. Constrained per-project token

For provider names with tight practical limits, define one deterministic:

```text
provider_project_token
```

Locked algorithm:

```text
20 lowercase Crockford-base32 characters
= first 100 bits of SHA-256(canonical public project ID)
  encoded as lowercase Crockford base32
```

Properties:

- deterministic across retries/processes;
- independent of mutable project name;
- not a public selector;
- never parsed back into project identity;
- implemented once, never ad-hoc sliced in individual adapters.

The durable VibeEasy/provider record remains authoritative; matching a generated token/name alone is never proof of ownership.

---

# 8. Per-project resource grammar

## GitHub managed source repository

One durable source repo per project spans development + production branches:

```text
project-<full_project_token>
```

No `-dev` / `-prd` suffix.

## Workers for Platforms User Worker

The parent dispatch namespace identifies environment:

```text
project-<full_project_token>
```

No repeated environment suffix.

## Production D1

Use the constrained token:

```text
projdb-<provider_project_token>-<env>
```

Current closed-beta normal form:

```text
projdb-<provider_project_token>-prd
```

Task 36 uses local D1 simulation and creates no real development D1.

## Preview hostname label

Use:

```text
project-<full_project_token>.<preview-domain>
```

Do not derive identity from display name/slug.

---

# 9. E2E/test resource naming

A real-cloud suite uses one run ID:

```text
e2e-<12-lowercase-hex-chars>
```

The 12 hex characters are cryptographically random (48 bits).

Provider resources created directly by the trusted E2E harness use:

```text
e2e-<run-token>-<role>
```

inside dedicated VibeEasy provider scopes.

Do not prefix them with `vibeeasy-`; ownership is already supplied by the provider account/org. `e2e` is useful because it expresses lifecycle/intent.

Do not use ambiguous prefixes such as:

```text
cloud-
test-
tmp-
foo-
```

Cleanup must not trust names alone. Register provider IDs/ownership as resources are created and use metadata/tags where available.

---

# 10. Provider metadata / tags

Where supported, use metadata in addition to names:

```text
managed-by = vibeeasy
environment = dev | test | prd
resource-role = <role>
project-id = <canonical public project id>   # project-owned resources only
e2e-run = <run id>                  # E2E-only resources
```

Do not put secrets, email addresses, mutable project names, or credentials in tags.

---

# 11. Names are not identity

Never use a provider resource name as the only durable ownership proof.

Reconcile:

```text
VibeEasy durable resource/project record
+
expected deterministic name
+
provider stable ID / provider truth
```

A matching name with conflicting ownership is an error, not permission to adopt/delete it.

---

# 12. Rename semantics

User-facing project rename changes human metadata only. It does not rename:

```text
GitHub managed repository
Workers for Platforms User Worker
D1 database
preview host identity
checkpoint/object prefixes
```

Long-lived provider renames are explicit infrastructure migrations. Never change a `name = ...` literal and assume an in-place provider rename.

---

# 13. OpenTofu naming

Environment roots may remain:

```text
infra/environments/development
infra/environments/production
```

but provider-visible generated names use canonical short environment codes:

```text
dev
prd
```

Example:

```hcl
locals {
  environment_code = "dev"
}
```

Provider-visible targets include:

```text
control-db-dev
apps-prd
```

Do not build a generic naming framework merely to concatenate strings.

---

# 14. Naming helpers in code

Centralize runtime-generated provider names behind small semantic functions, conceptually:

```ts
workerServiceName(service, env)
managedGitHubRepoName(projectId)
userWorkerName(projectId)
productionD1Name(projectId, env)
previewHostLabel(projectId)
providerProjectToken(projectId)
newE2ERunId()
```

Do not expose provider names as public API inputs and do not create a generic `resourceName(parts)` mega-helper.

---

# 15. Current drift to normalize

Known current/stale examples include:

```text
Worker config/code terminology
  vibeeasy-platform
  → canonical deployed API service: api-dev / api-prd

sandbox/preview service
  existing deployed service uses sandbox-dev
  → preserve/converge to sandbox-dev / sandbox-prd

dispatch Worker
  vibeeasy-dispatch
  → dispatch-prd when WfP is enabled

dispatch namespace
  vibeeasy-development or stale vibeeasy-apps-* examples
  → apps-prd (dev only if later justified)

Hyperdrive
  vibeeasy-development-control-plane-db
  → control-db-dev

Neon project
  vibeeasy-development
  → control-db-dev

GitHub managed repo
  app-<raw UUID>
  → app-<full_app_token>

cloud E2E run ID
  cloud-<8 hex>
  → e2e-<12 hex>

stale E2E provider names
  vibeeasy-e2e-* / ve-e2e-*
  → e2e-<run-token>-<role>
```

Do not rename an already-live resource merely because this doc exists. Task 44 must inventory provider truth and choose explicit migration/adoption/grandfathering behavior.

Existing correctly named resources such as `api-dev` and `sandbox-dev` should be converged to/imported/adopted by stable provider identity rather than replaced just to satisfy code history.

---

# 16. Repository-wide consistency rule

Task 44 must sweep all active code/config/docs/tasks/tests for stale provider-name assumptions.

In particular, remove active target examples such as:

```text
vibeeasy-platform-dev
vibeeasy-dispatch-dev
vibeeasy-apps-prd
vibeeasy-control-db-dev
vibeeasy-e2e-...
```

unless the text is explicitly documenting a legacy/current drift value being migrated.

Do **not** remove legitimate semantic/ownership uses of `vibeeasy` such as:

```text
vibeeasy.dev
vibeeasy.workers.dev
GitHub org vibeeasy
branch vibeeasy/dev
vibeeasy/starter
managed-by=vibeeasy
```

---

# 17. Naming checklist

Before adding/changing a provider resource:

```text
Which provider account/org/project already scopes ownership?
Would adding `vibeeasy-` repeat that ownership?
What is the resource's semantic service/role?
Is the resource environment-scoped, app-scoped, nested, or E2E-run-scoped?
Does the parent already encode environment?
Is a mutable user value accidentally being used as identity?
What are the provider's current length/character constraints?
Can lowercase-kebab fit without truncation?
If constrained, is the canonical provider_app_token used?
Is stable provider identity persisted separately from the name?
Does provider metadata add useful ownership context?
Will rename/retry/reconciliation remain safe?
```

If a new ownership prefix, abbreviation, or token scheme is required, update this document before introducing another naming dialect.
