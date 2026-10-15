# Task 456 — Preserve Migration Runner Causes Across Process and RPC Boundaries

**Status:** Complete locally (2026-10-14); matching hosted evidence remains with 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 455. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Expose the actual migration failure through the existing runner chain without weakening uncertain-apply handling. One tightly coupled process → native runner → migration service diagnostic protocol; split if it grows beyond that chain. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** ProductionMigrations → ProductionMigrationRunner → migration-tooling/runner.mjs → official Cloudflare/D1 tooling. Reuse build diagnostic framing as a pattern, Task 443 origin capture and current apply-started receipts.

**State, trust and configuration:** Migration admission/receipt state owns whether apply may have begun. A timeout, lost response or failed observer cannot authorize reapply. Keep deployment-owned compute, independent observer, bounded bytes and no SQL/source/data in general diagnostics.

**Applicable rule → owner → proof:** Provider/process error fidelity → migration helper/runner/service → actual child-process frame, RPC result and terminal capture preserve phase/status/cause with unchanged durable fence. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Expose the actual migration failure through the existing runner chain without weakening uncertain-apply handling. Several layers independently replace failures, so improving only the final Sentry serializer cannot recover them. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`configuration.md`](../docs/configuration.md), [`code-architecture.md`](../docs/code-architecture.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/migration-tooling/runner.mjs` — compatibility/official CLI/nonzero exit/main catch/final cleanup.
- `apps/platform/src/sandbox/production-migration-runner.ts` — ignored stderr, command/exclusive catches and cleanup.
- `apps/platform/src/deployments/production-migrations.ts` — admission/apply/observer reconciliation.
- `apps/platform/src/deployments/migration-errors.ts` and `production-migrations-composition.ts` — classification/RPC boundary.

**Confirmed gap at the planning baseline:** The CLI emits a generic runner rejection; native stderr is ignored; nonzero/parse/exclusive/cleanup catches discard the cause; orchestration can collapse apply and observation errors to a boolean or generic migration failure. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Keep migration data output separate from a small diagnostic frame; do not forward raw CLI stderr that may contain SQL or credentials.
- Only a trusted bounded runner frame can supply diagnostic fields; customer migration text cannot select retry/classification.
- Apply-started plus uncertain response remains inspect-first; diagnostics cannot clear admission or reexecute SQL.

**Expected to change:** runner.mjs, production-migration-runner.ts, production-migrations.ts and migration-errors.ts. **May change:** production-migrations-composition.ts and a small migration-owned frame parser if existing primitives cannot carry it. **Do not change:** migration engine/schema/history redesign, CLI replacement, new automatic apply retries, unrestricted stdout/stderr forwarding. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Verify pinned native Node/Cloudflare CLI version and exit/JSON/error behavior from installed types/source plus official D1 docs. Which failures are pre-apply versus potentially committed? Read current RPC rules and the actual observer protocol; preserve VibeEasy's stricter non-replay invariant even if a provider reports retryable. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Carry a bounded process-origin diagnostic

1. Define/reuse a small migration-owned structured diagnostic with operation phase, safe category/code, exit/signal and redacted cause; independent of SQL/result payload.
2. Retain actual compatibility/CLI/spawn/parse exceptions before generic classification; handle error-output and cleanup failures as secondary, without unbounded collection.
3. Have the native runner capture origin evidence before RPC and retain primary+cleanup instead of replacing them; parsing failure must preserve its own phase and any known process status.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Preserve evidence through apply reconciliation

1. Keep primary apply/admission and failed observer evidence distinct through the existing migration service and failure helper.
2. Exercise the actual process frame/native runner/RPC chain, then PostgreSQL admission and apply-started observer paths.
3. Prove malformed/truncated/untrusted frames fail safely without inventing a provider cause, and known successful observation still settles exactly once.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 456-A | Compatibility/CLI spawn fails before apply | Useful original category/phase retained; existing pre-effect classification preserved. |
| 456-B | CLI nonzero with safe provider code and secret/SQL canaries | Selected reason/exit survives; no token, SQL statement or result data crosses output boundary. |
| 456-C | Runner output malformed/oversized; diagnostic read fails | Bounded parse/read phase, explicit partial evidence, no generic unexplained rejection. |
| 456-D | Apply reply lost; observer also rejects | Both causes retained; no reapply; durable uncertain admission remains. |
| 456-E | Primary operation plus native cleanup failure | Both failures survive with roles; instance stays uncertain. |
| 456-F | Apply confirmed once; repeated/restarted observer | Existing exact settlement behavior remains; no extra apply, meaningful success/failure counts. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm exec vitest run --config vitest.root.config.ts tests/production-migration-tooling.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.migrations-native.config.ts tests/runtime/native/production-migrations.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/production-migrations.integration.test.ts
```

Use the current offline native and Testcontainers setup. Process/RPC guarantees require those real boundaries; fake executor exceptions alone prove only application decisions. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 retrieves a synthetic migration-origin occurrence and its deployment summary, confirms phase/cause and unchanged uncertain-apply state, and cleans only fixture-owned resources. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/beta-defect-runbook.md`, `docs/code-architecture.md` for the implemented private frame, and testing guidance if fixture selection changes. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [x] Every named CLI/native/service loss point preserves useful origin or explicit missing/partial evidence.
- [x] The process frame has strict bounded validation and targeted redaction, with no SQL/data/credential disclosure.
- [x] Primary, observer and cleanup failures stay distinct through actual native/RPC execution.
- [x] Potentially committed apply is never replayed because diagnostics improved.
- [x] Existing successful reconciliation, database admission and deployment outcome remain unchanged.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Pre-implementation record — 2026-10-14

Authoritative path: immutable source → platform runner.mjs → native ProductionMigrationRunner → ProductionMigrationService. Reuse `captureNativeOrigin` / `receiveNativeFailure` and canonical private graph; no new sink. PostgreSQL run provenance and the native synced apply-started receipt remain authorities. No transaction crosses provider calls; duplicate/restarted delivery never repeats an admitted apply. Failed cleanup keeps the instance uncertain. Frames are trusted platform-tooling output, separate from customer SQL/results, strictly byte-bounded; arbitrary CLI text is excluded. One coupled protocol/service correction passes the sizing gate.

Research: installed `cf@1.0.0-beta.12` (`bin/cf`, `dist/errors-_sob7Ihu.mjs`, D1 command and error-sanitization chunks) renders provider bodies and translates rejection to exit 1; it does not prove no apply. Native image pins Node 24.21.0, local Node is 24.19.0; existing compatibility date 2026-09-21. Checked official [Node child_process](https://nodejs.org/api/child_process.html), [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/), [D1 release notes](https://developers.cloudflare.com/d1/platform/release-notes/), [RPC error handling](https://developers.cloudflare.com/workers/runtime-apis/rpc/error-handling/) and [Workers best practices](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/). Documented process status/error/signal and lossy RPC custom prototypes require selected process framing and pre-RPC origin capture. Pinned implementation includes raw SQL/body error text: retain only safe reason/code/status, never raw stderr. No remote effect is replay-safe merely because CLI/RPC rejected.

Experiment: prove actual offline child process → native/RPC evidence and unchanged receipt before broad gates. Existing local migration image is present. Native tests require refreshing its runner file; local image construction/owned test containers only, no cloud access. Unit tests cannot establish real pipes/RPC/storage; each native fixture destroys its compute and the existing harness removes exact owned images/sidecars. Integration uses isolated PostgreSQL Testcontainers with fixture teardown. Full gate is reserved for the validated final candidate.

Debug record: first native lane passed 9/10; compatibility RPC case hit its 30 s test clock while its process frame/origin showed SQLite rejection. Origin evidence excludes SQL/token; harness verified 13 owned creations removed. Hypothesis: a receipt/eviction or reply step waits after process completion, not SQLite execution. Isolate that test with transient phase timestamps (removed before acceptance) to identify the exact awaiting boundary. No cheaper unit check proves actual RPC/eviction behavior; original product/test clocks retained. Typecheck identified a `Promise<unknown>` RPC `never` typing seam and required pinned TextDecoder options; corrected without changing behavior. Source-main fallback phase is now action-owned; native image needs refreshing once for that final tooling change.

Focused native diagnosis: RPC failure reply completes in 1.454 s; timeout occurs afterwards. This rejects slow SQLite/native capture as the cause. Added transient markers around storage-only admission and eviction to distinguish the remaining awaited boundaries; same clocks/fixture and exact cleanup, no broad repeat. First two expensive runs yielded new origin/timing evidence; subsequent execution is limited to this narrowed boundary.

Eviction probe: apply reply 1.230 s; admission inspection 3 ms; next marker never reached after `evictDurableObject`. Confirmed stall at eviction of native-participating runner. Reuse DeploymentBuildRunner's clearable absolute-deadline timer ownership (same deadlines, no increase), settle those timers before RPC completion, remove probes and rerun the isolated receipt/eviction case. This tests the hypothesis of surviving per-call deadline work. No remote effects; exact fixture cleanup verified after each failed run.

Timer hypothesis rejected by the isolated test; that speculative product change was removed. Pinned `cloudflare:test` source/types documents that default eviction hibernates WebSockets and waits for in-flight work; the native compute fixture participates in internal I/O. Next isolated experiment uses the documented `webSockets: close` test eviction option for this private migration runner (no customer session) after verified apply completion. It preserves the restart/receipt assertion and existing test clock, not a forced namespace reset. No other costly test runs concurrently (human contention reminder).

Reassessment: closing WebSockets also leaves local graceful eviction waiting; stop that method. Product timers were restored to their original implementation and no timeout changed. Graceful eviction is not the task's required failure model. Preserve the existing eviction tests unchanged; the new actual-process test now uses the already-established exact `state.abort` interruption pattern from native source-backup tests, only after verifying its compute is destroyed, followed by a fresh same-identity stub. This strengthens abrupt-restart receipt persistence proof without disabling admission, bypassing errors or repeating SQL; the local graceful-eviction limitation is retained as follow-up evidence, not a pass. Run this isolated replacement, then final refreshed native lane serially.

Final-candidate validation record: full native lane passed 11/11 (39.91 s execution), including selected CLI provider evidence and abrupt native receiver restart; 15 owned creations removed, zero residue. Final review additionally closed the helper SQLite-close precedence seam; its real SQLite operation plus narrow close-failure injection preserves both framed causes (root owner now 28/28). Refresh the image and run the final 11-case lane once more for that exact helper revision, then PostgreSQL owner and the fresh deterministic `corepack pnpm check`, serially. No cheaper check proves the final process/RPC image or complete repository compatibility. Turbo has cache:false and concurrency:1; do not raise concurrency. Only local fixture resources are admitted; use the existing exact teardown. Temporary probes/speculative changes are removed; retain the standard reusable local migration image, remove task scratch logs after recording results.

## Case ledger — final local candidate

Commands (repository root):

- **T:** `corepack pnpm exec vitest run --config vitest.root.config.ts tests/production-migration-tooling.test.ts` — 28/28 passed.
- **N:** `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.migrations-native.config.ts tests/runtime/native/production-migrations.runtime.test.ts` — 11/11 passed on final helper image, 39.89 s execution; 15 exact owned creations removed, zero residue.
- **P:** `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/production-migrations.integration.test.ts` — 38/38 passed on final service, 1.043 s execution.

| Case | Owner / exact selected test within command | Executed evidence / unchanged outcome |
| --- | --- | --- |
| 456-A | runner.mjs `validateCompatibility` / `runOfficialCf`; T `emits compatibility evidence from the actual runner child before official apply`, `retains actual spawn deadline category before the fixture can execute SQL`; N `carries real compatibility process evidence across RPC and keeps admitted SQL fenced` | Actual SQLite `ERR_SQLITE_ERROR`/errno 23 and child `ETIMEDOUT`/SIGTERM retained with phase; native RPC exit 1 and origin reference survive. Admission stays durable; no provider SQL after compatibility rejection. Passed. |
| 456-B | runner.mjs → native command → RPC; T `retains actual CLI exit/provider code without provider bodies, SQL, data or credentials`; N `carries the selected CLI provider failure across actual native process and RPC without raw stderr` | Actual child exit 7/provider code 7500/status 403/`migration.cli` retained; token, SQL and result canaries excluded. Narrow offline CLI replacement only; no provider networking. Passed. |
| 456-C | migration-diagnostic.ts and native command pipes; T `retains CLI JSON parse phase and actual zero exit without echoing malformed data`, `retains bounded child-process output-limit failure instead of a generic rejection`, framing rejection variants; N `preserves explicit partial evidence for actual %s process output` | CLI parse/exit 0 and ENOBUFS survive. Native malformed/oversized diagnostics retain explicit diagnostic-parse/read failure and exit 3; malformed stdout retains output-parse phase without its SQL canary. No invented provider reason; limits enforced at owning pipes. Passed. |
| 456-D | ProductionMigrationService apply/inspect; P `retains distinct lost apply and rejected observer causes with the durable fence` | `owned apply reply lost` and `owned observer unavailable` survive separately with apply/observation phases; PostgreSQL remains blocked, reconciliation unknown, one apply. Passed. |
| 456-E | helper SQLite cleanup / native exclusive; T `preserves SQLite rejection and helper cleanup as separate framed failures`; N `preserves primary process and native cleanup failures separately and leaves compute uncertain` | Real SQLite rejection plus EIO cleanup retain distinct frames. Real native rejection plus `owned native destroy rejection` retain causal roles; instance remains uncertain and rejects another command. Exact fixture cleanup subsequently succeeds. Passed. |
| 456-F | native synced receipt / PostgreSQL observer; N exact-process abrupt-restart test and unchanged admission-concurrency/eviction tests; P `persists exact source/checksum provenance before SQL, proves readiness and converges replay`, `inspects a lost successful apply acknowledgement without executing again`, `reconciles completed apply after unavailable inspection, without replay` | Exact receipt survives real abrupt receiver restart; fresh stub returns already_admitted without compute/SQL. Successful ledger settles ready once; duplicate/restarted observation does not increase apply count. Existing concurrent winner and graceful-eviction receipt assertions unchanged. Passed. |

Actual changed-boundary example: before, native RPC reduced a SQLite failure to
`production_migration_runner_unknown`. After, its bounded private graph contains
`Migration runner exited unsuccessfully` (`exit_code: 1`) →
`SQLite rejected production migration compatibility`
(`phase: migration.compatibility`, `code: ERR_SQLITE_ERROR`, `errno: 23`), plus
an emitted native-origin reference restored by the caller. A selected provider
fixture similarly retains exit 7/code 7500/status 403 without its SQL/token/data.
One native `platform.error` source record per failed invocation uses the existing
console-only capture; no new native Sentry sink. Terminal deployment capture stays
with the existing caller. Tests prove emitted projection/RPC linkage, not hosted
searchability; 470 must retrieve the corresponding source and deployment summary.

## Completion report — 2026-10-14

Implemented: selected bounded process diagnostics and native-origin/RPC handoff;
primary apply, observer and cleanup/persistence causes survive without changing
migration admission or uncertain-apply handling. Acceptance rows map to 456-A–F
in the case ledger above.

Engineering evidence:
- authoritative path reused: ProductionMigrationService → existing deployment/observer runners → runner.mjs; existing captureNativeOrigin/receiveNativeFailure and private graph.
- invariants/atomicity/concurrency model: synced exact apply receipt, independent observer and PostgreSQL provenance/non-ready fence unchanged; no provider call inside a transaction, repeat SQL or certainty inferred from diagnostic fields.
- config/constant ownership: fixed private parser 4 KiB/four-frame cap; existing source/CLI/absolute deployment limits retained; no timeout increase, new environment knob or provider configuration.
- applicable contract/developer rules and proof: real process/native/RPC privacy and cause assertions plus real PostgreSQL concurrency/recovery (ledger T/N/P); static architecture/type/config checks passed.
- shortcuts explicitly avoided: no raw stderr/body/SQL forwarding, new sink, generic framework, automatic retry, source/build reuse or weakened existing test.

Research: exact pinned sources and current official links/consequences are recorded
in the pre-implementation record. Pinned CLI body rendering requires selected
codes/status; error RPC loses custom prototypes, so origin capture precedes it.

Tests: T 28/28; N 11/11 on final image; P 38/38; Platform TypeScript, focused
Biome, architecture and docs checks passed. Fresh `corepack pnpm check` passed
32/32 tasks, zero cached, 4m4.839s. CI remains manual-only; pushing is not CI proof.

Failure/recovery evidence: all six ledger cases passed at their actual owners.
Retained earlier failed graceful-eviction experiments and rejected timer hypothesis
above; exact abrupt receiver restart proves durable admission with a fresh stub.
A failed apply plus unavailable observer retains both causes and blocked truth;
complete exact observation settles success without another apply.

Provider/cloud/AX evidence: no cloud mutation, provider D1 apply or deployment.
Offline native tests execute real compute/pipes/RPC/storage with internet disabled;
CLI/provider outputs alone use a narrow fixture. 470 owns matching synthetic
hosted migration-origin and deployment-summary retrieval and cleanup.

Docs impact: code-architecture, configuration, testing and beta-defect runbook
now describe the private protocol and actual local proof; queue/449 carry the
completion and unresolved local graceful-eviction handoff.

Deviations from task: exact native abrupt-restart proof uses the existing targeted
state.abort test pattern after verified compute destruction because pinned local
graceful eviction stalled; existing graceful-eviction tests remain intact. No
product lifecycle redesign or timeout increase was retained.

Follow-ups intentionally not done: hosted acceptance/deployment (470), adjacent
provider error work (457), and the separately recorded local graceful-eviction
limitation. No hosted delivery or graceful native eviction is marked passed.

Debug residues: transient probes and speculative timer changes removed; exact
fixture teardown verified zero owned runtime residue. Task scratch logs are
removed after retaining bounded evidence here. The refreshed standard local
migration image is intentionally retained as the documented reusable developer
prerequisite; no pending or unowned cloud resource exists from this task.
