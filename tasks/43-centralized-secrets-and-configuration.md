# Task 43 — Centralized Secrets and Environment Configuration

**Priority: P0 — complete before real-cloud Task 12 acceptance**

## Goal

Replace VibeEasy's scattered `.dev.vars` / `.env.cloud` / Cloudflare / OpenTofu / CI secret handling with one operational model:

```text
Doppler
= authoritative operator-managed values

Git
= names/contracts + safe static config + derived-value rules

local dev / cloud E2E / OpenTofu / deploy / CI
= ephemeral Doppler process injection

Cloudflare Worker secrets
= allowlisted runtime projection only
```

No normal workflow should require a plaintext secret dotenv, PEM file, secret tfvars file, manual shell exports, or copied application credentials across GitHub Actions and Cloudflare.

## Required context

Read first:

- `docs/doppler-bootstrap.md` — **authoritative exact Doppler environment/config/key matrix**
- `docs/local-development.md`
- `docs/testing.md`
- `docs/platform-infrastructure.md`
- `docs/code-architecture.md`
- `docs/task-authoring.md`
- `docs/external-dependency-research.md`
- `tasks/12-real-cloud-golden-e2e.md`
- `AGENTS.md`

Do not invent alternate Doppler configs or key names while implementing this task. If current provider/tool behavior requires a change, update `docs/doppler-bootstrap.md` and this task together.

---

# Locked Doppler topology

Project:

```text
vibeeasy-platform
```

Use three Doppler environments today:

```text
Development  slug: dev
Test         slug: test
Production   slug: prd
```

This consumes 3 of the Doppler Developer plan's 4 environments. Keep the fourth unused. If staging is introduced later, add:

```text
Staging      slug: stg
```

Current config structure:

```text
Development / dev
├── dev              root config
├── dev_personal     Doppler personal config for local overrides
└── dev_ops          branch config for development deploy/OpenTofu credentials

Test / test
└── test             root config for real-cloud acceptance only

Production / prd
├── prd              root config
└── prd_ops          branch config for production deploy/OpenTofu credentials
```

Branch configs use normal Doppler root-branch inheritance. Do not depend on Doppler's separate paid cross-config Config Inheritance feature.

Ordinary unit/integration/runtime tests do not use Doppler.

---

# Locked naming convention

Doppler keys use canonical `UPPER_SNAKE_CASE` names.

Do not prefix normal keys with environment names (`DEV_`, `TEST_`, `PRD_`). Config scope already supplies the environment.

Provider-native names remain provider-native:

```text
CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID
NEON_API_KEY
NEON_REGION_ID
DATABASE_URL
```

Cloud-test harness names retain `VIBEEASY_CLOUD_TEST_*` because that prefix identifies a separate privileged consumer/trust boundary.

Do not store literal `TF_VAR_*` keys in Doppler. The infra wrapper maps canonical Doppler names into OpenTofu child-process names in memory:

```text
CLOUDFLARE_ACCOUNT_ID
→ TF_VAR_cloudflare_account_id

NEON_REGION_ID
→ TF_VAR_neon_region_id
```

Do not create duplicate aliases for the same value without a real consumer requirement.

---

# Exact key matrix

`docs/doppler-bootstrap.md` owns the full descriptions/generation/migration guidance. The implementation must enforce the following target matrix.

## `dev`

```text
BETTER_AUTH_SECRET
BETTER_AUTH_URL
GITHUB_APP_ID
GITHUB_APP_INSTALLATION_ID
GITHUB_APP_PRIVATE_KEY_PKCS8
SANDBOX_ACCESS_SECRET
SANDBOX_HOSTNAME
```

`GITHUB_APP_ID` and `GITHUB_APP_INSTALLATION_ID` are configuration identifiers, not Worker secrets.

## `dev_personal`

Inherits `dev`. Override/add only:

```text
BETTER_AUTH_URL=http://localhost:8787
BETTER_AUTH_SECRET=<local-only secret>
SANDBOX_ACCESS_SECRET=<local-only secret>
DATABASE_URL=<direct local/dev PostgreSQL URL>
CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=<direct PostgreSQL URL>
```

