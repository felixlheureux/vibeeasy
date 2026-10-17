# Resource naming conventions

This document owns the naming contract for VibeEasy-managed infrastructure and provider resources.

The goal is to make names **predictable, stable, compact, safe across provider constraints, easy to recognize in dashboards, and independent of mutable user labels**.

The central rule is:

> **Do not encode ownership in a resource name when the provider account, organization, project, namespace, or domain already encodes ownership. Name the resource by semantic role, then add environment only when the resource itself is environment-scoped.**

VibeEasy resources normally live inside dedicated VibeEasy provider scopes. Repeating `vibeeasy-` inside those scopes is redundant and is not the default convention.

Names are operational labels, not durable identity. Provider IDs and VibeEasy durable records remain authoritative.

For domain terminology, [`project-vocabulary.md`](project-vocabulary.md) is authoritative:

```text
Project = VibeEasy-owned resource
application/app = executable/generated software
```

---

## Research basis

Current provider constraints/guidance checked September 2026:

- Cloudflare Worker names support alphanumeric characters and dashes; their `workers.dev` host is already nested under the account subdomain, e.g. `api-dev.vibeeasy.workers.dev`.
- Cloudflare R2 bucket names use lowercase letters, numbers, and dashes, are 3–63 characters, and live in the selected Cloudflare account.
- Cloudflare recommends short descriptive D1 names using ASCII/dashes and including use case/environment where useful.
- Workers for Platforms uses dispatch namespaces inside the selected Cloudflare account.
- DNS labels are limited to 63 characters.

Authoritative references:

- https://developers.cloudflare.com/workers/wrangler/configuration/
- https://developers.cloudflare.com/workers/configuration/routing/workers-dev/
- https://developers.cloudflare.com/r2/buckets/create-buckets/
- https://developers.cloudflare.com/d1/get-started/
- https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/how-workers-for-platforms-works/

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

Platform-owned Cloudflare Workflows use a domain role and environment suffix:
`deployment-dev`, `deployment-prd`, and `deployment-test`; local simulation uses
`deployment-local`. Internal instance IDs use the fixed operation kind
(`deployment` or `project-purge`) followed by the canonical lowercase internal
UUID. They remain below Cloudflare's 100-character instance bound and never
contain customer names or source. Payload version changes do not change instance
identity. Domain records authorize work; neither names nor Workflow retention
establish product ownership or eligibility.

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
Cloudflare account        → VibeEasy account
workers.dev subdomain     → vibeeasy.workers.dev
Neon organization/account → VibeEasy-owned scope
Doppler project           → platform
```

Inside those scopes, do **not** repeat `vibeeasy` in each child name.

Good:

```text
api-dev.vibeeasy.dev
prj-<project-payload>.apps.vibeeasy.dev
control-db-dev
apps-prd
```

Avoid:

```text
vibeeasy-api-dev.vibeeasy.dev
vibeeasy-prj-<project-payload>.apps.vibeeasy.dev
vibeeasy-control-db-dev
vibeeasy-apps-prd
```

A product/ownership prefix is allowed only when a resource genuinely lives in a namespace shared with unrelated products or when an exported/global name would otherwise be ambiguous. That exception must be deliberate and documented.

`vibeeasy` remains correct where it is actually the ownership namespace or semantic value, including:

```text
Cloudflare account/subdomain: vibeeasy.workers.dev
Git branch: vibeeasy/dev
Domain: vibeeasy.dev
provider metadata: managed-by = vibeeasy
```

Never apply a blind repository-wide string replacement.

---

# 4. Resource-scope rule

Do not mechanically append environment to every resource. First classify it:

```text
environment-scoped
Project-scoped across environments
nested under an already environment-scoped parent
E2E-run-scoped
```

Then name it accordingly.

Examples:

- API Worker is environment-scoped → `api-dev`, `api-prd`.
- The dashboard Worker currently targets development upstreams → `dash-dev`; its human URL remains `dash.vibeeasy.dev` at production cutover.
- Control-plane Neon project is environment-scoped → `control-db-dev`, `control-db-prd`.
- A generated application/User Worker nested inside `apps-prd` does not repeat `prd`.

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
| Human control-panel Worker | `dash` | `dash-dev` while bound to development upstreams |
| Workers for Platforms dispatch Worker | `dispatch` | `dispatch-prd` when enabled; `dispatch-dev` only if later explicitly needed |
| Workers for Platforms **application/User-Worker** dispatch namespace | `apps` | `apps-prd`; dev/stg only if later explicitly justified |
| Control-plane Neon project | `control-db` | `control-db-dev`, `control-db-prd` |
| Control-plane Hyperdrive | `control-db` | `control-db-dev`, `control-db-prd` |
| Development DB snapshot R2 bucket, when required | `snapshots` | `snapshots-dev`, `snapshots-prd` |

`apps-prd` is intentionally legitimate application terminology: the namespace contains deployed user applications/User Workers. It is **not** the old VibeEasy Project-domain `apps` table/API vocabulary.

Cloudflare Worker script names remain distinct from public owned-domain hostnames. Provider `workers.dev` URLs are internal coordinates and never public Project URL fallbacks.

The Cloudflare account subdomain already carries product ownership; the Worker name carries service + environment.

Neon project and Hyperdrive may intentionally share `control-db-<env>` because their provider/type already disambiguates them while their logical role is the same.

Do not create a development/staging WfP namespace merely for naming symmetry.

---

Auth OAuth protocol storage uses environment-scoped KV namespaces `oauth-dev` and `oauth-prd`, owned by OpenTofu.

Project source archives use `development-source/v1/<provider-backup-uuid>.tar.zst` in the environment-owned private bucket. PostgreSQL artifact records establish Project ownership; names alone do not. Local `vibeeasy/dev` has no required remote.
The unselected saved-source adapter uses `development-source/v1/<internal-project-uuid>/files/<sha256>` and `development-source/v1/<internal-project-uuid>/manifests/<canonical-manifest-sha256>.json` in that same private bucket. Only the Worker derives keys from a trusted internal Project UUID and a validated digest; manifests contain no storage addresses. These keys are immutable content identities, not ownership proof or a latest-source pointer. PostgreSQL publication in 475 will establish the business reference. The existing archive format remains active until cutover.

The defined saved-source manifest yields a content SHA-256 revision. The digest alone grants no ownership or read/delete authority. The active archive key above remains in use until the later cutover.

# 6. Stable per-Project identity token

Generated Project infrastructure must never depend on mutable Project name/slug.

Canonical public Project IDs are:

```text
prj_<26-char-lowercase-crockford-base32-payload>
```

Define:

```text
full_project_token = payload after `prj_`
```

Use the full token where the provider comfortably supports it.

Never put the raw internal UUID into a new provider resource name when the canonical encoded Project token is available.

Project rename must not rename provider resources.

---

# 7. Constrained per-Project token

For provider names with tight practical limits, define one deterministic:

```text
provider_project_token
```

Locked algorithm:

```text
20 lowercase Crockford-base32 characters
= first 100 bits of SHA-256(canonical public Project ID)
  encoded as lowercase Crockford base32
