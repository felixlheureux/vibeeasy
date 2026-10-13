# Task 445 — Return Actionable Error Causes to Authorized Tool Callers

**Status:** Queued — 2026-10-13. **Priority:** P0. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **After:** [444](444-actionable-server-sentry-events.md). **Next:** [446](446-actionable-dashboard-exceptions.md).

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

- [ ] Authorized REST/MCP failures include a useful sanitized underlying explanation and phase/code where known. **Proof: 445-A/D.**
- [ ] Stable public code/retry/next_action, source fences and unknown-outcome semantics remain correct. **Proof: 445-B/C/H.**
- [ ] One canonical schema/mapper owns both transports and safe missing-field compatibility. **Proof: 445-D/F.**
- [ ] Actual SDK/content-only output retains the explanation; host/protocol/domain errors are accurately distinguished. **Proof: 445-F/G.**
- [ ] Correlation is usable and secrets, raw dumps, internal stacks and unrelated Project data remain excluded. **Proof: 445-E.**
- [ ] Focused/protocol/integration and fresh deterministic proof plus implemented docs pass. **Proof: 445-A–H.**

## Stop / report

Stop at actionable tool responses. No operator-only tool, new log store, retry workaround, public raw-error bypass or frontend redesign. Report TEMPLATE fields, sample before/after synthetic payloads, actual host/protocol limits, redaction/positive evidence and debug residues.

