# Task 534 — Type-check image build and prefetch tooling

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [533](533-typed-migration-tooling.md)
**Open questions:** none

## Goal

Make the image-owned build runner, Astro profile and App dependency prefetch helper checked direct-Node TypeScript, with explicit input/output contracts and unchanged build provenance, bounds and failure evidence.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | `apps/platform/build-tooling/{runner,astro-profile}.mjs` and `apps/platform/image-tooling/prefetch-app.mjs` → `.mts` |
| Necessary adjacent changes | Development/Builds Dockerfiles, deployment-build-runner adapter and actual imports/tests; 532 compiler program and 531 policy |
| Excluded work | Source format redesign owned by 482, migration runner conversion owned by 533, dependency upgrades, generated customer Astro output conversion |
| Environment / publication | Local deterministic and actual build-container verification; Git only; no image publication or cloud deployment |

The three files implement one image build/preparation boundary. Predecessor 533 converts the shared migration bundle reader first, so this task consumes its checked implementation without a temporary JavaScript/declaration boundary. Do not copy the reader.

## Starting map and required context

- Trace `apps/platform/src/sandbox/deployment-build-runner.ts` → `build-tooling/runner.mjs` → Astro profile and `migration-tooling/runner.mts` bundle reader converted by 533.
- Inspect `apps/platform/{Dockerfile,Builds.Dockerfile}`, prefetch invocation and `tests/deployment-build-tooling.test.ts`, `apps/platform/tests/runtime/native/deployment-build.runtime.test.ts`.
- Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [queue](README.md), [code architecture](../docs/code-architecture.md#16-deployment-remains-independent-from-live-ide-state), [testing](../docs/testing.md), [design review](../docs/task-authoring.md#design-review-evidence), 531–533 and [482](482-deployment-build-from-saved-source-revision.md).
- Record branch/base/remote and pre-existing changes. Preserve exact current source snapshot behavior; a future saved-source plan is not already implemented.

## Decisions and invariants

| Concern | Locked answer / owner / proof |
| --- | --- |
| Runtime | Use 532's strict Node-only program and erasable `.mts` convention. Current image Node 24.21.0 supports direct execution; recheck the pin and [official stripping constraints](https://nodejs.org/download/release/v24.21.0/docs/api/typescript.html). No tsx/runtime compiler/bundler or incidental package upgrade. |
| Ownership | Deployment service owns source/release decisions; the Node runner materializes, builds and collects the specified input. Preserve one Astro profile owner and the existing migration bundle reader. No generic build engine or duplicate schema of public contracts. |
| Trust | Package/config/manifest/subprocess data remains untrusted at decode boundaries. Narrow unknown, preserve current filesystem/path and byte bounds, and type actual return variants rather than casting JSON to trusted input. |
| Output/provenance | Preserve exact source identity, immutable migration bytes, artifacts and prior Live preservation. A successful process alone cannot fabricate required artifact/config evidence. |
| Configuration and failures | Reuse current policy/constants; no ad hoc environment knobs. Preserve bounded build diagnostics, primary failure and independent cleanup evidence. Generated JavaScript artifacts and legitimate Astro configs are not maintained runtime source to rename blindly. |

**Implementation choices delegated to the agent:** private type/function placement inside the existing build owner and small validation helpers with one real consumer need. Perform the shared design review of input/materialization/run/collection separation and remove task-owned dead branches without introducing a wrapper framework.

**No open questions at completion.** Fix owned local failures and record exact evidence.

## Behavior and acceptance

- [x] AC1: All three implementations are strict-checked through the connected runtime program; image build/prefetch invocations execute the correct `.mts` files directly.
- [x] AC2: Existing supported build profiles produce the same required outputs and source/migration identity; deployment inputs stay independent of mutable IDE state.
- [x] AC3: Malformed metadata, unsupported profile/output, bounded filesystem violations and failed child processes retain their current rejection and useful diagnostic behavior.
- [x] AC4: Old `.mjs` implementations and invocation paths/temporary exceptions are gone; generated customer JS remains valid; no duplicated migration reader, compatibility shim or runtime transpiler is added.
- [x] AC5: Final diff review records build policy versus mechanism ownership and resolves any coupled validation/error-handling defect exposed by migration.

| Scenario / criterion | Expected result | Proof owner |
| --- | --- | --- |
| Build/prefetch in the current images (AC1/AC2) | Direct execution and expected installed/output files | Existing image build fixture, deployment-build native suite |
| Current profile/source/artifact cases (AC2) | Exact expected identities and outputs | Root deployment-build-tooling and platform build integration proofs |
| Bad metadata/output or failed command (AC3) | Bounded rejection with original cause; no false artifact success | Existing failure variants, extended only for an uncovered changed boundary |
| Source/invocation inventory (AC4/AC5) | One checked owner and documented dependency on 533 | Architecture/type checks and final diff review |

## Implementation plan

### Milestone 1 — Migrate the build/preparation boundary

Convert the three sources, include them in 532's compiler program, narrow input/output types and update all image copy/execution and adapter/test paths. Consume 533's checked migration bundle reader directly; do not create type mirrors or reintroduce its retired JavaScript path.

### Milestone 2 — Prove actual packaging and retained failures

Use existing local image fixtures to execute prefetch and the real build runner, preserve profile and failure assertions, then remove the three policy exceptions/old paths. Review the changed boundary and update docs before the final gate.

## Removal and documentation

Delete only the three superseded source files, stale invocations and owned exception entries. Preserve generated `.mjs` artifacts, independent configs and meaningful assertions. Update [code architecture](../docs/code-architecture.md#16-deployment-remains-independent-from-live-ide-state), [testing](../docs/testing.md) and relevant current image/build docs with implemented paths and compiler ownership; leave 482's future design owned by its task.

## Verification

| Gate | Exact command / target / prerequisites | Evidence |
| --- | --- | --- |
| Focused | `corepack pnpm exec vitest run --config vitest.root.config.ts tests/deployment-build-tooling.test.ts` | Nonzero retained profile, metadata, artifact and failure cases |
| Real build image | `corepack pnpm --filter @vibeeasy/platform test:runtime:builds` using the existing local fixture; also execute the current development-image build path containing prefetch | Exact current image/build result and prefetch outputs; no provider resources |
| Affected types/boundaries | `corepack pnpm --filter @vibeeasy/platform typecheck`; `corepack pnpm check:architecture` | All implementations included and old paths rejected/removed |
| Final deterministic | `corepack pnpm check --force --summarize` | One fresh complete gate including existing deterministic build integration |
| External acceptance | Not introduced by this language/packaging migration; 489/490/525 keep their existing rollout/integrated obligations | No hosted proof claimed or relocated |

## Completion and delivery

Follow the [completion and Git delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Preserve concurrent changes, update accurate task/queue evidence, commit with exact subject `534-typed-build-and-prefetch-tooling`, push to the established authorized target and verify remote delivery. This authorizes no deployment. Stop after this task unless queue continuation is already authorized.

## Completion record

- Starting state: clean `main` at `c3cea6a8` tracking `origin/main`; 533 complete, no unrelated edits or untracked files. Target: `origin/main`.
- Implemented: AC1 moves the build runner, Astro profile and retained-template prefetch to `.mts`, adds them to Platform's strict `tsconfig.runtime-tooling.json`, and updates both Dockerfiles, the Worker adapter and actual tests. AC2 retains the exact Git materializer, checked migration bundle reader, Vite/Astro profiles and normalized artifact collection. AC3 narrows stdin, package, retained artifact and Wrangler JSON as unknown; a malformed compatibility-flags output now rejects before artifact emission. Existing file/byte limits, subprocess tails and primary errors remain. AC4 removes three old sources and exact architecture exceptions; no runtime compiler or generated customer JS change. AC5 is addressed by the design review below.
- Design review: `DeploymentBuildRunner` owns checkpoint selection, receipt/unknown-outcome handling and physical cleanup; `build-tooling/runner.mts` owns bounded Git materialization, fixed install/compile commands and collection. `astro-profile.mts` validates the customer config in unprivileged build compute. `prefetch-app.mts` reads retained template files only during image construction. The runner imports 533's single `readBundle`; its limit/result types derive from that checked function, with no second parser. Child failures keep their original `Error` and bounded tails; malformed stdin and output fail before claiming success. The existing native suite covers exact source, offline Vite/Astro/Game, failure frames, credential isolation and cleanup. No retry or deployment policy moved into image tooling.
- Research: installed Node `24.21.0`, TypeScript `5.9.3`, pnpm `12.5.1`; both image bases pin Node `24.21.0`. [Node's pinned TypeScript documentation](https://nodejs.org/download/release/v24.21.0/docs/api/typescript.html) confirms direct erasable `.mts`, explicit extensions, no runtime typecheck or tsconfig aliases. No dependency upgrade.
- Verification: focused root Vitest build and sandbox-version selectors passed 38 cases (24 build, 14 image wiring); Platform `typecheck`, `check:architecture` and strict runtime-tooling `tsc` passed. Builds image `sha256:6c39cdace6cd762750045a3fe396aec54c3fded3c4e05c7a4ba6e956f1076878` built; `test:runtime:builds` passed 17 cases in the configured rootless namespace, with 28 owned creations and zero residue. Project image `sha256:1205ad2f3c9ea2b78784713dbcc212faa6adf55b74c654cca9e135fad9ee5607` built and a direct container check found its pnpm store and guest Corepack cache. Fresh `corepack pnpm check --force --summarize` passed 32/32 tasks, zero cached, including 24 final build-tooling cases, strict types, architecture and the fixed-port D1 journey. Post-evidence `corepack pnpm docs:check` and `python3 scripts/runner_queue.py --check` passed. These are local results; existing 489/490/525 integrated/hosted obligations remain with their owners. CI is manual-only and was not run; no image publication or deployment occurred.
- Removal and docs: old `.mjs` implementation/import/image paths and three policy entries are gone; retained failure and source assertions remain in their root/native suites. Updated `docs/code-architecture.md`, `docs/testing.md`, `docs/local-development.md` and `docs/configuration.md` for current runtime/paths.
- Debug residues: none. An initial focused run in the tool sandbox hit fixture `git` EPERM and suppressed child output; the same selector passed with permitted local process execution. No product patch or probe was retained for that harness restriction. Pre-existing 12-hour ProjectSandbox containers are unrelated and preserved; the task's native fixture reported zero owned residue.
- Open questions: none. Delivery: completion commit and `origin/main` verification are reported in the final response. Follow-ups: no required 534 behavior or proof deferred.
