# Task 452 — Preserve Checkpoint and Source-Recovery Causes

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 451. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Keep checkpoint/recovery primary and observation failures together through source continuity decisions. One checkpoint settlement chain across service, runtime and receipt adapter. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** DevelopmentCheckpointService → WorkspaceRuntime/ProjectSandbox → source-backup receipt and metadata reconciliation. Reuse `development-db-snapshots/service.ts` aggregate upload/HEAD handling and Task 443 origin projection.

**State, trust and configuration:** Verified source+D1 pair and exact persisted receipts own continuity. Diagnostics cannot promote a backup, restore over extant work or clear a fence. Preserve current quiesce/resume lifecycle, lease and bounds.

**Applicable rule → owner → proof:** Error fidelity + durability → checkpoint/runtime/backup owners → original save failure plus receipt/metadata/resume failures survive with unchanged durable outcome. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Keep checkpoint/recovery primary and observation failures together through source continuity decisions. The final error can currently describe only failed cleanup or generic continuity, hiding the original save/recovery failure. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`code-architecture.md`](../docs/code-architecture.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/ide/development-checkpoint-service.ts` — resume failure when an earlier failure exists.
- `apps/platform/src/sandbox/ide-runtime.ts` — ensure inspection and coverCheckpointContinuity fallback.
- `apps/platform/src/sandbox/source-backups.ts` — receipt read/metadata persistence.
- `apps/platform/src/sandbox/project-sandbox.ts` — receipt observation, idle-retirement failure/inspection and known-good native settlement aggregation.
- `apps/platform/src/development-db-snapshots/service.ts` — preserve primary plus independent observation failure.

**Confirmed gap at the planning baseline:** Resume errors are ignored after a primary failure; receipt inspection becomes null; fallback continuity observation or metadata write can replace the earlier exception. Receipt absence and failed receipt observation become indistinguishable. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Keep missing evidence, failed observation and verified absence distinct internally; public uncertainty must remain truthful.
- Source/checkpoint identity is established only by current integrity and atomic pair rules.
- Native origin and terminal summary remain linked; no repeated backup/upload/hydration for diagnostics.

**Expected to change:** the four named checkpoint/runtime/source-backup owners. **May change:** their existing narrow diagnostic result types and regression fixtures. **Do not change:** DirectoryBackup/R2 storage redesign, new recovery API, rehydration policy, checkpoint timing or public source contents. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Recheck Sandbox 1.0.0 DirectoryBackup receipt and RPC behavior for the exact installed image/SDK. A lost response followed by an inaccessible receipt is still unknown, not provider-confirmed failure. Verify no new provider guarantee is inferred from an empty lookup. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Retain primary and secondary evidence at settlement

1. Map each checkpoint capture/receipt/metadata/continuity catch to its existing product state before editing.
2. Preserve the initial exception when receipt inspection, metadata persistence or fallback observation fails; retain independent phases through the existing graph.
3. Retain resume failure alongside the earlier checkpoint failure, while preserving whether the checkpoint had already finalized.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Prove continuity and cleanup outcomes remain unchanged

1. Inject failures before backup, after provider commit/lost reply, during receipt reads, metadata writes and writer resume through existing fixture seams.
2. Assert exact current pair/dirty coverage and native ownership before and after each failure; no fabricated source-loss diagnosis.
3. Check source and caller evidence through the real receipt/RPC owner, not only a constructed AggregateError.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 452-A | Backup call fails; receipt inspection rejects | Both reasons survive; outcome remains unknown, no automatic duplicate backup. |
| 452-B | Exact receipt exists; metadata persistence fails | Provider evidence retained; metadata failure distinct; no false checkpoint success. |
| 452-C | Checkpoint fails; writer resume also fails | Both reasons and phases survive; primary not replaced or cleanup silently ignored. |
| 452-D | Continuity cover fails; fallback inspection also fails | The first loss point and failed inspection remain visible; source stays fenced. |
| 452-E | Checkpoint finalized; post-finalization observation/resume fails | Committed pair remains recorded; completion uncertainty is explicit. |
| 452-F | Ordinary success and missing/corrupt saved source | Success unchanged; missing/corrupt path retains current fail-closed behavior and useful owned reason. |
| 452-G | Idle retirement fails and inspectIdleRetirement also fails or confirms completion | Preserve initial retirement plus observation cause; keep physical fence and exact verified retirement truth, with no duplicate destroy. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.runtime.config.ts tests/runtime/source-backup-receipts.runtime.test.ts tests/runtime/source-backup-gateway.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/development-source-backups.integration.test.ts tests/integration/git-checkpoint.integration.test.ts
```

PostgreSQL integration uses the existing Testcontainers prerequisites. If native continuity code changes, select `apps/platform/tests/runtime/native/checkpoint-continuity.runtime.test.ts` through its actual configured native runner; record image identity. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 reuses its synthetic source blocker/checkpoint fixture to retrieve preserved original and observation causes; customer source is never used. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/architecture.md` and `docs/beta-defect-runbook.md` for evidence interpretation; no new source-durability claim. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] Each confirmed receipt/metadata/resume/continuity loss point retains actual cause and role.
- [ ] Failed observation is not mislabeled verified absence or source loss.
- [ ] Exact checkpoint/source+D1 and finalized-success semantics are preserved.
- [ ] Unknown backup/continuity never triggers duplicate mutation or destructive recovery.
- [ ] Useful evidence survives targeted redaction and real receipt/RPC handoff.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

