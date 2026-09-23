# Resource naming conventions

This document owns the naming contract for VibeEasy-managed infrastructure and provider resources.

The goal is not to make every provider name identical. The goal is to make names **predictable, stable, safe across provider constraints, easy to recognize in dashboards, and independent of mutable user labels**.

The central rule is:

> **Use one semantic naming grammar, then adapt it to each provider's length/character constraints through a small deterministic naming helper.**

Names are for human operations and deterministic convergence. Provider IDs and VibeEasy durable records remain the authoritative identity.

---

## Research basis

Current provider guidance/constraints checked September 2026:

- Cloudflare Worker names support alphanumeric characters and dashes; when used on `workers.dev`, keep names at 63 characters or fewer and avoid leading/trailing dashes.
- Cloudflare R2 bucket names use lowercase letters, numbers, and dashes, are 3–63 characters, and cannot begin/end with a dash.
- Cloudflare recommends short descriptive D1 database names using ASCII/dashes and including use case/environment; their current guidance recommends keeping names shorter than 32 characters.
- GitHub repository names may be up to 100 characters and support ASCII letters, digits, `.`, `-`, and `_`.
- Workers for Platforms recommends one dispatch namespace for all customer Workers in an environment, not one namespace per customer.
- DNS labels are limited to 63 characters; VibeEasy preview labels therefore remain lowercase/dash-safe and comfortably below that bound.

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

Use these short environment codes in external resource names:

```text
dev   development
test  real-cloud test/E2E infrastructure only
prd   production
stg   reserved for future staging
```

Do not use mixed synonyms such as:

```text
development
dev-prod
production
prod
live
qa
```

inside provider resource names.

Human docs/UI may say “Development” or “Production”; external resource names use the canonical codes above.

---

# 2. Character/style convention

For provider-visible names, default to:

```text
lowercase-kebab-case
```

Allowed common denominator:

```text
[a-z0-9-]
```

Do not use underscores, spaces, uppercase letters, punctuation, or Unicode in generated provider resource names unless a provider-owned identifier forces it.

Why: this format works naturally with DNS, Workers, R2, D1, GitHub, and most provider APIs and avoids provider-specific normalization surprises.

OpenTofu **internal block labels** are code identifiers and remain `snake_case`, e.g.:

```hcl
resource "cloudflare_hyperdrive_config" "control_plane_db" { ... }
```

The external `name` attribute follows this document; the OpenTofu address does not need to mirror it literally.

---

# 3. Resource-scope rule

Do **not** mechanically append the environment to every resource.

First classify the resource scope:

```text
environment-scoped
app-scoped across environments
nested under an already environment-scoped parent
E2E-run-scoped
```

Then name it accordingly.

Examples:

- Platform Worker is environment-scoped → include `dev` / `prd`.
- Control-plane Neon project is environment-scoped → include `dev` / `prd`.
- Managed GitHub source repository is **app-scoped across environments** because `vibeeasy/dev` and `main` represent development/production source in the same repository → do **not** add environment.
- User Worker lives inside an environment-scoped dispatch namespace → do not repeat environment in the child name.
- Preview hostname lives under an environment-specific preview domain → do not repeat environment in the left-hand label.

The environment suffix is a scope discriminator, not decoration.

---

# 4. Long-lived platform resource grammar

Account/project-level resources owned by one VibeEasy environment use:

```text
vibeeasy-<role>-<env>
```

Examples:

```text
vibeeasy-platform-dev
vibeeasy-platform-prd

vibeeasy-dispatch-dev
vibeeasy-dispatch-prd

vibeeasy-apps-dev
vibeeasy-apps-prd

vibeeasy-control-db-dev
vibeeasy-control-db-prd

vibeeasy-snapshots-dev
vibeeasy-snapshots-prd
```

Rules:

1. `vibeeasy` is the ownership/product prefix for long-lived provider resources.
2. `role` describes the logical responsibility, not the provider product unless provider distinction is necessary.
3. environment is the final component when the resource itself is environment-scoped.
4. do not include region unless VibeEasy intentionally owns multiple same-role resources in one environment.
5. do not include timestamps, Git SHAs, usernames, ticket numbers, or mutable labels in durable resource names.
6. keep long-lived names below 63 characters even when a provider permits more.

---

# 5. Locked long-lived role registry

Use these role names for the current architecture:

| Logical resource | External role/name |
| --- | --- |
| Platform/API Worker | `platform` |
| Workers for Platforms dispatch Worker | `dispatch` |
| Workers for Platforms dispatch namespace | `apps` |
| Control-plane Neon project | `control-db` |
| Control-plane Hyperdrive configuration | `control-db` |
| Development DB snapshot R2 bucket, when Task 36 requires it | `snapshots` |

