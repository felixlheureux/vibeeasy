# Task 43 — Simplify Secrets and Environment Configuration

**Priority:** P0 — implement immediately after Task 46 and before Task 12

## Goal

Replace VibeEasy's scattered environment-variable/secrets handling with one small, explicit configuration system whose data flow is easy to understand from source to final consumer.

The end state must be simpler than the starting state:

```text
secret values
Doppler
  → one repository config boundary
  → exact allowlisted consumer projection
  → final process / Worker binding
  → stop

safe environment-specific values
Git config-as-code
  → same config boundary
  → generated Worker/test/infra coordinates
  → stop

derived values
Git / OpenTofu / provider output
  → derive when needed
  → final consumer
  → never copy into Doppler
```

The objective is **not** "put every environment variable into Doppler." The objective is to make each value have:

```text
one source of truth
one owner
one projection path
one final destination
```

After this task, an engineer should be able to answer "where does this value come from and where can it appear?" by reading one checked contract.

---

# Why now / dependency

Task 46 creates the permanent auth/platform deployment boundary:

```text
auth Worker     → Better Auth / OAuth / sessions / JWKS / sign-in / consent
platform Worker → MCP resource server / REST / apps / workspace / Sandbox / GitHub / deployments
```

Do this cleanup immediately afterward. Otherwise Task 12 and later deployment/test work will harden another round of ad-hoc env plumbing around the new two-Worker topology.

Task 12 must consume the simplified config system rather than invent another cloud-test config path.

---

# Required context

Read before editing:

```text
- AGENTS.md
- docs/README.md
- docs/local-development.md
- docs/platform-infrastructure.md
- docs/testing.md
- docs/external-dependency-research.md
- docs/doppler-bootstrap.md                  # pre-Task-43 migration guide, not immutable final architecture
- tasks/46-separate-auth-worker.md + completion report
- tasks/12-real-cloud-golden-e2e.md
- current auth/platform Wrangler + deploy scripts
- current infra/cloud-test wrappers
```

Inspect current code before applying any path literally.

Doppler, Wrangler/Cloudflare secrets, Hyperdrive local configuration, GitHub Actions secret injection, and OpenTofu environment behavior are external/tool contracts. Verify current official behavior before changing those boundaries.

---

# Current implementation / starting map

Inspect at minimum:

```text
package.json
scripts/cloud-test.mjs
scripts/infra.mjs
scripts/deploy-platform.mjs or Task-46 replacement
apps/auth/** after Task 46
apps/platform/wrangler.jsonc
apps/platform/scripts/wrangler-config.mjs
apps/platform/src/env.ts
apps/platform/worker-configuration.d.ts
tests/cloud/config.ts
tests/cloud/preflight.ts
packages/db/drizzle.config.ts
infra/environments/**
infra/modules/**
.github/workflows/**
doppler-template.yaml
docs/doppler-bootstrap.md
.gitignore
```

Known complexity/drift in the current pre-Task-43 implementation includes:

```text
- multiple scripts read process.env directly;
- wrappers frequently forward ...process.env to child processes;
- Wrangler config, Doppler docs/template, test config, deploy scripts, and code each carry pieces of the config contract;
- BETTER_AUTH_URL currently mixes historical monolith semantics with service coordinates;
- current Wrangler config declares Better Auth, GitHub, and Sandbox values together;
- public coordinates and non-secret provider identifiers are stored alongside secrets;
- cloud E2E has its own prefixed copies of values already known elsewhere;
- generated/derived values can be manually passed through environment variables;
- Doppler project/config names are repeated as string literals in multiple scripts;
- old `.env` / `.dev.vars` / `.env.cloud` conventions can coexist with Doppler and become competing sources of truth.
```

Task 46 will change some concrete paths. Preserve its implemented service ownership.

---

# Locked design — one configuration boundary

Create one small repository-owned configuration contract, for example:

```text
config/
  contract.ts          # metadata/ownership for external values
  environments.ts      # SAFE committed environment-specific coordinates/config
  load-node.ts         # Node/tooling boundary only, if needed
```

