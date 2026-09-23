# Task 43 — Centralized Secrets and Environment Configuration

**Priority: P0 — complete before real-cloud Task 12 acceptance**

## Goal

Replace VibeEasy's current scattered plaintext/local/cloud secret workflow with one explicit secret-management architecture:

```text
Doppler
= authoritative environment-specific secret/config values

Git repository
= secret/config contracts, classification, safe static defaults, scripts

local dev / cloud tests / CI
= ephemeral process injection from Doppler

Cloudflare Worker secrets
= allowlisted derived runtime projection from Doppler
```

Normal VibeEasy development must no longer require developers to maintain secret values in:

```text
apps/platform/.dev.vars
.env.cloud
random shell exports
Cloudflare dashboard + local files independently
multiple GitHub Actions secrets containing the same application credentials
```

A secret value is authored/rotated in one place and distributed from there.

## Why now / dependency

Task 12 is about to exercise the real deployed platform and currently depends on a separate `.env.cloud` harness configuration while local Worker development uses `.dev.vars` and deployed Workers use Cloudflare secrets.

That creates three manually synchronized sources before CI/deployment automation is even mature.

Complete this task **before finishing/rerunning Task 12** so cloud acceptance validates the final operational secret model instead of hardening a plaintext dotenv workflow that will immediately be removed.

This task does not redesign product authentication or customer secret management. It is operational secret/configuration management for the VibeEasy platform repository and its test/deploy tooling.

---

# Required context

Read before editing:

- `docs/local-development.md`
- `docs/testing.md`
- `docs/code-architecture.md`
- `docs/task-authoring.md`
- `docs/external-dependency-research.md`
- `tasks/12-real-cloud-golden-e2e.md`
- `AGENTS.md`

Inspect current contents before applying paths literally.

---

# Current implementation / starting map

## Inspect first

```text
package.json
apps/platform/package.json
apps/platform/wrangler.jsonc
apps/platform/scripts/wrangler-config.mjs
apps/platform/.dev.vars.example
.env.cloud.example
.gitignore
tests/cloud/config.ts
tests/cloud/preflight.ts
tests/cloud/providers/**
docs/local-development.md
docs/testing.md
.github/workflows/**
infra/environments/**
```

Also search the complete repository for:

```text
process.env
.env
.dev.vars
BETTER_AUTH_SECRET
SANDBOX_ACCESS_SECRET
GITHUB_APP_PRIVATE_KEY_PKCS8
CLOUDFLARE_API_TOKEN
DATABASE_URL
DOPPLER_TOKEN
wrangler secret
```

Classify every result before deleting/changing conventions.

## Current concrete drift

### Local Worker

`apps/platform/package.json` currently runs:

```text
wrangler dev ... --env-file .dev.vars
```

and `apps/platform/.dev.vars.example` documents five locally maintained values.

### Real-cloud acceptance

Root `.env.cloud.example` currently instructs the developer to create ignored `.env.cloud` containing cloud-test provider credentials/coordinates.

### Deployed Worker

`apps/platform/wrangler.jsonc` declares required Worker secrets, whose actual deployed values live separately in Cloudflare.

### Current secret classification bug

`GITHUB_APP_ID` and `GITHUB_APP_INSTALLATION_ID` are currently declared as Worker secrets even though they are identifiers, not credentials.

They may remain environment-specific configuration, but should not be stored as encrypted Worker secrets merely because no better configuration path existed.

### Source-of-truth ambiguity

A developer currently cannot answer “where do I rotate this value?” without knowing whether the value is local Worker state, cloud-test dotenv state, GitHub Actions state, or Cloudflare Worker secret state.

This task removes that ambiguity.

---

# Current external research — 2026-09-23

Re-check exact current CLI/provider behavior immediately before coding.

## Doppler CLI

Current official Doppler guidance supports:

```text
doppler login

doppler setup
# optionally driven by a committed doppler.yaml

doppler run -p PROJECT -c CONFIG -- <command>
# fetches current config and injects values as child-process environment variables

doppler secrets --only-names --json
# inspect secret names without printing values
```

Doppler explicitly recommends removing `.env` file usage once `doppler run` is the injection mechanism.

Official references:

- https://docs.doppler.com/docs/install-cli
- https://docs.doppler.com/docs/cli
- https://docs.doppler.com/docs/accessing-secrets

## Doppler configs

