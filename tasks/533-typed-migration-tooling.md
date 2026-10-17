# Task 533 — Type-check the isolated migration runner

**Task contract:** 2
**Kind:** implementation
**Status:** planned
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

- [ ] AC1: The runner implementation is strict-checked and executes directly in both consuming image layouts; consumers use its checked contract without a handwritten mirror.
- [ ] AC2: Real local SQLite authorizer and migration fixture cases retain exact acceptance/rejection, immutable input and ledger behavior.
- [ ] AC3: Malformed bundle/CLI responses, denied SQL and failed migration/cleanup preserve the current bounded diagnostic and secret-handling assertions.
- [ ] AC4: Both migration and build callers resolve the same migrated bundle reader; old JS/declaration paths, compatibility aliases and the last migration-tooling exception are removed.
- [ ] AC5: Review evidence distinguishes deployment policy from runner mechanism and maps all changed error/validation branches to retained proof.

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

Not started. Fill with concise, reproducible evidence during execution:

- Starting state: branch / base / target / predecessor / unrelated changes.
- Implemented: AC → observable result and authoritative owner.
- Design review: actual caller/owner map, runtime and compiler entry points, changed validation/failure/cleanup branches, removed duplication and resolved deviations.
- Research: exact installed pins / official source / consequence where applicable.
- Verification: commands / discovered cases / candidate or image / results; distinguish local proof from existing external obligations.
- Removal and docs: obsolete paths and policy entries removed; retained assertion owners and updated contracts.
- Open questions: none at completion; otherwise exact blocker, owner and next action.
- Debug residues: removed or explicit retained reason/next action.
- Delivery: commit SHA / target / verified remote result in the final report.
- Follow-ups: independent optional improvements only; no required behavior or proof deferred.