Do not duplicate inherited GitHub App values unless intentionally using a separate local GitHub App.

## `dev_ops`

Inherits `dev`. Add:

```text
CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID
NEON_API_KEY
NEON_REGION_ID
```

Add remote-state backend authentication here only after the backend is selected and its exact provider-native auth variables have been researched.

## `test`

Real-cloud Task-12 harness only:

```text
VIBEEASY_CLOUD_TEST_PLATFORM_URL
VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID
VIBEEASY_CLOUD_TEST_DATABASE_URL
VIBEEASY_CLOUD_TEST_CLOUDFLARE_ACCOUNT_ID
VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN
VIBEEASY_CLOUD_TEST_GITHUB_APP_ID
VIBEEASY_CLOUD_TEST_GITHUB_INSTALLATION_ID
VIBEEASY_CLOUD_TEST_GITHUB_ORGANIZATION
VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_PKCS8
```

Replace the repository's current file-path convention:

```text
VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_FILE
```

with the direct multiline Doppler value:

```text
VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_PKCS8
```

No local PEM materialization in the normal workflow.

## `prd`

Production equivalents, with independent production secrets:

```text
BETTER_AUTH_SECRET
BETTER_AUTH_URL
GITHUB_APP_ID
GITHUB_APP_INSTALLATION_ID
GITHUB_APP_PRIVATE_KEY_PKCS8
SANDBOX_ACCESS_SECRET
SANDBOX_HOSTNAME
```

Do not reuse development auth/signing/private-key material in production.

## `prd_ops`

Inherits `prd`. Add:

```text
CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID
NEON_API_KEY
NEON_REGION_ID
```

Backend credentials are added only after the protected remote backend is selected.

---

# Values that must not live in Doppler

Derived deployment values:

```text
VIBEEASY_RELEASE
  ← Git commit SHA

VIBEEASY_ENVIRONMENT
  ← selected target

VIBEEASY_HYPERDRIVE_ID
  ← named OpenTofu output hyperdrive_id

dispatch_namespace
neon_project_id
  ← OpenTofu outputs
```

Safe static committed values unless a real environment difference appears:

```text
GITHUB_ORGANIZATION=vibeeasy
GITHUB_STARTER_TEMPLATE=vibeeasy/starter
SANDBOX_SLEEP_AFTER=2m
```

OpenTofu adapter keys not stored in Doppler:

```text
TF_VAR_cloudflare_account_id
TF_VAR_neon_region_id
```

CI bootstrap identity:

```text
DOPPLER_TOKEN
```

must not be stored inside Doppler itself. Prefer the narrowest current CI→Doppler authentication mechanism supported by the active plan; otherwise use one environment-scoped bootstrap token in CI.

---

# Current repo migration starting points

Inspect first:

```text
package.json
apps/platform/package.json
apps/platform/wrangler.jsonc
apps/platform/scripts/wrangler-config.mjs
apps/platform/.dev.vars.example
.env.cloud.example
tests/cloud/config.ts
tests/cloud/preflight.ts
tests/cloud/providers/**
packages/db/drizzle.config.ts
infra/environments/development/**
infra/environments/production/**
infra/modules/**
.github/workflows/**
.gitignore
```

Current known drift:

```text
platform dev still passes --env-file .dev.vars
cloud E2E still loads .env.cloud
cloud E2E private key is file-path based
GITHUB_APP_ID / GITHUB_APP_INSTALLATION_ID are currently declared Worker secrets
wrangler-config accepts manually supplied VIBEEASY_HYPERDRIVE_ID
OpenTofu roots still include staging even though current product environments are dev + prd
```

Do not delete the infrastructure staging root merely as part of this secrets task unless the infrastructure architecture intentionally removes staging. It may remain dormant/validated. No user-facing staging deploy/sync command should be exposed until staging is an actual environment.

---

# Required root pnpm command surface

## Secret management

```bash
corepack pnpm secrets:setup
corepack pnpm secrets:doctor
corepack pnpm secrets:contract
corepack pnpm secrets:scan

corepack pnpm secrets:sync:development
corepack pnpm secrets:sync:production
```

No `secrets:sync:staging` command until staging exists operationally.

### `secrets:setup`

