# Task 542 — Replace handwritten UUIDv7 generation with the maintained UUID implementation

**Task contract:** 2
**Kind:** implementation
**Status:** complete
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

### Dependency decision for this implementation

`packages/contracts/src/ids.ts` was the sole handwritten v7 generator; `crypto.randomUUID()` supplies v4, while existing Zod schemas validate but do not generate IDs. Contracts had no direct `uuid` dependency. The selected exact pin is `uuid@14.0.3`: its [tagged package exports](https://github.com/uuidjs/uuid/blob/v14.0.3/package.json), [v7 source](https://github.com/uuidjs/uuid/blob/v14.0.3/src/v7.ts), [cryptographic RNG](https://github.com/uuidjs/uuid/blob/v14.0.3/src/rng.ts) and [supported runtime/API documentation](https://github.com/uuidjs/uuid/blob/v14.0.3/README.md) show an ESM named `v7` export, Web Crypto random bytes and a `Date.now()` timestamp. Calling it without options retains the package's internal per-process sequence; no global ordering promise is added. Its Node and browser/Worker exports are separate ESM builds with bundled types. The substitution removes only local timestamp/bit packing. VibeEasy's prefix, Crockford codec, canonical rejection and Project-bound execution parsing remain owned by contracts. Generation has no provider effect, retry or cleanup path; malformed incoming IDs still reach the existing parsers. The focused contracts suite and typecheck, direct Node import, browser/Worker bundle smoke and runner-owned complete gate own compatibility proof.

### Local validation investigation

The first runner-owned `complete` attempt on this candidate reached 37/38 successful Turbo tasks, including contracts tests and the Worker lanes. Platform PostgreSQL integration setup failed before test collection when RootlessKit could not bind Testcontainers' selected ephemeral host port `34126` (`address already in use`); the nested cause is retained in the runner's private validation log. No test assertion or UUID path failed. The port was free and no test container remained on inspection. A focused rerun of the unchanged Platform integration lane then passed 521/521 tests across 45 files with its PostgreSQL fixture; its Ryuk cleanup completed. The evidence supports a local port-allocation collision, while an overlap-only recurrence in the complete graph remains falsifiable by the runner-owned gate. No product or shared fixture behavior was changed to mask it. The next required experiment is the same complete gate on the recorded candidate; if that boundary recurs, inspect competing listeners/container ownership at failure time before changing fixture startup.

## Behavior and acceptance

- [x] AC1: `newUuidV7()` uses the maintained implementation and produces valid timestamp/version/variant-compatible UUIDv7 across the supported package/runtime builds.
- [x] AC2: Existing resource/execution ID format, canonical rejection, round trips and cross-Project checks are unchanged for old and new fixtures.
- [x] AC3: Handwritten generation/fallback code is gone; exact direct dependency, lock/build/types and required focused/final proof are recorded with accurate docs.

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

- Starting state: `main` at `f415b961` tracking `origin/main`, with no staged, unstaged or untracked changes and completed predecessor 541. All candidate changes belong to 542; no Project, source or database rows were changed.
- AC1/AC3: `packages/contracts` directly pins `uuid@14.0.3` with an exact lockfile entry, and `newUuidV7()` calls its named `v7()` export. Removed the local random-byte allocation, timestamp loop, version/variant bit masking and UUID hex formatting; no fallback remains. The tagged upstream ESM exports, v7 clock/sequence path and Web Crypto RNG are linked in the dependency decision above. The package's per-process sequence is not a global ordering guarantee. Frozen lockfile installation passed; Node ESM import and a bundled Worker/browser ESM smoke each generated a valid v7 value without a Node-only import or polyfill.
- AC2: Prefixes, lowercase 26-character Crockford payload, canonical decode/re-encode rejection, UUID version/variant guards and Project-bound execution parsing remain in the same contracts owner. The existing fixed historical ID, alias/case/overflow/wrong-prefix and cross-Project tests were retained. The new generated-ID test checks shape, version, variant and timestamp against its call window. No data converter or public format change is required.
- Design review: Contracts remains the sole generator and public ID authority; callers in Platform, database, Auth and dashboard continue through its exports. Library types do not replace incoming ID validation. Generation has no external effect, resource cleanup or retry path. The diff is limited to the direct dependency/lock, generator, one output-contract test, strong-ID documentation and this task/queue evidence; no separate ID framework or runtime shim was added.
- Verification: Focused contracts tests passed 57/57 in eight files, contracts typecheck, Biome and `git diff --check` passed. The first runner-owned complete attempt failed only at RootlessKit's PostgreSQL fixture port bind after 37/38 tasks; the focused Platform integration rerun passed 521/521, as recorded above. The runner-owned complete gate then passed on candidate `31202457588ea628d23b31027de26a030d0d89676c2d79b53526aeb196afedd5`: 40/40 Turbo tasks, five qualified cache hits, contracts 57/57, Platform integration 521/521, root 389/389 and the local Live D1 journey. Report: `.turbo/runs/3KpxOp7MbdMTIDW4dVq5wdqINxz.json`. This is local evidence only; no cloud, provider, host or deployment assertion is claimed.
- Cleanup and closeout: The focused Testcontainers fixture and Ryuk container cleaned up; no owned processes, temporary probes or debug artifacts remain. Only completion status/checkboxes/record and queue metadata changed after the passing gate. Open questions: none. Delivery: pending the runner's Git handoff; commit SHA and remote verification belong in its final result.