```

Properties:

- deterministic across retries/processes;
- independent of mutable Project name;
- not a public selector;
- never parsed back into Project identity;
- implemented once, never ad-hoc sliced in individual adapters.

The durable VibeEasy/provider record remains authoritative; matching a generated token/name alone is never proof of ownership.

---

# 8. Per-Project resource grammar

## Workers for Platforms User Worker candidate

The parent dispatch namespace identifies environment. Each immutable deployment candidate is owned by one Project/deployment and uses the canonical Project/deployment naming helper defined by the deployment adapter. It must not derive identity from mutable Project display names.

Candidate scripts use `p-<26-character canonical Project payload>-d-<26-character canonical deployment payload>` (57 characters). `userWorkerCandidateName` in the deployment domain validates both complete UUIDv7 identities through the shared formatters/parsers. The namespace identifies environment; mutable labels, truncated identities and retry suffixes cannot choose a script. Dispatch integration remains a separate activation task.

Seven platform-owned upload tags identify managed-by, resource role/version, canonical public Project/deployment, exact checkpoint, artifact fingerprint and salted asset-manifest digest. Persisted account/namespace/script plus provider immutable tag/etag and PostgreSQL ownership are required evidence; tags/names alone cannot authorize cleanup.

The currently active candidate is selected by `projects.active_deployment_id`; provider names are not routing truth.

## Production D1

Use the constrained Project token:

```text
projdb-<provider_project_token>-<env>
```

Current closed-beta normal form:

```text
projdb-<provider_project_token>-prd
```

Task 36 uses local D1 simulation and creates no real development D1.

The deployment adapter implements `providerProjectToken` once from the canonical public Project ID. PostgreSQL claims this name with the designated account before creation, then records Cloudflare's returned UUID. Exact-name reconciliation applies only while that durable creation claim lacks a UUID; later operations use the UUID exclusively. No mutable Project label, raw UUID, fallback suffix or retry timestamp enters the name.

## Live hostname labels

Development/test uses one reversible DNS-safe Project label for Live:

```text
public ID: prj_<26-character canonical payload>
Live:      prj-<same payload>.apps.vibeeasy.dev
```

Only the fixed separator changes; payloads are never hashed, encoded again or truncated. Live uses `apps.localhost` locally and `apps.vibeeasy.com` in production configuration. Legacy underscore labels and first-level production URLs are unsupported. Production-zone routing/TLS is a separate rollout. The existing development Dispatch script/namespace are retained; this hostname migration does not rename provider resources.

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
project-id = <canonical public Project id>   # Project-owned resources only
e2e-run = <run id>                          # E2E-only resources
```

Do not put secrets, email addresses, mutable Project names, or credentials in tags.

---

# 11. Names are not identity

Never use a provider resource name as the only durable ownership proof.

Reconcile:

```text
VibeEasy durable resource/Project record
+
expected deterministic name
+
provider stable ID / provider truth
```

A matching name with conflicting ownership is an error, not permission to adopt/delete it.

---