- verify Doppler CLI exists/authenticated;
- configure repository default to `vibeeasy-platform / dev_personal`;
- never print values;
- do not automate account creation/login.

### `secrets:doctor`

Inspect names/metadata only and validate:

```text
dev
dev_personal
dev_ops
test
prd
prd_ops
```

Production may be reported as `not bootstrapped` rather than invalid until production setup is intentionally performed.

This command is remote/operational and not part of `pnpm check`.

### `secrets:contract`

Offline deterministic repository check. At minimum reject:

```text
--env-file .dev.vars
active .env.cloud loading
normal plaintext secret dotenv/PEM workflow
unsafe all-Doppler-values → Worker sync
GITHUB_APP_ID / GITHUB_APP_INSTALLATION_ID in secrets.required
secret-bearing tfvars conventions
literal Doppler TF_VAR_* contract
cloud-test private-key file convention
```

### `secrets:scan`

Run Secretlint with masked diagnostics and no live provider/Doppler dependency. Include in `pnpm check`.

## Local development

```bash
corepack pnpm dev:api
corepack pnpm db:migrate:dev
```

Both use:

```text
vibeeasy-platform / dev_personal
```

Ordinary deterministic tests stay Doppler-independent.

## Cloud acceptance

```bash
corepack pnpm test:cloud
```

Public command selects:

```text
vibeeasy-platform / test
```

then calls an internal raw runner such as:

```text
test:cloud:run
```

The harness reads injected process environment only.

## OpenTofu

Public operational environments today:

```bash
corepack pnpm infra:validate
corepack pnpm infra:init development
corepack pnpm infra:plan development
corepack pnpm infra:apply development
corepack pnpm infra:init production
corepack pnpm infra:plan production
corepack pnpm infra:apply production
```

Mapping:

```text
development → Doppler dev_ops → infra/environments/development
production  → Doppler prd_ops → infra/environments/production
```

`infra:validate` may continue validating a dormant staging root offline if it exists in the repo; no staging Doppler config is required.

The infra wrapper maps canonical keys to Tofu vars in the child process and does not materialize tfvars.

## Platform deploy

```bash
corepack pnpm platform:deploy:development
corepack pnpm platform:deploy:production
```

Each wrapper must:

```text
select matching ops config
→ resolve exact environment/state
→ read only explicitly allowlisted non-sensitive Tofu outputs
→ generate Worker deploy config
→ sync only Worker secrets.required
→ deploy the exact same target
```

No production/development fallback.

---

# Worker secret projection

After reclassification, the current Worker runtime secret allowlist should approximately be:

```text
BETTER_AUTH_SECRET
GITHUB_APP_PRIVATE_KEY_PKCS8
SANDBOX_ACCESS_SECRET
```

and environment-specific normal vars should include:

```text
BETTER_AUTH_URL
GITHUB_APP_ID
GITHUB_APP_INSTALLATION_ID
SANDBOX_HOSTNAME
```

Static vars remain committed where safe.

The sync script must build the payload in memory from `secrets.required` only and stream it to workspace-pinned `wrangler secret bulk` stdin.

Never pipe an entire Doppler config into Wrangler.

---

# OpenTofu rules

Provider auth stays provider-native:

```text
CLOUDFLARE_API_TOKEN
NEON_API_KEY
```

Environment-specific OpenTofu inputs originate from canonical Doppler names and are transformed in the child process.

Sensitive generated infrastructure values may still be stored in OpenTofu state. Doppler does not solve state security.

Before real environment apply, use a protected encrypted/locked remote backend. Research the actual selected backend before adding backend auth keys to Doppler.

Deployment tooling may read named safe outputs such as:

```text
hyperdrive_id
dispatch_namespace
```

Do not use generic `tofu output -json` → environment export.

---

# Implementation milestones

## 0 — inventory every existing value

Classify every environment/config input by:

```text
consumer
secret/config/derived
Doppler config
Worker runtime?
OpenTofu provider/input/backend?
cloud-test operator?
state exposure?
migration action
```

Gate: do not remove any source until every consumer is known.

## 1 — verify manual Doppler bootstrap