Doppler projects contain environments/configs and support custom/branch configs. For VibeEasy, use one Doppler project with deliberately scoped configs rather than many secret projects.

Locked initial project/config naming:

```text
project: vibeeasy-platform

configs:
  dev_local   # local platform Worker/tooling; no cloud operator token unless truly needed
  dev         # deployed development platform/runtime/deployment values
  stg         # deployed staging platform/runtime/deployment values
  prd         # deployed production platform/runtime/deployment values
  cloud_test  # Task-12 trusted cloud-harness/provider operator inputs only
```

If Doppler's current dashboard requires custom environment creation to obtain these exact config names, create the smallest equivalent hierarchy but preserve the separation above. Do not collapse `cloud_test` into `dev` merely for convenience.

## Cloudflare local secret loading

Current Wrangler supports `secrets.required` in Worker configuration.

When `secrets.required` exists, local `wrangler dev` can load **only those declared secret names** from `process.env`; a `.dev.vars`/`.env` file is not required when the values are already in the process environment.

Official references:

- https://developers.cloudflare.com/workers/wrangler/configuration/#secrets
- https://developers.cloudflare.com/workers/local-development/environment-variables/

### Implementation consequence

Local development should be:

```text
doppler run (dev_local)
→ process environment
→ wrangler dev
→ only secrets.required become Worker secret bindings
```

Remove `--env-file .dev.vars` from the normal platform development command.

## Cloudflare deployed secret synchronization

Current Wrangler supports:

```text
wrangler secret bulk
```

with JSON from stdin and up to 100 operations per request.

Doppler's official Cloudflare Workers integration demonstrates Doppler → `wrangler secret bulk` synchronization.

Official references:

- https://developers.cloudflare.com/workers/wrangler/commands/workers/#secret-bulk
- https://docs.doppler.com/docs/cloudflare-workers

### VibeEasy implementation consequence

Do **not** pipe the complete Doppler config into Cloudflare.

The repository's checked-in Worker secret contract is the allowlist:

```text
apps/platform/wrangler.jsonc → secrets.required
```

The sync code must:

```text
read the allowlisted required secret names
→ fetch them from the current Doppler-injected process environment
→ fail if any are absent
→ construct JSON only in memory
→ stream JSON to wrangler secret bulk stdin
→ never write a plaintext secret file
```

Operator/deploy credentials such as `CLOUDFLARE_API_TOKEN`, database admin credentials, or cloud-test credentials must never be uploaded to the Worker merely because the deploy process can see them.

## Cloudflare secret source migration

Deployed Worker secret values are write-only from normal Cloudflare tooling and cannot be exported back for migration.

Doppler's own Cloudflare guide calls out the one-time import requirement.

### Implementation consequence

Before deleting the legacy workflow:

```text
recover each existing value from its original secure source
OR rotate it intentionally
→ write/rotate it in Doppler
→ synchronize the Doppler value to the development Worker
→ verify runtime behavior
→ only then delete plaintext/local duplicate conventions
```

Do not attempt to scrape hidden secret values out of Cloudflare.

## GitHub Actions / CI bootstrap

Doppler currently supports GitHub OIDC-based service-account identities. When the configured Doppler plan supports it, prefer short-lived OIDC authentication.

If OIDC identities are unavailable, GitHub Actions may hold **one narrowly scoped Doppler service token** as the bootstrap credential.

Official references:

- https://docs.doppler.com/docs/github-oidc-examples
- https://docs.doppler.com/docs/github-actions

### Invariant

GitHub Actions must not become a second copy of:

```text
BETTER_AUTH_SECRET
GITHUB_APP_PRIVATE_KEY_PKCS8
SANDBOX_ACCESS_SECRET
CLOUDFLARE_API_TOKEN
DATABASE_URL
cloud-test provider credentials
```

One Doppler bootstrap identity/token is acceptable because the secret manager itself needs authentication.

## Secret-leak scanning

Current Secretlint is a Node-native secret scanner compatible with this repository's Node 24 + pnpm toolchain and masks detected values by default.

GitHub Secret Protection/push protection should also be enabled when available for the repository/account plan, but repository correctness must not depend on an account setting the code cannot enforce.

Official references:

- https://github.com/secretlint/secretlint
- https://docs.github.com/en/code-security/concepts/secret-security/push-protection

---

# Locked decisions / invariants

