# Task 539 — Replace manual semantic JSON-RPC transport with the maintained protocol library

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P1
**Depends on:** [473](473-native-source-capture.md)
**Open questions:** none

## Goal

Make the image-owned semantic bridge use `vscode-jsonrpc` for standard stdio framing and request/response dispatch, removing its manual protocol implementation while preserving existing semantic behavior and bounded failure handling.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | `apps/platform/semantic/outline-server.mts`; image-owned dependency manifest/lock and `apps/platform/Dockerfile`; directly coupled semantic/native tests |
| Necessary adjacent changes | Existing runner's fixed validation registry/test for the required semantic native check; precise image/type/docs wiring |
| Excluded work | Task 473 and its source-capture contract; tsserver selection, source-generation synchronization, public tools, new LSP framework or semantic features |
| Environment / publication | Local package/native proof and Git publication; coherent development rollout remains 489, hosted continuation remains 504 |

Task 473 is already being implemented. Do not edit, resize, interrupt or revalidate its work to adopt this requirement. The manifest alone owns execution order. Preserve completed 535's checked `.mts` migration, frame-failure proof and newer source behavior.

## Starting map and required context

- Current path: code-intelligence service → ProjectSandbox semantic role → `semantic/outline-server.mts` → image-owned typescript-language-server 6.0.1 → confined customer TypeScript.
- Manual owner: `send`, `request`, `receive`, `parseFrames`, numeric IDs and pending-request Map in that bridge. Reuse the current synchronization, normalization and failure owners.
- Existing dependencies: inspect Platform/image manifests and locks. The image currently installs the language server; do not rely on its transitive installation as the declared JSON-RPC dependency.
- Read [AGENTS.md](../AGENTS.md), [docs map](../docs/README.md), [reuse decision](../docs/external-dependency-research.md#dependency-and-reuse-decision), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [535](535-typed-semantic-runtime-tooling.md) and [493](493-agent-workspace-reliability-plan.md).
- Official starting evidence: [Microsoft JSON-RPC Node API/example](https://github.com/microsoft/vscode-languageserver-node/blob/main/jsonrpc/README.md). Resolve an exact compatible maintained version from current package/source evidence; do not incidentally upgrade the language server or Node.

Record branch/remote/base, predecessor evidence and unrelated edits before implementation. Re-read the completed 473 diff and retain its exact source ownership.

## Decisions and invariants

| Concern | Locked answer / exact owner / proof |
| --- | --- |
| Dependency / reuse | Use supported `vscode-jsonrpc/node` reader/writer/message-connection APIs. Pin image-owned installation and derive protocol request identity/dispatch from the library; no copied library source, private hooks or second pending map. |
| Domain ownership | Existing bridge retains TypeScript selection, initialization/version check, project-load barrier, path validation, symbol/location/diagnostic normalization and query serialization. A transport library cannot acknowledge source freshness. |
| Bounds / failure | Retain the existing frame byte cap, finite initialization/query deadlines, first native cause/phase, process-loss rejection and explicit disposal. Inspect the chosen reader's allocation behavior: admission must bound oversized headers/declared bodies before allocation. If a small pre-parser guard is necessary, it only enforces bytes and does not reimplement JSON/dispatch. |
| Lifecycle | Process exit, malformed/incomplete frame, deadline and disposal settle every waiter once; cancellation does not prove source/process settlement. No automatic server restart/replay to hide a failed query. |
| Runtime / validation | Direct Node 24 `.mts`, strict `tsconfig.runtime-tooling.json`, platform image ownership and unprivileged execution remain. Public schema validation and current error projection remain independent of library types. |

Routine package pin, helper names and fixture placement are delegated after source inspection. A supported API that cannot retain a hard boundary is a concrete blocker, not permission for a fork or weaker cap. Completion leaves no open questions under [task authoring](../docs/task-authoring.md).

## Behavior and acceptance

- [ ] AC1: Real semantic initialization, outline, definition, references and diagnostics use the library transport and retain current bounded, generation-correct output.
- [ ] AC2: Fragmented/coalesced frames and server requests/notifications work; oversized headers/bodies, malformed/incomplete frames, process exit and timeout reject pending work with the first useful cause and no unbounded buffer/waiter.
- [ ] AC3: Manual message serialization/parser/ID/dispatch ownership is deleted; source/version/path/normalization and error assertions remain at their existing owners.
- [ ] AC4: Exact image-owned dependency/lock, compiler and required runner gate are wired; focused, native and final deterministic proof is recorded with current docs and no cloud claim.

| Scenario / criterion | Expected result | Proof boundary |
| --- | --- | --- |
| Source edit after successful semantic query (AC1) | Correct refreshed results from the selected workspace TypeScript | Existing synchronization fixtures plus real image semantic-role case |
| Split/multiple frames and workspace/configuration (AC1/AC2) | Standard transport handles messages without changed product behavior | Real stdio fixture with maintained reader/connection |
| Excessive declared length/header, truncated JSON, EOF or process loss (AC2) | Bounded failure; no hung initialization, false health or lost original cause | Focused transport cases plus retained native malformed/incomplete fixtures |

## Implementation plan

### Milestone 1 — Install the exact image dependency and replace transport ownership

Inspect pinned reader/connection behavior, retain only necessary byte admission, then migrate existing call sites to supported APIs. Keep query policy and generation synchronization intact. Record the code removed and actual runtime/compiler path.

### Milestone 2 — Preserve failure behavior and prove the real image

Exercise the table through current semantic and stdio/native owners. Register `semantic-native` in `scripts/runner_validation.py` as the fixed command below with its runner assertion before managed acceptance; update the runner documentation's gate inventory. This is an alias in the existing registry, not a new harness/service. Review disposal, backpressure, log privacy and first-cause retention before the final gate.

## Removal and documentation

Delete the custom framing/parser, request-ID counter and pending-dispatch implementation. Retain the minimum explicit byte/deadline policy the library does not supply, with the source-based reason in completion evidence. Update code architecture's semantic/image mechanism, local image setup, relevant testing/runner entries and 514. Do not describe this as hosted until 489/504 evidence exists.

## Verification

```runner-validation
{"checks":["complete","semantic-native"]}
```

| Gate | Exact command / target | Evidence |
| --- | --- | --- |
| Focused behavior | Existing Platform `test:unit` with current semantic transport/synchronization/failure file selectors; discover actual owners before running | Nonzero cases covering AC1–3 |
| Required semantic native | `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.sandbox-native.config.ts tests/runtime/native/io.runtime.test.ts -t 'starts the actual image semantic role'` | Rebuild the exact image; existing real server/source-update/frame cases, plus necessary new byte-bound cases |
| Affected / final | Platform typecheck, architecture/docs/runner checks; then `corepack pnpm check --summarize` | Current [cadence](../docs/testing.md#validation-cadence-and-closeout); qualified reuse only |
| External | 489 deploys; 504-F/L retain actual optional-semantic-failure continuation on the matched candidate | No cloud effect or hosted pass in this task |

Register every required local ID with its fixed argv and meaningful assertion before reporting ready. Native setup requires Docker/current documented fixtures. Finish formatting and cleanup first; metadata-only closeout does not invalidate code proof. Failed/unavailable required checks remain incomplete. Use focused diagnosis, not repeated full native/cloud runs.

## Completion and delivery

Follow [delivery](../docs/task-authoring.md#completion-and-git-delivery). Commit subject: `539-standard-semantic-jsonrpc-transport`. Publish to the established target, verify the remote and stop after this outcome unless continuation is already authorized.

## Completion record

Not implemented. Record starting revision/protected 473 work; AC → exact entry/test/candidate/result; dependency pin/public API/byte-admission reason; actual ownership/removal review; native image and cleanup; local versus assigned external proof; docs/queue closeout and verified Git delivery. No open questions at completion; otherwise name the failed boundary, owner and next action.
