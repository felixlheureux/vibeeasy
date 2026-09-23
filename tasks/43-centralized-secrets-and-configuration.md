# Task 43 — Centralized Secrets and Environment Configuration

**Priority:** P0

## Goal

Centralize operator-managed configuration in Doppler while preserving the Task 46 deployment boundary and least-privilege secret projection:

```text
Doppler
= authoritative operator-managed values

Git
= names/contracts + safe static config + derived-value rules

local dev / cloud E2E / OpenTofu / deploy / CI
= ephemeral Doppler process injection

Cloudflare auth Worker secrets
= allowlisted auth-only runtime projection

Cloudflare platform Worker secrets
= allowlisted platform-only runtime projection
```

No normal workflow should require plaintext secret dotenv files, PEM files, secret tfvars, manual shell exports, or copied application credentials across CI and Cloudflare.

## Why now / dependency

Task 46 is authoritative for Worker ownership. This task must not recreate the old configuration model where `BETTER_AUTH_SECRET`, auth-server URLs, GitHub credentials, Sandbox secrets, and platform product configuration are projected into one Worker because they happen to live in one repository.

Task 12 and later cloud suites must consume **public auth + platform coordinates** while never receiving either Worker's private runtime secrets.

## Required context

Read:

```text
- AGENTS.md
- docs/doppler-bootstrap.md
- docs/local-development.md
- docs/testing.md
- docs/platform-infrastructure.md
- docs/code-architecture.md
- docs/external-dependency-research.md
- tasks/46-separate-auth-worker.md + completion report
- tasks/12-real-cloud-golden-e2e.md
- current auth/platform Wrangler/deploy scripts
```

If current provider/tool behavior requires key-name or projection changes, update `docs/doppler-bootstrap.md` and this task's implemented contract together.

## Current implementation / starting map

Inspect current post-Task-46 files, expected around:

```text
- package.json
- apps/auth/package.json
- apps/auth/wrangler*.jsonc / config generator
- apps/platform/package.json
- apps/platform/wrangler*.jsonc / config generator
- deployment orchestration for auth + platform
- cloud-test config/preflight
- packages/db/drizzle.config.ts
- infra/**
- .github/workflows/**
- doppler-template.yaml
- docs/doppler-bootstrap.md
```

Known migration risk:

```text
historical config treated BETTER_AUTH_SECRET/BETTER_AUTH_URL and platform GitHub/Sandbox settings as one platform Worker projection.
```

That model is superseded by Task 46.

## Locked decisions / invariants

```text
- Doppler is the authoritative operator-managed secret/config source.
- Git contains names/contracts/safe static config, never secret values.
- auth Worker receives only auth/OAuth/session/JWKS-related secret/config plus shared DB connectivity required by Better Auth persistence.
- platform Worker receives only MCP-resource/product/GitHub/Sandbox/deployment secret/config plus DB connectivity required by product services.
- BETTER_AUTH_SECRET (or equivalent authorization-server signing/session secret) belongs to auth, not platform, unless the implemented Task 46 contract explicitly documents a narrower verifier requirement.
- GitHub App private key/installation credentials belong to platform, not auth.
- SANDBOX_ACCESS_SECRET and Sandbox runtime configuration belong to platform, not auth.
- public AUTH_URL and PLATFORM_URL are coordinates, not secrets.
- OAuth resource is derived from PLATFORM_URL + /mcp; do not derive it from AUTH_URL.
- cloud E2E gets public auth/platform URLs plus its own provider-fixture credentials; it never receives Worker runtime secrets.
- derived deployment values such as release SHA, environment, Hyperdrive IDs/provider outputs are not duplicated as static Doppler secrets when they can be computed/resolved.
- ordinary deterministic tests do not require Doppler.
- CI bootstrap credentials must not be stored inside Doppler itself.
```

## Doppler topology

Preserve the current environment model unless an approved later task changes it:

```text
Development  → dev / dev_personal / dev_ops
Test         → test      # real-cloud acceptance harness only
Production   → prd / prd_ops
```

Staging may be added only when operationally real; do not expose fake staging commands merely because an infra directory exists.

## Canonical key ownership

Use canonical `UPPER_SNAKE_CASE`. Do not prefix normal runtime keys with environment names.

### Auth runtime projection

Conceptually, the auth Worker may need:

```text
BETTER_AUTH_SECRET
AUTH_URL or the repository's final canonical auth-origin key
DATABASE/HYPERDRIVE binding/config required by Better Auth persistence
```

