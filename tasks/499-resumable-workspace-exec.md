# Task 499 — Expose resumable command execution through REST and MCP

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [498](498-independent-workspace-observations.md)
**Open questions:** none

## Goal

Expose one resumable workspace command through the authoritative REST/MCP service path.

### Why now / dependency

workspace.exec exposes only a final response and no completion handle; an uncertain result gives the agent no exact command to inspect.
This task occupies the exact prerequisite slot above; [README.md](README.md) owns execution order. Future capabilities named in this task must not be treated as already deployed. No partial development rollout before 489/492's coherent cutover.

## Scope

Follow the exact queue position and named prerequisites. The request-budget requirements are planned implementation scope; this specification update does not execute or advance the task.

### Scope

**Expected to change:** the starting owners above and their directly coupled tests. Public API tasks must enumerate the actual canonical registry/REST renderer consumers rather than add transport-local logic.
**May change:** adjacent exports, generated types/catalog bytes and docs required for this outcome only.
**Do not change:** unrelated UI/features, another agent's active scope, production environment resources, billing/auth trust, or other tasks' accepted evidence. Keep on-demand local app/Chromium execution and 505's completed hosted-preview removal; never recreate preview routes, metadata, flags or aliases.

### Stop condition / non-goals

Stop at resumable commands. No generic job queue, persistent shell sessions, public control tokens or guidance-token admission.
All VibeEasy development reset permission is scoped to 492/489's exact inventory; authoring or locally validating this task does not itself reset resources.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued, 2026-10-14. **Priority context:** P0. **Parent:** [493](493-agent-workspace-reliability-plan.md). **Prerequisite:** 498. **Final runtime acceptance:** [504](504-workspace-reliability-hosted-acceptance.md).

### Required context

Read parent [493](493-agent-workspace-reliability-plan.md), [configuration.md](../docs/configuration.md), task-relevant docs below and [external research rules](../docs/external-dependency-research.md).

### Current implementation / starting map

- packages/contracts/src/workspace.ts
- packages/contracts/src/ids.ts
- apps/platform/src/ide/service.ts
- apps/platform/src/ide/admitted-operations.ts
- apps/platform/src/ide/runtime.ts
- apps/platform/src/mcp/registry.ts
- apps/platform/src/mcp/model-text.ts

**Known-good pattern:** Reuse registerVibeEasyTool, canonical shared schemas and the current REST application-service registry; locate its real owner before editing rather than creating route-local behavior.
Paths are starting owners, not permission to overwrite newer correct code. New files/test selectors mentioned below are proposed owners to create only if needed. Locate actual exports/callers first.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Locked decisions / invariants

- Keep workspace.exec as command start plus bounded short wait. Return the same canonical execution identity for terminal and running results, with command status, observed exit, bounded output/cursor and source-save coverage when 485 exists.
- Add workspace.execution.inspect with optional bounded wait and output cursor, and workspace.execution.cancel. Public execution IDs follow contracts/ids.ts conventions; no native PID, lease token or provider ID is the selector.
- Expose recent/active execution identity through existing workspace.processes so a lost initial response is inspectable. Do not deduplicate arbitrary commands by argv and do not auto-relaunch after timeout/disconnect.
- Tool-level success means the inspection/start operation completed; render an unsuccessful command explicitly in both structured and content-only results. An execution error must never read like a passed test. Preserve domain versus transport errors; do not blanket-wrap as INVALID_ARGUMENT.
- Authorization, scopes, consequence classification and server validation apply identically through REST/MCP. Execution IDs are Project-scoped; inspect/cancel are usable without source preparation or an instruction receipt.
- Admission busy replies name the existing execution and next inspection action. Per-request waiting, maximum native lifetime, output bytes and retention each have one explicit canonical owner; no unexplained timeout increases.

### Bounded inspection without polling amplification

Expose 495's bounded wait and output cursor through the one REST/MCP service path using the [planned request-budget policy](../docs/configuration.md#planned-workspace-request-budgets). Distinguish the public wait bound from the lower effective runtime budget; return running/unknown and retry-after guidance when waiting ends. Do not hold a database scope during wait, restart admission, or issue internal DO polling/heartbeat calls. Each VibeEasy-owned caller has at most one outstanding inspection per execution; VibeEasy-owned polling doubles the delay for unchanged observations and stops on terminal/cancelled/error/abort. External agents receive the same explicit guidance; do not claim to enforce their request cadence. Validate non-default config and public-bound rejection/clamping. Record held duration alongside DO calls so a longer wait cannot masquerade as an unqualified cost saving. 502 teaches the flow; [529](529-workspace-request-budget-acceptance.md) and 504 accept it.