Use `docs/doppler-bootstrap.md` as the exact setup contract. Add `doppler.yaml` targeting `dev_personal`.

Gate: required development/test configs contain the required names before cutover.

## 2 — reclassify Worker secrets vs vars

Move GitHub App identifiers out of Worker secrets. Make environment-specific normal vars injected/generated from selected config. Regenerate Worker types.

## 3 — local cutover

Remove `.dev.vars`/`--env-file`; make `dev:api` + `db:migrate:dev` use `dev_personal`.

Gate: local Worker/migrations work with no plaintext secret file.

## 4 — cloud E2E cutover

Remove `.env.cloud` loading/private-key file path; make `test:cloud` use Doppler `test` and multiline key input.

Gate: Task 12 preflight succeeds/fails from injected names only.

## 5 — OpenTofu wrapper

Implement strict dev/prd mapping, canonical-name → TF_VAR transformation, provider env, protected backend init/plan/apply behavior.

Gate: no real apply while sensitive state remains unprotected local state.

## 6 — allowlisted Worker sync

Implement development/production sync wrappers using `secrets.required` only.

Gate: extra operator/provider values visible to the process cannot enter Worker sync payload.

## 7 — platform deploy wrappers

Resolve named Tofu outputs internally, sync runtime secrets, deploy same target.

Prove development first; do not mutate production solely to satisfy this task.

## 8 — CI bootstrap

Use the same root pnpm commands. Prefer supported short-lived CI→Doppler auth; otherwise one narrow bootstrap credential per environment, never copied app/provider secrets.

## 9 — scanning/contract defense

Add Secretlint + deterministic `secrets:contract` to `pnpm check`.

## 10 — docs and legacy retirement

Create/update `docs/secrets.md` for implemented operational behavior, update local/testing/infra docs + Task 12, and remove stale active `.dev.vars` / `.env.cloud` guidance after proven cutover.

---

# Acceptance criteria

- exact Doppler project/config topology matches `docs/doppler-bootstrap.md`;
- only 3 Doppler environments are required now: `dev`, `test`, `prd`;
- fourth Developer-plan environment remains free for future `stg`;
- `dev_personal`, `dev_ops`, and `prd_ops` use normal branch/personal-config inheritance;
- local dev works without `.dev.vars`/`.env`;
- cloud E2E works without `.env.cloud`/local secret PEM;
- cloud E2E uses `VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_PKCS8` directly;
- Worker sync exposes only checked-in `secrets.required` names;
- GitHub App IDs are no longer Worker secrets;
- provider auth remains `CLOUDFLARE_API_TOKEN` / `NEON_API_KEY`;
- Doppler stores `CLOUDFLARE_ACCOUNT_ID` / `NEON_REGION_ID`, not literal `TF_VAR_*` keys;
- `VIBEEASY_RELEASE`, `VIBEEASY_ENVIRONMENT`, and `VIBEEASY_HYPERDRIVE_ID` are derived, not Doppler values;
- protected remote state exists before real environment apply;
- deploy wrappers consume only named non-sensitive Tofu outputs;
- required pnpm secret/local/test/infra/deploy commands exist;
- deterministic `pnpm check` needs no Doppler/provider access and includes secret contract + scan checks;
- active docs no longer teach plaintext secret files;
- no secret is committed/logged/materialized by normal workflows.

## Stop condition

Stop when development has safely cut over, Task 12 can use Doppler `test`, deterministic checks are green, development secret sync/deploy can be proven when credentials are available, and no normal workflow depends on plaintext secret files.

Do not bootstrap or deploy production solely to finish this task.

## Non-goals

- no customer-facing secret vault;
- no Cloudflare Secrets Store yet;
- no generic secret-provider abstraction;
- no production rotation system;
- no staging operational environment until staging actually exists;
- no generic Tofu output-to-env dump;
- no unrelated auth/provider permission redesign.

## Completion report

Report:

```text
Implemented:
Research:
Doppler configs checked:
Tests:
Operational evidence:
- dev:api
- db:migrate:dev
- test:cloud
- infra:init/plan development
- secrets:sync:development
- platform:deploy:development
Production mutations intentionally not run:
Docs impact:
Deviations:
Follow-ups intentionally not done:
```