Exact filenames may differ if an existing repository convention is better. Do **not** create a general configuration framework/package.

The contract must be the only manually maintained inventory of external configuration keys.

Each entry must identify, at minimum:

```text
kind:
  secret | public_config | operator_credential | local_credential | test_credential | derived

source:
  doppler | git | ci_bootstrap | opentofu | git_sha | provider

owner / consumer:
  auth | platform | local_db | infra | deploy | cloud_test | ci_bootstrap

final destination:
  Cloudflare auth secret
  Cloudflare auth var
  Cloudflare platform secret
  Cloudflare platform var
  Wrangler local-only child env
  OpenTofu child env
  cloud-test typed config
  migration/tooling child env
  etc.
```

Do not maintain the same key matrix independently in:

```text
docs/doppler-bootstrap.md
doppler-template.yaml
Wrangler config
shell/Node scripts
cloud-test config
GitHub Actions
```

Those surfaces must either be generated from the contract, validate against it, or contain only the subset they actually own.

---

# Locked design — environment variables are transport, not architecture

`process.env` is allowed only at explicit process/composition boundaries.

Target rule:

```text
Doppler / CI / shell environment
        ↓
config loader / deploy wrapper
        ↓
typed object or sanitized child env
        ↓
consumer
```

Application/domain modules must not discover configuration by reading `process.env` or arbitrary Worker `Env` themselves.

For Workers:

```text
Cloudflare Env
→ validate/map once near Worker composition root
→ pass narrow typed values/capabilities inward
```

Do not add a global `getEnv(name)` utility that simply hides scattered environment access.

---

# Critical projection rule — never forward the whole environment

Current wrappers use patterns such as:

```js
env: { ...process.env, SOME_VALUE: value }
```

That defeats configuration ownership because every Doppler/CI secret becomes visible to unrelated child processes.

After this task, security-sensitive child processes must receive a **constructed allowlisted environment**, conceptually:

```text
minimal process essentials required by the OS/tool
+ exact values owned by that child
```

Examples:

```text
OpenTofu process
  gets CLOUDFLARE_API_TOKEN / NEON_API_KEY / mapped TF_VAR coordinates
  does NOT get BETTER_AUTH_SECRET / GitHub private key / Sandbox secret

Wrangler auth secret sync
  gets/authenticates with required Cloudflare operator credential
  projects only auth runtime secrets

Wrangler platform secret sync
  projects only platform runtime secrets

cloud-test process
  gets only cloud-test coordinates/credentials
  does NOT get auth signing/session secret or Sandbox signing secret
```

A top-level trusted config wrapper may temporarily hold values in its own process memory while projecting them, but it must not blindly propagate them to descendants.

---

# Source-of-truth policy

## 1. Doppler — secret or sensitive operator-managed values only

Doppler owns values that should not be committed, such as:

```text
BETTER_AUTH_SECRET
GITHUB_APP_PRIVATE_KEY_PKCS8
SANDBOX_ACCESS_SECRET
CLOUDFLARE_API_TOKEN
NEON_API_KEY
local/direct DATABASE_URL where required
real-cloud test provider credentials
future OAuth/provider client secrets
future remote-state backend credentials
```

Do **not** use Doppler merely because a value happens to be exposed through an environment variable at runtime.

## 2. Git — safe config-as-code

Commit non-secret, reviewable environment configuration in one place when it is stable enough to be configuration-as-code, for example:

```text
auth public origin
platform public origin
Sandbox/preview hostname
GitHub organization
GitHub starter template
GitHub App ID / installation ID when treated as non-secret coordinates
Cloudflare account ID when treated as a non-secret coordinate
Neon region ID
sleep/time configuration
service names / resource-name prefixes
```

If current provider/repository policy intentionally treats one of these as sensitive, classify it accordingly during Milestone 1. Do not cargo-cult public identifiers into the secret store.

## 3. Derived values — derive, never store another copy

Examples:

```text
VIBEEASY_RELEASE          ← git rev-parse HEAD
VIBEEASY_ENVIRONMENT      ← selected command target
Hyperdrive ID             ← OpenTofu output
container/provider IDs    ← OpenTofu/provider output when obtainable
OAuth MCP resource        ← PLATFORM_URL + /mcp
```