# 12. Rename semantics

User-facing Project rename changes human metadata only. It does not rename:

```text
Workers for Platforms User Worker candidate
D1 database
Live host identity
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

Again, `apps-prd` names a provider namespace containing deployed applications; it is not Project-domain vocabulary.

Do not build a generic naming framework merely to concatenate strings.

---

# 14. Naming helpers in code

Centralize runtime-generated provider names behind small semantic functions, conceptually:

```ts
workerServiceName(service, env)
userWorkerCandidateName(projectId, deploymentId)
productionD1Name(projectId, env)
productionApplicationUrl(projectId, appsDomain)
providerProjectToken(projectId)
newE2ERunId()
```

Do not expose provider names as public API inputs and do not create a generic `resourceName(parts)` mega-helper.

---

# 15. Historical naming drift to reject

Old Project-as-App examples are not valid current targets:

```text
Project-owned identifiers/helpers
  full_app_token / provider_app_token
  → full_project_token / provider_project_token
```

Other infrastructure drift may include:

```text
Worker service
  vibeeasy-platform
  → api-dev / api-prd

dispatch Worker
  vibeeasy-dispatch
  → dispatch-prd when WfP is enabled

dispatch application namespace
  stale vibeeasy-apps-* forms
  → apps-prd when production WfP is enabled

Hyperdrive
  vibeeasy-development-control-plane-db
  → control-db-dev

Neon project
  vibeeasy-development
  → control-db-dev

cloud E2E run ID
  cloud-<8 hex>
  → e2e-<12 hex>

stale E2E provider names
  vibeeasy-e2e-* / ve-e2e-*
  → e2e-<run-token>-<role>
```

Do not rename a live provider resource merely because a naming document changed. Reconcile by stable provider identity and use an explicit migration/adoption/grandfathering task when a real resource exists.

---

# 16. Repository-wide consistency rule

Active code/config/docs/tasks/tests must use Project vocabulary for Project-owned provider resources.

Do **not** remove legitimate semantic/ownership uses of `vibeeasy` such as:

```text
vibeeasy.dev
vibeeasy.workers.dev
branch vibeeasy/dev
managed-by=vibeeasy
```

Do **not** remove legitimate application terminology such as:

```text
apps-prd WfP application namespace
apps/platform monorepo application
GitHub App
generated application / production application
```

---

# 17. Naming checklist

Before adding/changing a provider resource:

```text
Which provider account/org/project already scopes ownership?
Would adding `vibeeasy-` repeat that ownership?
What is the resource's semantic service/role?
Is the resource environment-scoped, Project-scoped, nested, or E2E-run-scoped?
Does the parent already encode environment?
Is a mutable user value accidentally being used as identity?
What are the provider's current length/character constraints?
Can lowercase-kebab fit without truncation?
If constrained, is the canonical provider_project_token used?
Is stable provider identity persisted separately from the name?
Does provider metadata add useful ownership context?
Will rename/retry/reconciliation remain safe?
Is any remaining `app` terminology actually describing executable software/upstream product, rather than Project ownership?
```

If a new ownership prefix, abbreviation, or token scheme is required, update this document before introducing another naming dialect.


Trusted production migration compute uses the separate
`vibeeasy-<environment>-production-migrations` Containers application,
`ProductionMigrationRunner` class, `PRODUCTION_MIGRATION_RUNNER` binding and
`migration` image. Its lookup identity is the internal deployment UUID; the
ledger observer uses that UUID plus `:observer`. These are private execution
identities, never public selectors, mutable Project labels or production D1
ownership evidence. This compute never hosts customer application processes.

## Native Project Sandbox identity

The native Containers application is `vibeeasy-<environment>-project-sandbox`, derived by the canonical config owner, with permanent class `ProjectSandbox`, binding `PROJECT_SANDBOX` and image key `project`. DO lookup uses the canonical internal Project UUID, preserving logical Project ownership while a new namespace creates a new physical generation. Isolated cloud fixtures require distinct Worker and Containers application names; changing only the Worker name is insufficient isolation.

Deployment build compute is selected by the internal deployment UUID in the separate
`DEPLOYMENT_BUILD_RUNNER` namespace. Its image role is `build`, using the canonical
container configuration helper. Immutable build objects use
`deployment-build/v1/<deployment-internal-uuid>.json` in the snapshots bucket.
PostgreSQL artifact provenance establishes ownership; the key alone does not. Durable
runner receipts retain exact orphan/upload identity for interruption recovery.

## Production route objects

Dedicated routing KV namespaces use `production-routes-dev`/`production-routes-prd` within the account scope. Local simulation uses a placeholder namespace ID; disposable fixtures use `e2e-<run>-routes`. One Project key is `projects/<canonical public Project ID>`, derived through `@vibeeasy/contracts`. Canonical bounded route JSON records version, Project/deployment public identities, complete immutable candidate script, artifact fingerprint and generation. KV has no CAS; PostgreSQL admits one automatic writer per Project activation. Names do not prove ownership: PostgreSQL activation/candidate records and exact namespace identity and accepted/observed KV write establish it.
