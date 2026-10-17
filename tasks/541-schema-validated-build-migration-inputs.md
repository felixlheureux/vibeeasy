# Task 541 — Derive build and migration tool inputs from image-owned validation schemas

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P1
**Depends on:** [540](540-schema-validated-native-runtime-inputs.md)
**Open questions:** none

## Goal

Use the existing Zod dependency and inferred types for the private build/migration tool input contracts, removing repeated handwritten structural validators without changing immutable source provenance, SQL authorization or credential isolation.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | `apps/platform/build-tooling/runner.mts`, `migration-tooling/runner.mts`, their exact private input/schema owner and build/migration image dependency wiring |
| Necessary adjacent changes | Directly coupled native/unit/runner registry tests, compiler membership, image manifests/locks and docs |
| Excluded work | Task 473 capture, SQL policy, build profiles, production deployment phases, a generic schema/runner framework, Cloudflare API SDK adoption |
| Environment / publication | Local deterministic/native proof and Git publication; rollout and actual provider assertions remain 489/490/504 |

Build already consumes the migration bundle reader, so their shared structural input/removal boundary is coupled. Do not expand this task into the future revision-based source rewrite: 479/482/483 retain that outcome and must update the same canonical schema when their source identity changes. Preserve completed 533/534 and 473.

## Starting map and required context

- Entry → image stdin JSON → manual `parseInput` / `requiredRecord` / `requiredString` / numeric/limits/files parsers → build or migration action. Inspect actual current build and migration image Dockerfiles and caller serialization.
- Existing capability: Zod in Platform and 540's platform-owned image validation installation/pinning pattern. Runtime scripts cannot load validation code from customer source or merely assume workspace packages exist in the image.
- Read [AGENTS.md](../AGENTS.md), [docs map](../docs/README.md), [reuse decision](../docs/external-dependency-research.md#dependency-and-reuse-decision), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), completed 533/534, and 540.
- Inspect the repository's exact compatible Zod source and [official validation/type inference](https://zod.dev/basics). Reuse the resolved version; no new schema library or incidental runtime/compiler upgrade.

Record actual branch/remote/base, predecessor evidence, callers and pre-existing edits. Read 473's finished capture contract without modifying its assigned outcome.

## Decisions and invariants

| Concern | Locked answer / exact owner / proof |
| --- | --- |
| Dependency / reuse | Define exact private build/migration action schemas and derive their types; reuse shared shapes only when semantically identical. Delete parallel interfaces/required-field helpers as callers move. No universal schema registry or public-provider DTO conflation. |
| Source / SQL / credentials | Immutable source checks, safe materialization, SQLite authorizer, migration filename/order/content policy, official CLI execution, production credentials and exact database/revision identity remain unchanged. These domain/security checks are not replaced by schema success. |
| Wire / failure | Preserve action dispatch, required/optional/null and integer semantics, command deadline/output limits, diagnostic frames and primary-plus-cleanup errors. Do not emit raw SQL, tokens, source, stdin or unbounded Zod issues in diagnostics. |
| Runtime / images | Trusted schema and Zod installation are pinned/image-owned and strict compiler members. Direct Node `.mts` execution remains; no runtime compiler, handwritten declaration mirror or customer module resolution. |
| Future consumers | 479/482/483 change applicability/source identity through this same contract owner later. No backup-format compatibility facade or preimplementation of those tasks. |

Routine file/helper layout and exact supported image installation are delegated after current-source inspection. A tiny domain predicate may remain with its concrete reason. Completion follows the [no-open-question contract](../docs/task-authoring.md#no-open-questions).

## Behavior and acceptance

- [ ] AC1: Build and each supported migration action validate their private input through canonical schemas and inferred types, rejecting invalid input before filesystem/CLI/provider effects.
- [ ] AC2: Existing valid build outputs, migration authorizer/ledger behavior, immutable source checks and secret/output/failure bounds remain proven at their real native boundary.
- [ ] AC3: Redundant structural parsers/type mirrors are deleted; actual security/domain predicates remain named and tested without duplicate schema authority.
- [ ] AC4: Image locks/compiler and required runner aliases are coherent; focused/native/final evidence, current docs and owned cleanup are complete without cloud claims.

| Scenario / criterion | Expected result | Proof boundary |
| --- | --- | --- |
| Each valid action plus absent/wrong/overflow/extra fields (AC1) | Existing supported semantics or safe pre-effect rejection; explicit unknown-field policy | Current image-entry tests, not tests mirroring Zod primitives |
| SQL outside allowed authorizer policy / invalid source (AC2) | Real existing security owner rejects even if JSON shape is valid | Native migration and materialization fixtures |
| Nonzero build/CLI failure, diagnostic parse and cleanup failure (AC2) | Existing bounded useful evidence; no arbitrary input, SQL or secret dump | Existing real build/migration cases and narrow failure injection |

## Implementation plan

### Milestone 1 — Migrate the coupled input contracts

Inventory current callers and schemas, use the image-owned dependency pattern and derive types from exact action schemas. Replace structural parsing while retaining the real authorizer, immutable source and process/diagnostic owners. Remove obsolete structural helpers immediately after their last caller.

### Milestone 2 — Prove image contracts and finish removal

Register `native-builds` and `native-migrations` in the existing fixed runner map using the commands below, with registry assertions and documentation before managed acceptance. Run the real corresponding image fixtures. Review every changed accepted-input/default/error branch, compiler/import path, provenance check and custom predicate; do not confuse fewer lines with retained security.

## Removal and documentation

Delete redundant input interfaces and manual record/string/integer/files/limits parsers. Keep structural schemas distinct from allowed SQL/source policy. Update build/migration code architecture, relevant local image/setup/testing entries, runner gate inventory and 514. Future source-revision tasks continue using the new owner; no competing model is preserved.

## Verification

```runner-validation
{"checks":["complete","native-builds","native-migrations"]}
```

| Gate | Exact command / target | Evidence |
| --- | --- | --- |
| Focused | Platform unit runner with actual current build/migration input, diagnostic and bundle selectors | Nonzero AC1/AC3 cases through the real entry parsers |
| Required build native | `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.builds-native.config.ts` | Exact rebuilt build image and retained real output/failure/provenance cases |
| Required migration native | `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.migrations-native.config.ts` | Exact rebuilt migration image and real SQLite authorizer/CLI fixture behavior |
| Affected / final | Strict tooling/Platform typecheck, architecture/docs/runner checks; `corepack pnpm check --summarize` | Stable-input [cadence](../docs/testing.md#validation-cadence-and-closeout), qualified reuse only |
| External | Existing 490 exact-source build/production database and 504 continuation proofs after 489 | No provider request or hosted pass here |

Register required fixed IDs before managed acceptance; no unknown-ID pass. Use existing native prerequisites/discovery, focused diagnosis and one final required gate. Required unavailable checks block completion; metadata closeout alone does not require another full run.

## Completion and delivery

Follow [delivery](../docs/task-authoring.md#completion-and-git-delivery). Exact subject: `541-schema-validated-build-migration-inputs`. Verify the remote and stop after this outcome unless continuation is authorized.

## Completion record

Not implemented. Record starting state; action/caller → schema/type/AC/assertion map; pin/image/compiler evidence; structural code removed and authorizer/provenance retained; focused/native/final candidate/results; current docs, cleanup, closeout and verified delivery. No open questions at completion; otherwise exact blocker/owner/next action.