1. **Doppler is the authoritative source for operational secret values.**
2. Git owns secret names/contracts/classification; it never owns real values.
3. Local development normally stores no plaintext secret dotenv file.
4. Real-cloud acceptance normally stores no plaintext `.env.cloud` or PEM file.
5. Cloudflare Worker secrets are a derived allowlisted projection, not a second authoring source.
6. The Worker receives exactly its declared runtime secrets, not every value visible to the deployment process.
7. `GITHUB_APP_ID` and `GITHUB_APP_INSTALLATION_ID` are configuration identifiers, not secrets.
8. Static non-sensitive configuration remains committed where practical.
9. Environment-specific non-sensitive deployment coordinates may be supplied through the same Doppler config when committing them would couple environments or create manual shell exports; they remain classified as configuration, not Worker secrets.
10. Ordinary deterministic tests do not require Doppler or real secret values.
11. `corepack pnpm check` must continue to run without access to Doppler, Cloudflare, GitHub, Neon, or other live services except dependency/container setup already allowed by `docs/testing.md`.
12. No secret value is printed by setup/doctor/sync scripts.
13. No temporary plaintext secret JSON/.env/PEM file is written during normal sync/test/deploy workflows.
14. Do not introduce Cloudflare Secrets Store in this task. It adds an additional synchronization layer without solving local/CI management yet.
15. Do not build a generic secrets-manager abstraction. VibeEasy chooses Doppler operationally for this phase.

## Implementation decisions still open

- exact tiny module/file split under `scripts/secrets/`;
- whether Secretlint config needs a very small explicit allowlist for fixture-like false positives;
- whether current CI can use Doppler OIDC immediately or must temporarily use one scoped `DOPPLER_TOKEN`;
- exact environment-specific platform Worker names/targets if staging/production platform deployment is not fully configured yet.

Do not invent deployment targets silently. If a named deploy/sync wrapper cannot safely identify its Worker target from current config, fail clearly until the environment is configured.

---

# Required user-facing pnpm command surface

This task is not complete with only low-level scripts. The repository root must expose a predictable command surface so developers/agents do not need to remember raw Doppler/Wrangler commands.

## Local setup / inspection

```bash
corepack pnpm secrets:setup
corepack pnpm secrets:doctor
corepack pnpm secrets:scan
corepack pnpm secrets:contract
```

Required semantics:

### `secrets:setup`

```text
verify Doppler CLI exists
→ run/apply root doppler.yaml setup for vibeeasy-platform/dev_local
→ never print values
→ explain doppler login if unauthenticated
```

Do not attempt to automate interactive account creation/login.

### `secrets:doctor`

Read **names/metadata only** from Doppler and report configuration health across:

```text
dev_local
dev
stg
prd
cloud_test
```

Check:

```text
Doppler CLI/auth/project availability
expected config names exist
required names exist in each applicable config
Worker runtime secrets are present in runtime configs
cloud_test owns its test/operator values
known legacy plaintext secret files are absent or explicitly warned about
```

It must redact/mask and never print values.

`secrets:doctor` is remote/operational and must **not** run under `pnpm check`.

### `secrets:contract`

A deterministic local repository check that requires no Doppler login and validates things such as:

```text
Worker secret allowlist/classification
no forbidden committed env-file conventions
package scripts do not pass --env-file .dev.vars
cloud test loader does not load dotenv files
legacy examples are removed
only approved modules read sensitive process-env names where applicable
```

This command **does** run under `pnpm check`.

### `secrets:scan`

Run Secretlint against repository content using a committed minimal configuration and masking enabled.

This command **does** run under `pnpm check`.

## Local developer commands

```bash
corepack pnpm dev:api
corepack pnpm db:migrate:dev
```

Required semantics:

```text
dev:api
→ doppler dev_local
→ platform dev command
→ wrangler consumes process-env values through secrets.required
→ no .dev.vars


db:migrate:dev
→ doppler dev_local
→ committed DB migration command using the dev-local DATABASE_URL
```

Do not wrap ordinary deterministic `pnpm check`/unit/integration/runtime tests in Doppler.

## Real-cloud acceptance

Public command remains:

```bash
corepack pnpm test:cloud
```

but its implementation becomes:

```text
test:cloud
→ doppler run -p vibeeasy-platform -c cloud_test
→ internal raw cloud-test runner
```

Add an internal script such as:

```text
test:cloud:run
```

for the raw preflight + Vitest invocation.

