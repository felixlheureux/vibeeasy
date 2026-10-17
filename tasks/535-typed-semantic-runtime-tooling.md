# Task 535 — Type-check the semantic runtime and close tooling migration debt

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [532](532-typed-native-process-tooling.md), [534](534-typed-build-and-prefetch-tooling.md)
**Open questions:** none

## Goal

Make the retained code-intelligence bridge and its normalization/synchronization helpers checked direct-Node TypeScript, with explicit protocol state and validated inputs, and finish removal of the substantial platform runtime JavaScript exceptions.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | `apps/platform/semantic/{outline-server,diagnostics,failure,locations,outline,synchronization}.mjs` → `.mts`; delete the five handwritten companion declarations |
| Necessary adjacent changes | Development image paths, semantic supervisor launch and code-intelligence adapter/tests; strict runtime compiler and exact policy entries |
| Excluded work | Tool removal/feature expansion; LSP framework or new service; customer dependency upgrades; cross-domain diagnostics/reader work owned by 517/518 |
| Environment / publication | Local deterministic and existing native image proof; Git delivery only; no hosted deployment or cloud acceptance changes |

The six files are one private bridge protocol/state boundary. This task retains outline, definitions, references and diagnostics; it does not reopen the separate product decision to retain code intelligence.

## Starting map and required context

