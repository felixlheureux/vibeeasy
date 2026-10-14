# Task 450 — Keep Diagnostic Correlation When a Sink Fails

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 449 planning preflight. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Give one failure a stable occurrence identity independent of diagnostic sink delivery. Scope is the existing capture method and its callers' receipt interpretation. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** REST/MCP or background owner → Telemetry.capture → protected console projection and platformDefectCapture. Reuse capture-once state and existing native-origin receipt semantics.

**State, trust and configuration:** Occurrence identity is diagnostic metadata, never business truth or proof of ingestion. Per-invocation dedupe must not suppress a later independent occurrence. Keep existing bounded projections/configuration; no new timeout, queue or global cache.

**Applicable rule → owner → proof:** Error fidelity → `apps/platform/src/observability.ts` capture/WeakMap → actual console projection and Sentry callback/envelope retain the same ID despite one sink failing. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Give one failure a stable occurrence identity independent of diagnostic sink delivery. Today a working Sentry sink can receive an occurrence that the public caller cannot reference. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`beta-defect-runbook.md`](../docs/beta-defect-runbook.md), [`code-architecture.md`](../docs/code-architecture.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/observability.ts` — capture, emit status and dedupe.
- `apps/platform/src/sentry.ts` — callback/event identity consumer.
- `apps/platform/src/observability.test.ts` — console-failure cases currently expect an undefined reference.
- `apps/platform/src/sandbox/project-sandbox.ts` — native origin receipt consumer; preserve truthful `emitted` semantics.

**Confirmed gap at the planning baseline:** `capture` invokes the defect sink but returns undefined before storing capture identity when console emission fails. A second capture can allocate another ID. Native origin receipt delivery is a separate existing concern. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Allocate/reuse an occurrence reference even when a sink fails; do not label an unaccepted record emitted or ingested.
- Attempt configured sinks independently; a synchronous throw or rejected delivery must not replace the product error or create recursive capture.
- Keep source-origin reference versus terminal occurrence distinction; no global fingerprint dedupe.

**Expected to change:** observability.ts and its focused tests. **May change:** native receipt interpretation or Sentry identity handoff only if the current API conflates identity with delivery. **Do not change:** redactor replacement, new public schema, retry semantics, Sentry sampling/alert settings. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Recheck pinned Sentry 11.6.0 capture/enqueue semantics and the repository's actual envelope event-ID assignment. Which result means an ID exists, which means local emission, and which requires retrieval? Cloudflare logging/source-map delivery is not synchronous ingestion; retain separate statuses. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Separate occurrence identity from delivery

1. Trace all capture return-value and native receipt consumers; name which require an identity versus a confirmed local emit.
2. Store the request-scoped identity before sink work can fail, preserving the existing reference for the same occurrence/cause graph.
3. Represent or preserve per-sink local status through the existing seam; do not make native callers claim an origin log exists when it does not.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Prove independence and caller correlation

1. Exercise console failure with surviving defect capture, the inverse, both failing and repeated capture through a real REST/MCP response owner.
2. Replace only obsolete undefined-ID expectations with positive identity, capture-count and truthful-delivery assertions; preserve all redaction and product-outcome checks.
3. Check a new invocation still reports the same error kind independently and record a real emitted envelope/reference example.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 450-A | Console throws; Sentry path accepts locally | Public/reference ID is stable; only Sentry local acceptance is claimed; original message survives. |
| 450-B | Sentry path throws; console emits | Console occurrence remains usable; product error/response is unchanged. |
| 450-C | Both sinks fail and capture is called twice | No recursive failure, no new ID for that occurrence, no false delivered claim. |
| 450-D | Origin projection cannot emit before RPC | Caller can describe missing origin evidence truthfully; it cannot invent a searchable native receipt. |
| 450-E | Same error kind in a later invocation; oversized/cyclic cause | Later occurrence is not suppressed; existing bounded partial/redaction behavior remains. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/observability.test.ts src/sentry.test.ts src/mcp/tools.test.ts
```

Use actual serialization/response assertions; the callback spy alone is insufficient. Native receipt changes also require the existing workerd RPC regression selected from Task 443's completion ledger. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 verifies an ID from the user-visible boundary resolves to whichever configured destination actually accepted the event and does not describe local acceptance as ingestion. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/beta-defect-runbook.md` and `docs/code-architecture.md` only if identity/receipt semantics need clarification. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] Console failure no longer removes a usable occurrence reference or defeats per-invocation dedupe.
- [ ] Both sink directions preserve the product error and useful cause; no sink recursively captures itself.
- [ ] Native `emitted`/partial-origin receipts remain truthful and distinguish unavailable delivery from missing identity.
- [ ] Existing bounds, targeted redaction and later independent occurrence capture remain intact.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

