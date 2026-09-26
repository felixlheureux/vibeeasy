# Task 118 — Config Package Consolidation

**Priority:** P0 — execute after Task 117 and before Tasks 128–129 and 119–120

## Task-size gate

This task has one dominant outcome: establish the final typed `@vibeeasy/config` ownership model and migrate the existing configuration/policy sources into it without changing product behavior.

Do **not** also normalize every runtime consumer in this task. Browser and workspace/coordinator reader cleanup are split into Tasks 128–129 so this remains a reviewable migration.

## Goal

Create the canonical typed `@vibeeasy/config` package, move reusable root configuration into it, migrate the current `BetaPolicy` into durable `QuotaPolicy` + `RuntimeConfig` ownership, remove transitional beta naming and manual `.js` + `.d.ts` pairs, and preserve existing configuration/security/projection semantics.

## Why now / dependency

Task 117 provides the final `@vibeeasy/contracts` identity. Tooling/runtime cleanup should consume a stable package-based config boundary rather than root-relative JS modules or policy types living in contracts.

This task also prevents durable product safety/runtime configuration from retaining release-stage names (`BetaPolicy`, `BETA_QUOTA_*`) that would otherwise require another broad migration later.

## Required context

Read:

```text
- tasks/116-repository-contracts-config-tooling-normalization.md
- tasks/43-centralized-secrets-and-configuration.md
- tasks/78-beta-quota-policy-foundation.md
- docs/configuration.md
- docs/doppler-bootstrap.md
- docs/platform-infrastructure.md
- docs/local-development.md
- docs/code-architecture.md
- docs/testing.md
```

## Current implementation / starting map

Inspect first:

```text
config/contract.js
config/contract.d.ts
config/environments.js
config/environments.d.ts
config/load-node.js
config/load-node.d.ts
config/doctor.ts
config/scan.ts
packages/contracts/src/policy.ts           # after Task 117 rename; current BetaPolicy source
apps/platform/src/env.ts
apps/platform/src/sandbox/deadlines.ts
apps/platform/src/browser/**
apps/platform/src/sandbox/coordinator-lease.ts
apps/platform/src/ide/preview-token.ts
package.json
apps/*/scripts/wrangler-config.*
scripts/deploy-platform.*
scripts/infra.*
scripts/cloud-*.*
tests/config/**
tests/cloud/config.ts
```

Current problems:

```text
- reusable config logic sits outside the workspace package graph;
- JS implementations are paired with hand-maintained declaration files;
- consumers use root-relative imports;
- Task-43 already defines a coherent configuration boundary, but its physical packaging is inconsistent with the rest of the monorepo;
- the current BetaPolicy lives in contracts even though it is configuration/product policy rather than a public wire contract;
- BetaPolicy mixes durable quotas with operational runtime timing knobs;
- BETA_QUOTA_* names encode a temporary release stage into otherwise durable safety/config concepts;
- CONFIG_CONTRACT currently inventories only a subset of runtime-supported policy environment overrides.
```

## Locked decisions / invariants

```text
- final package path: packages/config
- final package name: @vibeeasy/config
- package source is TypeScript
- no manual first-party .js + .d.ts implementation/type pair remains for config
- @vibeeasy/config owns EnvironmentConfig, CONFIG_CONTRACT, QuotaPolicy, and RuntimeConfig
- @vibeeasy/contracts does not own deployment/runtime policy configuration
- no new BetaPolicy/Beta*Policy naming remains after this task
- deploy-time quota variables, where actually required, use VIBEEASY_QUOTA_* rather than BETA_QUOTA_*
- one semantic knob has one authoritative typed owner
- preserve environment names and current committed values unless a test proves an existing inconsistency
- preserve allowlisted child-env/config projection behavior
- preserve current effective defaults/behavior during this ownership migration
- no raw process.env access is introduced into domain/application modules
- secrets do not move into Git or broaden destinations
- config package does not absorb domain contracts, DB code, generic utilities, provider implementations, public wire schemas, or immutable security/correctness invariants
- being owned by @vibeeasy/config does NOT imply every field becomes an environment variable
```

Task 43's earlier "do not create a general configuration framework/package" instruction is superseded only for package location. The package must remain small and explicit.

## Canonical classification

Use `docs/configuration.md` as the durable rule:

```text
public wire/API bounds
→ @vibeeasy/contracts

immutable security/correctness invariant
→ owning code/contracts + tests

product resource/safety allocation
→ QuotaPolicy

operational/runtime tuning
→ RuntimeConfig

environment coordinate / provider identity / secret projection
→ EnvironmentConfig / CONFIG_CONTRACT

pure local implementation detail
→ named constant in owning module
```

### QuotaPolicy owns