Do not store derived aliases in Doppler, `.env` files, CI secrets, or committed Wrangler vars.

## 4. CI bootstrap

`DOPPLER_TOKEN` or the current supported equivalent lives only in the CI secret/identity mechanism required to reach Doppler.

It must never be:

```text
stored inside Doppler
projected into Workers
forwarded to tests
forwarded to OpenTofu/Wrangler after the config wrapper no longer needs it
```

---

# Required final ownership / destination map

Milestone 1 must reconcile this conceptual map with Task 46's actual implementation. The final checked contract must make these destinations explicit.

| Value / class | Canonical source | Final destination | Must NOT reach |
| --- | --- | --- | --- |
| `BETTER_AUTH_SECRET` | Doppler dev/prd | **auth Worker secret only** | platform, cloud test, infra |
| auth public URL / issuer coordinate | Git env config | auth vars + platform verifier config + test client coordinate | secret store unless tooling truly requires it there |
| platform public URL | Git env config | platform var/test client coordinate | secret store |
| GitHub App private key | Doppler dev/prd | **platform Worker secret only** | auth, Sandbox filesystem, generic tests |
| GitHub App ID / installation / org | Git env config unless current policy says otherwise | platform safe vars / provider helper coordinates | unrelated Worker secret bag |
| `SANDBOX_ACCESS_SECRET` | Doppler dev/prd | **platform Worker secret only** | auth, cloud test, infra |
| Sandbox/preview hostname | Git env config | platform safe var | secret store |
| deployed DB connectivity | OpenTofu/Cloudflare binding | auth/platform Hyperdrive binding as required | copied database URL Worker secret |
| local `DATABASE_URL` | Doppler personal/local | migration tooling + local Hyperdrive override only | deployed Worker secret |
| `CLOUDFLARE_API_TOKEN` | Doppler operator config | deploy/infra tooling process only | any Worker runtime |
| `NEON_API_KEY` | Doppler operator config | OpenTofu/provider tooling only | any Worker runtime |
| Cloudflare account / Neon region coordinates | Git env config unless policy says otherwise | infra/deploy tooling | Worker secret bag |
| cloud-test provider token/private key | Doppler test | `tests/cloud` provider helpers only | Workers / ordinary tests |
| cloud-test public auth/platform URLs | Git env config | typed cloud-test config | Doppler duplicate |
| release SHA | Git | Worker safe var/build metadata | Doppler |
| Hyperdrive/provider IDs | OpenTofu/provider output | generated deployment config | Doppler |
| `DOPPLER_TOKEN` | CI secret identity | Doppler bootstrap process only | Workers / tests / infra child after injection |

If implementation-time research proves a destination differs, update the contract and active docs deliberately; do not silently duplicate the value.

---

# Doppler topology — simplify instead of multiplying configs

Do not use Doppler config hierarchy as a substitute for per-process allowlisting.

Target the smallest topology that preserves a **real human/CI access boundary**.

Prefer conceptually:

```text
dev             deployed development secrets/operator values
dev_personal    local developer overrides/secrets when needed
test            credentials unique to destructive/real-cloud acceptance
prd             production secrets/operator values
```

Existing `dev_ops` / `prd_ops` may remain **only** if they enforce a real permission/CI identity separation that is useful in practice. If they merely duplicate/inherit the same values and all commands are run by the same operator, collapse them.

Do not create additional configs such as:

```text
dev_auth
dev_platform
dev_infra
dev_deploy
prd_auth
prd_platform
...
```

The repository contract/wrappers provide consumer separation. Doppler configs represent actual administrative access boundaries, not every executable.

Document the final reason for every retained config in one sentence.

---

# Normal command surface — reduce commands

Normal engineers should not manually synchronize secrets as a separate lifecycle step.

Preferred end-state command model:

```text
corepack pnpm dev                  # starts the documented local auth + platform topology with projected local config
corepack pnpm deploy:development   # resolves config, syncs exact Worker secrets, generates vars/bindings, deploys required services
corepack pnpm deploy:production
corepack pnpm infra:<action> ...   # receives only infra-owned credentials/coordinates
corepack pnpm test:cloud           # receives only cloud-test owned config
corepack pnpm config:doctor        # validates sources/required values without printing values
corepack pnpm config:scan          # repository regression scan
```

Exact names may follow current repository conventions, but keep the surface small.

Avoid requiring normal workflows such as:

```text
secrets:sync
then config:generate
then platform:deploy
then auth:deploy
then another manual export
```

One deploy command may internally perform multiple deterministic steps. Complexity belongs in one owned wrapper, not in the operator's head.

`config:doctor` and `config:scan` are enough unless another command proves necessary. Do not create a mini CLI product.

---

# Generated files and Wrangler

Wrangler source files should contain:

```text
static Worker structure
bindings/classes/migrations that belong in source control
safe defaults that are truly universal
```

Environment-specific vars/bindings are generated from the central environment config + derived infrastructure outputs.

Secrets are never written into generated Wrangler JSON.

If `wrangler.generated.jsonc` remains necessary:

```text
- it contains no secret values;
- it is generated deterministically;
- it is ignored or otherwise handled according to current repository policy;
- auth/platform configs are generated from the same environment contract;
- no script independently re-derives hostnames/key ownership.
```

Cloudflare secret upload uses an explicit secret allowlist from the central contract.

---

# Doppler template/docs — one truth, not three

`doppler-template.yaml` and `docs/doppler-bootstrap.md` must stop being independent key inventories.

Choose the smallest maintainable approach:

```text
preferred: generate/check doppler-template.yaml from the central contract
and make docs explain setup/flow while linking to the checked contract
```

or an equally simple mechanism where CI can prove they cannot drift.

Do not manually maintain three full matrices containing the same keys.

The Doppler project name/config mapping must also live in one place, not be hardcoded separately in `cloud-test.mjs`, `infra.mjs`, deploy scripts, docs, and templates.

---

# Cloud test simplification

Task 12 needs a typed cloud-test config, but it must consume the same environment contract.

Do not store public coordinates twice as:

```text
AUTH_URL
and VIBEEASY_CLOUD_TEST_AUTH_URL

PLATFORM_URL
and VIBEEASY_CLOUD_TEST_PLATFORM_URL
```

when both identify the same deployed development services.

Instead:

```text
public auth/platform coordinates come from the selected committed environment config
cloud-test Doppler config contains only test-specific sensitive credentials / temporary fixture credentials
```

If an external CI system requires explicit env names, create them at the test-process boundary from the canonical config; do not make them additional sources of truth.

Provider IDs used only for assertions should be derived from OpenTofu/provider state when practical. Keep an explicit coordinate only when current APIs make derivation materially worse.

Task 24 later removes the temporary direct cloud-test DB fixture credential; Task 43 should make that dependency easy to delete from one contract entry.

---

# Implementation playbook

## Milestone 1 — Inventory every external value and delete ambiguity

### Deliverable

Build the central checked contract from **actual repository usage**, not from the old Doppler document.

For every current env/secret/config value, record:

```text
where it is read today
classification
canonical source
owner
final destination
whether it can be deleted / derived / committed safely
```

Explicitly inspect:

```text
process.env reads
Cloudflare Env/bindings
Wrangler vars/secrets
Doppler template/docs
GitHub Actions secrets/env
OpenTofu variables/backend auth
cloud-test config
DB migration config
deploy/local-dev scripts
```

### Gate

Do not change tooling until every currently consumed external value has a disposition:

```text
keep as secret
move to safe Git config
derive
rename once
remove
```

No "misc env" bucket.

---

## Milestone 2 — Add safe environment config + narrow loaders

### Deliverable

Create the small central contract/environment config and narrow boundary loaders.

Required behavior:

```text
- validate once with useful key names but never values;
- return typed immutable config;
- no raw process.env access outside designated Node/tooling boundaries;
- Worker Env mapped at each Worker composition root;
- no generic env accessor used throughout application code.
```

