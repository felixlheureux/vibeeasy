# Task 542 — Replace handwritten UUIDv7 generation with the maintained UUID implementation

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P2
**Depends on:** [541](541-schema-validated-build-migration-inputs.md)
**Open questions:** none

## Goal

Generate UUIDv7 through the maintained `uuid` package while preserving every VibeEasy resource ID encoding, validation and Project-scoped execution identity contract.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | `packages/contracts/src/ids.ts`, contracts' direct dependency/lock and existing ID tests |
| Necessary adjacent changes | Actual Worker/browser/package build compatibility and changed ownership documentation only |
| Excluded work | Base32/prefix redesign, data migration, ID aliases, UUIDv4 substitution, generic identifier framework, source capture 473 or runtime/provider changes |
| Environment / publication | Local deterministic/package/Worker bundle proof and Git publication; no cloud effect or deployment |

This is deliberately a small dependency substitution. Do not expand it to rewrite codecs or re-test unrelated services. Preserve all completed and in-progress work and the authoritative queue.

## Starting map and required context

- Current owner: `newUuidV7()` manually fills timestamp/version/variant bits in `packages/contracts/src/ids.ts`; callers compose current public prefixes and canonical Base32 UUID encoding. Inspect the exact current call graph and UUID validation tests.
- Existing capabilities: Web Crypto randomUUID is UUIDv4 and therefore not an equivalent substitute. Zod validates IDs but does not implement the required generator. Inspect manifests/lock and any existing direct `uuid` dependency before adding one to contracts.
- Read [AGENTS.md](../AGENTS.md), [docs map](../docs/README.md), [reuse decision](../docs/external-dependency-research.md#dependency-and-reuse-decision), [strong IDs](../docs/code-architecture.md#7-strong-ids-where-mixing-would-be-dangerous), [testing](../docs/testing.md), and 541.
- Official evidence: [uuid API, v7 and supported runtimes](https://github.com/uuidjs/uuid). Resolve and pin the exact maintained compatible version from current source/types; verify Worker/browser exports and existing TypeScript/Node targets rather than assuming the latest package fits.

Record branch/base/remote and unrelated changes. No Project, source or database rows are changed by this task.

## Decisions and invariants

| Concern | Locked answer / exact owner / proof |
| --- | --- |
| Dependency / reuse | Use the supported named v7 export, with a direct compatible dependency and existing lockfile policy. Remove the handwritten generator; no local fallback, copied algorithm or speculative codec package. |
| Resource identity | Keep prefixes, encoded payload width/case/alphabet, canonical decode/re-encode validation, UUID version/variant checks and Project-scoped execution parsing unchanged. Existing persisted IDs remain valid. |
| Time / randomness | Preserve UUIDv7 timestamp/cryptographic randomness requirements. Do not introduce a product promise of globally monotonic IDs or use unseeded random substitutes. Inspect the selected library's clock/options behavior where tests rely on time control. |
| Runtime | Shared contracts build/typecheck in the actual Node/Worker/browser consumers without Node-only shims or global polyfills. Library types do not replace runtime validation. |

Exact compatible pin and test fixture details are delegated. Follow the [no-open-question rule](../docs/task-authoring.md#no-open-questions); an unavailable required compatibility proof is a blocker, not permission to change the ID contract.

## Behavior and acceptance

- [ ] AC1: `newUuidV7()` uses the maintained implementation and produces valid timestamp/version/variant-compatible UUIDv7 across the supported package/runtime builds.
- [ ] AC2: Existing resource/execution ID format, canonical rejection, round trips and cross-Project checks are unchanged for old and new fixtures.
- [ ] AC3: Handwritten generation/fallback code is gone; exact direct dependency, lock/build/types and required focused/final proof are recorded with accurate docs.

| Scenario / criterion | Expected result | Proof boundary |
| --- | --- | --- |
| Existing known IDs and generated IDs (AC1/AC2) | Unchanged external encoding/validation, valid v7 timestamp/variant | Existing contracts ID suite with fixed fixtures and controlled timestamp where meaningful |
| Wrong prefix/case/payload/version/overflow/Project (AC2) | Current rejection at the same contract owner | Existing public ID/execution tests |
| Actual consumers (AC1/AC3) | Shared exports compile/bundle for Worker, Node and browser | Existing contracts tests/typecheck and dependent complete graph; smallest local runtime smoke only if current coverage lacks generation |

## Implementation plan

### Milestone 1 — Substitute the generator and prove unchanged identity contracts

Inspect available exact versions and exports, adopt the supported v7 generator, retain the current wrapper API, and delete only its manual implementation. Update meaningful existing tests and package/lock files, run affected consumers and review the resulting dependency/identity diff before final validation.

## Removal and documentation

Delete manual timestamp/bit packing and exclusive generator assertions replaced by output-contract evidence. Preserve codecs and their meaningful tests. Update strong-ID documentation to name the maintained generation owner and unchanged VibeEasy encoding. No rollout/data converter, compatibility alias or local algorithm fallback is added.

## Verification

```runner-validation
{"checks":["complete"]}
```

| Gate | Exact command / target | Evidence |
| --- | --- | --- |
| Focused | `corepack pnpm --filter @vibeeasy/contracts test` and contracts typecheck | Existing ID cases discovered, fixed fixtures retained, package/runtime compatibility identified |
| Final | `corepack pnpm check --summarize` | Actual dependent graph under [current cadence](../docs/testing.md#validation-cadence-and-closeout); no incidental forced rerun |
| Metadata / external | Docs/queue/changed-file checks after closeout; external not applicable | No provider or deployment behavior changed; no cloud pass claimed |

Finish formatter/fixes before the gate. Required failures stay incomplete; verify validation inputs before metadata closeout and avoid another full gate for unchanged inputs.

## Completion and delivery

Follow [delivery](../docs/task-authoring.md#completion-and-git-delivery). Exact subject: `542-maintained-uuidv7-generation`. Publish to the established target, verify it and stop unless continued work is authorized.

## Completion record

Not implemented. Record branch/base/predecessor, pin/official source/runtime consequence, exact removed algorithm and retained codec/validation assertions, AC/test/candidate/results, docs/cleanup/closeout and verified delivery. No open questions at completion; otherwise exact blocker and next action.
