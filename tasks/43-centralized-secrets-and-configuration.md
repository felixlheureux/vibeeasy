# Task 43 — Centralized Secrets and Environment Configuration

**Priority: P0 — complete before real-cloud Task 12 acceptance**

## Goal

Replace VibeEasy's scattered local/cloud/infrastructure secret workflow with one explicit operational model:

```text
Doppler
= authoritative environment-specific operational values

Git
= names/contracts/classification + safe static configuration

local dev / cloud tests / CI / OpenTofu
= ephemeral process injection from Doppler

Cloudflare Worker secrets
= allowlisted derived runtime projection
```

Normal development must no longer require manually synchronized values in:

```text
apps/platform/.dev.vars
.env.cloud
*.tfvars containing secrets
local PEM files
random shell exports
GitHub Actions copies of application secrets
Cloudflare dashboard + local files maintained independently
```

A secret or environment-specific operational value is authored/rotated in one place and consumed through a stable `pnpm` command.

## Why now

Task 12 is about to exercise the real deployed platform while the repository currently has separate local Worker, cloud-test, Cloudflare, CI, and OpenTofu configuration paths.

Complete this task before finishing/rerunning Task 12 so the first real-cloud acceptance validates the final operational model instead of hardening conventions we immediately delete.

This task manages **VibeEasy platform/operator configuration**. It does not implement customer-facing secret storage.

---

# Required context

Read before editing:

- `docs/local-development.md`
- `docs/testing.md`
- `docs/platform-infrastructure.md`
- `docs/code-architecture.md`
- `docs/task-authoring.md`
- `docs/external-dependency-research.md`
- `tasks/12-real-cloud-golden-e2e.md`
- `AGENTS.md`

---

# Current implementation / starting map

Inspect first:

```text
package.json
apps/platform/package.json
apps/platform/wrangler.jsonc
apps/platform/scripts/wrangler-config.mjs
apps/platform/.dev.vars.example
.env.cloud.example
.gitignore
tests/cloud/**
.github/workflows/**
infra/environments/development/**
infra/environments/staging/**
infra/environments/production/**
infra/modules/**
docs/local-development.md
docs/platform-infrastructure.md
```

Search the repository for:

```text
process.env
.env
.dev.vars
*.tfvars
TF_VAR_
CLOUDFLARE_API_TOKEN
NEON_API_KEY
DATABASE_URL
BETTER_AUTH_SECRET
SANDBOX_ACCESS_SECRET
GITHUB_APP_PRIVATE_KEY_PKCS8
DOPPLER_TOKEN
wrangler secret
tofu output
```

Classify every result before changing/removing a convention.

## Current concrete state

### Local Worker

`apps/platform/package.json` currently runs Wrangler with:

```text
--env-file .dev.vars
```

### Cloud acceptance

`.env.cloud.example` documents a second local plaintext secret/config path.

### Deployed Worker

`apps/platform/wrangler.jsonc` has `secrets.required`, with real values managed separately in Cloudflare.

### OpenTofu

The environment roots currently declare non-secret infrastructure inputs such as:

```text
cloudflare_account_id
neon_region_id
```

and provider blocks rely on provider environment authentication.

The Cloudflare platform module receives the generated Neon database password in order to configure Hyperdrive. That value can therefore enter OpenTofu state even if its variable/output is marked sensitive.

Current useful non-sensitive outputs include:

```text
neon_project_id
hyperdrive_id
dispatch_namespace
```

The deploy configuration currently expects values such as `VIBEEASY_HYPERDRIVE_ID` to be supplied externally rather than being wired through one controlled deployment wrapper.

---

# Current external research — 2026-09-23

Re-check exact installed/provider behavior immediately before implementation.

## Doppler

Current supported model:

```text
doppler setup
doppler run -p PROJECT -c CONFIG -- <command>
doppler secrets --only-names --json
```

Use process injection rather than exporting persistent dotenv files.

Initial project/config contract:

```text
project: vibeeasy-platform

configs:
  dev_local
  dev
  stg
  prd
  cloud_test
```

Keep `cloud_test` separate from `dev`: the test harness has operator/provider credentials that the deployed development Worker does not need.

## Wrangler local secrets