At minimum, migrate current resource/safety allocation fields such as:

```text
projects.maxProjectsPerWorkspace
browser.maxActiveSessionsPerProject
browser.maxActiveSessionsPerUser
deployments.maxActiveDeploymentsPerProject
deployments.maxQueuedDeploymentsPerProject
deployments.maxQueuedDeploymentsPerUser
workspace.maxOutputBytes
workspace.maxOutputLines
observation.maxBrowserScreenshotBytes
observation.maxBrowserConsoleEvents
observation.maxBrowserNetworkEvents
observation.maxBrowserDomBytes
observation.maxCodeOutlineDepth
observation.maxCodeOutlineItems
observation.maxCodeReferences
observation.maxCodeDiagnostics
snapshots.maxSnapshotBytes
```

Exact final grouping/name may improve mechanically as long as semantics stay explicit and durable.

### RuntimeConfig owns

At minimum, migrate current timing/operational fields such as:

```text
browser.sessionIdleTimeoutMs
browser.maxSessionDurationMs
workspace.commandTimeoutMs
workspace.devServerReadyTimeoutMs
workspace.pnpmInstallTimeoutMs
workspace.gitOperationTimeoutMs
snapshots.snapshotExportTimeoutMs
snapshots.snapshotImportTimeoutMs
snapshots.snapshotTransferTimeoutMs
operations.defaultOperationTimeoutMs
operations.minOperationHeadroomMs
```

Do not invent new deploy-time overrides for currently hard-coded browser/coordinator/preview values here. Task 118 establishes the typed model; Tasks 128–129 classify/migrate those remaining readers deliberately.

## Scope

Includes:

```text
- packages/config package creation
- conversion of contract/environments/load-node reusable modules to TypeScript
- migration of existing config tests/importers to package imports
- move current BetaPolicy source out of contracts and split into QuotaPolicy + RuntimeConfig ownership
- rename Beta* policy APIs/types/defaults to durable names
- rename existing BETA_QUOTA_* deploy-time variables to VIBEEASY_QUOTA_* where those overrides are retained
- make CONFIG_CONTRACT complete for every actual deploy-time variable retained by the final policy/config model
- update apps/platform/src/env.ts typed accessors/composition for the new package/model
- relocation or adaptation of config doctor/scan entrypoints if needed
- removal of obsolete root config source and obsolete policy source after consumers migrate
```

### Expected to change

```text
packages/config/**
packages/contracts/src/policy.ts or equivalent legacy policy source
config/**
apps/platform/src/env.ts
package.json
package consumers that currently import config/** or policy types directly
tests/config/**
pnpm-lock.yaml
```

### May change if required

```text
docs/doppler-bootstrap.md
docs/local-development.md
docs/platform-infrastructure.md
docs/configuration.md
scripts/app config generators only enough to consume @vibeeasy/config
focused consumers needed to preserve compile/type behavior
```

### Do not change in this task

```text
- broad browser runtime hard-coded tuning cleanup (Task 128)
- broad workspace/coordinator/preview runtime hard-coded tuning cleanup (Task 129)
- broad .mjs/.js -> .ts tooling normalization
- Cloudflare/Neon resource architecture
- secret values/credentials
- public API/schema bounds in @vibeeasy/contracts
- security/correctness invariants merely to make them configurable
```

## Engineering proof obligations

```text
Configuration equivalence
- each environment resolves the same coordinates/flags as before.
- quota/runtime defaults preserve current effective behavior unless current duplicate literals conflict; duplicate-reader reconciliation belongs to Tasks 128–129.

Ownership
- quota/runtime configuration no longer lives in @vibeeasy/contracts.
- durable safety/runtime concepts no longer use Beta naming.

Projection safety
- CONFIG_CONTRACT destinations/forbidden destinations remain enforced.
- every retained deploy-time policy/config variable is represented in CONFIG_CONTRACT.
- no field becomes deploy-time configurable merely because it moved into @vibeeasy/config.

Typing
- TypeScript source itself owns the types; no parallel declaration copy exists.

Consumer boundary
- reusable consumers import @vibeeasy/config rather than ../../../config/*.js.
- application code consumes typed policy/config objects rather than scattered raw Worker env strings.

Determinism
- existing config tests/scan/doctor behavior remains deterministic and network-free unless it already explicitly performs external checks.
```

## Implementation playbook

### Milestone 1 — Create typed package and policy model

Create `packages/config` with package metadata, TypeScript source, exports, tests/typecheck scripts, and move/convert the reusable config model.

Expected conceptual modules:

```text
contract.ts
environments.ts
quota-policy.ts
runtime-config.ts
load-node.ts
index.ts
```

Exact small file split may follow current code if clearer.