Add architecture/regression checks for unauthorized raw env reads where practical.

---

## Milestone 3 — Simplify Doppler source

### Deliverable

Move only actual secrets/sensitive operator credentials into the minimal final Doppler config topology.

Remove from Doppler/template/docs values that are now:

```text
committed safe config
derived outputs
duplicate aliases
obsolete monolith settings
```

Remove obsolete plaintext secret files/examples once the normal workflow no longer uses them.

### Gate

There must be one canonical secret name per underlying secret unless an external provider literally requires another name at its boundary.

---

## Milestone 4 — Build exact auth/platform projections

### Deliverable

Auth and platform deployment/local wrappers consume the central contract and project only their owned values.

Auth receives only auth-owned secret/config.

Platform receives only platform-owned secret/config.

Both receive shared bindings such as Hyperdrive only when each actually needs them.

### Tests

Prove forbidden keys are absent, not merely unused.

At minimum:

```text
BETTER_AUTH_SECRET absent from platform child/runtime
GitHub private key absent from auth child/runtime
SANDBOX_ACCESS_SECRET absent from auth child/runtime
operator Cloudflare/Neon credentials absent from both Worker runtimes
```

---

## Milestone 5 — Sanitize infra/deploy/test child environments

### Deliverable

Replace broad `...process.env` forwarding on sensitive paths with explicit allowlisted child environments.

At minimum cover:

```text
OpenTofu
Wrangler deploy/secret upload
auth/platform local runners
cloud tests
DB migration/generation tooling
provider helper subprocesses
```

Preserve only OS/tool essentials actually required for subprocess execution (`PATH`, platform-required home/temp settings, etc.) plus owned values.

Do not accidentally break credential helpers by stripping a required OS variable; test the exact command paths.

---

## Milestone 6 — Collapse operator workflow

### Deliverable

Normal dev/deploy/test commands resolve and project configuration automatically.

A deploy command:

```text
select environment
→ load safe Git config
→ load only needed Doppler secrets
→ resolve derived OpenTofu outputs
→ sync auth secret allowlist
→ deploy auth
→ sync platform secret allowlist
→ deploy platform
→ deploy other existing required units
```

or the safest dependency order established by Task 46.

No human secret-copy/sync step is required between them.

---

## Milestone 7 — Cloud-test + CI cleanup

### Deliverable

Task 12 cloud config gets:

```text
safe public coordinates from the canonical selected environment
only test-owned credentials from the test secret source
```

CI uses one bootstrap identity to reach Doppler and then the same repository wrappers as local operators.

Do not mirror all application secrets into GitHub Actions secrets.

Remove stale `.env.cloud`, PEM-file, `.dev.vars`, secret tfvars, or manual-export instructions when no longer part of the supported flow.

---

## Milestone 8 — Single-source regression enforcement

### Deliverable

Add lightweight deterministic checks that fail on:

```text
new undeclared process.env read
new undeclared Worker binding/config key
secret declared for the wrong Worker
secret literal / private key / forbidden dotenv convention committed
full process.env forwarding in protected wrappers
Doppler/template/docs contract drift
manual duplicate alias for derived/public config
cloud-test duplicate of canonical public service coordinates
```

Do not build a generic secret scanner if existing tooling plus a small repository-specific check is enough.

---

# Failure / recovery cases

Prove useful failure behavior for:

```text
missing auth secret
missing platform secret
missing operator credential for infra/deploy
missing local database credential when a local DB command actually needs it
malformed public auth/platform URL
Doppler not authenticated / unavailable
missing CI bootstrap identity
missing derived OpenTofu output
attempted forbidden secret projection
```

Errors list missing **names**, owner, and expected source. Never print values.

---

# Tests

Required focused coverage:

```text
- central config contract classification/ownership
- committed environment config validation
- auth runtime allowlist
- platform runtime allowlist
- infra child-env allowlist
- cloud-test typed config composition
- derived value resolution
- no raw env reads outside approved boundaries
- no full process.env forwarding in protected wrappers
- no forbidden dotenv/PEM/tfvars secret workflow
- Doppler/template/docs drift check if those artifacts remain
```

