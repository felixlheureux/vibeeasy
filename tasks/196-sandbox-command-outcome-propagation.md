# Task 196 — Reject unknown command outcomes in internal orchestration

**Priority:** P0 — before Task 193.
**Parent:** [194](194-sandbox-1-review-remediation-gate.md).
**After:** [195](195-sandbox-lease-settlement-certainty.md). **Next:** [197](197-sandbox-stale-caller-fencing.md).

## Goal / task-size gate

Every internal command consumer must require known completion before using exit status or stdout to certify an orchestration step. This is one result-contract correction across the existing native execution consumers, not a supervisor rewrite or new retry layer.

## Defect and starting map

At reviewed commit `ad5feaa`, the supervisor can return:

```json
{"kind":"result","exit_code":0,"timed_out":false,"execution_outcome":"unknown","stdout":"...","stderr":"...","truncated":false}
```

That is intentional: main-child exit does not prove all relevant work/output settled. An escaped descendant or pipe failure can leave the result unknown without a timer expiry. Several callers currently check only `timed_out` / `exit_code` and then proceed to prepared-state promotion, D1 import completion or snapshot processing.

Read parent 194, current task/testing/architecture/configuration rules and the Task-195 settlement contract. Inspect:

- `apps/platform/src/sandbox/native-io.ts` — `CommandReply` / `CommandResult`.
- `sandbox/native-process.ts`, `sandbox-native/process-supervisor.mjs` — structured result production and validation.
- `sandbox/processes.ts` — `runCommand`, readiness probes; public result must remain truthful.
- `sandbox/workspace.ts` — dependency/config probes, installs, migrations, marker publication.
- `sandbox/local-d1.ts` — config/fingerprint interpretation and migration success.
- `sandbox/development-db-import.ts`, `development-db-snapshots.ts` — reset/import/export/portability/cleanup.
- `sandbox/git.ts`, `files.ts`, `directory-list-script.ts`, code-intelligence consumers — identify any remaining result checks.
- `ide/service.ts`, development checkpoint/restore services and their tests — finalization and public telemetry/outcome.

Search all `runCommand` callers and command-result consumers, including helper wrappers. Do not patch only the named examples.

## Locked invariant / owner → proof

```text
unknown outcome -> do not consume stdout/exit code as authoritative success or absence
known completion -> interpret exit code according to that command's semantics
```

Keep `workspace.exec` able to return a bounded explicit unknown result. Do not globally throw away the structured public result merely to simplify internal code. Prefer one small internal completion assertion/narrowing helper beside the existing execution owner, with schema-derived result types and no public DTO copy.

Known completion does not always mean exit zero: `test -f` exit 1 can mean absence, and Git ancestry exit 1 can mean false, but only after completion is established. Truncation separately invalidates results that must be parsed completely. A timed-out or contradictory result is never completed success.

Preserve Task 195's distinction between historical outcome uncertainty and whether remote work is still live. Carry explicit uncertainty through wrapping and cleanup; mapping it to `workspace.unavailable`/backoff must not accidentally release ownership or authorize replay. Do not fix this with a blanket second attempt.

## Milestone 1 — Exhaustive result-contract integration

Record a compact consumer matrix: caller → authoritative condition → unknown mapping → later side effect that must be blocked → regression.

Apply known-completion validation before:

- Treating package/config/directory probes as present/absent.
- Accepting `pnpm install` and writing a dependency/prepared marker.
- Reading D1 fingerprint/portability results or declaring migrations applied.
- Moving from local DB reset into import, declaring import complete or starting preview.
- Accepting SQL export/inspection/staging, declaring a restore artifact usable or finalizing a checkpoint pair.
- Interpreting Git HEAD/branch/fetch/status/ancestry output and publication observations.
- Accepting a readiness HTTP-code probe as success.
- Allowing cleanup to erase the original command uncertainty or critical intermediate evidence.

Keep the canonical `VibeEasyError` behavior at existing service/provider boundaries. Unexpected malformed result fields fail closed; do not allow a type cast or default `execution_outcome: "completed"` to make old mocks pass. Update legitimate test fixtures with the actual explicit outcome.

Audit `HeadlessIdeService.exec` telemetry: `exit_code === 0` and no timeout must not log success when `execution_outcome` is unknown. Result, internal settlement and reported outcome must agree without logging source, tokens or raw command output.

## Milestone 2 — Negative proofs and healthy-path preservation

Parameterize focused tests with the exit-zero/non-timeout unknown result above and a completed result for comparison. Prove:

1. Unknown dependency/config probe is not absence and cannot trigger alternate initialization; unknown install cannot publish a prepared marker or start the dev server.
2. Unknown D1 reset stops before import; unknown import/migration cannot mark restoration complete or expose preview readiness. Preserve source/DB evidence and canonical uncertainty.
3. Unknown SQL export/inspection/portability is not a verified snapshot; checkpoint staging/finalization does not certify the affected step.
4. Unknown Git/HTTP observation cannot authorize durable publication/ready convergence; already-confirmed earlier durability is not falsely undone.
5. Completed nonzero probes retain their specific semantics; completed success paths and existing checkpoint recovery remain green.
6. Cleanup failures preserve the initiating cause and do not convert unknown into retry-safe absence. Public exec and telemetry both say unknown for the test result.

Add one real native supervisor regression producing exit 0 with unknown settlement through an owned process/pipe case; keep it bounded and clean escaped test descendants explicitly. Unit injection tests demonstrate orchestration behavior; native reproduction demonstrates the result shape is possible. Neither is a claim about historical Test1 causality.

Use existing dependency/migration/snapshot/DB-pairing tests. A generic assertion-helper unit test alone is insufficient; test at the consumer that would otherwise commit readiness/durability.

## Scope and quality constraints

Expected changes stay in the execution-result helper and actual orchestration consumers plus focused tests/docs. Public schemas, SDK/image version and D1 persistence model remain unchanged unless a narrow necessary correction is documented. No new framework, raw message matching, timeout inflation, hidden retries, blanket catch-and-ignore or removed safety assertions.

A source/DB step known durable before a later failure stays durable; this task must not cause an agent to duplicate checkpoints after a runtime-resume failure. Maintain original deadlines rather than assigning fresh per-step budgets.

## Verification / acceptance

Run focused process, workspace, local-D1, import/snapshot and Git tests; existing real PostgreSQL checkpoint/restore integration; documented native Docker suite; `corepack pnpm check`, `corepack pnpm eval:ax`, and `git diff --check`.

- [ ] Every internal command-result consumer has a recorded decision and completion check before authoritative interpretation.
- [ ] Exit-zero/non-timeout unknown cannot promote readiness, restore completion or checkpoint state.
- [ ] Known nonzero probe semantics and full successful source/D1/checkpoint journeys remain correct.
- [ ] Error wrapping/cleanup/telemetry preserve uncertainty and the Task-195 settlement distinction.
- [ ] Public exec still returns accurate bounded structured outcomes; no silent result repair.
- [ ] Consumer regressions, native unknown-result proof and the full deterministic gate pass.

## Stop / report

Report consumer matrix, helper/contract owner, prevented false promotions, completed-path evidence, native result reproduction, checks/docs and remaining limits. Stop before Task 197; do not deploy or mark 194/193 complete.