Therefore the intended names are:

```text
Cloudflare platform Worker
  vibeeasy-platform-dev
  vibeeasy-platform-prd

Cloudflare dispatch Worker
  vibeeasy-dispatch-dev
  vibeeasy-dispatch-prd

Workers for Platforms dispatch namespace
  vibeeasy-apps-dev
  vibeeasy-apps-prd

Neon control-plane project
  vibeeasy-control-db-dev
  vibeeasy-control-db-prd

Cloudflare Hyperdrive
  vibeeasy-control-db-dev
  vibeeasy-control-db-prd

Future R2 checkpoint bucket
  vibeeasy-snapshots-dev
  vibeeasy-snapshots-prd
```

Having the Neon project and Hyperdrive share the same logical external name is intentional: provider/type already disambiguates them, while the logical role remains obvious.

Do not invent synonyms (`backend-db`, `postgres`, `database`, `hyperdrive-db`, etc.) per provider.

---

# 6. Stable per-app identity token

Generated app infrastructure must never depend on the mutable app name/slug.

Current public app IDs are:

```text
app_<26-char-lowercase-crockford-base32-payload>
```

Define:

```text
full_app_token = the 26-character payload after `app_`
```

Example shape:

```text
app_01k...xyz
→ full_app_token = 01k...xyz
```

Use `full_app_token` when the provider comfortably supports it.

Never put the raw internal UUID into a new provider resource name when the canonical encoded app token is available.

Do not derive provider identity from the user-visible slug. App rename must not rename underlying provider resources.

---

# 7. Constrained per-app token

Some provider names have tight practical limits, especially D1 where Cloudflare recommends names shorter than 32 characters while still including environment/use-case context.

For those resources, define one deterministic:

```text
provider_app_token
```

with these locked properties:

```text
20 lowercase Crockford-base32 characters
computed deterministically from SHA-256(canonical public app ID)
first 100 digest bits encoded to 20 base32 chars
```

This token is:

- stable across retries/processes;
- independent of mutable app name;
- short enough for constrained provider names;
- not a public selector or replacement for `app_id`;
- never parsed back into an app identity.

The database/provider resource record remains authoritative. Before provisioning a same-name resource, reconciliation must still verify ownership rather than trusting the token alone.

Implement this algorithm once; do not hand-truncate IDs independently in adapters.

---

# 8. Per-app resource grammar

## GitHub managed source repository

The repository is **one durable source repository per app across development and production**. Branches distinguish source intent (`vibeeasy/dev` vs `main`), so the repository name must not include an environment suffix.

Use:

```text
app-<full_app_token>
```

This is stable, shorter than the current raw-UUID form, and well under GitHub's name limit.

Existing current code uses `app-<raw-uuid>`; Task 44 owns normalization/migration policy before this changes in live environments.

## Workers for Platforms user Worker

The dispatch namespace already identifies the environment:

```text
vibeeasy-apps-dev
vibeeasy-apps-prd
```

So avoid redundant environment text inside each user Worker name:

```text
app-<full_app_token>
```

Do not create one dispatch namespace per app/customer.

## Per-app production D1

A real production D1 belongs to one deployment environment and is not shared with local preview state.

Use the constrained token because D1 naming should stay compact:

```text
appdb-<provider_app_token>-<env>
```

Examples have 30 characters:

```text
appdb-<20 chars>-dev
appdb-<20 chars>-prd
```

For the current closed-beta architecture, Task 31 provisions the real per-app D1 for production, so `-prd` is the normal deployed form. `-dev` remains reserved for any future real development D1 architecture; Task 36 itself uses local D1 simulation and creates no real D1.

## Preview hostname

Use the full stable app token:

```text
app-<full_app_token>.<preview-domain>
```

Do not repeat the environment in the left-hand label when the selected preview domain already scopes the environment.

This matches the Task-27 origin model and stays below the 63-character DNS-label limit.

---

# 9. Ephemeral E2E/test resources

A real-cloud suite uses one run ID:

```text
e2e-<12-lowercase-hex-chars>
```

The 12 hex characters are cryptographically random (48 bits). Do not derive the run ID from timestamp alone.

Example:

```text
e2e-a94fd03c812e
```

For provider resources created directly by the trusted E2E harness, use:

```text
vibeeasy-e2e-<run-token>-<role>
```

where provider length permits it.

For tighter provider limits, shorten only the product prefix first, preserving `e2e`, run token, and role:

```text
ve-e2e-<run-token>-<role>
```

Do not use ambiguous prefixes such as:

```text
cloud-
test-
tmp-
foo-
```

