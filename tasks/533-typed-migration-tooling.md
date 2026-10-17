# Task 533 — Type-check the isolated migration runner

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [532](532-typed-native-process-tooling.md)
**Open questions:** none

## Goal

Replace the isolated migration runner's handwritten JavaScript/declaration pair with one checked TypeScript implementation while preserving immutable migration inputs, SQLite authorizer behavior, official CLI execution and diagnostic fidelity.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | `apps/platform/migration-tooling/runner.mjs` and `runner.d.mts` → one `runner.mts` |
| Necessary adjacent changes | Builds/Migrations Dockerfile paths, build-tooling reader import, production-migration-runner adapter/tests, compiler coverage and policy entry |
| Excluded work | Migration format or ledger redesign; SQL parsing replacement; deployment phase ownership owned by 523; provider/CLI upgrades; real remote migration |
| Environment / publication | Local SQLite/CLI/native fixture proof and Git; no credentials, cloud database mutation, image publication or deployment |

The shared bundle reader and migration entry point belong to this one existing module. Remove duplicate declarations without moving application-service policy into the runner.

## Starting map and required context

- Trace `apps/platform/src/sandbox/production-migration-runner.ts` → image runner → pinned official CLI/SQLite authorizer; inspect the build runner's readBundle consumer and `src/deployments/migration-bundle.ts`.
- Inspect `apps/platform/{Builds,Migrations}.Dockerfile`, CLI lockfile/pins and native fixture setup.
- Proof owners: `tests/production-migration-tooling.test.ts`, `tests/deployment-build-tooling.test.ts`, `apps/platform/tests/runtime/native/production-migrations.runtime.test.ts` and the existing deterministic migration integration lane.
- Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [queue](README.md), [code architecture](../docs/code-architecture.md#16-deployment-remains-independent-from-live-ide-state), [testing](../docs/testing.md), [external research](../docs/external-dependency-research.md), [design review](../docs/task-authoring.md#design-review-evidence), and 531/532.
- Record branch/base/remote/predecessors and unrelated work. Current runner behavior, not future saved-source inputs, is the baseline.

## Decisions and invariants

| Concern | Locked answer / owner / proof |
| --- | --- |
| Execution | Use 532's strict runtime program and direct erasable `.mts` under the current Node 24.21.0 pin. [Node's official constraints](https://nodejs.org/download/release/v24.21.0/docs/api/typescript.html) apply; recheck actual pin. Preserve current official CLI pin; no dependency upgrade. |
| Input and ledger | One immutable bundle reader, existing migration filename/order/byte and path restrictions, exact SQL bytes and existing ledger semantics. Do not replace the real authorizer with regex SQL inspection or a second migration engine. |
| Trust and credentials | Validate file/CLI/JSON input as unknown; retain runtime validation and resource limits. Customer source cannot supply provider credentials or mutate image-owned tooling. Runtime type imports must erase and cannot require repository packages inside the image. |
| Failures | Preserve actual CLI exit/structured failures, originating source frames/cause relationships and cleanup failures without leaking SQL or credentials. Type the real diagnostic shape instead of broad casts or flattening errors. |
| Ownership | Deployment service owns applicability and transitions; runner owns the bounded execution mechanism. Build runner reuses the same readBundle implementation. No new state owner, fallback mode or wrapper manager. |

**Implementation choices delegated to the agent:** narrow internal result/error types and a shared type-only shape only where two real consumers require it. Review parsing, readBundle, authorization and subprocess boundaries; preserve 517's later shared-diagnostic scope instead of starting cross-domain extraction here.

**No open questions at completion.** Local failures are owned work; missing required evidence remains explicit.

## Behavior and acceptance

- [x] AC1: The runner implementation is strict-checked and executes directly in both consuming image layouts; consumers use its checked contract without a handwritten mirror.
- [x] AC2: Real local SQLite authorizer and migration fixture cases retain exact acceptance/rejection, immutable input and ledger behavior.
- [x] AC3: Malformed bundle/CLI responses, denied SQL and failed migration/cleanup preserve the current bounded diagnostic and secret-handling assertions.
- [x] AC4: Both migration and build callers resolve the same migrated bundle reader; old JS/declaration paths, compatibility aliases and the last migration-tooling exception are removed.
- [x] AC5: Review evidence distinguishes deployment policy from runner mechanism and maps all changed error/validation branches to retained proof.

| Scenario / criterion | Expected result | Proof owner |
| --- | --- | --- |
| Runner loaded in Builds and Migrations layouts (AC1/AC4) | Correct direct Node import/execution and one reader | Existing image fixtures plus build/migration tests |
| Valid, invalid, repeated and authorizer-denied migrations (AC2) | Existing real SQLite and ledger results | Production-migration-tooling/native proofs |
| Bad input, CLI failure and cleanup failure (AC3) | Useful bounded failure without forged success or secret disclosure | Current failure variants |
| Final diff (AC4/AC5) | Old implementation/declaration removed, no alternate mechanism | Architecture/type check and ownership review |

## Implementation plan

### Milestone 1 — Replace the implementation/declaration pair

Convert the runner, include it in the strict program, update both image layouts and every consumer/import. Narrow external data and model actual failure variants; preserve erased type-only imports and existing runtime package isolation.

### Milestone 2 — Prove retained mechanism and remove transition debt

Run the real local authorizer/native fixture and build reader regressions, review policy/error boundaries, delete obsolete files and the policy exception, and update docs. No remote migration is needed or authorized by this task.

## Removal and documentation

Delete `runner.mjs`, `runner.d.mts`, old image/consumer paths and 531's migration exception. Keep all meaningful SQLite, immutable-input and diagnostic assertions. Update [code architecture](../docs/code-architecture.md#16-deployment-remains-independent-from-live-ide-state), [testing](../docs/testing.md) and current migration/image documentation with the implemented single source and compiler gate.

## Verification

| Gate | Exact command / target / prerequisites | Evidence |
| --- | --- | --- |
| Focused | `corepack pnpm exec vitest run --config vitest.root.config.ts tests/production-migration-tooling.test.ts tests/deployment-build-tooling.test.ts` | Nonzero real local authorizer/bundle and failure cases |
| Native migration | `corepack pnpm --filter @vibeeasy/platform test:runtime:migrations` using the current local CLI/native fixture | Actual pinned image and CLI; owned local provider substitute is not cloud proof |
| Build consumer | `corepack pnpm --filter @vibeeasy/platform test:runtime:builds` | Changed migration import resolves in actual Builds image |
| Affected types/boundaries | `corepack pnpm --filter @vibeeasy/platform typecheck`; `corepack pnpm check:architecture` | Checked implementation, no declaration mirror/exception |
| Final deterministic | `corepack pnpm check --force --summarize` | One fresh complete candidate |
| External acceptance | Existing provider and 489/490/525 acceptance remain with their current owners and queue slots | No remote D1 proof claimed or rerun solely for extension change |

## Completion and delivery

Follow the [completion and Git delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Preserve concurrent changes, update accurate task/queue evidence, commit with exact subject `533-typed-migration-tooling`, push to the established authorized target and verify remote delivery. This authorizes no deployment. Stop after this task unless queue continuation is already authorized.

## Completion record

- Starting state: clean `main` at `67da9a5b` tracking `origin/main`; 531/532 complete, no staged, unstaged or untracked work, and no owned process. The task's last exception, handwritten declaration, two image paths and build import were present.
- Implemented: AC1/AC4 use one checked `migration-tooling/runner.mts` under the invoked strict `tsconfig.runtime-tooling.json`. Node 24.21.0 runs it directly in Migrations; Builds imports its `readBundle` from the same copied source. The declaration mirror, `.mjs` runner, stale paths and architecture exception are removed. AC2 retains Git HEAD/tree/byte comparison, filename and size bounds, SQLite authorizer and official `cf` migration/ledger mechanism. AC3 validates JSON/stdin and CLI rows as unknown at the runner boundary and retains typed phase, provider code, SQLite errno, exit/signal and aggregate cleanup frames. AC5 keeps deployment applicability/admission/settlement in `ProductionMigrationRunner` and deployment services; the isolated runner owns only bounded execution.
- Design review: Worker `src/sandbox/production-migration-runner.ts` selects the Migrations entry and owns durable apply admission, unknown compute outcome and cleanup. `build-tooling/runner.mjs` imports only `readBundle`, without a second parser or policy path. The runner's private structural file shape is erased from the image; it accepts the deployment bundle's checked JSON but does not import repository packages at runtime. Invalid child input, CLI JSON and ledger rows reject without SQL, provider body or credential disclosure. Actual SQLite incompatibility still precedes provider-ID validation during apply. No new state, retry or remote effect was added. The existing rootless Docker host helper now reaches both dedicated native configs, matching the foundation fixture.
- Research: Dockerfiles pin Node `24.21.0`; migration lockfile pins official `cf` `1.0.0-beta.12`; installed TypeScript is `5.9.3`. [Node's versioned TypeScript documentation](https://nodejs.org/download/release/v24.21.0/docs/api/typescript.html) confirms direct erasable `.mts` execution, explicit extensions and erased type imports without tsconfig runtime resolution. [TypeScript `erasableSyntaxOnly`](https://www.typescriptlang.org/tsconfig/erasableSyntaxOnly.html) checks that syntax subset. No dependency was upgraded.
- Local verification: focused root selector passed 51/51 before the two added malformed-input cases; the updated migration-focused selector passed 30/30. Platform `typecheck` and `check:architecture` passed (310 source files). Migration native lane passed 11/11 on `sha256:eb7220aa367463ffb820924581829ff61f9b48335070abe5bd76d99e0c3b8ed0`, 15 owned creations and zero residue. Builds native lane passed 17/17 on `sha256:f128b58da096f9013b2f0f3c06ab523235e62b7302aca7e946b02b6e15ef2dd2`, 28 owned creations and zero residue. Both image runner byte hashes matched the final source (`7b523b77ad577940a83e672c492840885ad9b5d7235c0ebb87c2e3483b073827`). Fresh final `corepack pnpm check --force --summarize` passed 32/32 tasks, zero cached, in 8m21.794s on the completed candidate; it includes root migration tests 30/30, build tooling tests 23/23, Platform integration and unit suites (unit 660/660) and documentation/static checks. No cloud/provider/host/deployment proof is claimed; those obligations remain with their preassigned owners.
- Diagnosis and cleanup: the first sandboxed focused run hit subprocess `EPERM`; authorized local subprocess execution passed. The first native run failed before assertions because the two dedicated configs omitted the rootless Docker endpoint and Workerd fell back to inaccessible `/var/run/docker.sock`. A connect-only trace confirmed that boundary; adding the existing `nativeDockerHost()` helper made a selected native case and both full lanes pass. `/tmp/533-connect.log` and `/tmp/533-native.log` are local redacted failure evidence, not repository artifacts. Owned fixture creations were cleaned with zero residue; no debug code or background process remains.
- Removal and docs: deleted old runner/declaration paths and exception, updated image/caller/provider-test paths and current `code-architecture`, `testing` and `local-development` owners. Retained authorizer, exact bundle, CLI/privacy, RPC, ledger and build assertions; no public schema, configuration bound or migration format changed.
- Open questions: none. Delivery: completion commit, remote target and verified SHA are reported in the final response. Follow-ups: only the already queued independent checked-tooling tasks; no 533 behavior or proof is deferred.
