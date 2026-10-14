# Task 466 — Preserve Source-Conversion Worker Diagnostics

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 465. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Distinguish expected archive rejection from unexpected browser conversion failure across the Worker boundary. One private browser-worker conversion protocol and its consuming download flow. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** Source download stream/metadata → archive.ts → dedicated conversion.worker.ts → convert.ts → existing browser reporter/recovery. Reuse existing bounded conversion protocol, one-worker ownership and Task 446 safe first-party projection.

**State, trust and configuration:** Archive bytes/names/content and metadata stay private. Expected integrity/limit/unsafe/unsupported input is distinct from a codec/Worker defect. Each download owns one Worker/reader/object URL; abort and account switch terminate it. Diagnostic transfer must be small and serializable.

**Applicable rule → owner → proof:** Worker error + browser trust → conversion protocol and sole browser reporter → actual Worker failure retains safe stage/cause without posting archive data or introducing duplicate reports. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Distinguish expected archive rejection from unexpected browser conversion failure across the Worker boundary. Current conversion catches replace unexpected errors with invalid_archive/unavailable, so defects are indistinguishable from rejected user archives. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, apps/control-panel/AGENTS.md where dashboard code is involved, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`control-panel-frontend.md`](../docs/control-panel-frontend.md), [`code-architecture.md`](../docs/code-architecture.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/control-panel/src/features/projects/source-download/conversion.worker.ts` — code-only result.
- `apps/control-panel/src/features/projects/source-download/convert.ts` — catch replaces unknown codec/ZIP failure.
- `apps/control-panel/src/features/projects/source-download/archive.ts` — worker/error/messageerror/cancel handling.
- `apps/control-panel/src/features/projects/source-download/errors.ts` — current typed expected rejection.
- `apps/control-panel/src/features/projects/components/source-download.tsx` — reporting/recovery consumer.

**Confirmed gap at the planning baseline:** Unexpected conversion exceptions become the same code as invalid input; Worker error/messageerror throws a new unavailable error without safe origin metadata. Current output cannot distinguish an expected limit from a first-party conversion defect. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Keep expected integrity/limit/path/unsupported archive errors as finite safe outcomes; do not report every rejected archive to Sentry.
- Carry only a strictly validated bounded first-party diagnostic projection, phase and correlation. Never serialize archive bytes, filenames/paths, entire Error objects with arbitrary fields or parser input values.
- If a codec message can contain source content, expose the safe codec/stage/code and explicitly mark omitted detail; do not infer that arbitrary text is safe because it is an Error.
- Preserve worker termination, cancellation, byte limits, checksum verification and no partial corrupt download.

**Expected to change:** conversion.worker.ts, convert.ts, archive.ts and errors.ts. **May change:** source-download.tsx to call the sole existing reporter with the validated diagnostic. **Do not change:** archive format/library upgrade, relaxed limits/path checks, persistent source storage, new analytics/reporting service. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Verify current browser structured-clone/Error behavior and installed zip.js/fzstd error surfaces; use selected serializable fields rather than custom prototype preservation. Reuse pinned bundle/source-map proof for Worker assets. No need for new cloud APIs. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Define a bounded distinction for expected and unexpected failure

1. Enumerate current finite archive rejection codes and unexpected codec/Worker failure points.
2. Extend the private protocol minimally to carry validated safe unexpected diagnostic metadata; preserve actual cause locally before projection.
3. Keep decode/messageerror/worker boot failures separate from intentional input rejection; set explicit partial/omitted evidence when unsafe text cannot cross.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Prove real Worker handoff and resource settlement

1. Exercise the dedicated Worker with an injected first-party conversion defect and a genuinely invalid/oversized/unsafe archive fixture.
2. Consume the resulting failure through the existing download component/reporter; assert useful phase/cause and one report.
3. Race abort/account switch with Worker failure; prove termination, reader release/object-URL cleanup and no stale download or private data leakage.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 466-A | Expected checksum/limit/unsafe/unsupported archive | Finite useful rejection, no false platform defect, no partial download. |
| 466-B | Unexpected codec/ZIP exception | Safe original category/phase retained through real Worker message and browser envelope. |
| 466-C | Worker boot error or messageerror/malformed diagnostic | Useful boundary category, strict bounded validation, no arbitrary field acceptance. |
| 466-D | Secret/source canary in codec error or archive path | No archive content/name/value transmitted; useful safe reason remains with explicit omitted detail. |
| 466-E | Abort/account switch racing error and ordinary success | One termination/settlement, no stale report with private state or leaked URL; successful ZIP unchanged. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/control-panel exec vitest run --config vitest.config.ts src/features/projects/source-download/archive.test.ts src/features/projects/source-download/transport.test.ts src/features/projects/components/source-download.test.tsx
corepack pnpm --filter @vibeeasy/control-panel test:source-download-ui
```

Use the existing source-download browser/Worker fixture for the real cross-thread claim; do not present a direct convert() unit call as Worker serialization proof. Confirm script prerequisites and ports in docs/local-development.md. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** Final acceptance verifies the compiled Worker diagnostic route through an owned synthetic download; first-party assets/maps match the served release. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/control-panel-frontend.md` and `docs/beta-defect-runbook.md` for the implemented expected-rejection/Worker-defect split. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] Expected archive rejection and unexpected conversion failure remain distinct across the actual Worker.
- [ ] Safe useful origin/stage evidence reaches the sole browser reporter once.
- [ ] Strict protocol bounds and redaction exclude archive source/names/credentials; omissions are explicit.
- [ ] Abort/account-switch/resource cleanup and successful archive integrity remain unchanged.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