Plus only additional auth-specific keys actually introduced by Tasks 24/46 (for example safe auth-provider/client configuration). Do not project GitHub/Sandbox/product provider secrets into auth.

### Platform runtime projection

Conceptually, the platform Worker may need:

```text
AUTH_URL                 # public issuer/authorization-server coordinate
PLATFORM_URL             # canonical platform/resource coordinate where needed
GITHUB_APP_ID
GITHUB_APP_INSTALLATION_ID
GITHUB_APP_PRIVATE_KEY_PKCS8
SANDBOX_ACCESS_SECRET
SANDBOX_HOSTNAME
DATABASE/HYPERDRIVE binding/config
```

`AUTH_URL`/`PLATFORM_URL` are coordinates, not secrets. The exact final key names must match Task 46/docs; do not reintroduce `BETTER_AUTH_URL` as a misleading platform-owned auth-server setting if Task 46 renamed/separated it.

### Development personal config

`dev_personal` inherits `dev` and may override local public origins/local-only secrets/direct DB connectivity needed for local development.

Local defaults must support the repository's implemented multi-Worker local topology. Do not assume auth and platform share `http://localhost:8787` unless Task 46's local runner intentionally proxies them behind one documented local origin while retaining separate service ownership.

### Operator configs

`dev_ops` / `prd_ops` add provider/operator credentials such as:

```text
CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID
NEON_API_KEY
NEON_REGION_ID
```

These are operator/deploy credentials, not Worker runtime secrets unless a Worker explicitly requires them (normally it should not).

### Cloud acceptance (`test`)

The cloud harness requires public service coordinates and only the provider credentials it genuinely needs:

```text
VIBEEASY_CLOUD_TEST_AUTH_URL
VIBEEASY_CLOUD_TEST_PLATFORM_URL
VIBEEASY_CLOUD_TEST_CONTAINER_APPLICATION_ID
VIBEEASY_CLOUD_TEST_DATABASE_URL        # temporary fixture access only while still required
VIBEEASY_CLOUD_TEST_CLOUDFLARE_ACCOUNT_ID
VIBEEASY_CLOUD_TEST_CLOUDFLARE_API_TOKEN
VIBEEASY_CLOUD_TEST_GITHUB_APP_ID
VIBEEASY_CLOUD_TEST_GITHUB_INSTALLATION_ID
VIBEEASY_CLOUD_TEST_GITHUB_ORGANIZATION
VIBEEASY_CLOUD_TEST_GITHUB_APP_PRIVATE_KEY_PKCS8
```

Do not give the test harness `BETTER_AUTH_SECRET`, Sandbox signing secrets, Worker internal secrets, or production credentials for convenience.

### Production

Production uses independent auth/platform runtime secrets. Never reuse development auth signing/session material, GitHub private keys, Sandbox secrets, or operator tokens unless an explicit provider contract intentionally uses a shared non-secret identifier.

## Values that should remain derived

Examples:

```text
VIBEEASY_RELEASE        ← Git commit SHA
VIBEEASY_ENVIRONMENT    ← selected target
VIBEEASY_HYPERDRIVE_ID  ← OpenTofu output
provider resource IDs   ← OpenTofu/provider outputs
```

Safe static committed values may remain in Git when they are truly environment-independent.

Do not store `TF_VAR_*` aliases in Doppler; deployment/infra wrappers map canonical keys in-memory.

# Implementation playbook

## Milestone 1 — Freeze the post-Task-46 config inventory

### Deliverable

One checked inventory classifies every consumed value as:

```text
secret | public coordinate | safe static config | derived value | operator credential | cloud-test fixture credential
```

and assigns each runtime value to:

```text
auth | platform | both (only if genuinely required) | operator only | cloud-test only
```

### Validate before continuing

Fail on ambiguous duplicated ownership, especially `BETTER_AUTH_SECRET`, GitHub private keys, and Sandbox secrets.

## Milestone 2 — Update Doppler contract/docs

### Deliverable

`docs/doppler-bootstrap.md` and any template/contract files express the two-Worker projection and two-origin cloud-test coordinates.

### Implementation direction

Do not create aliases for the same value unless a real consumer requires them. Prefer names that express role (`AUTH_URL`, `PLATFORM_URL`) rather than historical monolith ownership.

## Milestone 3 — Auth Worker projection

### Deliverable

Local/deploy tooling injects only the auth allowlist into the auth Worker.

### Validate before continuing

Prove auth deploy/local dev fails clearly when required auth values are absent and that GitHub/Sandbox secrets are not present in the auth Worker environment.

