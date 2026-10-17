# Task 541 — Derive build and migration tool inputs from image-owned validation schemas

**Task contract:** 2
**Kind:** implementation
**Status:** complete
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

- [x] AC1: Build and each supported migration action validate their private input through canonical schemas and inferred types, rejecting invalid input before filesystem/CLI/provider effects.
- [x] AC2: Existing valid build outputs, migration authorizer/ledger behavior, immutable source checks and secret/output/failure bounds remain proven at their real native boundary.
- [x] AC3: Redundant structural parsers/type mirrors are deleted; actual security/domain predicates remain named and tested without duplicate schema authority.
- [x] AC4: Image locks/compiler and required runner aliases are coherent; focused/native/final evidence, current docs and owned cleanup are complete without cloud claims.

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

- Starting state: `main` at `d3561a4a` tracking `origin/main`, clean at the initial 541 implementation; predecessor 540 complete. This resumed run inherited only the uncommitted task-541 source, tests, image and runner changes, with no staged changes or local commits ahead of the remote. No unrelated work was changed.
- AC1/AC3: `image-tooling/build-migration-inputs/input-schema.mts` owns the private build shape and the `read`, `ledger` and `apply` migration action shapes. `z.infer` supplies build input, migration limits and file types. Build and migration entry parsers use `safeParse` and fixed safe rejection messages; default object parsing strips unknown fields as the old decoders did. Removed input-only record/string/integer/boolean/files/limits parsers and handwritten input interfaces. Build output metadata helpers remain because they validate a different untrusted response boundary. `applyMigrations` now accepts the schema-derived string identity.
- AC2: The build runner still pins the Git SHA, materializes exact source, enforces artifact/output/deadline bounds and collects the same bounded diagnostics. The migration runner still verifies Git source, filenames/content/order, SQLite authorizer/ledger and official CLI execution with process credentials kept outside source. Action-phase selection still precedes validation for safe diagnostic framing. Existing native cases retain nonzero build/CLI, SQL rejection, source mismatch, cleanup and secret-exclusion assertions. No provider or cloud operation ran.
- AC4 and dependency choice: Both direct-Node images install Zod `4.5.4` from a platform-owned lock next to the checked private schema, isolated from customer modules. Docker copies that schema as root-owned `0644`, which is necessary for the unprivileged Astro loader. The strict `tsconfig.runtime-tooling.json` includes its `.mts` path. `scripts/runner_validation.py` now resolves `native-builds` and `native-migrations` to their fixed Vitest commands and requires nonzero pass counts; the runner registry test checks both. [Official Zod validation and inference](https://zod.dev/basics) and [object/discriminated-union/integer APIs](https://zod.dev/api) support the pinned mechanism; no dependency family or runtime upgrade was introduced.
- Design review: Platform deployment and production migration services retain authorization, applicability, admission, retry and settlement. The image runners own stdin framing and safe error projection; the one trusted schema owns wire shape. The migration runner retains immutable source and SQL policy, while the build runner retains profile/materialization/output rules. No schema success grants source, database or credential authority. The shared migration bundle reader remains the sole reader; no generic runner framework, backup-format facade or source-revision rewrite was added. Native and focused tests cover the changed accepted-input/default/error branches and image import paths.
- Verification on final source and images: focused root build/migration tests 56/56; runner suite 16/16 and strict runtime-tooling TypeScript passed. `native-migrations` passed 11/11 on image `sha256:2c84498a547bbf56947efad216d7f5fa96d4020dad777163442730502f04f6d6` with 15 owned creations and zero residue. `native-builds` passed 17/17 on image `sha256:030f18ff7e3c3fe6e828f514dc34a484912c695a54780954279368b2cba4261f` with 28 owned creations and zero residue. The complete `corepack pnpm check --summarize` passed 40/40 tasks, five qualified cache hits, including root 389/389 and the live D1 journey; report `.turbo/runs/3Kpuky6q1FpY5mpagEfAyA4YB6H.json`. Local proof only; 490/504 retain their named hosted/provider assertions after 489.
- Failure investigation and cleanup: An initial native build attempt outside the documented rootless Docker namespaces failed at DirectoryBackup gateway setup; the corrected namespace run reached compile and exposed `EACCES` reading the new root-owned `0600` schema. Explicit `COPY --chmod=0644` fixed that boundary, proven by an unprivileged image read, a passing focused Astro case and both full native suites. The interrupted known-failed run's ten exact fixture containers and unique image tag were removed; passing runs each reported zero residue. No debug probes, temporary config or owned process remains.
- Closeout: Only this task's evidence/status and queue/generated view changed after the complete gate; source, test, image and validation command inputs stayed unchanged. Metadata checks and remote delivery are recorded in the final result. Open questions: none. Follow-ups: no task-541 requirement deferred.
