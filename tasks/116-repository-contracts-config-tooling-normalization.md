# Task 116 — Repository Contracts, Config, and Tooling Normalization — Parent Plan

**Priority:** P0

> **Parent plan — do not assign this file as one coding-agent implementation task.**
>
> The cleanup spans independently mergeable architectural outcomes. The repository task-size contract requires separate executable tasks rather than one broad refactor.

## Goal

Give VibeEasy one clear repository vocabulary and ownership model for shared contracts, environment/runtime configuration, product quota policy, and first-party executable tooling.

Target structure:

```text
apps/
  deployable runtime applications

packages/
  contracts/     shared cross-boundary schemas/types/IDs/errors/invariants
  config/        environment config + quota policy + runtime config + projections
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
= typed environment/configuration inventory, QuotaPolicy, RuntimeConfig,
  environment coordinates, derived coordinates, and allowlisted projection/loading helpers

scripts/**
= executable developer/operator automation; implementation, not shared domain contract
```

## Why now

The current repository has structural drift:

```text
- @vibeeasy/protocol is broader than a wire protocol and already owns shared IDs,
  Zod schemas, errors, policy, manifests, routing/name invariants, and tool contracts;
- reusable configuration lives in a root config/ mini-module with mixed .js/.d.ts/.ts sources;
- BetaPolicy mixes product quotas with runtime tuning and lives in the contracts package;
- meaningful browser/workspace/coordinator operational values are duplicated as hard-coded literals;
- first-party executable tooling mixes .ts, .mjs, and .js and uses inconsistent invocation/layout conventions.
```

Leaving these seams ambiguous makes later work likely to copy the wrong package name, config source, hard-coded limit, import path, or source format.

## Locked architecture

```text
- packages/protocol becomes packages/contracts.
- @vibeeasy/protocol becomes @vibeeasy/contracts.
- no compatibility alias package is retained pre-beta.
- contracts is NOT a common/utils/config package.
- environment values and config projection/loading belong in @vibeeasy/config, not contracts.
- QuotaPolicy and RuntimeConfig belong in @vibeeasy/config, not contracts.
- durable safety/runtime concepts do not retain Beta naming.
- @vibeeasy/config remains narrow and explicit, not a general common/constants framework.
- meaningful product/runtime values have one canonical owner; public/security invariants are not made tunable merely to remove literals.
- manually paired .js + .d.ts first-party source is removed in favor of TypeScript source.
- first-party executable repository tooling standardizes on TypeScript.
- tool-required native formats remain native: package.json, wrangler.jsonc, tsconfig JSON,
  YAML, OpenTofu .tf, generated provider files, etc.
- executable scripts must not move domain/service behavior out of its owning package.
```

Task 43's earlier instruction not to create a general configuration package is superseded **only for packaging/location**. Its important invariants remain: one source of truth, one owner, allowlisted projection, no arbitrary `process.env` discovery, and no secret broadening.

`docs/configuration.md` is the durable classification rule for future configuration/constant ownership.

## Executable child tasks

1. [`117-contracts-package-migration.md`](117-contracts-package-migration.md) — atomically rename `packages/protocol` / `@vibeeasy/protocol` to `packages/contracts` / `@vibeeasy/contracts` and migrate active consumers/enforcement/docs without a dual-package state.
2. [`118-config-package-consolidation.md`](118-config-package-consolidation.md) — create typed `@vibeeasy/config`, move root config, split/rename BetaPolicy into durable `QuotaPolicy` + `RuntimeConfig`, and preserve Task-43 ownership/projection semantics.
3. [`128-browser-config-policy-consolidation.md`](128-browser-config-policy-consolidation.md) — make browser runtime/observation behavior consume canonical quota/runtime configuration instead of duplicated literals.
4. [`129-workspace-runtime-config-consolidation.md`](129-workspace-runtime-config-consolidation.md) — make workspace/coordinator/preview runtime timing consume canonical RuntimeConfig instead of duplicated literals.
5. [`119-typescript-root-tooling-normalization.md`](119-typescript-root-tooling-normalization.md) — standardize root developer/operator executable tooling on TypeScript and a coherent grouped `scripts/` layout while preserving behavior and least-privilege environment projection.
6. [`120-typescript-app-tooling-normalization.md`](120-typescript-app-tooling-normalization.md) — convert app-local Wrangler/config generators to TypeScript and canonical package/config imports without introducing a generic generator framework.

## Required order

```text
117 contracts package migration
  ↓
118 config package + policy ownership
  ↓
128 browser config/policy consolidation
  ↓
129 workspace/coordinator runtime config consolidation
  ↓
119 root TypeScript tooling normalization
  ↓
120 app-local TypeScript tooling normalization
```

Reason:

```text
- config and tooling should consume the final @vibeeasy/contracts package name;
- Task 118 must establish final config/policy ownership before runtime readers migrate;
- browser/workspace readers should consume final @vibeeasy/config names rather than being migrated twice;
- tooling cleanup should consume stable package/config boundaries;
- app-local generators should consume the final @vibeeasy/config boundary rather than being migrated twice.
```

## Parent completion condition

Task 116 is complete only when Tasks **117, 118, 128, 129, 119, and 120** are complete and all of these are true:

```text
- no active first-party import/dependency references @vibeeasy/protocol;
- shared cross-boundary contracts live in @vibeeasy/contracts;
- reusable environment/configuration source lives in @vibeeasy/config;
- QuotaPolicy and RuntimeConfig have durable non-Beta names and canonical ownership;
- meaningful browser/workspace/coordinator operational values do not duplicate canonical config/policy literals;
- public/security invariants were not made operator-configurable merely to eliminate hard-coded values;
- there are no manually maintained first-party .js + .d.ts implementation/type pairs;
- first-party executable tooling is TypeScript unless an explicit external-tool constraint requires otherwise;
- package/tooling names communicate ownership rather than becoming common/shared junk drawers;
- corepack pnpm check is green.
```

Do not implement this parent directly.