- Trace `apps/platform/src/sandbox/code-intelligence.ts` and actual semantic launch owner → `semantic/outline-server.mjs` → language-server subprocess and five helpers. Inventory image COPY paths, protected process generation and request/response normalization.
- Inspect `apps/platform/Dockerfile`, existing semantic unit tests and native source-only/project-sandbox proof. The current image installs typescript-language-server 6.0.1; customer TypeScript selection remains its existing confined mechanism.
- Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [queue](README.md), [code architecture](../docs/code-architecture.md#5-application-services-receive-narrow-capabilities), [testing](../docs/testing.md), [design review](../docs/task-authoring.md#design-review-evidence), [maintenance assessment](../discussions/code-intelligence-maintenance-assessment-2026-10-15.md), 531–534 and the current completed 497/498 evidence.
- Record branch/base/remote and unrelated changes. Trace actual current non-waking observation behavior rather than restoring a historical admission/ensure path.

## Decisions and invariants

| Concern | Locked answer / owner / proof |
| --- | --- |
| Runtime and checking | Use the strict program introduced by 532, explicit `.mts` imports and type-only declarations. Current Node 24.21.0 strips erasable types without checking; [official constraints](https://nodejs.org/download/release/v24.21.0/docs/api/typescript.html) apply. No tsx/bundler in the image, no incidental LSP/TypeScript upgrade. |
| Protocol and trust | LSP/HTTP/package/file data is unknown until narrowed at its existing boundary. Model request IDs, pending results, initialization/termination and normalized diagnostics/locations/symbols with types that describe runtime checks. Do not cast arbitrary protocol JSON to a trusted public DTO. |
| State and concurrency | Retain one language-server/process-generation owner, one source synchronization path and existing request serialization/correlation. Old generations cannot publish current results; failed/stopped initialization cannot leave a waiter falsely ready or unresolved indefinitely. No second readiness/recovery manager. |
| Bounds/config | Preserve path confinement, readiness deadline, frame/file/result/text limits and truthful truncation. Keep limits with current RuntimeConfig/contracts/local owners; do not introduce new environment knobs or broad timeouts to satisfy typing. |
| Failure evidence | Keep current useful cause/message/phase/aggregate semantics and redaction, including process/protocol/cleanup failures. Model the existing private graph; 517 owns later cross-domain sharing and 518 owns equivalent bounded readers. |
| Product contract | Existing public schemas and narrow runtime port remain authoritative. Preserve customer compiler selection and current non-waking independent observations. No transport-specific business logic or feature removal. |

**Implementation choices delegated to the agent:** narrow protocol unions and validation helpers, private type-only sharing, and small separations inside the existing bridge where they remove coupled duplication. Review lifecycle ownership and all changed catch/cast paths. A required local defect belongs here; an independent architectural concern must have a concrete owner and cannot be hidden as a vague follow-up.

**No open questions at completion.** No extra human approval is needed for routine typing/design decisions inside these invariants.

## Behavior and acceptance

- [ ] AC1: All six implementations are strict-checked through the invoked program and run directly in the actual development image without handwritten declaration mirrors or runtime transpilation.
- [ ] AC2: Retained semantic operations return schema-valid bounded results and preserve real initialization/source synchronization with the selected customer compiler.
- [ ] AC3: Malformed/truncated frames, failed initialization, stopped server and stale generation retain truthful failure/recovery behavior; pending requests settle and errors retain useful causes without secret/source disclosure.
- [ ] AC4: Filesystem confinement, output limits, synchronization ordering and non-waking observation assertions remain meaningful and pass.
- [ ] AC5: Old sources, five companion declarations, paths and all 532–535 temporary runtime exceptions are gone; remaining intentional JS exceptions have exact purposes, and the checked-source guard rejects new untyped runtime helpers.
- [ ] AC6: Final ownership review explains the retained protocol/state boundaries, removed duplication and proof mapping; no generic LSP/state/error framework is introduced.

| Scenario / criterion | Expected result | Proof owner |
| --- | --- | --- |
| Native bridge initialization and source change (AC1/AC2) | Correct image entry point, real server handshake, updated bounded result | Existing native source-only/project-sandbox owner; add the smallest real handshake case there if absent |
| Locations/symbols/diagnostics and synchronized requests (AC2/AC4) | Existing normalized shapes, order and bounds | Semantic unit suites and code-intelligence adapter |
| Protocol/process failure or generation change (AC3) | Every affected waiter settles with current truthful failure; stale results rejected | Existing semantic failure/synchronization/adapter variants, extended only for changed gaps |
| Traversal/oversized input and output (AC4) | Existing bounded refusal/truncation, no compute wake for independent observations | Current sandbox/semantic proofs |
| Final source and policy inventory (AC5/AC6) | No substantial platform runtime mjs exception or implementation declaration mirror | 531 checker plus final diff/ownership review |

## Implementation plan

### Milestone 1 — Migrate one checked bridge implementation

Convert the six files, remove the declaration mirrors, extend the existing runtime program and update real image/launch/import paths. Define narrow protocol and state types, validate unknown inputs and keep runtime imports independent of the Worker/repository checkout.

### Milestone 2 — Prove state/failure behavior and close transition debt

Exercise retained semantic normalization, synchronization, generation and failure cases, plus actual native handshake/source-update proof. Review the adapter/bridge/subprocess owner map; remove exact transition exceptions and update current docs. Do not repeat unrelated full native/browser/cloud suites.

## Removal and documentation

Delete the six `.mjs` sources and `{diagnostics,failure,locations,outline,synchronization}.d.mts`, stale paths and their policy entries. Retain meaningful assertions and legitimately vendor-owned `cli.mjs` paths. Update [code architecture](../docs/code-architecture.md#checked-javascript-and-typescript-source), [testing](../docs/testing.md), relevant image/code-intelligence documentation and [514](514-backend-simplification-plan.md)'s ownership assessment. Distinguish completed enforcement/migrations from still-pending backend rollout.

## Verification

| Gate | Exact command / target / prerequisites | Evidence |
| --- | --- | --- |
| Focused semantic behavior | `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sandbox/code-intelligence.test.ts src/sandbox/semantic-diagnostics.test.ts src/sandbox/semantic-locations.test.ts src/sandbox/semantic-outline.test.ts src/sandbox/semantic-synchronization.test.ts` | Nonzero cases; retain actual failure-suite cases discovered from current imports |
| Actual native bridge | Existing native fixture setup, then `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.sandbox-native.config.ts tests/runtime/native/source-only-preparation.runtime.test.ts tests/runtime/native/project-sandbox.runtime.test.ts` | Exact image and real handshake/source-update proof; selector alone is insufficient |
| Affected types/boundaries | `corepack pnpm --filter @vibeeasy/platform typecheck`; `corepack pnpm check:architecture` | Implementations checked; all transition exceptions removed |
| Final deterministic | `corepack pnpm check --force --summarize` | One fresh complete candidate |
| External acceptance | 489/490/504/525 retain existing rollout/integrated obligations; cloud performance and held tasks unchanged | No cloud/host acceptance claimed here |

## Completion and delivery

Follow the [completion and Git delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Preserve concurrent changes, update accurate task/queue evidence, commit with exact subject `535-typed-semantic-runtime-tooling`, push to the established authorized target and verify remote delivery. This authorizes no deployment. Stop after this task unless queue continuation is already authorized.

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
