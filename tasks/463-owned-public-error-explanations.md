# Task 463 — Explain Owned Failure Reasons in REST and MCP

**Status:** Complete locally (2026-10-14); matching hosted tool/private-event evidence remains with 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 462; consumes the preserved upstream causes. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Expose actionable owned failure reasons through the existing authorized public error mapper. One canonical public explanation selection boundary and actual REST/MCP consumers. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** VibeEasyError/owned diagnostic reason → errors.ts publicExplanation/problem mapping → REST ProblemDetails or MCP text/structured result. Reuse canonical contracts and Task 445 wire behavior.

**State, trust and configuration:** Stable code/retry/next_action stays independent of human wording. An owned internal reason may map to safe text only in the authorized operation context; provider/customer messages never set authorization or retry. Keep existing text bounds, omitted/partial semantics and credential redaction.

**Applicable rule → owner → proof:** Canonical shared schema → `packages/contracts/src/errors.ts` and Platform mapper → actual decoded REST, modern MCP and legacy/text output agree; unauthorized callers see no Project-private evidence. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Expose actionable owned failure reasons through the existing authorized public error mapper. The current punctuation-based filter drops useful controlled reasons such as source-preserving recovery blocked and lease completion unconfirmed. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`agent-interface.md`](../docs/agent-interface.md), [`code-architecture.md`](../docs/code-architecture.md), [`architecture.md`](../docs/architecture.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/errors.ts` — publicExplanation and semantic error wrapping.
- `packages/contracts/src/errors.ts` — canonical public schema/retry definitions.
- `apps/platform/src/mcp/registry.ts` / `model-text.ts` — actual tool results.
- `apps/platform/src/http/api.ts` — REST terminal mapping.
- `apps/platform/src/errors.test.ts` / `mcp/model-text.test.ts` — retained Task 445 proof.

**Confirmed gap at the planning baseline:** A message-only value without whitespace and containing underscore/hyphen is omitted wholesale, including VibeEasy-owned controlled reasons. Simply removing the filter would expose arbitrary opaque/provider values. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Use an explicit owned reason-to-explanation mapping or current equivalent typed owner; do not globally expose arbitrary exception text.
- Explain what failed, phase and safe next action without claiming a root cause beyond evidence. Unknown execution/continuity remains unknown.
- Preserve schema/code/retry compatibility and include actionable content in actual model-visible text, not only hidden structured fields.
- No caller may obtain Project-specific detail before authorization.

**Expected to change:** errors.ts and existing error/model-text/wire tests. **May change:** canonical contracts only if the existing public shape cannot express required safe evidence; then update all actual consumers. **Do not change:** new taxonomy per transport, raw stacks/provider IDs/SQL/source, host-specific protocol hack or public operator log access. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Recheck installed MCP 2.0.0 and negotiated protocol behavior against official tools/error documentation. Tool execution failures use isError with useful content; protocol/framing errors are separate. A host's wrapper classification cannot be repaired by weakening VibeEasy's canonical payload. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Map controlled reasons to useful safe text

1. Inventory the owned reasons produced by children 451–462 and existing source/startup/deployment paths; classify which are authorized public explanations versus private only.
2. Replace blanket punctuation omission for those owned reasons with the existing canonical typed mapping seam; do not rely on a provider message pretending to be an owned key.
3. Retain meaningful phase and actual correlation alongside stable retry/action; preserve targeted redaction and explicit incompleteness.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Verify actual transport consumption

1. Exercise REST decoding and real SDK MCP tools through both supported modern/legacy compatibility paths; inspect model text as well as structuredContent.
2. Cover same-type nested errors, controlled code-only reasons, oversized text and unauthorized requests.
3. Record the expected public explanation and exact private evidence reference for each representative reason; no handwritten desired payload counts as proof.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 463-A | Owned source-preserving blocker/lease reason | Safe concrete explanation and inspect action are visible; original private evidence remains linked. |
| 463-B | Unknown provider error containing underscore/hyphen or spoofed owned wording | No uncontrolled public exposure or retry/authorization change. |
| 463-C | Same-type nested Error, truncated evidence and secret canary | Useful bounded explanation survives; secret removed; incompleteness truthful. |
| 463-D | Real REST + modern MCP + legacy/text consumer | Canonical code/phase/action/reference agree in actual decoded output. |
| 463-E | Unauthenticated/unauthorized/wrong-Project request | No private source/provider cause exposed; expected safe error unchanged. |
| 463-F | Host-added INVALID_ARGUMENT wrapper | Server wire evidence kept separate; no claim to control host rendering. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/errors.test.ts src/mcp/model-text.test.ts src/mcp/tools.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/mcp-contract-regression.integration.test.ts
```

Reuse actual SDK/protocol fixtures from Task 445. If shared schema changes, include `packages/contracts/tests/errors.test.ts` through its package runner and direct server invalid-input proof. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 retrieves an authorized actual tool response and matching private event. Its named supported-host 448-F remains explicitly human-deferred unless separately resumed. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/agent-interface.md`, `docs/code-architecture.md` and `docs/beta-defect-runbook.md` for implemented safe explanation ownership. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [x] Confirmed useful owned code-only reasons are no longer erased by generic punctuation filtering.
- [x] Only authorized typed reasons enter public explanations; provider-controlled wording cannot change semantics.
- [x] Real REST and supported MCP text/structured paths agree on code/retry/action/phase/reference.
- [x] Unknown outcome and source fences remain truthful with no blind retry advice.
- [x] Useful content and secret exclusion are both positively proved at actual transport output.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Pre-implementation record — 2026-10-14

Authoritative path: errors.ts publicExplanation → unchanged public schemas → actual
REST/modern/legacy MCP error content. Reuse canonical VibeEasyError codes as the
existing typed semantic owner for selected source fences/completion uncertainty;
select fixed human text from that owner, never infer ownership from an Error
message or provider-shaped code field. Keep the opaque punctuation filter for
untrusted/free-message reasons. No second reason taxonomy, schema or transport map.

Inventory: public typed source recovery/continuity, saved-checkpoint completion
uncertainty and Project operation ownership/outcome uncertainty carry actionable
state facts. 451–462 provider/native/maintenance/SQL/receipt/stream keys stay private
unless their existing typed public error already owns such facts. Existing startup
selected failure text remains bounded/redacted by its current owner. No new public
provider/path/archive data. Phase stays the actual known context, not guessed root
cause; stable retry/next_action/catalog semantics remain unchanged.

Research: installed MCP packages 2.0.0; current official
[2026-07-28 tools](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)
and [TypeScript SDK releases](https://github.com/modelcontextprotocol/typescript-sdk/releases),
plus current SDK/Task445 real wire fixtures. Tool execution errors use isError and
useful content, separate from JSON-RPC framing failures. Modern and 2025-11-25
legacy content-only decoding remain supported; a host-added INVALID_ARGUMENT
wrapper is outside server control. No host-specific or protocol behavior change.

Proof: owned typed error plus code-only reason, same-type nested/large/secret
causes, fake provider message/code, denial, actual authorized REST and official SDK
modern/legacy content with matching protected event. Extend current owners; preserve
Task445 failure and source-correlation assertions. Serial costly suites, focused
first then fresh full gate, owned log cleanup and focused final regression.

## Completion evidence — local candidate

Implemented one explicit mapping selected by existing actual typed VibeEasyError
state codes: recovery_required, source_continuity_unknown,
checkpoint_completion_unknown and workspace.outcome_unknown. The canonical code
is the existing trusted semantic owner; no raw message is promoted into a reason,
and no second enum/schema/provider heuristic is introduced. A provider Error or
plain coded/class-name lookalike cannot opt in. The opaque punctuation filter stays
for free-message values. Phase remains actual context, not an invented diagnosis.
Existing bounds/redaction/incomplete markers and code/retry/next_action are intact.
No producer, authorization, mutation, transport protocol or provider behavior changed.

| Case | Actual owner / proof | Product/recovery result |
| --- | --- | --- |
| 463-A | typed code-only source recovery/continuity and checkpoint/operation completion cases in errors owner, actual official SDK tool text and real authorized REST/MCP integration | useful safe reason plus existing inspect action; original internal marker remains in matching protected event |
| 463-B | actual provider Error, fake VibeEasyError name and foreign coded object with source-preserving marker | no fixed owned explanation selected, no retry/code change by wording |
| 463-C | same-type nested Error, large multibyte/credential cause and existing truncation/getter/SQL/privacy cases | useful typed and native explanation survives; bounded incomplete output, secret absent |
| 463-D | real PG REST plus SDK 2026-07-28 modern and 2025-11-25 legacy discovery/call/text-only decoding | phase, code/action and request/operation/error reference match actual capture; no hidden structured-only fix |
| 463-E | existing actual wrong-Workspace REST and both MCP calls | no runtime call or explanation before authorization; existing safe denial unchanged |
| 463-F | actual server wire result remains result.isError with content, no JSON-RPC error or INVALID_ARGUMENT | no claim to control host-added rendering; 448-F human deferral preserved in 470 |

Focused owners: vitest.config.ts src/errors.test.ts src/mcp/model-text.test.ts
src/mcp/tools.test.ts — 66/66 passed (26/4/36). Real PG
vitest.integration.config.ts tests/integration/mcp-contract-regression.integration.test.ts
— 25/25 passed, including both actual protocol generations and capture-linked wire
cases. Initial new spoof test encountered intentionally absent explanation for an
unknown provider; corrected its test-only stringify to handle absence explicitly.
TypeScript required descriptor-read code narrowing for generic instanceof; added
string/own-key checks before the fixed map lookup. No semantic or security
assertion was weakened, no expensive repeated full gate or timeout change.

Synthetic before/after: source_preserving_recovery_blocked previously contributed
no public reason; the actual authorized tool text now includes `A source-preserving
recovery barrier has not been proven` with unchanged inspect-first guidance and
matching private marker/error reference. A provider pretending to that key gets
no fixed state explanation. No raw key, source path, provider identity or stack is
added to public output. Original error/cause objects remain unchanged.

Docs: agent-interface, code-architecture and runbook describe typed ownership,
omitted evidence and lookup. No contract schema changed. Hosted actual tool/private
event retrieval remains 470; named host wrapper observation stays explicitly
human-deferred. No actual cloud resource/deployment, debug probe or bypass used.

Platform tsc, architecture (312 source files), full repository lint, docs
(15 active/466 task docs) and whitespace checks pass. Fresh full-gate question:
do all runtime/other consumers still accept the unchanged canonical shape with
additional selected text? Focused owner proof cannot substitute for required
repository acceptance. Run corepack pnpm check once serially against local
Docker/workerd with existing settings; record/remove the exact owned
/tmp/vibeeasy-task463-check.log and rerun focused clean-candidate regression.
No hosted target, deployment or provider mutation.

Fresh final corepack pnpm check: 32/32 successful, 0 cached, 3m49.877s.
All lanes passed. Removed the exact owned full-gate log after recording results;
all isolated PostgreSQL/workerd fixtures settled. No owned cloud state, debug
probe, bypass or unresolved residue remains. Post-cleanup focused mapper/model
text regression and docs checks pass before commit. CI is manual-only; no
deployment or named-host wrapper proof was performed.