without the VibeEasy/E2E ownership context.

Test cleanup must **not** trust the resource name alone. Register provider IDs/ownership as resources are created and use provider metadata/tags where available.

---

# 10. Provider tags / metadata

Where a provider supports tags or metadata, use them in addition to names.

Recommended metadata keys conceptually:

```text
managed-by = vibeeasy
environment = dev | test | prd
resource-role = <role>
app-id = <canonical public app id>       # app-owned resources only
e2e-run = <run id>                      # E2E-only resources
```

Do not place secrets, email addresses, mutable app names, or raw provider credentials into tags.

Provider tagging capabilities differ; follow current provider docs when implementing.

---

# 11. Names are not identity

Never use a provider resource name as the only durable ownership proof.

VibeEasy must persist provider IDs/numbers where the provider exposes stable IDs and must reconcile:

```text
VibeEasy durable app/resource record
+
expected deterministic name
+
provider stable ID / provider truth
```

A matching name with conflicting ownership is an error, not permission to adopt the resource silently.

This rule is especially important for retry/idempotency and maintenance cleanup.

---

# 12. Rename semantics

User-facing app rename changes:

```text
app.name
app.slug
human-visible metadata/descriptions where safe
```

It does **not** rename:

```text
GitHub managed repository
Workers for Platforms user Worker
D1 database
preview host identity
checkpoint/object prefixes
```

Provider resource identity is based on stable app identity, not mutable branding.

Long-lived platform resource renames are infrastructure migrations and must be handled explicitly through provider/OpenTofu migration procedures; do not silently change a `name = ...` literal and assume an in-place rename.

---

# 13. Resource naming and OpenTofu

OpenTofu environment roots must use canonical environment codes when constructing external names:

```text
dev
prd
```

Do not pass full words such as `development` / `production` into external naming helpers.

The code-level environment directory may remain:

```text
infra/environments/development
infra/environments/production
```

but the provider-visible value is the canonical short code.

Provider resource names should be generated from one local/module convention rather than copied literal strings throughout roots.

Example conceptual local:

```hcl
locals {
  environment_code = "dev"
}
```

Then modules own the semantic provider name such as:

```text
vibeeasy-control-db-dev
```

Do not create a generic mega naming module solely to concatenate strings.

---

# 14. Resource naming and code

Runtime-generated names (GitHub repos, user Workers, per-app D1, preview labels, E2E IDs) must go through a small centralized naming module rather than string interpolation scattered through provider adapters.

The naming module should expose semantic functions, conceptually:

```ts
managedGitHubRepoName(appId)
userWorkerName(appId)
productionD1Name(appId, env)
previewHostLabel(appId)
newE2ERunId()
```

Do not create a generic `resourceName(parts: string[])` API. Typed semantic functions make incorrect scopes/environment duplication harder.

The naming module is internal infrastructure/provider logic; public API clients do not choose provider resource names.

---

# 15. Current drift to normalize

Current repository examples that do not yet match this contract include:

```text
platform Worker
  vibeeasy-platform
  → target vibeeasy-platform-dev / -prd

dispatch Worker
  vibeeasy-dispatch
  → target vibeeasy-dispatch-dev / -prd

dispatch namespace
  vibeeasy-development
  → target vibeeasy-apps-dev

Hyperdrive
  vibeeasy-development-control-plane-db
  → target vibeeasy-control-db-dev

Neon project
  vibeeasy-development
  → target vibeeasy-control-db-dev

GitHub managed repo
  app-<raw UUID>
  → target app-<full_app_token>

cloud E2E run ID
  cloud-<8 hex>
  → target e2e-<12 hex>
```

Do not rename already-live long-lived provider resources merely because this doc exists. Task 44 must first verify whether the resource is live, inspect current state/provider rename behavior, and choose an explicit migration or grandfathered exception.

---

# 16. Naming checklist for new resources

Before adding a provider resource:

```text
Is it long-lived platform, app-scoped, environment-scoped, nested under an environment-scoped parent, or ephemeral E2E?
Which environment owns it, if any?
Does the parent namespace/domain already encode the environment?
Would adding an environment suffix incorrectly imply multiple resources when architecture owns exactly one?
Is a mutable user value accidentally being used as identity?
What is the provider's current length/character constraint?
Can the common lowercase-kebab form fit without truncation?
If constrained, is the central provider_app_token used rather than ad-hoc slicing?
Is stable provider identity persisted separately from the name?
Does the provider support useful ownership tags/metadata?
Will rename/retry/reconciliation remain safe?
```

If the answer requires inventing a new abbreviation/token scheme, update this document first instead of silently introducing another naming dialect.
