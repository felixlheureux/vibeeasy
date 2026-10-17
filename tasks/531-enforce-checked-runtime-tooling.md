# Task 531 — Enforce checked runtime tooling and extension-independent boundaries

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [337](337-test-performance-and-coverage-preservation-acceptance.md)
**Open questions:** none

## Goal

Close the concrete enforcement gap that allowed substantial image-owned JavaScript to bypass implementation type checking and source-extension checks. New maintained platform tooling must enter a real compiler program and obey the same dependency direction as its TypeScript callers. Existing migrations have exact owners; this task does not perform them.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | Existing architecture checker source discovery/import rules and a small checked-source policy in its current owner |
| Necessary adjacent changes | Controlled checker fixtures, typecheck graph assertions, authoritative language/tooling documentation |
| Excluded work | Runtime migrations owned by 532–535; runner/dashboard rewrite; lint framework; dependency upgrades; broad backend redesign |
| Environment / publication | Local repository checks and Git delivery only; no image publication, provider calls or deployment |

This is one static-enforcement outcome. Preserve 327's isolated positive fixtures and 331/332's complete validation graph and fresh-run behavior. Do not repeat a full repository scan in every fixture test.

## Starting map and required context

- Inspect `scripts/check-architecture.ts`: the current common `isSourceFile` only accepts `.ts`/`.js`, excludes tests, and does not apply its platform-src rules to image-owned helper roots. Audit the other extension-specific loops rather than fixing only this predicate.
- Trace `package.json` → `scripts/repository-tasks.ts` / `turbo.json` → actual TypeScript configs. `apps/platform/tsconfig.json` and `tsconfig.tooling.json` currently omit the implementation groups below.
- Existing proof owners: `tests/architecture.test.ts`, `tests/test-lanes.test.ts`; reuse controlled fixtures and actual TypeScript parsing.
- Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [queue](README.md), [code architecture](../docs/code-architecture.md#checked-javascript-and-typescript-source), [testing](../docs/testing.md), [authoring](../docs/task-authoring.md#design-review-evidence) and [514](514-backend-simplification-plan.md).
- Record branch/base/remote, predecessor 337's completed local evidence and pre-existing changes. Preserve completed native ownership, current workspace behavior and all cloud holds.

## Decisions and invariants

| Concern | Locked answer / owner / proof |
| --- | --- |
| Source discovery | Recognize maintained JS/TS extensions: `.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`. Distinguish declarations, fixtures/vendor inputs and actual production modules. Renaming an importer's extension cannot bypass its applicable architecture rule. |
| Rule applicability | Preserve existing domain boundaries; explicitly classify platform image roots as Node adapter implementations. Do not apply Worker-only import restrictions blindly to Node built-ins, or exempt an entire helper directory from all rules. |
| Compiler coverage | Every non-declaration TypeScript source in the protected image-tooling roots must belong to an invoked, strict noEmit program. Resolve configs with the TypeScript API, including extends/include/exclude; checking a glob string or having a neighboring declaration is insufficient. |
| Transition | Exact current `.mjs` paths in sandbox-native belong to 532; build-tooling and image-tooling/prefetch-app to 534; migration-tooling to 533; semantic to 535. Each child deletes its entries and handwritten implementation mirrors. No new untyped helper or `.mjs` + `.d.mts` substitute is admitted. |
| Exceptions | Record each actual existing non-TS maintained file's path, purpose and disposition. Tiny tool-consumed configs, raw Worker/test fixtures, vendored files, generated output and the independently maintained runner/dashboard surface are distinguished explicitly. No wildcard “scripts/tooling” exemption, stale path, or copied temporary debt entry for a new file. Existing runner JS is not permission to add untyped platform runtime logic. |
| Simplicity | Extend current checks; no new daemon, service, dependency-analysis framework, approval workflow or configurable bypass. Do not demand an empty compiler target before 532 introduces the first migrated group. |

**Implementation choices delegated to the agent:** exact small policy representation, fixture placement and reusable source-classification helper. Bind new protected roots and config checks narrowly enough to avoid reimplementing TypeScript or Turbo. Review the resulting diff using the shared design-review contract; routine choices need no renewed permission.

**No open questions at completion.** Resolve owned failures; record an exact blocker/owner/next action only when required evidence or authority is actually missing.

## Behavior and acceptance

- [x] AC1: Applicable dependency rules inspect all supported source extensions, including image-owned runtime modules; a forbidden import cannot pass by renaming its file.
- [x] AC2: A new untyped platform helper fails with its path and the required checked-source policy; retained explicit fixtures/configs/vendor inputs pass.
- [x] AC3: A protected `.mts` implementation excluded from all invoked strict compiler programs fails, even if a handwritten declaration or a misleading include string exists.
- [x] AC4: Existing migration exceptions identify exact paths and owners 532–535; absent/stale entries fail, and the final migration can leave no substantial platform runtime exception.
- [x] AC5: Controlled fixtures prove rejection and legitimate acceptance without repeated real-root scans, new heavyweight gates or weakened existing architecture assertions.

| Scenario / criterion | Expected result | Proof owner |
| --- | --- | --- |
| Same forbidden dependency in ts/tsx/mts/cts/js/jsx/mjs/cjs (AC1) | Same applicable diagnostic for executable source | Architecture fixtures, including an image root |
| New mjs helper versus explicit raw fixture (AC2/AC4) | Helper rejected; fixture accepted; stale exception rejected | Policy fixtures |
| Mts file excluded, config not connected, or declaration-only coverage (AC3) | Actionable failure; real included implementation accepted | Resolved-config fixture plus graph assertion |
| Root gate and fixture suite (AC5) | One owned real scan; small deterministic fixture cases | Existing architecture and test-lanes owners |

## Implementation plan

### Milestone 1 — Establish explicit source classification

Inventory actual source extensions, protected image roots and compiler owners. Implement a small central policy and extension-independent discovery. Record the existing exceptions with specific reasons and migration owners; do not infer production safety from a test filename alone.

### Milestone 2 — Enforce compiler coverage and prove sensitivity

Resolve protected-source membership through the compiler API and verify its program is invoked by the actual validation graph. Add minimal passing/failing fixtures, retain 327's scan isolation, and document how 532 adds the first runtime program. Review ownership, suppressions and import escape paths before the final gate.

## Removal and documentation

Delete superseded extension-only filters where they own the same rule; retain intentionally distinct test discovery. No runtime source is migrated here. Update [code architecture](../docs/code-architecture.md#checked-javascript-and-typescript-source) from planned to implemented enforcement, and [testing](../docs/testing.md) with the exact gate/fixture owner. Do not claim that existing JS implementations are now type checked.

## Verification

| Gate | Exact command / target / prerequisites | Evidence |
| --- | --- | --- |
| Focused | `corepack pnpm exec vitest run --config vitest.root.config.ts tests/architecture.test.ts tests/test-lanes.test.ts` | Nonzero discovered cases and AC1–AC5 negative sensitivity |
| Real repository policy | `corepack pnpm check:architecture` | Current inventory accepted only through the declared policy |
| Final deterministic | `corepack pnpm check --force --summarize` | One fresh complete candidate; preserve 337's accepted graph |
| External acceptance | Not applicable to static checking | No cloud/host proof claimed |

## Completion and delivery

Follow the [completion and Git delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Preserve concurrent changes, update accurate task/queue evidence, commit with exact subject `531-enforce-checked-runtime-tooling`, push to the established authorized target and verify remote delivery. This authorizes no deployment. Stop after this task unless queue continuation is already authorized.

## Completion record

- Starting state: clean `main` at `b0ef7d99ddfb3cdc0033987ae0c1766667e35f9e`, tracking `origin/main`; 337 complete at that revision. No unrelated edits, untracked files or owned processes.
- Implemented: AC1 uses one executable-source extension predicate across platform, dispatch, browser, contracts, UI, schema and OAuth loops; image roots enter the platform import pass with Node adapter restrictions. AC2/AC4 scan maintained app/package/config/script roots and reject JavaScript outside the exact path inventory in `scripts/check-architecture.ts`; entries give purpose and 532–535 migration owner. Stale entries fail on the real root. Raw test Worker/native fixtures remain exact exceptions; runner/dashboard, template, vendor and tool config surfaces remain independently owned. AC3 resolves the actual reached `tsc` configs through TypeScript and checks strict `noEmit` program membership for non-declaration files in five image roots; `.d.mts` is not coverage. AC5 uses temporary controlled repositories only.
- Design review: root `check` → Turbo `check:repo` → `check:static` → `check:architecture` owns policy; root tooling and Platform typecheck commands reached through Turbo own compiler proof. The checker reads source/config only, adds path-bearing failures, and creates a TypeScript program only when image TypeScript exists. No runtime state, retries, provider access, cleanup path or customer trust boundary changed. Existing architecture assertions remain in their owner; no runtime compatibility code or duplicate checker was added. The prior extension filters were replaced where their production rule was the same; test discovery stays separate.
- Research: installed TypeScript `5.9.3` TypeScript API (`readConfigFile`, `parseJsonConfigFileContent`, `createProgram`) resolves compiler options and actual program source membership; no provider/protocol assumption or dependency upgrade.
- Verification: focused `corepack pnpm exec vitest run --config vitest.root.config.ts tests/architecture.test.ts tests/test-lanes.test.ts` passed, 67 cases in 2 files; `corepack pnpm exec tsc -p tsconfig.tooling.json --noEmit` and `corepack pnpm check:architecture` passed on the candidate. Fresh final `corepack pnpm check --force --summarize` passed on the completed candidate. External acceptance is not applicable; no cloud/host/deployment proof claimed.
- Removal and docs: replaced obsolete extension-specific production predicates; no runtime implementation or temporary migration entry removed yet. Updated `docs/code-architecture.md` and `docs/testing.md`; preserved 327 fixture isolation and 331/332/337 validation graph.
- Open questions: none. Debug residue: none. Delivery: completion commit to `origin/main`, SHA and remote verification reported by the final response. Follow-ups: only the already assigned 532–535 migrations; no 531 proof deferred.
