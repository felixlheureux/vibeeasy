# Task 118 — Config Package Consolidation

**Priority:** P0 — execute after Task 117 and before Tasks 119–120

## Task-size gate

This task has one dominant outcome: make the existing Task-43 configuration boundary a typed workspace package. It must not become a redesign of deployment configuration or secrets ownership.

## Goal

Move reusable root configuration into a narrow typed `@vibeeasy/config` package, remove manually maintained `.js` + `.d.ts` implementation/type pairs, and preserve existing configuration ownership/projection semantics.

## Why now / dependency

Task 117 provides the final `@vibeeasy/contracts` identity. Tooling cleanup should consume a stable package-based config boundary rather than root-relative JS modules.

## Required context

Read:

```text
- tasks/116-repository-contracts-config-tooling-normalization.md
- tasks/43-centralized-secrets-and-configuration.md
- docs/doppler-bootstrap.md
- docs/platform-infrastructure.md
- docs/local-development.md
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
package.json
apps/*/scripts/wrangler-config.mjs
scripts/deploy-platform.mjs
scripts/infra.mjs
scripts/cloud-*.mjs
tests/config/**
tests/cloud/config.ts
```

Current problem:

```text
- reusable config logic sits outside the workspace package graph;
- JS implementations are paired with hand-maintained declaration files;
- consumers use root-relative imports;
- Task-43 already defines a coherent configuration boundary, but its physical packaging is inconsistent with the rest of the monorepo.
```

## Locked decisions / invariants

```text
- final package path: packages/config
- final package name: @vibeeasy/config
- package source is TypeScript
- no manual first-party .js + .d.ts implementation/type pair remains for config
- preserve CONFIG_CONTRACT key inventory/ownership/source/destination semantics
- preserve environment names and current committed values unless a test proves an existing inconsistency
- preserve allowlisted child-env/config projection behavior
- no raw process.env access is introduced into domain/application modules
- secrets do not move into Git or broaden destinations
- config package does not absorb domain contracts, DB code, generic utilities, or provider implementations
```

Task 43's earlier "do not create a general configuration framework/package" instruction is superseded only for package location. The package must remain small and explicit.

## Scope

Includes:

```text
- packages/config package creation
- conversion of contract/environments/load-node reusable modules to TypeScript
- migration of existing config tests/importers to package imports
- relocation or adaptation of config doctor/scan entrypoints if needed
- removal of obsolete root config source after consumers migrate
```

### Expected to change

```text
packages/config/**
config/**
package.json
package consumers that currently import config/** directly
tests/config/**
pnpm-lock.yaml
```

### May change if required

```text
docs/doppler-bootstrap.md
docs/local-development.md
docs/platform-infrastructure.md
scripts/app config generators only enough to consume @vibeeasy/config
```

### Do not change in this task

```text
- broad .mjs/.js -> .ts tooling normalization
- Cloudflare/Neon resource architecture
- secret values/credentials
- product contracts in @vibeeasy/contracts
```

## Engineering proof obligations

```text
Configuration equivalence
- each environment resolves the same coordinates/flags as before.

Projection safety
- CONFIG_CONTRACT destinations/forbidden destinations remain enforced.

Typing
- TypeScript source itself owns the types; no parallel declaration copy exists.

Consumer boundary
- reusable consumers import @vibeeasy/config rather than ../../../config/*.js.

Determinism
- existing config tests/scan/doctor behavior remains deterministic and network-free unless it already explicitly performs external checks.
```

## Implementation playbook

### Milestone 1 — Create typed package

Create `packages/config` with package metadata, TypeScript source, exports, tests/typecheck scripts, and move/convert the reusable config model:

```text
contract.ts
environments.ts
load-node.ts
index.ts
```

Exact small file split may follow current code if clearer.

Validate:

```bash
corepack pnpm --filter @vibeeasy/config typecheck
corepack pnpm --filter @vibeeasy/config test
```

### Milestone 2 — Migrate consumers and config tooling

Update current imports and root commands so `config:doctor` / `config:scan` still work from canonical TypeScript/package entrypoints. Remove manual declaration files and obsolete reusable root JS modules only after all consumers move.

Validate:

```bash
corepack pnpm config:scan
corepack pnpm config:doctor
corepack pnpm test:root
```

If doctor depends on local credentials/state, distinguish unavailable environment evidence from deterministic code failure rather than weakening validation.

### Milestone 3 — Repository proof

```bash
corepack pnpm typecheck
corepack pnpm check
```

Also verify:

```bash
rg 'config/(contract|environments|load-node)\.(js|d\.ts)' .
```

Active consumers must not depend on the obsolete root modules.

## Failure / recovery cases to implement

```text
- missing/invalid environment name keeps current explicit error behavior;
- invalid/missing required external config remains fail-closed at the existing typed loader boundary;
- destination/forbidden-destination violations remain rejected;
- migration must not silently fall back to duplicate root config sources.
```

## Tests

Preserve and migrate existing config tests. Add focused package tests only where needed to prove value equivalence, alias normalization (`dev`, `preview`), derived coordinates, and projection restrictions.

## Documentation impact

Update active docs only where they name root `config/` as the canonical implementation location or show obsolete import/command paths.

## Acceptance criteria

- [ ] `@vibeeasy/config` is a workspace package with TypeScript source;
- [ ] reusable config modules no longer rely on manual `.js` + `.d.ts` pairs;
- [ ] environment/config semantics and values are preserved;
- [ ] Task-43 source/owner/destination restrictions remain enforced;
- [ ] active reusable consumers import the package boundary rather than root-relative config JS;
- [ ] `config:scan` and applicable config tests are green;
- [ ] `corepack pnpm check` is green;
- [ ] no generic config/common framework was introduced.

# Stop condition

Stop when the canonical typed config package owns the existing configuration model and obsolete duplicate root modules are gone. Do not continue into broad script normalization.

# Non-goals

```text
- No secret/provider redesign.
- No environment rename.
- No application-domain config migration beyond existing Task-43 seams.
- No broad script directory reorganization.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```