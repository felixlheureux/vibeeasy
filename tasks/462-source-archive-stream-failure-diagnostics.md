# Task 462 — Diagnose Saved-Source Stream Failures at Their Origin

**Status:** Complete locally (2026-10-14); matching hosted transfer evidence remains with 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 461. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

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

- [x] Checkpoint/R2/late-read failures preserve original cause and correct phase.
- [x] Late stream failure has retrievable correlation without invalid HTTP response replacement.
- [x] Cancellation, partial read and cleanup races settle once without masking the primary.
- [x] Source bytes and private archive identity remain outside diagnostic output.
- [x] Archive authorization, integrity, backpressure, limits and no-wake behavior remain intact.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Pre-implementation record — 2026-10-14

Authoritative path: ProjectSourceArchiveService immutable selection → existing
SourceBackupStore.open → actual HTTP response stream. Preserve authorization,
record ownership, exact-size/backpressure policy and zero compute/provider mutation.
Retain checkpoint/get/read causes under source.unavailable with fixed phases.
A private typed cancellation marker keeps the same public code while allowing
normal cancellation to remain quiet at this owning HTTP boundary. No new taxonomy.

The stream owner captures a real late failure immediately through request-family
Telemetry, before erroring the body; cleanup cannot delay/drop that primary.
A distinct cancel/release failure is a separate linked diagnostic with the primary
origin_error_id, not another capture of the same primary. Normal cancellation stays
quiet. Retain asynchronous cleanup using the existing Worker context, without
keeping archive bytes alive or buffering/teeing/restarting the transfer. Existing
Request-Id/Operation-Id headers correlate the transfer before a late error exists.

