# Task 462 — Diagnose Saved-Source Stream Failures at Their Origin

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 461. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Retain source-download failure evidence before and after HTTP headers are sent. One authenticated immutable archive read/stream boundary. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** Control-panel source archive HTTP route → ProjectSourceArchiveService → SourceBackupStore R2 body → response stream. Reuse request telemetry/canonical errors and no-wake archive ownership.

**State, trust and configuration:** Verified checkpoint metadata and Project authorization own the archive selection. Stream success requires exact expected bytes, not only R2 get success. Cancellation is expected; provider read/integrity failure is distinct. Do not buffer/tee archive source for diagnosis; maintain existing backpressure and size checks.

**Applicable rule → owner → proof:** Stream error fidelity → source-archive service/store/HTTP owner → a real late-read failure produces protected cause/correlation even though HTTP status can no longer change. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Retain source-download failure evidence before and after HTTP headers are sent. Current generic replacements conceal whether checkpoint lookup, R2 get, stream read or integrity failed; late stream errors bypass ordinary request throw handlers. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`code-architecture.md`](../docs/code-architecture.md), [`configuration.md`](../docs/configuration.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/projects/source-archive.ts` — currentCheckpoint catch.
- `apps/platform/src/sandbox/source-backup-store.ts` — open/get/pull/cancel/verify.
- `apps/platform/src/http/control-panel-source-archive.ts` — request/response ownership and headers.
- `apps/platform/tests/integration/source-archive.integration.test.ts` and `apps/platform/tests/runtime/source-archive.runtime.test.ts` — existing archive proof.

**Confirmed gap at the planning baseline:** Checkpoint lookup and R2 get replace the original exception; pull catches replace stream errors with a fixed transfer label. A failure after Response creation has no accountable source capture at the ordinary onError boundary. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Preserve source ownership/integrity/no-store and zero workspace wake/provider mutation.
- Keep client abort/normal cancellation distinct from provider transport failure; best-effort release failures must not replace the primary.
- Do not attempt a second HTTP problem body after archive headers; retain correlation established before streaming and capture late failure privately.
- No archive bytes, paths, filenames, contents or signed storage URLs in general diagnostics.

**Expected to change:** source-archive.ts, source-backup-store.ts and control-panel-source-archive.ts. **May change:** the existing private archive-reader/capture callback shape and safe correlation response header handling. **Do not change:** archive format, source storage model, download size increase, new public debug endpoint, automatic stream restart. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Official R2 API returns a ReadableStream; fetching metadata is not complete transfer. Verify current Workers stream/disconnect lifetime and existing execution context retention. Identify how late capture flush remains bounded and does not require keeping a source stream alive after cancellation. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Preserve lookup and stream-origin causes

1. Retain the actual checkpoint/R2 lookup exception when mapping to source.unavailable; distinguish verified missing metadata/object from inspection failure.
2. Install accountable stream-owner capture for pull/read/integrity failure with a reference established before headers where needed.
3. Preserve primary plus failed cancellation/release evidence without unhandled promises, double capture or eager archive consumption.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Prove late-failure and cancellation behavior

1. Consume the actual response stream in tests and fail it after at least one delivered chunk; inspect the resulting protected record and client-visible transfer failure.
2. Verify backpressure, bounds, integrity and reader/listener cleanup under abort/race/failure.
3. Provide the BFF/browser children a documented correlation/header contract without adding a second public DTO.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 462-A | Checkpoint lookup DB failure; R2 get rejects | Actual cause/phase retained, safe source.unavailable, no wake or mutation. |
| 462-B | Expected checkpoint/object absence or integrity mismatch | Owned reason distinct from read failure; current fail-closed contract retained. |
| 462-C | Stream fails after headers/first chunk | No fake replacement JSON; correlated protected stream-origin cause captured once. |
| 462-D | Client abort before/during read, racing stream error | Expected cancel remains distinct; one settlement and owned reader cleanup. |
| 462-E | Read failure plus cancel/release rejection | Primary survives; secondary visible as appropriate; no unhandled rejection. |
| 462-F | Large stream/successful exact archive | Existing streaming bounds/backpressure and exact source bytes unchanged; no diagnostic copy. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sandbox/source-archive.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/source-archive.integration.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.runtime.config.ts tests/runtime/source-archive.runtime.test.ts
```

A mocked rejected route call does not cover post-header failure; the actual stream must be consumed. Extend existing no-wake and privacy assertions. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 retrieves an owned archive transfer occurrence and follows its reference across the BFF; source content remains absent from artifacts. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/beta-defect-runbook.md` for late-transfer lookup; `docs/code-architecture.md` for stream capture ownership if it changes. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] Checkpoint/R2/late-read failures preserve original cause and correct phase.
- [ ] Late stream failure has retrievable correlation without invalid HTTP response replacement.
- [ ] Cancellation, partial read and cleanup races settle once without masking the primary.
- [ ] Source bytes and private archive identity remain outside diagnostic output.
- [ ] Archive authorization, integrity, backpressure, limits and no-wake behavior remain intact.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

