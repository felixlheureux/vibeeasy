# Task 445 — Return Actionable Error Causes to Authorized Tool Callers

**Status:** Complete locally — 2026-10-13; hosted proof remains 448. **Priority:** P0. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **After:** [444](444-actionable-server-sentry-events.md). **Next:** [446](446-actionable-dashboard-exceptions.md).

## Implementation record — 2026-10-13

Authoritative path: contracts errors → Platform publicError → REST adapter/MCP runner; original exceptions and PostgreSQL/coordinator state remain authoritative. Projection is read-only and does not change leases, side effects, retry admission or source fences. Reuse own-descriptor reads, targeted credential redaction, startup owner's recognized failure line, canonical safe detail schemas and request-owned Telemetry correlation. Docs impact: agent-interface.md, code-architecture.md, configuration.md, debugging.md (optional explanation/correlation and recovery guidance).

Schema decision: export PublicErrorExplanationSchema/PublicErrorExplanation and PUBLIC_ERROR_EXPLANATION_LIMITS from contracts. Optional explanation contains phase, ordered causes (message plus supported code/status/exit_code), and incomplete. Escaped JSON UTF-8 bounds: 512 bytes/message, 96 bytes/label, four causes, 4096 bytes/total; traversal eight levels, sixteen nodes, four aggregate children. Optional request_id joins existing error_id/operation_id; absence on old responses remains valid. No raw Error, stack, provider request identity, output stream or new operation handle. Older strict clients need refreshed error contracts to consume new fields.