## Milestone 4 — Platform Worker projection

### Deliverable

Local/deploy tooling injects only the platform allowlist into the platform Worker.

### Validate before continuing

Prove platform deploy/local dev fails clearly when required platform values are absent and that `BETTER_AUTH_SECRET` is absent unless Task 46 explicitly requires a narrow documented verifier secret.

## Milestone 5 — Cloud-test injection

### Deliverable

The real-cloud harness receives distinct auth/platform public URLs plus its own provider-fixture credentials through the single typed cloud-test config boundary.

Remove ordinary `.env.cloud`/PEM-file dependence if the final Doppler workflow replaces it, while preserving the test architecture and keeping destructive cloud tests outside `pnpm check`.

## Milestone 6 — Infra/deploy/CI wrappers

### Deliverable

Root commands consistently use Doppler/config contracts without manual shell export or secret files.

Expected command surface may include the repository's final equivalents of:

```bash
corepack pnpm secrets:setup
corepack pnpm secrets:doctor
corepack pnpm secrets:contract
corepack pnpm secrets:scan
corepack pnpm secrets:sync:development
corepack pnpm secrets:sync:production
```

Deploy orchestration must project auth and platform separately even if one top-level command deploys both.

## Milestone 7 — Regression guards

### Deliverable

Lightweight checks fail when:

```text
- a runtime secret is read from the wrong Worker
- forbidden dotenv/PEM/tfvars conventions reappear
- a required Doppler contract key disappears
- cloud-test code reads raw process.env outside the typed loader
- Worker secret allowlists drift from documented ownership
```

Do not build a generic secrets framework.

# Cross-cutting implementation rules

```text
- least privilege per Worker
- no secret value in Git/logs/errors
- no monolith compatibility alias that gives auth secrets to platform unnecessarily
- no raw process.env outside owned config loaders/wrappers
- public URLs are coordinates, not secrets
- derived values stay derived
```

# Failure / recovery cases to implement

```text
- missing auth-only secret
- missing platform-only secret
- auth secret accidentally configured for platform
- GitHub/Sandbox secret accidentally configured for auth
- missing/malformed AUTH_URL or PLATFORM_URL
- cloud harness given one origin where two are required
- Doppler unavailable/misconfigured
- missing CI bootstrap credential
```

# Tests

Required focused coverage:

```text
- config contract/allowlist tests
- auth Worker required/forbidden runtime keys
- platform Worker required/forbidden runtime keys
- cloud-test typed config with distinct auth/platform origins
- deploy wrapper projection tests where deterministic
- secret scan/regression checks
```

Follow `docs/testing.md`; do not make ordinary tests depend on live Doppler.

# Verification ladder

Run focused contract/config tests, then:

```bash
corepack pnpm secrets:contract
corepack pnpm secrets:scan
corepack pnpm --filter @vibeeasy/auth typecheck
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm check
```

Then run the documented development/production sync/deploy dry-run or safe verification paths as applicable.

# Documentation impact

Update:

```text
- docs/doppler-bootstrap.md
- docs/local-development.md
- docs/platform-infrastructure.md if runtime/deploy ownership changes
- .env/example files or remove them when superseded
```

Document names/ownership/generation rules, never values.

# Acceptance criteria

- [ ] Doppler is the authoritative operator-managed source;
- [ ] auth and platform runtime projections are distinct and least-privilege;
- [ ] auth Worker does not receive GitHub/Sandbox provider secrets;
- [ ] platform Worker does not receive Better Auth signing/session secret unless Task 46 explicitly requires/documented it;
- [ ] cloud acceptance has distinct auth/platform public coordinates;
- [ ] cloud acceptance does not receive Worker runtime secrets;
- [ ] public URLs are treated as coordinates, not secrets;
- [ ] derived values are not duplicated as static Doppler secrets;
- [ ] normal local/deploy/CI workflows need no plaintext secret dotenv/PEM/tfvars/manual exports;
- [ ] deterministic tests do not require live Doppler;
- [ ] regression checks prevent ownership drift;
- [ ] focused validation is green;
- [ ] `corepack pnpm check` is green;
- [ ] docs impact is handled;
- [ ] no unrelated cleanup is included.

# Stop condition

Stop when the configuration model is coherent and enforced. Do not expand into a generic secrets-management product.

# Non-goals

```text
- No unified auth+platform secret bag.
- No secret manager abstraction over Doppler.
- No fake staging environment.
- No plaintext local secret files as the normal workflow.
- No production secret reuse from development.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```