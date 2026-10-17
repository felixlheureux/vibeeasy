# Task 539 — Replace manual semantic JSON-RPC transport with the maintained protocol library

**Task contract:** 2
**Kind:** implementation
**Status:** complete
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

- [x] AC1: Real semantic initialization, outline, definition, references and diagnostics use the library transport and retain current bounded, generation-correct output.
- [x] AC2: Fragmented/coalesced frames and server requests/notifications work; oversized headers/bodies, malformed/incomplete frames, process exit and timeout reject pending work with the first useful cause and no unbounded buffer/waiter.
- [x] AC3: Manual message serialization/parser/ID/dispatch ownership is deleted; source/version/path/normalization and error assertions remain at their existing owners.
- [x] AC4: Exact image-owned dependency/lock, compiler and required runner gate are wired; focused, native and final deterministic proof is recorded with current docs and no cloud claim.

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

Completed locally on `main` from `841d55d2` (`origin/main`), with no staged, unstaged, untracked or unpushed predecessor work at start. Task 473 was the completed HEAD commit; its source-capture implementation and evidence were inspected and left untouched. The tested image was `sha256:f3d1a5f4f89e3700afe563ccba72268fb66429a5ca2c87781de48b068a228a7a` on local rootless Docker. No hosted deployment or cloud proof was attempted; 489 and 504 retain those owners.

| AC | Implementation and evidence |
| --- | --- |
| AC1 | `outline-server.mts` uses the pinned `vscode-jsonrpc/node` reader, writer and message connection. The real image native case passed initialization, outline after a source update, definition, references and workspace diagnostics against the selected Project TypeScript. Existing source generation and project-load synchronization remain in `synchronization.mts`; its notification write is now awaited before reload. |
| AC2 | The pre-reader `BoundedFrameStream` admits at most 8 MiB including a header capped at 8192 bytes, rejects missing/duplicate/oversized lengths before the library reader buffers a body, and rejects incomplete EOF. Eight focused stdio tests cover split/coalesced notifications, server request dispatch, malformed JSON, excessive headers/bodies, invalid/duplicate lengths and truncated EOF. The real native fixture passed malformed, oversized and truncated child output, process restart and RPC-error evidence. Incomplete body now correctly reports `lsp.frame`/`language_server_frame_invalid`. Library disposal settles pending requests; the existing first-failure owner retains cause/phase and kills the child. |
| AC3 | Removed the bridge's manual `send` serialization, `receive` dispatch, `parseFrames`, numeric ID counter and pending Map. ResponseError is projected through the existing safe `languageServerFailure` boundary; path, version, normalization and public schemas remain owned where they were. No second transport, parser or pending map was introduced. |
| AC4 | Platform dev dependency and lock declare exact `vscode-jsonrpc` 9.0.3. The image-owned npm manifest/lock pins it alongside unchanged `typescript-language-server` 6.0.1; Docker uses `npm ci`, copies the checked `.mts` helper and makes tooling readable to the unprivileged role. `semantic-native` is fixed in the runner registry with a nonzero Vitest assertion. Current code architecture, testing, runner and local image docs plus 514 were updated. |

Dependency decision: Node streams have no JSON-RPC/LSP framing or request dispatcher; the repo had only transitive `vscode-jsonrpc` through other language tools. The [official Node example](https://github.com/microsoft/vscode-languageserver-node/blob/main/jsonrpc/README.md) supports `StreamMessageReader`, `StreamMessageWriter` and `createMessageConnection`; installed 9.0.3 source/types show its reader appends headers and waits for declared bodies without a byte ceiling, while connection disposal rejects pending responses. That allocation behavior is the concrete reason for the narrow byte-only guard. Its output is fed to the supported reader, which still owns JSON decode and message dispatch. The exact Node 24 image imports the public package path and runs direct `.mts`.

Verification on final source: focused semantic unit suites 28/28; strict runtime-tooling and Platform typechecks; runner registry suite 16/16; architecture guard; docs check; required semantic native 1/1 with three owned fixture creations and zero residue; `corepack pnpm check --summarize` 40/40 tasks (5 qualified cache hits), after fixing a test-only import-order and callback return error found by the first complete run. Final formatter had no semantic image-byte drift: bridge and guard SHA-256 matched the native image. No cloud, host, CI or deployment pass is claimed.

Design review: the IDE service still owns authorization/generation, ProjectSandbox still owns process admission, the bridge still owns synchronization and normalization, and the library now owns protocol mechanics. The byte guard has no JSON parsing, IDs or business state. Framing errors and EOF fail once at the bridge and dispose the library connection; no retry or restart is inferred from cancellation. The only changed fixture prerequisite was initializing disposable Git with ignored `node_modules` so real workspace diagnostics can use their existing bounded file discovery. No debug probes or owned running processes remain. Open questions: none.
