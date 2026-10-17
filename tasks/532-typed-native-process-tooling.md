# Task 532 — Type-check native process tooling without changing ownership

**Task contract:** 2
**Kind:** implementation
**Status:** planned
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

- [ ] AC1: All six implementations and coupled private types are included in the invoked strict compiler program; an implementation type defect fails the gate.
- [ ] AC2: The actual pinned development image launches the migrated tools directly with Node; it needs no runtime TypeScript compiler, workspace checkout/package alias or generated JS mirror.
- [ ] AC3: Real native command launch/duplicate handling, cancellation/descendant settlement and stale caller protection retain their existing meaningful assertions.
- [ ] AC4: Missing/malformed receipts and inspection/cleanup failures preserve unknown outcome, useful causes and secret exclusion; types cannot manufacture successful settlement.
- [ ] AC5: Old source paths, process-identity declaration, obsolete invocation checks and 531's six temporary exceptions are removed; design-review evidence names retained state owners and any removed duplication.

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