### Implementation choices delegated to the agent

Choose narrow helper names, exact local file extraction and test placement after inspecting current code. These choices cannot change the locked product semantics, revive retired APIs, retain legacy modes or create a second authority. No speculative provider/platform migration.

### External research questions

Revalidate 493's official source links against the exact installed SDK/runtime/image before coding. Record: dependency/capability; pinned version; official document/source; supported mechanism; documented guarantee versus observation; whether this task's assumption remains valid; implementation consequence.
For this task, answer specifically which observed result proves its effect or local settlement, which failure remains ambiguous, and whether the proposed operation can outlive a request or DO instance. Use the current Container API rather than SDK 0.x session APIs; never assume a request-local handle can be reused by a later request.
Do not run exploratory cloud benchmarks to decide architecture. Implement the agreed invariant and use the smallest meaningful proof.

### Engineering proof obligations

Run shared-schema rejection and real supported MCP wire/content-only calls. No result may claim tested/saved/Live solely because command submission succeeded. 504 owns hosted two-request/lost-response evidence.

## Behavior and acceptance

- [x] AC1: REST/MCP start, inspect and cancel share a Project-scoped execution identity and bounded cursor output; a running result can be resumed and command failure is explicit without automatic relaunch. Every locked decision and named milestone remains required.
- [x] AC2: Every failure-table row has its required behavior and actual focused evidence; unknown outcomes are not treated as success or automatically replayed.
- [x] AC3: Authorization, generation/race checks, bounds, targeted redaction and configuration ownership remain enforced at their owning boundary.
- [x] AC4: Meaningful existing assertions are retained or have an explicit supersession/replacement map; no new success-by-skip or mock-as-provider claim.
- [x] AC5: Obsolete code/aliases and task-owned contradictory instructions are removed; active docs describe only the behavior actually implemented.
- [x] AC6: Focused/affected and required final deterministic checks pass; hosted/host evidence is accurately identified as passed, failed or assigned to 490/504.
- [x] AC7: Exact candidate, deviations, follow-ups and cleanup are recorded without expanding completed/in-flight work.

- [x] AC8: Start/inspect use the canonical wait/cursor/retry policy with no hidden DO polling or replay; REST and MCP expose the same effective bounds and meaningful terminal/unknown results.

| Request-budget scenario / AC8 | Required result | Proof boundary |
| --- | --- | --- |
| A quiet long command exceeds the short response wait; inspect with zero/default/maximum wait, lose a response and resume by cursor | Start/inspect use the canonical wait/cursor/retry policy with no hidden DO polling or replay; REST and MCP expose the same effective bounds and meaningful terminal/unknown results. | 499 shared schema/service/REST/MCP tests over 495 native wait; 529 request counts, 504 hosted |

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure / recovery cases

| Condition | Required behavior |
| --- | --- |
| HTTP/MCP wait ends while process runs | Return or later discover the same running execution; no cancellation or replay implied. |
| Foreign Project/execution selector | Deny before native lookup/effects. |
| Known nonzero/timeout terminal result | Truthful unsuccessful command output with retained partial files. |
| Lost start response without execution ID at client | Use authorized recent execution evidence correlated to request; ambiguity remains explicit, never guessed by command text. |

## Implementation plan

After each milestone, run its relevant focused cases, record AC evidence and review scope drift before proceeding.

### Milestone 1 — Define canonical execution contracts

**Deliverable / implementation:** Extend existing workspace schemas/types and public IDs; specify terminal/running discrimination, cursors, cancellation and unknown outcomes. Inventory modern/legacy/content-only consumers and typed REST registry.

### Milestone 2 — Wire services and transports

**Deliverable / implementation:** Connect 495's receipt-backed operations through one service and runtime port. Register tools/routes and render useful model text. Replace synchronous-only assumptions in callers; no old response alias or secondary exec endpoint.