Research: resolved official client/server SDK 2.0.0; inspected installed server mcp module output validation (isError returns before success-schema validation) and client index (likewise skips success output-schema validation for isError). Current [MCP tools specification](https://modelcontextprotocol.io/specification/2026-07-28/server/tools) distinguishes tool isError from JSON-RPC errors. Reviewed [official release notes](https://github.com/modelcontextprotocol/typescript-sdk/releases); no SDK upgrade required for this task. Retain text-only canonical JSON errors with no success-shaped structuredContent; verify modern 2026-07-28 and negotiated legacy through real SDK fixtures. No named-host wrapper behavior established locally.

Focused hypothesis: catalog-only public mapping loses preserved native/startup reasons. Initial focused run confirmed schemas and selected mapping behavior, and found foreign forbidden-cause normalization and a standalone token canary. Projection now reads the original input without mutating/wrapping it and redacts standalone credential labels; catalog code/cause construction policy remains intact.

Before integration: question is whether actual authorized REST and modern/legacy SDK calls preserve the same bounded cause and correlate with the capture owner, while denial and completed nonzero commands retain their behavior. Unit mapper proof cannot answer SDK/protocol/PostgreSQL authorization behavior. Target: existing three Platform integration files, disposable PostgreSQL Testcontainer and narrow owned runtime failure injection; no cloud/provider effects. Fixture teardown owns rows, clients, spies and database container. Run focused transport cases first, then the required three-file suite for the credible candidate.

Integration diagnosis: sandboxed preflight could not access Docker socket; authorized unsandboxed Testcontainers run reached real PostgreSQL. First fixture failure was omitted required database_enabled; corrected seed to false. Next failure was an incorrect assertion of project.not_found where existing cross-Workspace membership denial returns workspace.not_found; preserve existing semantics and explicitly suppress all 401/403/404 explanations. Modern wire cases passed. Legacy proof then found the observer accepted only application/json while the actual supported legacy transport uses text/event-stream; extend the fixture observer to parse the real finite SSE JSON-RPC data, without changing production transport. Completed nonzero commands and native infrastructure failures passed in both modes. Each next focused run addresses newly observed evidence; no reset/retry/timeouts changed.

Broad integration diagnosis: new 445 cases passed; existing rights tests compared distinct REST/MCP requests as if their new request/operation correlations must be identical. Retain full shared semantic assertions and additionally check REST body IDs against its own headers. AX instruction proof caught essential prefix text lost during compression; restored all prefix essentials and added explanation-as-data/retry guidance within the unchanged 2048-byte ceiling (2044 bytes). No test limits or recovery assertions weakened.

Before full acceptance: focused schemas/mapper/SDK tests and AX scenarios pass; affected types, architecture and docs checked. Question: does the final optional wire contract and request correlation preserve every deterministic consumer/runtime boundary? Narrow tests cannot establish all package, Worker, PostgreSQL, starter, native and build regressions. Run fresh corepack pnpm check (existing Turbo tasks have cache:false), repository/local Docker target only, no hosted deployment or customer resource. Expected cost: full existing deterministic lanes/builds; runner owns disposable Testcontainers/native fixtures and teardown. Inspect/remove only task-owned /tmp log captures afterward, audit tracked/untracked changes, then rerun focused proof on clean candidate. Task448 remains the hosted proof owner.

First full gate: 24/30 scheduled tasks succeeded, zero cached; Platform integration was 528/529 with only SDK discovery context delta failing (2069 bytes exceeds existing <2048 wire budget). The instruction text was 2044 bytes, but JSON framing adds 25. Shorten only the new explanation sentence, preserving all required first-512-byte guidance; text/wire now 2020/2045 bytes, existing budgets unchanged. Final review also identified that validating foreign detail objects directly could execute accessors; select declared own-data primitive fields before Zod, omit unsupported payload fields and bound foreign validation-field selection by the existing sixteen-node evidence budget. Add a getter-not-executed regression and retain valid exit details. Next: focused mapper/AX and actual discovery integration, then fresh full gate; no repeat without these new corrections/evidence.

Final trust review reproduced a distinct public leak when a private provider request ID was interpolated into a useful cause message (rather than only attached as private metadata). Focused native-reason regression failed on the retained identifier. Add targeted request/resource-ID assignment redaction and redact the known attached provider request ID while preserving the refusal/connection reason and real public request correlation. Extend the existing real REST/SDK native-refusal fixture with that interpolated canary. Re-run focused proof, let admitted full-gate resources settle, then run a fresh gate on this final correction. This is new concrete trust evidence, not another speculative retry of the discovery failure.

Second admitted gate settled at 25/30 tasks, zero cached; integration 529/529 passed. Platform unit additionally found two predecessor blanket-privacy assumptions: observability forbade even the useful "Sandbox failed" phrase, and preview-start's opaque standalone generation identity was exposed as a message. Update only the former to require the real reason alongside retained path/credential exclusions; treat standalone opaque hyphen/underscore identities as unavailable explanation, preserving the latter unchanged. The identifier regression also failed before its correction landed. All resources settled before final acceptance; use focused errors/observability/IDE HTTP plus actual wire cases, then fresh full gate with no further code edits during execution.

The next gate was mistakenly started before inspecting the focused result: the opaque-message rule also filtered underscore phase labels. Restricted that rule to cause messages; focused errors/observability/IDE HTTP/SDK proof now passes 118/118 and affected types pass. Stopped the premature gate through its verified native Turbo PID after the Node launcher did not forward SIGINT. It settled at 16/20 tasks, zero cached; despite launcher exit zero, this interrupted run is **not acceptance**. After the human interruption/resume, verified no acceptance runners or disposable containers remain; only the pre-existing vibeeasy-postgres development container remains untouched. Final acceptance question/scope/cleanup above still applies; run a fresh complete gate on the stable correction.

## Task-size gate / goal

One outcome: a failing REST/MCP operation explains the underlying failure without discarding stable retry semantics. Two milestones across canonical contracts/mapper and actual transport consumers. No new diagnostics endpoint or raw internal error exposure.

## Engineering-quality gate

**A/B:** packages/contracts/src/errors.ts → platform errors.ts publicError/restError/mcpToolError → actual REST and mcp/runner.ts/registry.ts. Reuse central capture and shared schemas.
**C:** original error remains authoritative internally. Translate once where semantic retry/outcome actually changes; compatible coded errors retain their code and approved detail. Unknown side effects stay inspect_first even when the low-level reason is clear.
**D:** authenticated Project caller receives relevant sanitized causes, not arbitrary original objects. Authorization failures reveal no other Project or provider details. Internal stacks, SQL/data, raw response bodies, credentials, signed URLs and internal provider identity remain private.
**E/F:** inspect pinned official MCP SDK and current protocol behavior, including isError and output schemas. Content-only hosts must get the same useful explanation. Public diagnostic text/chain byte bounds belong to contracts, not duplicated transport constants.
**G:** shared schema → independent input/output serialization checks and compatibility; real REST/modern/legacy MCP → content and structured behavior; error-ID correlation → actual protected diagnostic owner. No UI/Form change.

## Context / problem

Read AGENTS.md, docs/{README,agent-interface,code-architecture,configuration,testing,debugging}.md, 441/442 and TEMPLATE.md. Inspect canonical errors, errors.ts tests, mcp/{runner,registry,model-text,tools.test}.ts and current protocol/integration fixtures.

publicError currently returns catalog detail even when a precise underlying failure exists. mcpToolError provides that JSON only in text with isError. The reported INVALID_ARGUMENT host wrapper is not generated here; identify which boundary adds it before blaming or changing SDK behavior.

## Implementation playbook

### Milestone 1 — one bounded actionable public projection

Keep code, retry, next_action and correlation; add a canonical optional diagnostic explanation with phase and ordered sanitized cause messages/original codes where useful. Use known owned failure metadata and vetted projections from 442/443. Preserve exact nonsecret failure wording where possible; do not replace every unknown reason with another generic sentence or expose all provider fields.

Expose relevant exit status/failed command stage and Project-relative source location for developer-actionable failures. Missing evidence is explicitly unavailable, not an invented cause. Preserve original Error objects internally and avoid wrapper-on-wrapper normalization solely to render results. Retain existing successful command nonzero-exit/output contract: do not turn every failed test into an infrastructure exception.

### Milestone 2 — wire and prove actual transport behavior

Make REST and modern/legacy MCP carry the same explanation through real SDK serialization and content-only fallback. If structuredContent is used for errors, verify pinned SDK/protocol compatibility with success output schemas; do not assume host-generated INVALID_ARGUMENT will disappear. Keep domain/tool execution failure distinct from JSON-RPC argument validation and protocol failure.

Include operation/request correlation available at the real owner so an error can be found without guessing a time window. Do not fabricate durable operation handles or imply a returned unknown error is pending. Update actual guide/debugging text and downstream schema consumers.

## Verification / recovery

Run existing focused contracts/errors and Platform errors/MCP tests with verified selectors, then actual modern/legacy/content-only SDK and REST integration fixtures. Assert a synthetic missing module or native refusal retains its specific cause/phase; nested unknown preserves inspect_first; cross-Project denial stays opaque; canaries never appear. Verify the tool text itself before attributing host-specific wrappers. Named-host observation belongs to 448.

Focused → affected types/contracts/architecture/docs → fresh corepack pnpm check. No new MCP server service or generic workflow framework.


## Contract decisions and ordered transport work

Follow the [parent evidence contract](441-actionable-error-diagnostics-plan.md#mandatory-handoff-and-completion-evidence). Expected owners: packages/contracts/src/errors.ts; apps/platform/src/errors.ts publicError/restError/mcpToolError; http/api.ts error adapter and mcp/{runner,registry,model-text}.ts. Change a consumer only when required to carry/validate this same canonical error projection.

Before milestone 1, record the chosen shared schema/export, optional fields, total/individual byte bounds and old/new response compatibility. Field names are implementation choices under the current contracts; the required meaning is locked. Keep code/title/detail/retry/next_action and real correlation. Include phase, ordered useful cause text and relevant original code/exit/status only when supported by owned evidence. Do not put internal provider request IDs or stacks into a public field simply because442 retains them privately.

1. Trace representative errors from the application owner to both transports. Identify normalization that discards a cause before publicError runs, including already-coded errors. Fix evidence preservation through that path without exposing raw provider objects or wrapping merely to rename.
2. Build one public projection from selected safe failure metadata. It must retain the concrete nonsecret explanation, not rephrase all causes into the catalog sentence. Redact credential substrings and avoid SQL values/body dumps/source snippets. A Project-relative source location is allowed only when it belongs to the authorized caller's development failure.
3. Preserve the difference between a known cause and a known outcome. “Provider connection closed” can coexist with unknown execution outcome and inspect_first. A source-continuity blocker remains fenced; the response cannot tell an agent to reset, force-save, re-release or assume missing source was lost.
4. Use actual available request/error/operation identifiers. An operation_id is not automatically a pollable durable handle. If preparation returned unknown with no handle, do not invent a running job or completion time. Missing cause/phase must remain absent or explicitly unavailable according to the shared schema.
5. Apply the canonical error schema to REST serialization and actual MCP tool failure results. Verify the resolved MCP SDK output-schema rules before adding structuredContent to an isError response. Keep the text content useful for hosts that consume only content. Do not expose an invalid success-shaped object just to satisfy a success output schema.
6. Compare the raw VibeEasy result and the actual SDK/host result. Record separately domain code, tool isError, transport HTTP/JSON-RPC result, and any host wrapper. Only change the boundary VibeEasy owns; a host-added INVALID_ARGUMENT label does not establish invalid tool arguments or erase the underlying cause.
7. Preserve ordinary workspace.exec nonzero-exit results and output limits. A test command exiting1 with a completed CommandResult remains that successful tool execution result unless its established contract says otherwise; this task must not convert normal development feedback into infrastructure exceptions.

Milestone 1 exits on canonical projection/bounds/recovery proof. Milestone 2 exits when the actual REST and supported SDK protocol fixtures return that explanation. A direct mapper unit test is insufficient transport proof.

## Required case matrix

| ID | Fixture / boundary | Required observed proof |
| --- | --- | --- |
| 445-A | Authorized developer-actionable missing-module/native-refusal cause | REST parsed error and MCP actual text both retain distinctive reason, phase and supported code/status; catalog/retry metadata and correlation still present |
| 445-B | Deep semantic wrapper around provider disconnect after possible execution | Specific nonsecret reason retained while outcome stays unknown and retry stays inspect_first; no fabricated operation/completion handle |
| 445-C | Source-continuity/recovery blocker | Precise safe reason visible where known; no automatic-save/reset/release advice; source fence and existing next_action semantics unchanged |
| 445-D | Already-coded error, non-Error record, no cause and truncated chain | Same canonical bounds/selection; compatible code retained; unsupported/missing facts not invented; truncation honest; valid old response lacking optional fields still parses |
| 445-E | Cross-Project/unauthorized request and useful authorized message containing canaries | Denial reveals no other Project existence/evidence; authorized reason survives targeted redaction; no secrets, internal stack/SQL/provider dump or unrelated identity |
| 445-F | Real REST and modern/legacy MCP fixture plus text-only consumer | Actual wire/SDK-decoded response validates; isError remains a tool failure rather than accidental protocol/schema failure; explanation usable without structuredContent |
| 445-G | Actual malformed arguments/protocol failure versus handled domain failure | Distinct protocol/tool/domain behavior retained; host wrapper attribution based on observed layer; no test assumption that VibeEasy itself emits INVALID_ARGUMENT |
| 445-H | Ordinary command exits nonzero; separate actual infrastructure exception | Command result/exit/output contract unchanged for the former; actionable error for the latter; neither HTTP 200 nor absence of a thrown client exception falsely proves successful tool work |

## Verified runner map and handoff

The current selectors are packages/contracts/tests/errors.test.ts, Platform src/errors.test.ts, src/mcp/tools.test.ts and src/mcp/model-text.test.ts. Use the current @vibeeasy/contracts and @vibeeasy/platform runners below.

Actual transport fixtures include tests/integration/http.integration.test.ts, mcp-contract-regression.integration.test.ts and mcp-auth.integration.test.ts under apps/platform/vitest.integration.config.ts. Select the cases that exercise the changed error path and current protocol versions. For example, from repository root:

~~~sh
corepack pnpm --filter @vibeeasy/contracts exec vitest run --config vitest.config.ts tests/errors.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/errors.test.ts src/mcp/tools.test.ts src/mcp/model-text.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/http.integration.test.ts tests/integration/mcp-contract-regression.integration.test.ts tests/integration/mcp-auth.integration.test.ts
~~~

Because this changes agent-visible error results, also extend the existing deterministic AX recovery/continuation fixture to assert the new useful text and unchanged safe next action. Reuse evals/ax/scenarios/{invalid-arg-recovery,manual-project-continuation}.ts and the real public MCP harness; do not hard-code the desired server message into a fake agent result. Current focused commands are:

~~~sh
corepack pnpm eval:ax invalid-arg-recovery --json
corepack pnpm eval:ax manual-project-continuation --json
~~~

Record selected scenario counts, retained content and unsafe-retry assertions. This proves scripted contract/recovery behavior, not model reasoning or hosted-client rendering.

Check fixture prerequisites and selected assertions first. If existing tests never reach a real SDK error result, add that focused case in the existing fixture. Do not present a hand-built object or mocked SDK client as transport evidence.

Handoff includes 445-A–H mapping; schema/export and bounded sample payload; actual REST status/headers/body; actual MCP text/structured result; protocol versions and resolved SDK; authorization/redaction and unknown-outcome proof. 448 owns observation in a named supported host. Explicitly report any host behavior not established here.

## Acceptance criteria

- [x] Authorized REST/MCP failures include a useful sanitized underlying explanation and phase/code where known. **Proof: 445-A/D.**
- [x] Stable public code/retry/next_action, source fences and unknown-outcome semantics remain correct. **Proof: 445-B/C/H.**
- [x] One canonical schema/mapper owns both transports and safe missing-field compatibility. **Proof: 445-D/F.**
- [x] Actual SDK/content-only output retains the explanation; host/protocol/domain errors are accurately distinguished. **Proof: 445-F/G.**
- [x] Correlation is usable and secrets, raw dumps, internal stacks and unrelated Project data remain excluded. **Proof: 445-E.**
- [x] Focused/protocol/integration and fresh deterministic proof plus implemented docs pass. **Proof: 445-A–H.**

## Completion / handoff

Implemented: one optional bounded explanation in canonical public errors, original-input projection without changing exceptions or retry semantics, data-only approved foreign details, and real request/operation correlation at REST/MCP capture owners. Successful command results remain unchanged. No UI, provider operation, database migration, deployment, new endpoint or diagnostic store.

Engineering evidence: reuse contracts → publicError → REST/MCP; original exceptions and existing PostgreSQL/coordinator admission stay authoritative. Projection has no side effects or retry admission; source fences and unknown outcomes retain inspect_first. Public limits belong to contracts, not transport constants/environment variables. Own-descriptor selection, bounded traversal and targeted redaction exclude getters, arbitrary objects, private provider identity, internal paths/stacks, SQL/body dumps and credentials while retaining positive explanations. No success-shaped structuredContent or duplicated transport serializer.

| Case | Observed proof owner |
| --- | --- |
| 445-A | errors.test.ts native status/code/exit and recognized missing-module/source path; actual authorized REST and modern/legacy SDK workspace.read retain both distinctive reasons/phase |
| 445-B | nested wrapper unit + actual transport disconnect; specific reason coexists with inspect_first and existing next_action, without invented job/completion handles; AX inspects status rather than replaying |
| 445-C | source-continuity unit + actual REST/SDK failure + manual continuation AX; known safe reason survives and no reset/save/release is admitted |
| 445-D | contracts JSON input/output compatibility and escaped UTF-8 bounds; mapper foreign coded record/details, no evidence, depth/cycle/aggregate truncation and getter exclusion |
| 445-E | actual foreign-Workspace PostgreSQL authorization returns opaque workspace.not_found, REST 404, zero runtime read calls; useful native cause retains targeted credential/provider-ID redaction; private capture events match public correlation |
| 445-F | official SDK2.0.0 discovers success schemas, then decodes modern2026-07-28 JSON and legacy2025-11-25 SSE tool failures; canonical text parses without structuredContent, HTTP200/result.isError:true with no JSON-RPC error |
| 445-G | actual missing path is SDK input-validation isError text, distinct from canonical domain JSON; unknown tool rejects with JSON-RPC code-32602; raw domain tool text contains no INVALID_ARGUMENT; named-host attribution remains448 |
| 445-H | REST200 and both SDK modes retain completed CommandResult exit1/stdout/stderr with no tool error; separate injected native infrastructure exception produces actionable isError |

Tests: contracts focused16/16; Platform errors/observability/IDE HTTP/tools/model-text118/118; actual REST/MCP/Auth/instructions integration40/40 (required three files36/36 plus discovery4/4); AX root26/26. Explicit invalid-arg-recovery and manual-project-continuation each select1 scenario, pass with4 calls and0 unsafe retries; recovery uses real public MCP text from owned runtime failure injection, not fabricated agent output. Fresh stable-candidate corepack pnpm check passed **32/32 tasks, zero cached**, in4m3.221s; earlier failed/interrupted attempts remain recorded above and do not count as acceptance.

Wire example (synthetic IDs and failure; actual wire fixtures independently assert status/headers/capture correlation): previously the envelope supplied catalog code/title/detail/retry/next_action/error_id only. It now additionally supplies request_id/operation_id and:

~~~json
{
  "code": "execution.outcome_unknown",
  "title": "Command outcome unknown",
  "detail": "The command may have run. Inspect workspace state before retrying side-effectful work.",
  "retry": "inspect_first",
  "next_action": "inspect_workspace_before_retry",
  "error_id": "err_fixture",
  "request_id": "req_fixture",
  "operation_id": "operation_fixture",
  "explanation": {
    "phase": "native.supervisor.launch",
    "causes": [{
      "message": "Native execution refused: connection closed token=[REDACTED] request_id=[internal identifier]",
      "code": "EPIPE",
      "status": 503,
      "exit_code": 7
    }],
    "incomplete": false
  }
}
~~~

REST adds problem type/status (504 for this unknown outcome), application/problem+json and real Request-Id/Operation-Id headers. Actual known-refusal/missing-module fixtures return503, source fence409; MCP returns HTTP200 with isError:true and canonical JSON text, no structuredContent. A provider status does not replace semantic REST status or establish execution outcome.

Research: installed official client/server2.0.0 source and current official tools specification/release notes (linked above) establish the chosen error/success-schema boundary; actual modern/legacy SDK fixtures prove emitted content. Provider/cloud/host evidence: no hosted deployment, Sentry ingestion, Cloudflare retrieval or supported-host rendering claimed;448 owns those observations. No assumption that a host-added INVALID_ARGUMENT wrapper disappears.

Docs impact: updated agent-interface.md, code-architecture.md, configuration.md, debugging.md and testing.md for the implemented explanation, correlation, safety/bounds and proof boundary; server guidance retains all essential prefix semantics and existing text/wire budgets. Deviations: preserve legacy SSE and text-only tool failures; select approved foreign detail fields rather than passing original objects into Zod. Follow-ups intentionally not done:446 dashboard,447 background causes,448 hosted acceptance and unrelated performance/browser work.

Debug residues: task-owned temporary validation captures are removed after preserving this redacted failure/acceptance record; no temporary probes, routes, bypasses or debug config. Disposable fixtures/clients settle through their owners; the pre-existing local development PostgreSQL container is retained untouched. Ordinary generated build/type/test-runner artifacts remain under existing repository ownership. Focused proof and docs are rerun after cleanup; no unresolved task-owned resources.

## Stop / report

Stop at actionable tool responses. No operator-only tool, new log store, retry workaround, public raw-error bypass or frontend redesign. Report TEMPLATE fields, sample before/after synthetic payloads, actual host/protocol limits, redaction/positive evidence and debug residues.