`test:cloud:run` is implementation plumbing; normal humans/agents invoke `test:cloud`.

The cloud test config loader reads only the injected environment. It must not load `.env.cloud`.

The GitHub App private key should be injected directly as a multiline secret where current provider libraries support it; remove the local PEM-path convention unless current provider API constraints genuinely require a file.

## Worker secret synchronization

Expose:

```bash
corepack pnpm secrets:sync:development
corepack pnpm secrets:sync:staging
corepack pnpm secrets:sync:production
```

Each command:

```text
selects the matching Doppler config
→ generates/resolves the correct platform Worker deployment config/target
→ reads secrets.required as the only runtime-secret allowlist
→ streams only those values to wrangler secret bulk
→ prints names/status only
```

If staging/production platform Worker targets are not configured yet, the corresponding command must fail safely with a configuration error rather than syncing to the development/production wrong target.

## Platform deployment wrappers

Expose discoverable platform deployment commands:

```bash
corepack pnpm platform:deploy:development
corepack pnpm platform:deploy:staging
corepack pnpm platform:deploy:production
```

Each wrapper must:

```text
select the matching Doppler config
→ validate/produce the correct environment-specific generated Wrangler config
→ synchronize the allowlisted Worker runtime secrets
→ deploy using that same resolved target/config
```

The deploy path must not ask the operator to manually run a separate secret-sync command first.

If current repository infrastructure does not yet define a safe distinct target for an environment, the wrapper must fail clearly and remain unusable until that target exists. Do **not** silently map multiple wrappers onto the same Worker name.

## CI command behavior

CI invokes the **same pnpm commands** after authenticating to Doppler through OIDC or the single bootstrap token.

Do not maintain a separate secret-injection shell path for CI.

---

# Expected root script target shape