With `secrets.required`, Wrangler can source those declared names from `process.env` during local development. `.dev.vars` is unnecessary when Doppler already injects the values.

## Wrangler deployed secrets

`wrangler secret bulk` accepts a JSON secret map through stdin.

The complete Doppler config must **never** be piped into the Worker. `apps/platform/wrangler.jsonc -> secrets.required` is the checked-in allowlist.

## OpenTofu input variables

OpenTofu supports input variables through:

```text
TF_VAR_<variable_name>
```

For the current environment roots, environment-specific values can therefore be injected by Doppler as names such as:

```text
TF_VAR_cloudflare_account_id
TF_VAR_neon_region_id
```

Do not create plaintext `development.tfvars`, `staging.tfvars`, etc. merely to move these values out of the shell.

Safe truly static infrastructure configuration should stay committed directly in `.tf`/module defaults rather than being moved into Doppler unnecessarily.

Official reference:

- https://opentofu.org/docs/cli/config/environment-variables/

## Provider authentication

Keep provider authentication in provider-supported environment variables rather than duplicating tokens as OpenTofu input variables.

Current provider mechanisms include:

```text
Cloudflare provider:
  CLOUDFLARE_API_TOKEN

Neon provider 0.18.x:
  NEON_API_KEY
```

Do **not** add variables like:

```text
TF_VAR_cloudflare_api_token
TF_VAR_neon_api_key
```

unless an exact provider constraint later makes that unavoidable.

Official references:

- https://developers.cloudflare.com/api/terraform/
- https://registry.terraform.io/providers/kislerdm/neon/latest/docs

## OpenTofu state is a separate secret boundary

Marking an input `sensitive = true` suppresses normal CLI display but **does not prevent a used value from being stored in state**.

OpenTofu state must therefore be treated as sensitive whenever resources contain passwords/private data.

Current VibeEasy infrastructure already has this concern because the generated Neon password is passed into the Hyperdrive resource.

Required architecture:

```text
Doppler protects input/auth values before execution
+
remote encrypted/locked OpenTofu backend protects resulting state
```

Do not claim Doppler eliminates secrets from state.

Local state is not acceptable for real environment apply once sensitive infrastructure is managed.

Official references:

- https://opentofu.org/docs/language/state/sensitive-data/
- https://opentofu.org/docs/language/state/backends/

## Backend credentials

Backend configuration has two categories:

```text
safe backend coordinates/settings
→ committed config / safe generated args where appropriate

backend authentication credentials
→ Doppler-injected backend/provider environment mechanism
```

Do not commit backend access keys in `.tf`, `.tfvars`, or `backend.hcl`.

The exact S3-compatible backend mechanism must be researched against the actual selected backend before implementation. Do not invent AWS-style variable names until the backend is configured.

## OpenTofu outputs

Do not encourage generic:

```text
tofu output -json
```

as an environment bootstrap mechanism. Raw/JSON output can expose sensitive state/output values.

Deployment tooling should read only explicitly allowlisted **non-sensitive output names** it needs, e.g.:

```text
hyperdrive_id
dispatch_namespace
```

and pass them internally to Wrangler config generation/deployment.

## CI bootstrap

Prefer Doppler GitHub OIDC/service-account identities when available. Otherwise GitHub Actions may contain one environment-scoped Doppler bootstrap token.

GitHub Actions must not become a second copy of all Worker/provider/OpenTofu credentials.

## Secret scanning

Add Secretlint to deterministic repository checks. GitHub push protection, when available, is defense in depth rather than the only control.

---

# Locked decisions / invariants