Move current Beta policy types/default resolution out of contracts and preserve validation/cross-field invariants under durable names.

Validate:

```bash
corepack pnpm --filter @vibeeasy/config typecheck
corepack pnpm --filter @vibeeasy/config test
```

### Milestone 2 — Migrate config/policy consumers and deploy-time names

Migrate current typed accessors/imports, replace `BetaPolicy`/`DEFAULT_BETA_POLICY`/`resolveBetaPolicy*`/`getBetaPolicy` naming, and rename retained deploy-time `BETA_QUOTA_*` variables to `VIBEEASY_QUOTA_*` atomically across config projection, Worker Env typing, generated config/tests/docs.

Do not keep compatibility aliases pre-beta unless a concrete external consumer requires them.

Update `CONFIG_CONTRACT` so it inventories every deploy-time variable actually supported after the migration and no dead/transitional policy variable.

Validate:

```bash
corepack pnpm config:scan
corepack pnpm config:doctor
corepack pnpm test:root
```

If doctor depends on local credentials/state, distinguish unavailable environment evidence from deterministic code failure rather than weakening validation.

### Milestone 3 — Repository proof and duplicate-source removal

Remove obsolete root reusable JS/declaration modules and obsolete contracts policy source after all active imports move.

```bash
corepack pnpm typecheck
corepack pnpm check
```

Also verify no active transitional names remain except historical task/archive prose:

```bash
rg '@vibeeasy/(protocol|contracts).*BetaPolicy|BetaPolicy|DEFAULT_BETA_POLICY|resolveBetaPolicy|getBetaPolicy|BETA_QUOTA_' apps packages config scripts tests
rg 'config/(contract|environments|load-node)\.(js|d\.ts)' .
```

Active code/config/tests must not depend on obsolete sources/names.

## Failure / recovery cases to implement

```text
- missing/invalid environment name keeps current explicit error behavior;
- invalid/missing required external config remains fail-closed at the typed loader boundary;
- invalid quota/runtime numeric values reject NaN/infinity/fractional/overflow/invalid zero/negative values as appropriate;
- cross-field quota/runtime invariants remain validated;
- destination/forbidden-destination violations remain rejected;
- renamed deploy-time variables cannot silently coexist with stale BETA_QUOTA_* shadow values;
- migration must not silently fall back to duplicate root/config/contracts sources.
```

## Tests

Preserve and migrate existing config/policy tests. Add focused package tests proving:

```text
- environment value equivalence and aliases (`dev`, `preview`);
- derived coordinates;
- quota defaults + valid/invalid overrides;
- runtime defaults + valid/invalid overrides where overrideable;
- quota/runtime cross-field relationships;
- VIBEEASY_QUOTA_* parsing/projection;
- stale BETA_QUOTA_* is not an active alternative configuration path;
- CONFIG_CONTRACT inventory matches actual deploy-time policy/config projection;
- destination restrictions remain enforced.
```

## Documentation impact

Update active docs where they name root `config/`, current beta policy/env names, or show obsolete configuration ownership. Keep `docs/configuration.md` consistent with the implemented package surface.

## Acceptance criteria

- [ ] `@vibeeasy/config` is a workspace package with TypeScript source;
- [ ] reusable config modules no longer rely on manual `.js` + `.d.ts` pairs;
- [ ] `QuotaPolicy` and `RuntimeConfig` are canonical typed owners in `@vibeeasy/config`;
- [ ] active code no longer uses `BetaPolicy`/`DEFAULT_BETA_POLICY`/`getBetaPolicy`/`BETA_QUOTA_*` naming;
- [ ] configuration values/behavior and Task-43 source/owner/destination restrictions are preserved;
- [ ] CONFIG_CONTRACT covers every actual deploy-time policy/config variable retained by the model;
- [ ] public contract/security invariants were not made operator-configurable merely to remove literals;
- [ ] active reusable consumers use canonical package/config access rather than root-relative config JS/raw env parsing;
- [ ] `config:scan` and applicable config tests are green;
- [ ] `corepack pnpm check` is green;
- [ ] no generic config/common framework was introduced.

# Stop condition

Stop when the canonical typed config package owns environment configuration plus the QuotaPolicy/RuntimeConfig model, transitional beta naming and duplicate sources are gone, and the repository is ready for Tasks 128–129 to migrate remaining duplicated runtime literals.

Do not continue into broad runtime-reader or script normalization.

# Non-goals

```text
- No secret/provider redesign.
- No environment rename.
- No broad browser/workspace runtime behavior cleanup beyond what compilation requires.
- No broad script directory reorganization.
- No billing/plans/entitlements framework.
- No make-every-constant-configurable exercise.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- config classification/ownership:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