Ordinary deterministic tests must not contact Doppler, Cloudflare, Neon, or GitHub.

Use fake key names/values in deterministic tests, never real secrets.

---

# Verification ladder

Run focused config tests first, then the final repository commands, conceptually:

```bash
corepack pnpm config:doctor --offline   # validates Git contract/shape without provider access, if implemented
corepack pnpm config:scan
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm check
```

Then exercise the actual supported operator boundaries with safe development credentials:

```text
local auth + platform start
infra plan/read-only path
development deploy/config projection
Task-12 cloud-test preflight
```

Report exactly what was actually run.

---

# Documentation impact

Update:

```text
docs/doppler-bootstrap.md
docs/local-development.md
docs/platform-infrastructure.md if needed
doppler-template.yaml or its generated replacement
.gitignore / obsolete example secret files as needed
```

Documentation should teach the flow, not duplicate the full key matrix.

A useful durable explanation is:

```text
secret?          → Doppler
safe config?     → config/environments.ts (or final equivalent)
derived?         → derive from Git/OpenTofu/provider
which consumer?  → config contract
how deployed?    → one repository wrapper
```

---

# Acceptance criteria

- [x] one checked contract is the canonical inventory of external configuration;
- [x] every current config/env/secret value has one source, owner, projection path, and destination;
- [x] actual secret values live in Doppler or the CI bootstrap store only where appropriate;
- [x] safe environment-specific coordinates/config are committed once instead of copied through secret stores/test envs;
- [x] derived values are derived and are not stored as aliases;
- [x] auth and platform runtime projections are separate and least-privilege;
- [x] `BETTER_AUTH_SECRET` reaches auth only;
- [x] GitHub private key and Sandbox secret reach platform only;
- [x] Cloudflare/Neon operator credentials never reach Worker runtimes;
- [x] deployed Workers use Hyperdrive/provider bindings without copied deployed DB URLs where not required;
- [x] local direct DB credentials reach only tooling/local binding paths that need them;
- [x] cloud tests reuse canonical public environment coordinates and receive only test-owned sensitive credentials;
- [x] protected wrappers no longer blindly forward `...process.env`;
- [x] raw `process.env` / Worker `Env` access is constrained to documented composition boundaries;
- [x] Doppler project/config naming is defined once;
- [x] docs/template/Wrangler/scripts cannot silently drift into separate config inventories;
- [x] normal local development, deploy, infra, and cloud-test workflows require no secret copy/paste, plaintext secret dotenv, PEM file, secret tfvars, or manual export chain;
- [x] normal deployment does not require a separate manual secret-sync command;
- [x] unnecessary `dev_ops` / `prd_ops` configs are removed unless they enforce a real access boundary;
- [x] deterministic tests do not require live Doppler;
- [x] focused validation and `corepack pnpm check` are green;
- [x] Task 12 can consume the final configuration boundary without adding another source of truth.

---

# Complexity budget / stop condition

The implementation fails this task if it improves secret storage but increases the number of places engineers must understand.

Prefer:

```text
1 config contract
1 safe environment map
few narrow boundary loaders/wrappers
few normal commands
```

over:

```text
many Doppler configs
many aliases
many sync commands
one env helper per package
independent key matrices in docs/YAML/JS/Wrangler
```

Stop when configuration ownership is coherent, enforced, and boring.

Do not expand this into a generic secrets-management product, internal Vault abstraction, or dependency-injection framework.

---

# Non-goals

```text
- no custom secret manager abstraction over Doppler
- no generic configuration framework for future products
- no unified auth+platform secret bag
- no one-Doppler-config-per-executable topology
- no fake staging environment
- no plaintext local secret files as the normal workflow
- no secret values in Git/generated Wrangler/docs/logs
- no production secret reuse from development
- no unrelated application/domain refactor
```

---

# Completion report

Report exactly:

```text
Implemented:
Final config sources:
Final value destinations:
Doppler configs retained/removed and why:
Deleted aliases/files/manual steps:
Research:
Tests:
Provider/cloud evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```