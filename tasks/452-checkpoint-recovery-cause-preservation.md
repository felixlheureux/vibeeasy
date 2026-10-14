# Task 452 — Preserve Checkpoint and Source-Recovery Causes

**Status:** Implemented; local acceptance complete. Hosted retrieval remains Task 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 451. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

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

- [x] Each confirmed receipt/metadata/resume/continuity loss point retains actual cause and role.
- [x] Failed observation is not mislabeled verified absence or source loss.
- [x] Exact checkpoint/source+D1 and finalized-success semantics are preserved.
- [x] Unknown backup/continuity never triggers duplicate mutation or destructive recovery.
- [x] Useful evidence survives targeted redaction and real receipt/RPC handoff.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Execution record — 2026-10-14

Pre-implementation: one settlement/evidence outcome across the four named owners;
two milestones remain appropriate. Authoritative path is unchanged:
DevelopmentCheckpointService → CloudflareWorkspaceRuntime → ProjectSandbox →
SourceBackupReceipts. Reuse 451's cause-preserving AggregateError with phase on
secondary errors and 443's bounded native origin projection. PostgreSQL's exact
source+D1 pair and transactional receipts remain authority; the Project lease,
quiescence, native admission and inspect-first fences remain intact. No new
configuration, transport schema, provider mutation, retry or destruction authority.
Provider/customer exception text remains untrusted and uses existing redaction.