Research: existing pinned Wrangler 4.147.0/generated Workers types and current
[R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/),
[R2 release notes](https://developers.cloudflare.com/r2/platform/release-notes/) and
[context waitUntil](https://developers.cloudflare.com/workers/runtime-apis/context/#waituntil).
Documented: get returns metadata plus ReadableStream (null when absent), not proof
of complete transfer. Active response streaming retains invocation lifetime;
post-response/disconnect work needs waitUntil, shared limit 30 seconds afterward.
Consequently report the primary synchronously, retain cleanup separately, and reuse
existing SDK lifetime for delivery. No ingestion guarantee or new timeout assumed.
Native get has no abort argument; abort during acquisition cancels returned body,
not another get. Actual local workerd/real-PG owners prove repository behavior.

Tests: extend existing unit/runtime/integration owners with real consumed streams,
post-first-chunk fault, cancellation/read race and cleanup rejection. Real sink
records/correlation and known artifact/secret canaries, not capture spies alone.
Costly owners run serially, then static and one fresh full gate; remove exact owned
log and rerun focused clean candidate. Hosted evidence remains 470; no cloud work.

Focused first-failure record: the initial new integration harness had a newline
following return, so ASI made its onError return undefined; fixed that test-only
statement. The real post-header test also proved c.header before returning a raw
Response did not retain correlation headers at the isolated route boundary.
Set existing Request-Id/Operation-Id directly on the produced response instead;
this is the planned correlation seam, with no new DTO/header vocabulary. Retain
request-family telemetry IDs. No provider/timeout/concurrency change, no lost
transfer replay, and all isolated DB fixtures disposed.

## Completion evidence — local candidate

Implemented original checkpoint/get/open/read cause preservation, explicit owned
absence/record/size reasons, private cancellation identity and immediate stream-owner
capture. Existing stable source.unavailable code remains. Provider error copies
use the canonical bounded/redacted projection and known key/ID/root masking;
selected native root code/status survives. No archive chunk ever enters diagnostics.

HTTP composition supplies request-family actor/Project correlation and SDK lifetime,
sets Request-Id/Operation-Id directly on the produced response and reports late
failure before interrupting its body. It never sends replacement JSON afterward.
Cleanup is independently retained using existing waitUntil; its distinct failure
links to an emitted primary console receipt only. Primary reporting never waits
for cleanup, including unresolved cancellation. The same already-errored reader
reason is not captured twice. All normal cancellation paths remain quiet; independent
cleanup defects remain visible. Readers release and abort listeners detach when
settlement is admitted. No tee, buffering, automatic get/restart, new timeout,
provider mutation, wake, archive format/storage/size or authorization change.

| Case | Actual owner / executed evidence | Result / recovery invariant |
| --- | --- | --- |
| 462-A | real PostgreSQL scoped checkpoint query after native connection fault; actual HTTP R2 get rejection with root native code | original reasons and source.archive_checkpoint/get phase retained, one occurrence, no R2 for failed DB lookup/no compute |
| 462-B | existing real DB incomplete/staged/oversize cases; real local R2 absent/metadata mismatch and unit short/long stream | owned reasons distinct, fail closed with existing limits/current-source semantics |
| 462-C | actual HTTP binary Response consumed for first chunk then failed; actual workerd stream after real local R2 bytes | one primary protected record, phase read, exact matching response request/operation IDs, status stays 200/binary, no JSON replacement |
| 462-D | native stream abort-first/read-first races; already-aborted HTTP request, object/null acquisition aborted, downstream cancellation | one settlement, quiet normal cancel, no read/get replay, owned reader released |
| 462-E | deferred actual native stream cancellation rejection after size failure; narrow reader port read+cancel+release faults, real downstream stream consumption | primary immediately available while cleanup pending, each independent cleanup reason linked; no same-error recapture or unhandled promise |
| 462-F | native on-demand 1 MiB exact stream; existing exact 4-byte local R2/HTTP checkpoint bytes and archived/cold owner | highWaterMark 0/no eager read, exact count, one get, no diagnostic copy or mutation |

Focused commands: platform vitest.config.ts src/sandbox/source-archive.test.ts —
12/12 passed; vitest.integration.config.ts tests/integration/source-archive.integration.test.ts
— 8/8 passed; vitest.runtime.config.ts tests/runtime/source-archive.runtime.test.ts
— 3/3 passed. Runtime uses actual local workerd/R2 only and deletes its exact owned
object. PostgreSQL fixture teardown and native readers settle. Platform tsc,
architecture (312 files), docs (15 active/466 task docs), formatting and diff checks
passed. Unit fault readers supplement native runtime/actual HTTP proof, not replace it.

Synthetic before/after: actual late binary download previously lost its provider
reason after headers; now its private record retains `distinct late archive read
failed`, source.archive_read and response-correlated request/operation IDs, with
backup ID/password removed. Client still observes a failed binary transfer, never
a second problem body. A separate cleanup event identifies its own reason and
origin_error_id where the primary emitted, without postponing primary capture.

Docs: code-architecture describes stream/cancellation/capture ownership; runbook
explains late transfer IDs and linked cleanup. BFF/browser children consume the
existing correlation headers; no new public DTO. Research source/guarantee and
local observation are separated above. Hosted ingestion/BFF transfer retrieval
is intentionally unrun and remains 470. No customer or actual cloud resource was
used. No debug probe, bypass or temporary archive artifact remains.

Fresh full gate rationale: focused real HTTP/state/runtime and bounded stream proof
passes on the candidate; only the required full repository gate can establish all
other callers/runtime/type/static acceptance. Run corepack pnpm check once with
existing serial local Docker/workerd configuration; exact owned log
/tmp/vibeeasy-task462-check.log is recorded then removed before focused clean
regression. No hosted target, deployment, retry or resource reset is admitted.

Fresh final corepack pnpm check: 32/32 successful, 0 cached, 3m51.825s.
All lanes passed. Removed the exact owned gate log after recording results.
Local workerd/R2 object, isolated PostgreSQL fixture and all readers/spies settled;
no owned cloud resource, debug artifact, bypass or unresolved residue remains.
Post-cleanup focused stream regression and docs check pass before commit.
CI is manual-only; push does not deploy or prove hosted ingestion.