Exact shell quoting may differ after implementation research, but the public package-script contract should converge conceptually to:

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

    "platform:deploy:development": "...",
    "platform:deploy:staging": "...",
    "platform:deploy:production": "...",

    "check": "... && corepack pnpm secrets:contract && corepack pnpm secrets:scan && ..."
  }
}
```

Do not make the repository's user-facing commands depend on remembering raw `doppler -p/-c`, Wrangler secret-bulk syntax, or config-file paths.

---

# Scope

## Expected to change

```text
package.json
apps/platform/package.json
apps/platform/wrangler.jsonc
apps/platform/scripts/wrangler-config.mjs
scripts/secrets/**               # small operational scripts
scripts/platform-deploy.*        # or equivalent small environment-safe wrapper
doppler.yaml
secretlint configuration
tests/cloud/config.ts
tests/cloud/preflight.ts
Task-12 cloud provider helpers as needed
.gitignore
docs/local-development.md
docs/testing.md
docs/README.md
AGENTS.md only for a short authoritative pointer if useful
CI workflows that deploy/run cloud acceptance
```

## Expected to remove after successful migration

```text
apps/platform/.dev.vars.example
.env.cloud.example
normal workflow dependence on apps/platform/.dev.vars
normal workflow dependence on .env.cloud
normal workflow dependence on local GitHub PEM files for cloud acceptance
```

Do not remove a developer's ignored local value file before the one-time migration is verified. Repository code can stop relying on it; the operator can then delete the local copy after confirming Doppler contains/rotated the value.

## May change if required

```text
apps/platform/worker-configuration.d.ts   # regenerate after Wrangler secret/var classification changes
Task 12 wording/scripts
Task 41 testing conventions that currently refer to .env.cloud
CI secret bootstrap instructions
```

## Do not change in this task

```text
application auth semantics
Better Auth/OAuth behavior
GitHub App permissions
customer app secret model
Task 32 customer deployment architecture
Cloudflare Secrets Store bindings
provider portability/generic secrets abstraction
```

---

# Implementation playbook

## Milestone 0 — inventory and classify every current value source

### Deliverable

Produce temporary implementation notes containing every current environment/secret/config input with:

```text
name
current source(s)
consumer
secret? yes/no
environment-specific? yes/no
target Doppler config(s)
Worker runtime binding? yes/no
CI/operator only? yes/no
migration action: import / rotate / keep committed / remove
```

At minimum inspect:

```text
Worker secrets/vars
local .dev.vars example
cloud-test .env example
DB migration tooling
Wrangler deploy config generation
OpenTofu output inputs
CI workflows
GitHub App credentials
Cloudflare operator credentials
```

### Gate

Do not delete or reclassify anything before every current consumer is identified.

---

## Milestone 1 — establish Doppler project/config contract and bootstrap docs

### Deliverable

Add committed `doppler.yaml` pointing local repository setup to:

```text
project: vibeeasy-platform
config: dev_local
```

Document/create required config structure:

```text
dev_local
dev
stg
prd
cloud_test
```

Add `secrets:setup` and `secrets:doctor` skeletons.

### Important migration rule

Do not invent or commit secret values.

For values currently only present in Cloudflare, manually recover from the authoritative provider/source or rotate them into Doppler; Cloudflare will not reveal the old value.

### Validate before continuing

`secrets:doctor` can inspect names without printing values and clearly reports incomplete configs.

### Gate

Do not cut local/cloud workflows over until the intended Doppler configs contain every required value.

---

## Milestone 2 — fix secret vs configuration classification

### Deliverable

Reduce Worker `secrets.required` to actual credentials/signing material.

Expected current runtime secrets after audit:

```text
BETTER_AUTH_SECRET
GITHUB_APP_PRIVATE_KEY_PKCS8
SANDBOX_ACCESS_SECRET
```

Expected reclassification:

```text
GITHUB_APP_ID
GITHUB_APP_INSTALLATION_ID
→ non-secret environment-specific Worker vars/config
```

Update `wrangler-config.mjs` or the smallest appropriate generated-config path so environment-specific non-secret identifiers come from the selected injected environment/config and become `vars`, not Worker secrets.

Do not move static safe values such as `GITHUB_ORGANIZATION` into Doppler unless environments truly differ.

Regenerate Worker types.

### Gate

A generated local/deploy Wrangler config exposes the same application binding names/types with correct secret/config classification and no secret value written to disk.

---

## Milestone 3 — cut local development over to ephemeral Doppler injection

### Deliverable

Remove `.dev.vars` from the normal local Worker workflow.

Implementation:

```text
root dev:api
→ doppler dev_local
→ platform package dev
→ generated config
→ wrangler dev WITHOUT --env-file
```

Add `db:migrate:dev` using the same dev-local config.

Keep ordinary tests independent of Doppler.

### Remove

- `--env-file .dev.vars` from platform `dev`;
- committed `.dev.vars.example` after docs/scripts no longer reference it.

### Focused validation

From a checkout with no `.dev.vars`/`.env` file:

```bash
corepack pnpm dev:api
```

must reach the same local Worker startup path with required secret bindings present.

### Gate

Do not delete legacy documentation until local development succeeds without a plaintext secret file.

---

## Milestone 4 — cut cloud acceptance over to Doppler

### Deliverable

Replace `.env.cloud` with `cloud_test` process injection.

Implementation:

```text
public test:cloud
→ doppler cloud_test
→ internal test:cloud:run
→ tests/cloud config validates process.env only
```

Remove dotenv loading/file existence expectations from `tests/cloud/config.ts`/preflight.

Use direct injected multiline GitHub private-key material unless current Octokit/provider behavior demonstrably requires a file.

Remove `.env.cloud.example` when no active workflow references it.

### Focused validation

```bash
corepack pnpm test:cloud
```

against the configured isolated development target.

An absent/incomplete Doppler config must fail preflight cleanly with key names only, not values.

### Gate

Task 12 must not continue using `.env.cloud` after this milestone.

---

## Milestone 5 — implement allowlisted Worker secret synchronization

### Deliverable

Create a small sync implementation that:

```text
receives selected environment through the public pnpm wrapper
uses values already injected by Doppler
reads the generated/current Wrangler secrets.required allowlist
validates every allowlisted value exists
constructs an in-memory JSON object containing only those names
spawns workspace-pinned Wrangler secret bulk
streams JSON through stdin
never logs values
```

Never run:

```text
doppler secrets --json | wrangler secret bulk
```

unfiltered.

Add:

```text
secrets:sync:development
secrets:sync:staging
secrets:sync:production
```

### Safety requirement

Resolve the actual Worker target from environment-specific generated deployment config. Refuse ambiguous/wrong targets.

### Gate

Prove an extra operator-only Doppler value such as `CLOUDFLARE_API_TOKEN` is **not** uploaded even though it is visible to the sync process.

---

## Milestone 6 — platform deploy wrappers

### Deliverable

Add:

```text
platform:deploy:development
platform:deploy:staging
platform:deploy:production
```

Each wrapper owns the safe sequence:

```text
Doppler config selection
→ deployment config generation/validation
→ Worker secret sync
→ Wrangler deploy
```

Do not require humans to remember to run a separate sync step before deployment.

If staging/production platform Worker targets are not actually configured in the repository, those wrappers must stop with an explicit error instead of deploying to another environment's Worker.

### Gate

Development deployment must be proven first. Do not test production merely to prove the script exists.

---

## Milestone 7 — CI secret bootstrap consolidation

### Deliverable

Update deployment/cloud-test workflows to use the same root pnpm commands.

Preferred authentication:

```text
GitHub OIDC
→ Doppler service-account identity
```

Fallback when current Doppler plan does not support that feature:

```text
one scoped DOPPLER_TOKEN GitHub Actions secret
```

Remove duplicate application/provider secret values from GitHub Actions after Doppler-based workflows are verified.

Do not store a production Doppler token in a development workflow.

### Gate

CI can run its intended environment command while holding no copied Worker application secrets in GitHub's secret store.

---

## Milestone 8 — add leak and contract defenses

### Deliverable

Add Secretlint + recommended preset as pinned dev dependencies/configuration.

Add:

```text
secrets:scan
secrets:contract
```

to the root command surface and deterministic `pnpm check`.

`secrets:contract` should fail on regressions such as:

```text
reintroducing --env-file .dev.vars
reintroducing .env.cloud loader/example
committing a new normal secret dotenv convention
Worker secrets.required containing known non-secret IDs
cloud test reading local dotenv files
unsafe all-Doppler-values → Worker sync logic
```

Also document enabling GitHub Secret Protection / push protection when available for the repository plan; treat it as defense in depth rather than the only scanner.

### Gate

`corepack pnpm check` remains fully deterministic/offline with respect to Doppler/provider APIs while running the local contract + Secretlint checks.

---

## Milestone 9 — docs cleanup and legacy-file retirement

### Deliverable

Create/update one concise authoritative operational secret document, preferably:

```text
docs/secrets.md
```

It owns:

```text
source-of-truth model
Doppler project/config names
secret vs config classification
public pnpm commands
local setup
cloud acceptance
sync/deploy behavior
CI bootstrap exception
rotation procedure
legacy file cleanup
```

Update:

```text
docs/README.md
docs/local-development.md
docs/testing.md
Task 12
AGENTS.md only with a short pointer/invariant if useful
```

Remove stale active instructions for `.dev.vars` and `.env.cloud`.

Update `.gitignore` to remain defensive against accidental env/PEM files even though the normal workflow no longer creates them. Do not loosen ignore protection merely because Doppler is adopted.

---

# Cross-cutting implementation rules

- No raw secret value in command arguments when stdin/process environment can be used.
- Never print entire `process.env` or Doppler JSON in diagnostics.
- Doctor/preflight errors mention missing **names**, never values.
- Use `spawn`/equivalent with stdin rather than shell interpolation for secret-bulk payloads.
- The checked-in Worker runtime secret allowlist controls Worker exposure.
- The test/deploy process may have more privilege than the Worker; never forward that privilege accidentally.
- Keep runtime secret names stable unless application code genuinely changes.
- Do not make Doppler available inside generated customer Sandboxes/apps.
- Do not add a generic provider-neutral secret abstraction.

---

# Failure / recovery cases

Prove/document behavior for:

```text
Doppler CLI missing
Doppler unauthenticated
wrong/missing project/config
required secret name missing
legacy local file still present
Cloudflare target ambiguous/not configured
wrangler secret bulk failure after partial provider processing
secret sync succeeds but deploy fails
Doppler unavailable during local/cloud/deploy invocation
CI OIDC unavailable and fallback token not configured
Secretlint false positive
```

Secret synchronization is convergent: re-running with the same allowlisted values should safely update/retain the same Worker secret set.

Do not automatically delete Cloudflare Worker secrets merely because an old Doppler key disappeared. Removal must be an explicit contract change so a typo/config mistake does not silently revoke runtime credentials.

---

# Tests

Follow `docs/testing.md`.

Add focused deterministic tests for:

```text
secret allowlist extraction
secret-vs-var classification
sync payload contains exactly allowed names
operator-only value cannot enter payload
missing allowed value fails before Wrangler invocation
no plaintext temp file created
cloud/local command construction chooses correct Doppler config
contract check catches legacy .env/.dev.vars wiring
redaction/no-value diagnostics
```

Provider/real-cloud tests prove development synchronization/deployment only where credentials are configured.

Do not call Doppler/Cloudflare from ordinary unit/integration tests.

---

# Verification ladder

Run in order:

```bash
# deterministic focused tests
corepack pnpm secrets:contract
corepack pnpm secrets:scan
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm check
```

Operational/dev verification:

```bash
corepack pnpm secrets:setup
corepack pnpm secrets:doctor
corepack pnpm dev:api
corepack pnpm db:migrate:dev
```

Configured provider verification:

```bash
corepack pnpm secrets:sync:development
corepack pnpm platform:deploy:development
corepack pnpm test:cloud
```

Do not run staging/production deployment merely to satisfy this task. Validate their resolution/preflight paths without mutating those environments unless explicitly authorized.

---

# Acceptance criteria

- [ ] Doppler is the documented authoritative source for VibeEasy operational secret values;
- [ ] root `doppler.yaml` provides the local `vibeeasy-platform/dev_local` setup mapping;
- [ ] `dev_local`, `dev`, `stg`, `prd`, and `cloud_test` scopes are documented/validated;
- [ ] local Worker development works with no `.dev.vars`/`.env` secret file;
- [ ] cloud acceptance works with no `.env.cloud` or local PEM secret file;
- [ ] deployed Worker secret synchronization is allowlisted from `secrets.required` and never sends operator-only credentials;
- [ ] `GITHUB_APP_ID` and `GITHUB_APP_INSTALLATION_ID` are no longer classified as Worker secrets;
- [ ] `secrets:setup`, `secrets:doctor`, `secrets:contract`, and `secrets:scan` exist;
- [ ] `secrets:sync:development|staging|production` exist and refuse ambiguous targets;
- [ ] `dev:api` and `db:migrate:dev` use Doppler `dev_local` injection;
- [ ] public `test:cloud` uses Doppler `cloud_test` injection and the raw runner is separated internally;
- [ ] `platform:deploy:development|staging|production` exist and include secret sync in the deployment sequence;
- [ ] CI uses Doppler OIDC when available or exactly one scoped bootstrap Doppler token, rather than copied application/provider secrets;
- [ ] deterministic `pnpm check` requires no Doppler/provider access;
- [ ] Secretlint + secret contract regression checks run under `pnpm check`;
- [ ] stale `.dev.vars`/`.env.cloud` active docs/examples are removed;
- [ ] a concise `docs/secrets.md` owns the operational model;
- [ ] Task 12/docs/testing are updated so they do not reintroduce the removed dotenv convention;
- [ ] development secret sync/deploy and cloud acceptance are proven where credentials are available;
- [ ] no secret value appears in committed files, test output, command logs, or generated config artifacts.

---

# Stop condition

Stop when the acceptance criteria are proven, deterministic validation is green, the development environment has been safely cut over to Doppler, Task 12 can run through the new `test:cloud` command, and no normal workflow depends on plaintext secret dotenv/PEM files.

Do not continue into Task 12 implementation itself beyond the configuration/harness changes required for this migration.

---

# Non-goals

- No customer-facing secret vault/product.
- No generic multi-provider secret abstraction.
- No Cloudflare Secrets Store migration yet.
- No application auth redesign.
- No GitHub App permission expansion.
- No automatic production secret rotation.
- No storing every static non-sensitive constant in Doppler.
- No printing/exporting Doppler configs to persistent `.env`/JSON files.
- No production deployment solely to validate this task.

---

# Completion report

Report exactly:

```text
Implemented:
- Doppler configs/contracts
- pnpm command surface
- local/cloud/deploy migration
- scanning/contract enforcement

Research:
- installed Doppler CLI/version
- Wrangler secrets.required + secret bulk behavior
- CI OIDC availability / fallback used

Tests:
- secrets:contract
- secrets:scan
- focused unit tests
- pnpm check

Operational evidence:
- secrets:doctor
- dev:api
- db:migrate:dev
- secrets:sync:development
- platform:deploy:development
- test:cloud
- staging/production mutation intentionally not run unless authorized

Docs impact:
- exact docs changed

Deviations from task:
- none or concise explanation

Follow-ups intentionally not done:
- Cloudflare Secrets Store / customer secrets / automatic rotation
```
