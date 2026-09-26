# Task 116 — Repository Contracts, Config, and Tooling Normalization — Parent Plan

**Priority:** P0

> **Parent plan — do not assign this file as one coding-agent implementation task.**
>
> The cleanup spans three independently mergeable architectural outcomes plus one app-local tooling follow-up. The repository task-size contract requires separate executable tasks rather than one broad refactor.

## Goal

Give VibeEasy one clear repository vocabulary and ownership model for shared contracts, environment configuration, and first-party executable tooling.

Target structure:

```text
apps/
  deployable runtime applications

packages/
  contracts/     shared cross-boundary schemas/types/IDs/errors/invariants
  config/        typed environment/configuration contract and projections
  db/            persistence

scripts/
  TypeScript developer/operator tooling

infra/
  OpenTofu infrastructure
```

Target dependency meaning:

```text
@vibeeasy/contracts
= data and behavior contracts that cross package/process/public boundaries

@vibeeasy/config
= typed configuration inventory, environment coordinates, derived coordinates,
  allowlisted projection/loading helpers

scripts/**
= executable developer/operator automation; implementation, not shared domain contract
```

## Why now

The current repository has three kinds of structural drift:

```text
- @vibeeasy/protocol is broader than a wire protocol and already owns shared IDs,
  Zod schemas, errors, policy, manifests, routing/name invariants, and tool contracts;
- reusable configuration lives in a root config/ mini-module with mixed .js/.d.ts/.ts sources;
- first-party executable tooling mixes .ts, .mjs, and .js and uses inconsistent invocation/layout conventions.
```

Leaving these seams ambiguous makes every later beta task more likely to copy the wrong package name, import path, source format, or ownership boundary.

This is structural normalization only. It must not become a product-behavior redesign.

## Locked architecture

```text
- packages/protocol becomes packages/contracts.
- @vibeeasy/protocol becomes @vibeeasy/contracts.
- no compatibility alias package is retained pre-beta.
- contracts is NOT a common/utils package.
- environment values and config projection/loading belong in @vibeeasy/config, not contracts.
- @vibeeasy/config remains the narrow Task-43 configuration boundary, not a general framework.
- manually paired .js + .d.ts first-party source is removed in favor of TypeScript source.
- first-party executable repository tooling standardizes on TypeScript.
- tool-required native formats remain native: package.json, wrangler.jsonc, tsconfig JSON,
  YAML, OpenTofu .tf, generated provider files, etc.
- executable scripts must not move domain/service behavior out of its owning package.
- no product/API/persistence behavior change is authorized by this parent plan.
```

Task 43's earlier instruction not to create a general configuration package is superseded **only for packaging/location**. Its important invariants remain: one source of truth, one owner, allowlisted projection, no arbitrary `process.env` discovery, and no secret broadening.

## Executable child tasks

1. [`117-contracts-package-migration.md`](117-contracts-package-migration.md) — atomically rename `packages/protocol` / `@vibeeasy/protocol` to `packages/contracts` / `@vibeeasy/contracts` and migrate active consumers/enforcement/docs without a dual-package state.
2. [`118-config-package-consolidation.md`](118-config-package-consolidation.md) — move reusable root configuration into typed `@vibeeasy/config`, remove manual JS/declaration pairs, and preserve Task-43 ownership/projection semantics exactly.
3. [`119-typescript-root-tooling-normalization.md`](119-typescript-root-tooling-normalization.md) — standardize root developer/operator executable tooling on TypeScript and a coherent grouped `scripts/` layout while preserving behavior and least-privilege environment projection.
4. [`120-typescript-app-tooling-normalization.md`](120-typescript-app-tooling-normalization.md) — convert app-local Wrangler/config generators to TypeScript and canonical package/config imports without introducing a generic generator framework.

## Required order

```text
117 contracts package migration
  ↓
118 config package consolidation
  ↓
119 root TypeScript tooling normalization
  ↓
120 app-local TypeScript tooling normalization
```

Reason:

```text
- config and tooling should consume the final @vibeeasy/contracts package name;
- current tooling imports root config modules, so config should move before broad script cleanup;
- app-local generators should consume the final @vibeeasy/config boundary rather than being migrated twice.
```

## Parent completion condition

Task 116 is complete only when Tasks **117–120** are complete and all of these are true:

```text
- no active first-party import/dependency references @vibeeasy/protocol;
- shared cross-boundary contracts live in @vibeeasy/contracts;
- reusable environment/configuration source lives in @vibeeasy/config;
- there are no manually maintained first-party .js + .d.ts implementation/type pairs;
- first-party executable tooling is TypeScript unless an explicit external-tool constraint requires otherwise;
- package/tooling names communicate ownership rather than becoming common/shared junk drawers;
- corepack pnpm check is green.
```

Do not implement this parent directly.