1. **Doppler is the authoritative source for VibeEasy operational secret/environment-specific values.**
2. Git owns names, classification, static safe defaults, and command wiring; Git never owns secret values.
3. Local development uses ephemeral process injection, not `.dev.vars`/`.env` secret files.
4. Cloud acceptance uses ephemeral process injection, not `.env.cloud`/PEM files.
5. Cloudflare Worker secrets are an allowlisted derived projection.
6. OpenTofu provider credentials are provider environment variables, not duplicated as `TF_VAR_*` values.
7. Environment-specific OpenTofu input variables use `TF_VAR_*` through Doppler when they should not be committed.
8. Static non-sensitive infrastructure values remain committed when practical.
9. Sensitive values that enter managed resources may still enter OpenTofu state; state security is mandatory and separate from Doppler.
10. No real-environment `tofu apply` may depend on unprotected local state once sensitive state exists.
11. Deployment wrappers consume explicit non-sensitive Tofu outputs internally rather than asking developers to copy/paste them into shell variables.
12. `GITHUB_APP_ID` and `GITHUB_APP_INSTALLATION_ID` are configuration identifiers, not Worker secrets.
13. `corepack pnpm check` remains independent of Doppler and live providers.
14. No secret value is printed by doctor/sync/deploy/infra scripts.
15. No temporary plaintext `.env`, secret JSON, PEM, or secret tfvars file is created by the normal workflow.
16. Do not introduce Cloudflare Secrets Store in this task.
17. Do not build a generic secret-manager abstraction.

---

# Required user-facing pnpm command surface

Humans/agents should use root commands and not need raw Doppler/Wrangler/OpenTofu syntax for routine operations.

## Secret management

```bash
corepack pnpm secrets:setup
corepack pnpm secrets:doctor
corepack pnpm secrets:contract
corepack pnpm secrets:scan

corepack pnpm secrets:sync:development
corepack pnpm secrets:sync:staging
corepack pnpm secrets:sync:production
```

### `secrets:setup`

Verify Doppler CLI/auth and configure the repository default:

```text
vibeeasy-platform / dev_local
```

Never print secret values or automate interactive account creation.

### `secrets:doctor`

Inspect names/metadata only and verify required config names/keys across:

```text
dev_local
dev
stg
prd
cloud_test
```

Also validate that infra-required names such as provider auth and `TF_VAR_*` inputs exist in applicable deployed configs.

This command is operational and must not run under `pnpm check`.

### `secrets:contract`

Deterministic repository check with no Doppler/network dependency. Detect at least:

```text
--env-file .dev.vars
active .env.cloud/.dev.vars conventions
unsafe all-Doppler-values -> Worker sync
known non-secret Worker IDs in secrets.required
secret-bearing *.tfvars conventions
provider auth tokens wired as committed/OpenTofu variables
cloud-test dotenv loading
```

### `secrets:scan`

Run Secretlint with masked diagnostics. Runs under `pnpm check`.

## Local development

```bash
corepack pnpm dev:api
corepack pnpm db:migrate:dev
```

Both use `dev_local` Doppler injection where credentials/config are needed.

Ordinary unit/integration/runtime tests remain Doppler-independent.

## Real-cloud acceptance

```bash
corepack pnpm test:cloud
```

Public command:

```text
doppler cloud_test
→ internal test:cloud:run
→ preflight + cloud Vitest
```

The test harness reads injected process environment only.

## OpenTofu

Expose:

```bash
corepack pnpm infra:validate
corepack pnpm infra:init development
corepack pnpm infra:init staging
corepack pnpm infra:init production
corepack pnpm infra:plan development
corepack pnpm infra:plan staging
corepack pnpm infra:plan production
corepack pnpm infra:apply development
corepack pnpm infra:apply staging
corepack pnpm infra:apply production
```

Implementation may use argument-forwarding scripts rather than literally defining nine independent package entries, but the user-facing commands above must work.

Environment mapping is fixed:

```text
development → Doppler dev → infra/environments/development
staging     → Doppler stg → infra/environments/staging
production  → Doppler prd → infra/environments/production
```

The wrapper must reject every other environment string.

### `infra:validate`

Deterministic CI-safe validation only:

```text
tofu fmt -check
backend-free/credential-free init where supported
validate each environment
```

No Doppler/provider login required.

### `infra:init <env>`

Select the exact Doppler config and environment directory, then initialize the configured remote backend.

Do not persist backend credentials in generated files.

### `infra:plan <env>`

```text
environment allowlist
→ matching Doppler config
→ provider auth env + TF_VAR_* injection
→ correct infra directory/backend
→ tofu plan
```

Do not materialize `.tfvars` from Doppler.

### `infra:apply <env>`

Same environment resolution as plan.

Local human command must **not** silently add `-auto-approve`.

CI/release automation may use non-interactive approval only behind the repository's explicit protected deployment workflow/environment controls.

