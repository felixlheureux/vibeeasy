# Task 451 — Preserve Lease and Settlement Failure Causes

**Status:** Completed. Local acceptance passed; hosted retrieval belongs to 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 450. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Retain the causal evidence behind lease loss and uncertain settlement. Scope is the lease client and its coordinator recovery boundary. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** Headless IDE → withProjectLease/projectOperations → ProjectCoordinator lease/effect RPC. Reuse `enrichError`, Task 443 native source capture and the primary-plus-cleanup pattern in `database-scope.ts`.

**State, trust and configuration:** The coordinator's durable token/epoch/effect records own admission. Heartbeat or release transport failure does not establish settlement or permit a successor. Keep pending effects, source-preserving recovery, cancellation lifetime and current timing owners in RuntimeConfig.

**Applicable rule → owner → proof:** Error/recovery → `ide/coordinator-client.ts` and `sandbox/coordinator.ts` → real failure plus failed read-only reconciliation remains diagnosable while the same lease fence remains enforced. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Retain the causal evidence behind lease loss and uncertain settlement. Generic ownership-lost results currently conceal the RPC or storage failure that explains why work stopped. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`configuration.md`](../docs/configuration.md), [`code-architecture.md`](../docs/code-architecture.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/ide/coordinator-client.ts` — heartbeat, revoke, effect settlement, release/completion.
- `apps/platform/src/ide/project-operation.ts` — ownershipLost and AsyncLocalStorage operation context.
- `apps/platform/src/sandbox/coordinator.ts` — source-preserving recovery/recycle and block failure.
- `apps/platform/src/ide/lease-admission.ts` — admission consumer and existing retained first cause.
- `apps/platform/src/sandbox/project-sandbox.ts` — keepalive alarm refreshWork catch and its stale-hold cleanup.
- `apps/platform/src/database-scope.ts` — known-good dual-failure preservation.

**Confirmed gap at the planning baseline:** Heartbeat catch ignores its exception; revoke/release/completion and inspectCommitted catches discard evidence. A failed settle can replace ownership failure. Coordinator recovery can return false after discarding the recovery and block exceptions. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Do not reacquire a lease or replay a side effect to improve diagnostics.
- Preserve current token/epoch checks, inspect-first outcome and source-preserving barrier; expiry or absent processes is not settlement.
- A resolved heartbeat=false is a domain observation distinct from a rejected heartbeat RPC; report that distinction.

**Expected to change:** coordinator-client.ts, project-operation.ts, coordinator.ts and the narrow native keepalive-alarm catch. **May change:** the narrow recovery result/capture handoff and lease-admission consumer if required to carry an origin reference. **Do not change:** lease duration/heartbeat changes, force reset/retirement, public lease tokens or a second coordinator. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Use the parent RPC research: custom prototypes/origin stacks are not guaranteed across workerd. Verify current DO error/retry flags against official Cloudflare error-handling docs, but do not treat provider retryable as permission to replay an admitted mutation. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Retain the first failure through lease closure

1. Track the first ownership-loss reason and distinguish explicit ownership rejection from transport/storage failure.
2. Preserve primary plus inspection/revoke/settlement/release/completion errors with phases and the existing diagnostic graph; keep exact success reconciliation behavior.
3. Settle owned background cleanup within the current lifetime seam so it neither becomes an unhandled rejection nor vanishes when the response ends.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Preserve coordinator recovery origin evidence

1. Before a false/blocked recovery result loses exception context, retain bounded native origin evidence and an appropriate caller reference through the existing capture contract.
2. Keep successful exact completion authoritative even after a lost response, while retaining why observation/release was uncertain.
3. Exercise the real workerd coordinator boundary and document primary/secondary capture ownership without log-and-rethrow duplication.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 451-A | Heartbeat rejects; revoke also fails | Original transport cause and secondary revoke phase retained; work fenced, no successor admitted. |
| 451-B | Effect action fails; inspectCommitted also fails | Both causes survive; action remains unresolved and is not repeated. |
| 451-C | Ownership check fails; settleEffect rejects | Original ownership cause is not replaced by settlement failure. |
| 451-D | Release reply lost; completion confirms exact token/epoch | Successful reconciliation stays successful; no duplicate effect or false failure. |
| 451-E | Release and completion both reject after checkpoint finalization | Checkpoint completion remains unknown; both causes visible; committed checkpoint not rolled back. |
| 451-F | Recovery/barrier and blocking-storage operation fail | Origin/secondary evidence survives, compute is preserved, admission remains closed after restart. |
| 451-G | Native keepalive refreshWork fails; stale-hold cleanup also fails | Retain original/secondary cause, distinguish expected stale token from transport failure, and never clear a replacement hold. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/ide/coordinator-client.test.ts src/ide/lease-admission.test.ts src/sandbox/coordinator-lease.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.runtime.config.ts tests/runtime/coordinator.runtime.test.ts
```

Use real workerd RPC for remote-field/source-reference claims; unit ports prove state decisions. Reuse existing native lease-settlement proof if that boundary changes, with its configured Docker runner from docs/testing.md. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 retrieves one synthetic lease/recovery occurrence with origin/caller correlation, uncertainty and unchanged fence. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/architecture.md` / `docs/code-architecture.md` for diagnostic ownership only; `docs/beta-defect-runbook.md` for lease cause interpretation. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [x] Every named heartbeat/effect/release/completion loss point preserves actual cause and secondary phase.
- [x] Exact successful reconciliation retains its existing result; ambiguous completion stays fenced.
- [x] Coordinator false/blocked recovery carries discoverable protected origin evidence.
- [x] Real RPC proof does not depend on custom Error identity or expose internal lease credentials.
- [x] No additional mutation, reset, timeout change or duplicate terminal defect is introduced.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Implementation and evidence — 2026-10-14

Implemented: lease closure preserves original causes plus independent phased
failures; coordinator recovery returns bounded native-origin evidence; keepalive
cleanup distinguishes stale ownership from transport failure and retains both causes.

Engineering evidence:
- Authoritative path reused: Headless IDE → coordinator-client/project-operation →
  ProjectCoordinator, with the existing native-error capture/receive boundary.
- Durable token/epoch/effect admission, exact completion and source-preserving
  recovery remain authoritative. No reacquisition, action replay, compute destruction,
  timeout adjustment or second coordinator was added.
- RuntimeConfig still owns timing; existing private-error projection owns bounds
  and targeted redaction. Error aggregation retains canonical primary classification.
- Owned heartbeat/revoke promises settle during closure. Pending effects remain
  fenced after failed inspection/settlement. Expected stale holds are cleared only
  by exact token comparison, preserving a replacement.

Research: inspected Wrangler 4.147.0, Miniflare 5.20261001.0-alpha, workerd
1.20261001.1 and compatibility date 2026-09-21. Read official
[DO error handling](https://developers.cloudflare.com/durable-objects/best-practices/error-handling/),
[Workers RPC](https://developers.cloudflare.com/workers/runtime-apis/rpc/) and
[compatibility flags](https://developers.cloudflare.com/workers/configuration/compatibility-flags/).
Documented: fresh stubs after exceptions; retryable flags apply only to safe
idempotent requests, overloaded failures must not be retried, and custom prototypes
are not a remote contract. Consequence: no mutation retry; preserve origin stacks
before RPC and use selected own fields. Observed: real local workerd preserves
bounded recovery evidence and emitted origin reference in the internal result.
No hosted delivery claim follows from this local observation.

Tests: focused commands (root):

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/ide/coordinator-client.test.ts src/ide/lease-admission.test.ts src/sandbox/coordinator-lease.test.ts src/sandbox/project-sandbox.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.runtime.config.ts tests/runtime/coordinator.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform exec tsc --noEmit
```

Current focused evidence: 4 files / 112 tests passed; real workerd 1 file / 39 tests
passed; Platform TypeScript passed. Existing identity-only assertions for dual
failures now assert the original primary identity inside the aggregate and the
secondary reason. Held-heartbeat tests explicitly settle their owned promise;
late results still cannot revoke a clean completion. No timeout was changed.
Initial sandbox runtime startup could not bind loopback; the authorized unsandboxed
local run executed all cases. No skipped/zero-discovery run counts as proof.

Failure/recovery evidence: executed owner ledger below.

| Case | Current owner / exact test | Retained evidence and result | Status |
| --- | --- | --- | --- |
| 451-A | coordinator-client / `451-A retains heartbeat %s and failed revoke without another admission` | `heartbeat socket EPIPE` or explicit ownership rejection, plus `revocation storage EIO` / `lease_revoke`; one admission, no subsequent action | Passed |
| 451-B | coordinator-client / `451-B retains action and read-only inspection failures without settling or replaying`; runtime `refuses final release when durable commit inspection is failed` | `backup write response lost` plus `backup receipt read EIO` / inspection phase; no settlement/replay; durable fence survives eviction | Passed |
| 451-C | coordinator-client / `451-C preserves ownership rejection when required effect settlement also rejects` | Original heartbeat cause plus `settlement storage unavailable` / settlement phase; action never starts, inspect-first | Passed |
| 451-D | coordinator-client / `451-D retains observation evidence while exact completion stays successful`; runtime completion matrix `reply_lost` | `exact release reply lost` in one console-only reconciled observation; result remains successful, one release and exact inspection | Passed |
| 451-E | coordinator-client / `451-E preserves finalized checkpoint truth and both completion failures` | `release socket reset` plus `completion storage offline` and both phases; checkpoint completion unknown, no rollback | Passed |
| 451-F | coordinator runtime / `451-F carries recovery and blocking-storage origins through real coordinator RPC while preserving the restart fence` | `native recovery barrier read EPIPE` plus `recovery block storage EIO`; emitted origin ID reaches caller; one barrier, effects remain pending after eviction | Passed |
| 451-G | ProjectSandbox / `451-G retains %s keepalive cleanup failure and preserves a replacement hold` and expected-stale quiet case | Transport origin plus `stale hold cleanup storage EIO`, linked origin ID, or distinct stale rejection; replacement retained; no wake/destroy | Passed |

Bounded synthetic before/after: heartbeat transport rejection previously became
only `project_operation_ownership_lost`, with revoke evidence discarded. The actual
changed Telemetry sink now emits one occurrence whose graph includes
`heartbeat socket EPIPE token=[REDACTED]` at `lease_heartbeat` and
`revocation storage EIO` at `lease_revoke`, retaining `workspace.outcome_unknown`
with `inspect_first`. The output excludes the secret canary. Capture repeated in
the same caller returns the same occurrence without redelivery. Recovery emits
one source record; terminal caller capture remains the existing owner's job.
Keepalive transport plus cleanup has two correlated origin records because refresh
already emitted before cleanup failed; no new Sentry owner is added. Existing
projection limits/partial markers remain unchanged.

Provider/cloud/AX evidence: local real RPC only. Task470 owns hosted retrieval,
release matching and origin/caller terminal correlation; no customer operation was
replayed, no hosted deployment or AX claim is made.
Docs impact: updated architecture.md, code-architecture.md and beta-defect-runbook.md
for implemented diagnostic ownership and interpretation.
Deviations from task: added diagnostic-only environment/release projection at the existing
composition seams so console-only successful/unknown observations keep correct
service metadata. Added keepalive owner tests to the listed focused command.
Additional recovery proof: `confirms exact source recovery after a lost barrier reply
without replay` establishes exact PostgreSQL-independent coordinator completion,
one barrier call, successful successor admission and retained cold continuity risk.
Rejected recovery inspection joins the originating and block failures with
`lease_recovery_inspection`. The actual ProjectSandbox receiver now captures its
source stack before RPC; coordinator/caller records link emitted origins.

Native command:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.sandbox-native.config.ts tests/runtime/native/project-sandbox.runtime.test.ts -t 'bookkeeping recovery|443 real RPC'
```

Native evidence: six selected cases passed; five unrelated cases were unselected,
not claimed passed. Image digest `sha256:d0635d18655601f5db5b4189a56c8bd76cdc804d762c74a0323cfb0d31500e7a`;
three owned creations, verified zero residue. This preserves existing source/local
SQLite and native settlement proof; no Docker image rebuild or provider call.
Experiment question: does origin handoff preserve the existing physical recovery
and settlement fence? Unit ports cannot establish disk/process/RPC behavior; the
existing Docker/workerd fixture owns exact image/container cleanup.

Gate history: the first broad run was superseded by the newly identified lost
barrier reply case and stopped via its exact owned process. It also exposed a
TypeScript nullable-recovery check during that concurrent edit; the corrected
explicit record check passes focused TypeScript. This superseded run is not final
acceptance. A fresh final repository gate follows focused proof.

Follow-ups intentionally not done: Tasks452–469, hosted Task470, maintenance
scheduling redesign, source/autosave redesign and dependency upgrades.
Debug residues: task-owned scratch context/log files removed after retaining the
bounded failure evidence here. No probes, debug configuration, hosted resources or
unresolved cleanup. Normal generated build/tool caches are unchanged.

Unrelated final-gate first failure retained: the dashboard's 404 assertions all
passed, then a delayed TanStack Query notification reached React after jsdom teardown
and raised `ReferenceError: window is not defined`, attributed by Vitest to
`new-project-page.test.tsx`. No control-panel files changed. Hypothesis: pending
notification outlived that fixture, rather than a lease regression. The unchanged
focused file passed 35 cases; the unchanged full control-panel package passed
25 files / 404 cases with no unhandled error. Exact commands:

```bash
corepack pnpm --filter @vibeeasy/control-panel exec vitest run --config vitest.config.ts src/features/project-creation/new-project-page.test.tsx
corepack pnpm --filter @vibeeasy/control-panel test
```

These new observations justify one fresh full-gate attempt; they do not establish
that the intermittent dashboard teardown race is fixed. No coverage, deadline,
fixture behavior or unhandled-error policy was weakened.

Affected integration proof: the subsequent gate passed 689 Platform unit cases and
94 Platform workerd cases, then found two IDE-edit fixture failures among 536
PostgreSQL integration cases. The fixture omitted the coordinator's `completion`
method; that TypeError was previously swallowed. Added only exact read-only
completion against its existing lease state. Original primary-identity and pending
admission assertions remain unchanged. Focused real PostgreSQL command passed all
26 cases:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/ide-edit.integration.test.ts
```

Recovery case 451-F now reaches `withProjectLease` → `acquireProjectLease` through
the actual workerd coordinator result, proving `workspace.recovery_required`,
`inspect_first`, original/secondary graph and emitted origin linkage at the actual
consumer; the callback never runs. This replaces direct receiver-only inspection.

Final acceptance: fresh `corepack pnpm check` passed all 32 tasks with zero cached
results (3m51s). Platform: 64 unit files / 689 tests; 43 real PostgreSQL integration
files / 536 tests; 15 workerd files / 94 tests. Root: 36 files / 363 tests. All
required deterministic/static/docs/architecture gates passed. The focused owner
suite passed 112 tests, coordinator RPC passed 39 tests, and six selected native
cases passed with verified zero owned residue. The intermittent dashboard teardown
failure remains recorded above; its underlying race was not changed or claimed fixed.
CI was not run. No deployment or hosted diagnostic retrieval was performed.

Final candidate for every ledger row: uncommitted code/test diff on base
`d9e4aa1fa0ffdd67df9e86a3bd8e1ca5bd6714e3`, SHA-256
`a1cffe8cde96d612d4145b73b5d036158525ba8edaac89e55c375761c0f97c2e`
(`git diff --` the twelve changed Platform source/test files listed by this task).
After scratch removal, the clean owner regression passed all 112 tests again;
final queue/record changes passed docs checks and `git diff --check`.