Research: installed SDK `@cloudflare/sandbox` 1.0.0, installed
`dist/index.mjs` `runShimExchange` (result followed by release, end and exit
observation; cancellation can reject before helper settlement), Dockerfile shim
`1.0.0@sha256:5bc187515bad0d9d486a4f1476f7d8ad39fe97c57965f044e4b0a0dcc93eac06`.
Checked official [DirectoryBackup API](https://developers.cloudflare.com/sandbox/reference/directory-backups/)
and [RPC error handling](https://developers.cloudflare.com/workers/runtime-apis/rpc/error-handling/).
DirectoryBackup returns a record but maintains no list; our receipts establish
reconciliation identity. A failed receipt read proves neither absence nor provider
failure. RPC does not preserve arbitrary custom exception behavior: retain the
existing origin projection before handoff. Task assumptions remain valid. The
installed skills' 0.x/preview examples are stale relative to this exact 1.0.0;
installed source and current 1.0 docs govern. No provider guarantee inferred from
empty/failed observation, and no new real-cloud observation claimed.

Debug hypothesis: secondary receipt/inspection/resume throws currently erase or
hide the primary at the named catches. Inject each at the owning port and inspect
actual projected evidence plus unchanged pair/fence state. Focused unit/workerd
checks are the cheapest proof; PostgreSQL cases require the existing real DB
fixture. Docker socket is sandbox-inaccessible, so run its fixture with scoped
escalation. Exact fixture teardown owns all local resources. Final full gate is
required only after focused cases pass; it proves the cleaned candidate across
the deterministic repository graph, which focused tests cannot establish.

Focused diagnosis: first unit run retained both retirement receipt errors but its
old top-level-message assertion expected only the secondary error. Updated that
assertion to require two real retained causes and the inspection phase; unit
owners pass (67 cases). First integration run had six failures caused by the new
fixture's persistent `mockResolvedValue`; scoped it to two exact receipt reads.
Fresh real PostgreSQL owners pass (74 cases). No product timeout changed.
Initial workerd launch was denied loopback by the sandbox (zero tests); scoped
local test escalation passed 8 cases. The added direct `stub.perform` fixture
subsequently timed out at native exception RPC with an uncaught rejection; isolate
using the real receiver inside runInDurableObject's handled result transport,
keeping the same deadline. No production fault or retry added.

Native experiment: verify unchanged exact pair/source continuity against the
modified receiver. Unit/storage doubles cannot prove actual Git/DirectoryBackup/
local D1 boundaries. Selected only `checkpoint-continuity.runtime.test.ts` through
`vitest.sandbox-native-db.config.ts`; existing image
`sha256:d0635d18655601f5db5b4189a56c8bd76cdc804d762c74a0323cfb0d31500e7a`
(no image build). The existing offline harness owns exact temporary image tags,
containers, PostgreSQL rows and R2 objects and tears them down. No cloud mutation.

Handled receiver experiment passed: one selected 452-A case (six intentionally
unselected); then both complete workerd receipt/gateway owners passed **9/9**.
The test executes real ProjectSandbox.perform, SourceBackupReceipts and coordinator
storage, returning the handled error through runInDurableObject's RPC transport;
it does not claim the failed direct stub rejection experiment passed. Origin
projection, one capture, caller origin correlation, both receipt phases, secret
exclusion, pending receipt after eviction and unresolved durable effect are asserted.
Final focused PostgreSQL owners passed **74/74** after classification correction:
a raw verification error plus resume failure remains `internal.unexpected` (the
original raw error's canonical classification), rather than becoming unavailable.
TypeScript, architecture and documentation checks passed. The fresh full gate is
running with no debug overrides; ordinary fixture teardown owns local resources.

### Case ledger

Commands from repository root (all fixtures synthetic and locally owned):

- **U:** `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sandbox/runtime.test.ts src/sandbox/project-sandbox.test.ts`
- **W:** `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.runtime.config.ts tests/runtime/source-backup-receipts.runtime.test.ts tests/runtime/source-backup-gateway.runtime.test.ts`
- **I:** `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/development-source-backups.integration.test.ts tests/integration/git-checkpoint.integration.test.ts`
- **N:** `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.sandbox-native-db.config.ts tests/runtime/native/checkpoint-continuity.runtime.test.ts`

| Case | Actual owner / test / command | Retained evidence and state | Result |
| --- | --- | --- | --- |
| 452-A | SourceBackupReceipts.capture + ProjectSandbox.performAdmitted; `452-A retains receipt and receiver inspection causes…` (W) | `owned backup reply lost`, `owned receipt storage EIO`, both receipt/receiver inspection phases; one origin capture and matching caller origin ID; pending receipt after eviction and one unresolved durable effect; one provider call | Passed |
| 452-B | SourceBackupReceipts.capture `leaves a failed completed-record write…` (W); DevelopmentCheckpointService `452-B retains an exact capture receipt…` (I) | Exact ready capture remains retry input; `source metadata insert connection lost` survives; no ready pair or writer restart, retry reuses capture without invoking backup | Passed |
| 452-C | DevelopmentCheckpointService `452-C preserves checkpoint verification and writer resume failures…` (I) | `exact source verification EIO` plus `controlled writer restart refused`, writer_resume phase; preceding exact ready pair unchanged; no newly ready row | Passed |
| 452-D | CloudflareWorkspaceRuntime.coverCheckpointContinuity `retains coverage failure through read-only reconciliation: failed/unconfirmed` (U) | `coverage reply lost` plus `coverage receipt unavailable` and coverage_inspection phase; one mutation and one inspection, never replay; unconfirmed lookup throws original failure | Passed |
| 452-E | `keeps the durable current pair when restart fails` and existing coverage refusal/replay cases (I); `…reconciliation: confirmed` (U) | `port not ready` retained with checkpoint_runtime_unavailable and ready pair; confirmed coverage retains lost reply in protected record and returns true | Passed |
| 452-F | Existing complete receipt/gateway and metadata/checkpoint owners (W/I), ordinary success, abort/rejected/malformed backup and continuity blockers; N adds actual Git/D1/R2 joined proof | Success and exact archive selection retained; pending/failed/retiring never recaptured, missing/corrupt saved source stays fail-closed; no inferred source loss | W/I passed; N recorded below |
| 452-G | ProjectSandbox.retireIdleCompute `452-G preserves destroy and inspection failures…`, `inspects a lost destroy response with physical cold=true/false…`, `lost retirement receipt persistence…` (U) | Destroy and inspection errors survive separately with phase; physical fence remains, exact cold confirms retirement; one destroy through reconstruction, no duplicate; confirmed/unknown returned outcomes preserve original in one protected capture | Passed |

Bounded synthetic changed-boundary example (452-A, actual receiver origin and
handled RPC result): before, the receipt EIO disappeared and only the backup
failure remained; after, the emitted `platform.error` graph includes
`owned backup reply lost`, `owned receipt storage EIO`,
`source_backup.receipt_inspection` and `source_backup.receiver_inspection`.
Exactly one originating occurrence links via caller `origin_error_id`.
`token=rpc-backup-canary` is excluded. The existing bounded projection remains the
only serializer; no new truncation rules or customer payload fields. Its existing
bounds/cycle/partial tests remain part of the full gate. This synthetic graph
proves local emission/transport, not ingestion.

Additional settlement seam: ProjectSandbox.backupSource's post-backup verification
and rejected-archive retirement catch also replaced the primary. The existing
ProjectSandbox unit fixture now exercises that owner through its real receipt
adapter: `post-backup source verification EIO` and `rejected archive deletion reply
lost` survive with `source_backup.rejected_retirement`; exact retiring record
remains inspectable and a second capture invokes neither backup nor deletion.
The initial fixture accidentally reached the native role stream (which this unit
fixture does not provide); narrowed the existing inspectRole port and installed
its DirectoryBackup double through the actual cached backing field, rather than
attempting to replace a getter. Focused U now passes **68/68**. No product probes,
clock changes, provider repeats or real source writes were introduced.

Fresh final deterministic gate: `corepack pnpm check` passed, **32 successful /
32 total, zero cached**, 5m0.69s. This includes Platform 64 unit files / 694 cases
(the final ProjectSandbox owner has 49), 43 integration files / 538 cases and 15
workerd files / 97 cases, plus the repository's remaining build/type/static/test
owners. No push/automatic CI or hosted acceptance is implied. The separate native
suite is still pending and does not inherit this pass.

### Completion report

Implemented: primary and independent receipt/metadata/resume/continuity/retirement
failure evidence is preserved across the existing checkpoint settlement path.

Engineering evidence:
- Authoritative path reused: DevelopmentCheckpointService, CloudflareWorkspaceRuntime,
  ProjectSandbox and SourceBackupReceipts; no second source/recovery service.
- Invariants/atomicity/concurrency: PostgreSQL exact source+D1 pair, native admission,
  Project lease, quiescence and pending receipts unchanged. Read-only reconciliation
  never repeats backup, coverage or destroy. Finalized state survives cleanup failure.
- Configuration owner: existing runtime/diagnostic bounds; no new knob or timeout.
- Applicable rules/proof: case ledger above exercises original failure owners,
  redaction, one origin/correlation, actual DO transactions and PostgreSQL outcomes.
- Shortcuts avoided: no storage redesign, destructive recovery, fake PostgreSQL,
  diagnostic payload dump, generic framework, retry loop or added hosted hook.

Research: official DirectoryBackup/RPC documentation and exact installed 1.0.0
exchange/image identity are recorded above; receipt-read failure remains unknown.
Tests: U 68/68, W 9/9, I 74/74, TypeScript, architecture, docs and fresh full gate
passed; native result recorded separately below.
Failure/recovery evidence: 452-A–G ledger plus rejected-archive retirement regression.
Provider/cloud/AX evidence: real local workerd, PostgreSQL and handled receiver RPC;
no SaaS ingestion or hosted rollout claimed. Task 470 owns matching protected
retrieval and release/artifact evidence. No public surface changed, so no new AX suite.
Docs impact: architecture and beta defect runbook explain retained branches and
reconciliation without changing source durability guarantees.
Deviations: installed skill examples are stale for stable 1.0.0; current official
1.0 API/source used. Direct stub rejection fixture timed out; the handled real
receiver + runInDurableObject RPC transport passed with unchanged deadlines.
Follow-ups intentionally not done: 453 onward, maintenance scheduling redesign,
source autosave, provider upgrades and hosted retrieval in 470.

Native first failure: N discovered six cases, **2 passed / 4 failed**, 552.59s.
The first `staged=false database=true completion='normal'` hit the existing
180000ms test deadline while cold source/D1 recovery was pending; initial_source
27284ms, save_B 81919ms, physical_loss 958ms, recovery eventually 60260ms.
The 10000ms afterEach settlement clock then expired, preventing admission of the
next fixture (`Previous checkpoint fixture has not settled`). The later paired
request-loss case also exceeded 180000ms. No new pair/fidelity assertion failure
was reported. Cleanup verified **10 owned creations, zero residue**.
This is failed evidence, not acceptance. New variable: the earlier run overlapped
the full repository gate (now finished). Hypothesis: local Docker/CPU contention
consumed the case budget; falsifier: the same first case fails alone at the same
boundary. Next cheapest experiment is unchanged first-case selection only,
same inspected image, no timeout/retry/policy changes; native harness retains exact
resource ownership and teardown. Do not repeat the full six-case suite until this
focused diagnosis succeeds. No provider mutation or production reset involved.

Human steering: keep heavyweight work sequential to avoid contention. The full
gate was fully finished and first native cleanup verified before starting the
single-case native diagnosis. No concurrent validation will run with this case.
Additional independent caller-side retirement adapter observation loss is routed
through 449's additional-inspection note for a scoped fix before 470 closure;
no claim that the unchanged adapter is corrected by native-owner evidence.

Isolated diagnosis passed: exact first case, **1 passed / 5 unselected**, 151.26s
test / 159.29s total, unchanged 180000ms deadline and image. Native cleanup verified
**4 owned creations, zero residue**. Direct native source-continuity denial also
crossed the actual rejection transport and the fixture asserted its canonical
fail-closed result. This supports contention as a contributor to the first run's
budget exhaustion; it does not prove every prior failure's cause. Read-only owned
container observation showed 110% CPU, 128.4 MiB, 15 PIDs; no competing workload
was launched during diagnosis. Host process observation was sandbox-denied and was
not escalated or relied on.

Final N experiment: rerun all six unchanged cases sequentially after the isolated
pass and cleanup, with no other validation job running. New evidence is the
successful isolated first failure and the finished full repository gate; a
single case cannot establish complete native regression. Preserve every original
case and clock. Existing harness owns exact resource teardown. Do not repeat this
full suite again without new failing-boundary evidence.


Final sequential N passed **6/6**, 658.37s test / 666.66s total, with unchanged
code, image and deadlines. Native cleanup verified **15 owned creations, zero
residue**. This proves all existing ordinary/staged source+D1, source-only
reply-loss/request-loss/expiry and paired request-loss cases. The first contended
failure remains recorded above; no failure was erased or counted as a pass.
452-F's native row is now passed for this candidate. Real local Git,
DirectoryBackup/R2 and D1 fidelity are included; hosted retrieval remains 470.

Debug residues: removed. No temporary product probes or configuration overrides
remain. Removed exact task-owned `/tmp/task452-*.log` scratch files after preserving
bounded failure/results here; normal ignored test/build artifacts remain owned by
the existing tools. Reviewed tracked/untracked changes and diff whitespace. Native,
PostgreSQL and workerd fixture resources settled with zero reported residue.
No unowned resources, customer Projects or provider operations were reset.