Production apply must never default/fallback to development or staging values.

## Worker deployment

```bash
corepack pnpm platform:deploy:development
corepack pnpm platform:deploy:staging
corepack pnpm platform:deploy:production
```

Each wrapper:

```text
select matching Doppler config
→ verify infrastructure target/output availability
→ read only required safe Tofu outputs
→ generate exact Worker deploy config
→ sync allowlisted Worker secrets
→ deploy that same Worker target
```

For example, `hyperdrive_id` should be read from the selected environment state by the wrapper and passed internally as `VIBEEASY_HYPERDRIVE_ID`; the operator should not manually copy it into a shell export.

Do not expose a generic "dump all Tofu outputs into environment" helper.

---

# Expected root script shape

Conceptually:

```jsonc
{
  "scripts": {
    "secrets:setup": "...",
    "secrets:doctor": "...",
    "secrets:contract": "...",
    "secrets:scan": "...",

    "secrets:sync:development": "...",
    "secrets:sync:staging": "...",
    "secrets:sync:production": "...",

    "dev:api": "doppler run -p vibeeasy-platform -c dev_local -- ...",
    "db:migrate:dev": "doppler run -p vibeeasy-platform -c dev_local -- ...",

    "test:cloud": "doppler run -p vibeeasy-platform -c cloud_test -- corepack pnpm test:cloud:run",
    "test:cloud:run": "tsx tests/cloud/preflight.ts && vitest run --config vitest.cloud.config.ts",

    "infra:validate": "...",
    "infra:init": "tsx scripts/infra.ts init",
    "infra:plan": "tsx scripts/infra.ts plan",
    "infra:apply": "tsx scripts/infra.ts apply",

    "platform:deploy:development": "...",
    "platform:deploy:staging": "...",
    "platform:deploy:production": "...",

    "check": "... && corepack pnpm secrets:contract && corepack pnpm secrets:scan && ..."
  }
}
```

Do not require developers/agents to remember raw `doppler -p/-c`, `TF_VAR_*`, backend paths, Wrangler secret-bulk syntax, or Tofu environment directories for routine operations.

---

# Expected touch points

## Expected to change

```text
package.json
apps/platform/package.json
apps/platform/wrangler.jsonc
apps/platform/scripts/wrangler-config.mjs
scripts/secrets/**
scripts/infra.*
scripts/platform-deploy.*
doppler.yaml
secretlint config
tests/cloud/**
infra environment/backend wiring where required
.gitignore
docs/secrets.md
docs/local-development.md
docs/platform-infrastructure.md
docs/testing.md
docs/README.md
Task 12
CI workflows
```

## Expected to remove after verified migration

```text
apps/platform/.dev.vars.example
.env.cloud.example
normal dependence on .dev.vars
normal dependence on .env.cloud
secret-bearing tfvars/backend credential files
local PEM requirement for cloud acceptance where provider APIs accept multiline key input
```

Keep defensive ignore rules for `.env*`, `.dev.vars*`, `*.tfvars*`, `*.pem`, state/plan files even after the normal workflow stops creating them.

## Do not change

```text
application authentication semantics
GitHub App permission model
customer app secret model
Task 32 customer deployment architecture
Cloudflare Secrets Store
provider portability abstraction
```

---

# Implementation playbook

## Milestone 0 — inventory/classify all values

Create temporary implementation notes with:

```text
name
current source(s)
consumer
secret?
environment-specific?
Doppler config(s)
Worker binding?
OpenTofu input?
provider auth?
backend auth?
CI/operator only?
state exposure risk?
migration: import / rotate / keep committed / remove
```

Do not change sources until every current consumer is identified.

## Milestone 1 — establish Doppler config contract

Add root `doppler.yaml` for `vibeeasy-platform/dev_local`, create/document:

```text
dev_local
dev
stg
prd
cloud_test
```

Add setup/doctor skeletons.

For write-only existing Cloudflare secrets, recover from the original secure source or rotate; do not attempt to scrape them from Cloudflare.

**Gate:** do not cut over a workflow until the target Doppler config contains every required value.

## Milestone 2 — fix secret/config/infra classification

Expected Worker secret set after audit is approximately:

```text
BETTER_AUTH_SECRET
GITHUB_APP_PRIVATE_KEY_PKCS8
SANDBOX_ACCESS_SECRET
```

Move identifiers such as:

```text
GITHUB_APP_ID
GITHUB_APP_INSTALLATION_ID
```

to environment-specific non-secret vars/config.

Map current OpenTofu inputs through Doppler names such as:

```text
TF_VAR_cloudflare_account_id
TF_VAR_neon_region_id
```

Keep:

```text
CLOUDFLARE_API_TOKEN
NEON_API_KEY
```

as provider auth environment variables.

Do not store provider auth tokens in `.tfvars` or root input variables.

Regenerate Worker types.

## Milestone 3 — cut local dev over

Remove `--env-file .dev.vars` and migrate:

```text
dev:api
db:migrate:dev
```

to Doppler `dev_local` process injection.

Prove local startup with no `.env`/`.dev.vars` file.

## Milestone 4 — cut cloud acceptance over

Migrate public `test:cloud` to Doppler `cloud_test`; keep raw execution as `test:cloud:run`.

Remove dotenv loading and `.env.cloud.example` once verified.

## Milestone 5 — implement OpenTofu wrappers

Add one small `scripts/infra.ts` (or equivalent) owning:

```text
environment allowlist
environment -> Doppler config mapping
environment -> infra directory mapping
Doppler process injection
Tofu invocation
backend initialization behavior
```

It must not know or print actual secret values.

Research the configured S3-compatible remote backend before enabling real apply. Backend credentials stay ephemeral.

Prove `infra:validate` stays provider/Doppler independent.

**Gate:** no real-environment apply while state would still be unprotected local state.

## Milestone 6 — allowlisted Worker secret sync

Build the `secrets.required` allowlist payload entirely in memory and stream it to workspace-pinned `wrangler secret bulk`.

Prove operator-only/provider/OpenTofu credentials visible to the process are not uploaded to the Worker.

Add development/staging/production sync commands.

## Milestone 7 — deploy wrappers consume infrastructure outputs safely

Add platform deployment wrappers that:

```text
select environment
→ Doppler config
→ selected Tofu state
→ read only allowlisted non-sensitive outputs
→ generate deploy config
→ sync Worker secrets
→ deploy exact target
```

Do not use `tofu output -json` as a generic config export.

Development deploy is the only environment that must be mutated to prove this task unless explicitly authorized otherwise.

## Milestone 8 — CI bootstrap consolidation

Prefer GitHub OIDC -> Doppler. Fallback: one narrowly scoped environment-specific Doppler bootstrap token.

Remove duplicated provider/application secrets from Actions only after the replacement workflow passes.

The same root `pnpm` commands are used locally and in CI.

## Milestone 9 — scanning + contract checks

Add Secretlint and `secrets:contract` to deterministic `pnpm check`.

The contract checker must detect regression to dotenv/tfvars secret workflows, unsafe Worker projection, and misclassified provider credentials.

## Milestone 10 — docs and legacy retirement

Create `docs/secrets.md` owning:

```text
Doppler configs
classification rules
Worker projection
OpenTofu/provider/backend rules
state sensitivity
all public pnpm commands
rotation/cutover procedure
CI bootstrap
```

Update local-development, platform-infrastructure, testing, docs ownership, Task 12, and minimal AGENTS pointer as appropriate.

---

# Cross-cutting rules

- Never pass secret values as shell-interpolated CLI arguments when process env/stdin works.
- Never print all `process.env` or Doppler JSON.
- Errors report missing names only.
- Worker projection is allowlisted.
- Provider auth is not Worker runtime configuration.
- Tofu state is not a secret manager.
- Do not auto-delete Cloudflare Worker secrets because a Doppler key disappeared; removal is an explicit contract change.
- Do not expose Doppler to generated customer Sandboxes/apps.
- Do not add a generic secret-management framework.

---

# Tests

Deterministic tests must prove:

```text
Worker allowlist extraction
secret vs var classification
operator value cannot enter Worker sync payload
missing required secret fails before Wrangler invocation
no plaintext temp file
correct Doppler config chosen for local/cloud/deploy/infra environment
infra environment allowlist rejects unknown names
TF_VAR/provider-auth classifications are correct
safe Tofu output allowlist rejects unknown/sensitive output dumping
contract checker catches dotenv/tfvars regressions
redacted diagnostics
```

