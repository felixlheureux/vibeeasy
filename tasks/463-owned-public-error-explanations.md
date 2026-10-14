# Task 463 — Explain Owned Failure Reasons in REST and MCP

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 462; consumes the preserved upstream causes. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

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

- [ ] Confirmed useful owned code-only reasons are no longer erased by generic punctuation filtering.
- [ ] Only authorized typed reasons enter public explanations; provider-controlled wording cannot change semantics.
- [ ] Real REST and supported MCP text/structured paths agree on code/retry/action/phase/reference.
- [ ] Unknown outcome and source fences remain truthful with no blind retry advice.
- [ ] Useful content and secret exclusion are both positively proved at actual transport output.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

