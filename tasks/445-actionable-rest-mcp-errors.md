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

Read AGENTS.md, docs/{README,agent-interface,code-architecture,configuration,testing,debugging}.md,441/442 and TEMPLATE.md. Inspect canonical errors, errors.ts tests, mcp/{runner,registry,model-text,tools.test}.ts and current protocol/integration fixtures.

publicError currently returns catalog detail even when a precise underlying failure exists. mcpToolError provides that JSON only in text with isError. The reported INVALID_ARGUMENT host wrapper is not generated here; identify which boundary adds it before blaming or changing SDK behavior.

## Implementation playbook

### Milestone 1 — one bounded actionable public projection

Keep code, retry, next_action and correlation; add a canonical optional diagnostic explanation with phase and ordered sanitized cause messages/original codes where useful. Use known owned failure metadata and vetted projections from442/443. Preserve exact nonsecret failure wording where possible; do not replace every unknown reason with another generic sentence or expose all provider fields.

Expose relevant exit status/failed command stage and Project-relative source location for developer-actionable failures. Missing evidence is explicitly unavailable, not an invented cause. Preserve original Error objects internally and avoid wrapper-on-wrapper normalization solely to render results. Retain existing successful command nonzero-exit/output contract: do not turn every failed test into an infrastructure exception.

### Milestone 2 — wire and prove actual transport behavior

Make REST and modern/legacy MCP carry the same explanation through real SDK serialization and content-only fallback. If structuredContent is used for errors, verify pinned SDK/protocol compatibility with success output schemas; do not assume host-generated INVALID_ARGUMENT will disappear. Keep domain/tool execution failure distinct from JSON-RPC argument validation and protocol failure.

Include operation/request correlation available at the real owner so an error can be found without guessing a time window. Do not fabricate durable operation handles or imply a returned unknown error is pending. Update actual guide/debugging text and downstream schema consumers.

## Verification / recovery

Run existing focused contracts/errors and Platform errors/MCP tests with verified selectors, then actual modern/legacy/content-only SDK and REST integration fixtures. Assert a synthetic missing module or native refusal retains its specific cause/phase; nested unknown preserves inspect_first; cross-Project denial stays opaque; canaries never appear. Verify the tool text itself before attributing host-specific wrappers. Named-host observation belongs to448.

Focused → affected types/contracts/architecture/docs → fresh corepack pnpm check. No new MCP server service or generic workflow framework.

## Acceptance criteria

- [ ] Authorized REST/MCP failures include a useful sanitized underlying explanation and phase/code where known.
- [ ] Stable public code/retry/next_action, source fences and unknown-outcome semantics remain correct.
- [ ] One canonical schema/mapper owns both transports and safe missing-field compatibility.
- [ ] Actual SDK/content-only output retains the explanation; host/protocol/domain errors are accurately distinguished.
- [ ] Correlation is usable and secrets, raw dumps, internal stacks and unrelated Project data remain excluded.
- [ ] Focused/protocol/integration and fresh deterministic proof plus implemented docs pass.

## Stop / report

Stop at actionable tool responses. No operator-only tool, new log store, retry workaround, public raw-error bypass or frontend redesign. Report TEMPLATE fields, sample before/after synthetic payloads, actual host/protocol limits, redaction/positive evidence and debug residues.
