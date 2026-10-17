# Task 532 — Type-check native process tooling without changing ownership

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [531](531-enforce-checked-runtime-tooling.md)
**Open questions:** none

## Goal

Make the native command owner and supervisor checked TypeScript that still runs directly in the pinned image, with one typed implementation contract and preserved process/receipt guarantees. This is a coupled migration of the six-file process tree, not a new execution engine.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | `apps/platform/sandbox-native/{command-owner,process-supervisor,process-identity,guest-identity,guest-launcher,file-pin}.mjs` → `.mts` |
| Necessary adjacent changes | Development image copy/launch paths; `src/sandbox/native-process.ts` and actual callers; focused tests; first strict runtime-tooling compiler program; 531 policy entries |
| Excluded work | New admission state, exec product behavior owned by 499, autosave, provider/SDK upgrades, build/migration/semantic migration, operating-system isolation redesign |
| Environment / publication | Local deterministic and actual native-container proof; Git delivery; no image push or hosted deployment |

These modules participate in the same protected launch/receipt/settlement boundary and must migrate coherently. Supporting config/tests do not authorize unrelated service refactors.

## Starting map and required context

- Trace Worker `apps/platform/src/sandbox/native-process.ts` → image supervisor → command owner → guest launcher, pinned file and process identity helpers. Inventory every path literal, image COPY, import, executable probe and root/guest permission.
- Inspect `apps/platform/Dockerfile`, `apps/platform/vitest.sandbox-native.config.ts`, the existing native image fixture and current setup instructions before starting Docker.
- Preserve [526](526-native-command-ownership-proof.md)'s exact evidence/waiver, [494](494-native-command-receipts.md) where applicable, and the current single ProjectSandbox admission/independent observation behavior. Use [queue](README.md) for current admission; completed evidence is not fresh acceptance.
- Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [code architecture](../docs/code-architecture.md#native-sandbox-boundary), [testing](../docs/testing.md), [external research](../docs/external-dependency-research.md), [design review](../docs/task-authoring.md#design-review-evidence) and predecessor 531.
- Record branch/base/remote, predecessors and unrelated work; inspect newer code before applying the starting map.

## Decisions and invariants

| Concern | Locked answer / owner / proof |
| --- | --- |
| Execution and compiler | Current image pin is Node 24.21.0; lockfile TypeScript is 5.9.3. Use `.mts`, explicit relative runtime extensions, type-only imports and erasable syntax. Add a dedicated strict Node-only noEmit config under platform, connected once through existing typecheck/check. Use NodeNext module/resolution, `erasableSyntaxOnly`, `allowImportingTsExtensions`, `verbatimModuleSyntax`; preserve applicable strict safety flags. No tsx/bundler/compiler added to the image. |
| Packaging | Helpers remain image-owned outside customer source and node_modules. Runtime dependencies must be copied/installed explicitly; no alias resolution or accidental repository package import. Preserve root-owned control files and guest writable project/home/cache boundaries. |
| State and recovery | Root command owner remains authority for launch claims and terminal receipts. Preserve execution/physical-generation identity, duplicate/late-launch fencing, PID birth identity, protected namespace/proc evidence and scoped descendant settlement. Worker admission remains its existing owner. |
| Outcome | Receipt missing/invalid means command outcome unknown; proven process settlement alone never invents an exit code or prove an external effect. Known failed commands settle as currently specified. Cancellation cannot signal a successor. |
| Types and trust | Derive internal types from checked implementation/small type-only contract, removing the handwritten process-identity declaration. Parse argv/stdin/disk JSON as unknown and validate at its trust boundary; no blanket any, double casts, ts-nocheck or broad check disabling. Types do not replace runtime validation. |
| Bounds and failures | Preserve byte bounds, no-follow/inode checks, deadlines, stdin secret transfer and primary/cleanup evidence. Keep current canonical config/constants; moving to TS is not authority to add knobs, increase limits or swallow an unexpected failure. |

Research basis: [Node 24.21 TypeScript](https://nodejs.org/download/release/v24.21.0/docs/api/typescript.html) documents stripping without type checking or tsconfig interpretation, explicit extensions, unsupported nonerasable syntax and no stripping under node_modules. [TypeScript erasableSyntaxOnly](https://www.typescriptlang.org/tsconfig/erasableSyntaxOnly.html) checks the syntax subset. Recheck actual pins at execution; no incidental upgrade. Replace inapplicable `node --check` TypeScript probes with compiler proof and actual image execution.

**Implementation choices delegated to the agent:** narrow private type placement, discriminated request/result unions and local function extraction where it improves the existing owner. Review the command-owner/supervisor/Worker split explicitly; remove redundant owned branches only with preserved proof. Do not create a general process manager.

**No open questions at completion.** Routine typing and local Docker setup are authorized. Required missing proof stays explicit rather than being reported as passed.

## Behavior and acceptance

- [x] AC1: All six implementations and coupled private types are included in the invoked strict compiler program; an implementation type defect fails the gate.
- [x] AC2: The actual pinned development image launches the migrated tools directly with Node; it needs no runtime TypeScript compiler, workspace checkout/package alias or generated JS mirror.
- [x] AC3: Real native command launch/duplicate handling, cancellation/descendant settlement and stale caller protection retain their existing meaningful assertions.
- [x] AC4: Missing/malformed receipts and inspection/cleanup failures preserve unknown outcome, useful causes and secret exclusion; types cannot manufacture successful settlement.
- [x] AC5: Old source paths, process-identity declaration, obsolete invocation checks and 531's six temporary exceptions are removed; design-review evidence names retained state owners and any removed duplication.

| Scenario / criterion | Expected result | Proof owner |
| --- | --- | --- |
| Compiler error in a migrated implementation (AC1) | Invoked typecheck fails, not only consumer declaration check | Compiler config + 531 coverage fixture |
| Normal/duplicate/failed command in image (AC2/AC3) | Existing protected receipt and one launch semantics | Native command-ownership/command-lifecycle suites |
| Cancellation, stale identity and owned child processes (AC3) | Scoped settlement; no signal to a successor | Native cancellation/stale-caller suites |
| Corrupt/missing receipt, filesystem/cleanup failure (AC4) | Truthful unknown and retained cause; no leaked secret | Existing native-result/adapter proofs and owned native cases |
| Repository/image inventory (AC5) | One implementation; no compatibility alias | Architecture policy and image/import review |

## Implementation plan

### Milestone 1 — Establish checked direct execution

Add the real strict runtime-tooling program and connect it through the existing platform typecheck owner without duplicating full checks or changing cache eligibility. Migrate the six coupled files/imports/image paths and remove the declaration mirror. Keep public schemas at their existing owner; type-only shared private shapes must not pull Worker code into the image.

### Milestone 2 — Validate trust and lifecycle in the actual image

Narrow external data, model real failure variants and inspect every suppression/catch touched by typing. Reuse existing native fixtures and run the relevant cases once per changed candidate. Review the owner/caller/cleanup map, remove obsolete policy entries and update current docs only after proof.

## Removal and documentation

Delete all six old `.mjs` sources, `process-identity.d.mts`, stale imports/path checks and owned transition exceptions. Preserve all meaningful existing ownership and filesystem assertions. Update [code architecture](../docs/code-architecture.md#native-sandbox-boundary), [testing](../docs/testing.md) and current image/runtime instructions with actual new paths and compiler ownership.

## Verification

| Gate | Exact command / target / prerequisites | Evidence |
| --- | --- | --- |
| Adapter/unit | `corepack pnpm exec vitest run --config vitest.root.config.ts tests/native-command-result.test.ts tests/test-lanes.test.ts`; platform unit selector `src/sandbox/process-identity.test.ts src/sandbox/processes-bounds.test.ts src/sandbox/native-exec.test.ts` through `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts` | Nonzero cases, result/identity/bounds/graph assertions |
| Actual native image | After existing native-fixture setup, `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.sandbox-native.config.ts tests/runtime/native/command-ownership.runtime.test.ts tests/runtime/native/command-lifecycle.runtime.test.ts tests/runtime/native/cancellation.runtime.test.ts tests/runtime/native/stale-caller.runtime.test.ts` | Exact image, Node version, retained cases and failure/settlement assertions; include additional affected existing IO/lease cases if the changed helper owns their distinct invariant |
| Affected types | `corepack pnpm --filter @vibeeasy/platform typecheck` and `corepack pnpm check:architecture` | Implementation membership, no stale exceptions; no blanket suppressions |
| Final deterministic | `corepack pnpm check --force --summarize` | One fresh complete candidate |
| External acceptance | No new provider mechanism or cloud assertion is introduced; 489/490/504 retain their existing rollout/integrated roles | Local image proof is not hosted certification; preserve 526 history and existing holds |

## Completion and delivery

Follow the [completion and Git delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Preserve concurrent changes, update accurate task/queue evidence, commit with exact subject `532-typed-native-process-tooling`, push to the established authorized target and verify remote delivery. This authorizes no deployment. Stop after this task unless queue continuation is already authorized.

## Completion record

Starting state: `main` at `3867ed85`, tracking `origin/main`, clean index/worktree and no untracked files. 531 was complete; no unrelated edits or owned processes existed. The six original `.mjs` files, declaration mirror, image paths and 531 exceptions were present.

Implemented: Six native process helpers now run as `.mts` with one image-private `native-types.mts` contract. The dedicated strict NodeNext `tsconfig.runtime-tooling.json` covers all seven files and is invoked by Platform `typecheck` and root `check`. Input parsers validate argv, stdin and protected disk data before typed use. The pinned image copies the checked sources, makes root-owned helpers guest-readable, and invokes Node directly. No compiler, package alias, JS mirror or new process manager is in the image.

Design review: Worker `native-io.ts` still selects the supervisor and file-pin entry points; the supervisor dispatches role and command modes; `command-owner.mts` alone persists launch claims and terminal receipts; guest launcher and process identity helpers retain the privilege and PID-birth boundaries. `ProjectSandbox` remains the admission owner. The conversion preserves separate outcome/settlement evidence and existing no-follow, byte, deadline and cleanup guards; malformed input and protected records fail closed. The process-identity declaration, old implementations and six policy exceptions are deleted. The only native fixture adjustment uses the raw exact-ID cancellation port for the existing observation assertions, avoiding a second `perform` admission/settlement for the same command. The retained suites assert duplicate launch, cancellation, stale caller, unknown receipt, role and secret behavior. Current contracts were updated in code architecture, testing and local development docs.

Research: installed image Node `24.21.0`, lockfile TypeScript `5.9.3`. Official Node 24.21 TypeScript documentation confirms stripping of erasable `.mts` syntax with explicit extensions and no tsconfig evaluation; TypeScript `erasableSyntaxOnly` checks the permitted syntax. Actual image execution, rather than compiler success, proves the runtime side.

Local verification on image `sha256:5dc403213b220c692dacb123617a4a5cb6f7aa6d2b1b1272b3a76f1583f699a8`: required command ownership/lifecycle/cancellation/stale-caller plus affected lease settlement, 5 files and 14/14 cases passed; 27 owned creations, zero residue. Selected affected native IO receipt-corruption, auth-secret, semantic-role and inode-pinning cases passed 4/4; nine owned creations, zero residue. Focused invalid-role startup passed 1/1, three creations, zero residue. Root adapter/lane tests passed 21/21; Platform identity/bounds/native-exec unit tests passed 53/53. `corepack pnpm --filter @vibeeasy/platform typecheck`, `corepack pnpm check:architecture` (310 files), Biome on changed source and `git diff --check` passed. Fresh final `corepack pnpm check --force --summarize` passed 32/32 tasks, zero cached, in 8m22.467s; this includes Platform integration 521/521, unit 660/660, root 387/387, docs and static checks. No cloud tests ran.

An earlier expanded exploratory seven-file native selection on a prior image passed 42/48: five IO cases failed after deliberate rejected ProjectSandbox operations with fixture ownership revocation or physical-generation change, and one malformed-mode category differed. The malformed-mode parser was corrected and its focused startup case passed on the final image. The five broader IO admission failures were outside this task's named native selector; no full-IO pass is claimed. The affected receipt, role, secret and file-pin cases named above passed on the final image. Their remaining admission behavior belongs to the ProjectSandbox/fixture owner and should be investigated separately before treating a full IO run as acceptance.

External limits: no cloud/provider/host test or deployment ran. 489/490/504 retain their existing integrated acceptance and rollout roles; 526's waiver/history is unchanged. Open questions for this task: none. Debug probes were removed; `/tmp` test logs remain local evidence, not repository artifacts. Commit SHA and remote verification belong in the final delivery report.