### Milestone 3 — Prove complete client journeys

**Deliverable / implementation:** Start a held command, inspect across requests, cancel it, read bounded output and run a subsequent command. Inject lost start/finish responses and verify inspection instead of duplicate launch.

## Removal and documentation

### Documentation impact

Update [configuration.md](../docs/configuration.md#planned-workspace-request-budgets) with the implemented field names, defaults, units, validation and consumers for this task. The section is a planned contract until its owners implement it.

- docs/agent-interface.md
- docs/code-architecture.md

Change active documentation in the same implementation diff as the owning behavior; do not advertise pending children as deployed. Repair links instead of archiving obsolete feature instructions.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Tests and verification ladder

From the repository root, with the documented native/DB/runtime prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit src/mcp/tools.test.ts src/mcp/model-text.test.ts
corepack pnpm --filter @vibeeasy/platform test:worker tests/runtime/http.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/command-lifecycle.runtime.test.ts
```

### Verification discipline

Verify actual nonzero runner discovery; proposed paths are not proof. Task 504 owns hosted execution/recovery and 490 owns source/release acceptance. A renamed selector retains the same assertions.

Follow docs/debugging.md: capture actual serving revision, first failure, owning clock, elapsed phase, awaited invariant and cheapest falsifiable check. No timeout increase when the cause is unknown; the 66.9-second incident is not evidence for changing the current 120-second command policy. Before costly runs record why narrower proof is insufficient, resource owner and cleanup. Remove debug residues and rerun affected proof after cleanup.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`499-resumable-workspace-exec`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

Update parent 493’s case ledger and queue only after the owned criteria and required gates are proven; preserve external acceptance with its exact owner.

### Local implementation record — 2026-10-17

Candidate: `main` from `9d882b02` (`origin/main` at admission); no staged, unstaged, untracked or divergent task work at admission. Predecessor 498 was complete in the task and queue. This task changes only the command API, coupled consumers/tests and current documentation. No cloud service, hosted fixture, migration or deployment was changed.

| Acceptance / failure case | Owner and local result | Remaining proof |
| --- | --- | --- |
| AC1, AC8: start, running receipt, bounded inspect and exact cancel through REST/MCP | Shared `WorkspaceExecResult` and input schemas, Project-qualified `exe_` ID, one `HeadlessIdeService`/`AdmittedIdeOperations` path, REST registry and MCP tools; `execution.test.ts`, `http.test.ts`, `tools.test.ts`, `model-text.test.ts`, contract tests and native lifecycle pass. Start calls native `startCommand` once. Inspection uses one DO fetch per call, without a server polling loop, and receives the native 495 wait/cursor cap. | 504 hosted two-request/cancel and 529 integrated request/duration acceptance. |
| AC2: wait expiry, lost reply, nonzero/timeout, busy, foreign selector | Running/unknown returns the same execution ID and retry guidance; `workspace.processes` projects the last exact ID for lost-start reconciliation. No argv matching or automatic replay. Nonzero/timeout command status and exit are rendered as unsuccessful in both MCP content and structured results. Busy details contain the existing public ID. Foreign Project ID is denied before native inspect/cancel. Unit, HTTP/MCP, PostgreSQL and native checks pass. | 504 hosted lost-response, timeout and recovery journeys. |
| AC3: trust, race, bounds | Project membership and scopes precede runtime use; inspect/cancel do not hydrate or mutate source. Existing native generation/ownership guard remains authoritative. Public wait accepts 0–30,000 ms, defaults to 1,000 ms; native effective maximum remains `RuntimeConfig.workspace.commandInspectionWaitMs` (10,000 ms by default) with deadline headroom. Cursors accept 0–1 MiB and actual output budget is enforced natively. Output remains bounded, errors preserve causes and public serialization uses existing redaction. Schema rejection, REST scope, Project isolation and native cases pass. | 529 method-count and held-duration comparison; 504 provider proof. |
| AC4–AC5: callers and documentation | Existing synchronous command assertions were changed to explicit terminal `command_status`; cloud fixture inspection accumulates cursor output sequentially and doubles unchanged delay to 10,000 ms, with no replay. AX guard, client and fixture recognize the new tools and result. Obsolete public `timed_out` response was removed; native synchronous private test helper retains its separate result schema. Agent interface, architecture, code architecture and configuration now describe current behavior and name later owners. | Cloud test selectors are compile/local-fake evidence only. |
| AC6–AC7: verification, cleanup and delivery | Focused shared contract, platform service/REST/MCP, workerd HTTP, PostgreSQL integration, AX/cloud-fake and native image tests passed. Fresh `corepack pnpm check --force --summarize` passed 32/32 tasks, zero cached, on the completed executable candidate; platform unit 668/668, PostgreSQL integration 521/521, root 390/390. Native fixture reported zero owned Docker residue. | 490 retains source/release acceptance; 504 retains hosted reliability; 529 retains integrated request budgets. |

The installed `@cloudflare/sandbox@1.0.0`, Wrangler `4.147.0`, compatibility date `2026-09-21`, MCP server `2.0.0`, and local native image `sha256:b48834f96878957294b11885eedc5b8118796598fa5267f7b949b50fac163246` were inspected. Current official [Container API](https://developers.cloudflare.com/containers/api/durable-object-container/), [Sandbox background commands](https://developers.cloudflare.com/sandbox/commands/run-background-processes/), [command migration](https://developers.cloudflare.com/sandbox/sdk/migrate/commands/), [Sandbox lifetime](https://developers.cloudflare.com/sandbox/concepts/lifetime/), and [MCP tools](https://modelcontextprotocol.io/specification/2025-06-18/server/tools) preserve the assumption: a started process can outlive its request and a later request cannot reuse a request-local process handle. Native receipt/namespace observation proves local settlement; a lost transport response or unknown external effect remains ambiguous. The public ID maps to that durable native receipt; cancellation targets it, not a PID. Local tests observe this implementation on the pinned image; provider and deployment guarantees are assigned to 504.

Request accounting for this candidate: each inspection enters `ProjectSandbox` once via direct RPC for zero wait or once via `/private/command-wait` for a positive wait. The latter holds for at most the lower of requested 30,000 ms, configured 10,000 ms and remaining deadline minus 1,000 ms headroom; a longer held request is not counted as a cost saving. The native 495 observer cap of two returns saturated evidence with 1,000 ms retry guidance. The cloud test client has at most one outstanding inspect per execution, doubles unchanged delay from 1,000 to 10,000 ms, and stops on terminal/error or its command deadline. 529 owns measured integrated counts and held-duration acceptance; no hosted billing inference is made here.

Design review: the public selector contains only an opaque native receipt UUID plus Project identity; membership is checked before decoding and before the native lookup. REST and MCP reuse the same service, result schema and error taxonomy. Start persists/adopts a native receipt before customer execution, while inspect/cancel are independent observations on the existing receipt. No database transaction spans provider waiting, no new resource owner or transport-local command state was added, and old callers were migrated without a legacy public alias. An unreturned start may still have run; processes/inspect is the recovery path and an ambiguous external effect is never declared rolled back. Command output and stderr remain bounded and are not copied into task evidence.

Final local proof: contracts manifest/workspace 22/22; focused service/REST/MCP 70/70 before the additional timeout wording regression, then MCP tools 38/38; workerd HTTP 6/6; native command lifecycle 4/4 on the image above with zero owned container residue; affected PostgreSQL suites passed individually, including MCP regression 27/27 and MCP discovery 2/2. AX and offline cloud fixture tests passed 18/18. The fresh final root gate passed 32/32 tasks with no cached task (`/tmp/task499-check-delivery.log`), including platform unit 668/668, PostgreSQL integration 521/521 and root 390/390; `git diff --check` passed. No hosted/cloud suite was run. The first full attempt exposed a five-byte MCP discovery overflow; the next exposed required AX instruction phrases; both focused discovery/content checks now pass. A later full attempt exposed a tooling compiler import from a task-owned native test helper into Worker-only runtime types; removing that broad import restored focused tooling typecheck and the final full gate. No timeout or assertion was raised or weakened to conceal either failure.

The final source review found no retained public `timed_out` alias, secondary execution endpoint, command-text identity guess or obsolete synchronous caller. Focused fake/fixture checks prove local contract behavior only; 504's hosted two-request and lost-response case ledger, 529's integrated method/duration measurement and 490's source/release acceptance remain their exact owners. **Open questions: none.**