Do not call Doppler/Cloudflare/Neon from ordinary unit/integration tests.

---

# Verification ladder

Deterministic:

```bash
corepack pnpm secrets:contract
corepack pnpm secrets:scan
corepack pnpm infra:validate
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm check
```

Operational development:

```bash
corepack pnpm secrets:setup
corepack pnpm secrets:doctor
corepack pnpm dev:api
corepack pnpm db:migrate:dev
corepack pnpm infra:init development
corepack pnpm infra:plan development
```

Configured mutation/acceptance:

```bash
corepack pnpm secrets:sync:development
corepack pnpm platform:deploy:development
corepack pnpm test:cloud
```

Do not run staging/production apply/deploy merely to satisfy this task.

---

# Acceptance criteria

- [ ] Doppler is the documented authoritative source for operational environment-specific values;
- [ ] `dev_local`, `dev`, `stg`, `prd`, `cloud_test` scopes are validated;
- [ ] local Worker dev needs no `.dev.vars`/`.env` secret file;
- [ ] cloud acceptance needs no `.env.cloud` or local secret PEM;
- [ ] Worker sync uses only `secrets.required`;
- [ ] `GITHUB_APP_ID` / `GITHUB_APP_INSTALLATION_ID` are not Worker secrets;
- [ ] provider auth uses `CLOUDFLARE_API_TOKEN` / `NEON_API_KEY` rather than secret tfvars;
- [ ] current OpenTofu root inputs can be injected through explicit `TF_VAR_*` names;
- [ ] real-environment state uses a protected remote backend before apply;
- [ ] deployment wrappers consume only named non-sensitive Tofu outputs;
- [ ] `secrets:setup`, `secrets:doctor`, `secrets:contract`, `secrets:scan` exist;
- [ ] `secrets:sync:development|staging|production` exist;
- [ ] `dev:api`, `db:migrate:dev`, `test:cloud` use Doppler injection;
- [ ] `infra:validate`, `infra:init|plan|apply <environment>` work with strict environment mapping;
- [ ] `platform:deploy:development|staging|production` include infrastructure-output resolution + Worker secret sync;
- [ ] CI uses Doppler OIDC when available or one scoped bootstrap token rather than copied secrets;
- [ ] deterministic `pnpm check` needs no Doppler/provider connectivity;
- [ ] Secretlint + contract checks run under `pnpm check`;
- [ ] stale `.dev.vars`, `.env.cloud`, and secret-bearing tfvars instructions/examples are retired;
- [ ] `docs/secrets.md` owns the operational contract;
- [ ] no secret appears in committed/generated files or logs.

---

# Stop condition

Stop when deterministic checks are green, development has been safely cut over, protected OpenTofu state/config flow is established, development secret sync/deploy works, and Task 12 can execute through the new `test:cloud` path without plaintext secret files.

Do not continue into Task 12 product implementation beyond configuration/harness migration.

---

# Non-goals

- No customer-facing secret vault.
- No generic secret-provider abstraction.
- No Cloudflare Secrets Store yet.
- No auth redesign.
- No GitHub App permission expansion.
- No automatic production secret rotation.
- No generic Tofu output export-to-env mechanism.
- No production apply/deploy solely for task verification.

---

# Completion report

Report:

```text
Implemented:
- Doppler/config contract
- pnpm command surface
- local/cloud migration
- Worker sync/deploy wrappers
- OpenTofu wrappers/provider/state handling
- scanning/contract enforcement

Research:
- Doppler CLI/version
- Wrangler secret loading + bulk behavior
- OpenTofu version / TF_VAR behavior
- Cloudflare + Neon provider auth variables
- remote backend mechanism
- CI OIDC availability/fallback

Tests:
- secrets:contract
- secrets:scan
- infra:validate
- focused unit tests
- pnpm check

Operational evidence:
- secrets:doctor
- dev:api
- db:migrate:dev
- infra:init/plan development
- secrets:sync:development
- platform:deploy:development
- test:cloud
- staging/production mutations intentionally not run unless authorized

Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
