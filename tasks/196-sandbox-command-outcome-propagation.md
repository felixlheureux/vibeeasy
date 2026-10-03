# Task 196 — Reject unknown command outcomes in internal orchestration

**Priority:** P0 — completed; no cutover until parent 194 closes.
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

- [x] Every internal command-result consumer has a recorded decision and completion check before authoritative interpretation.
- [x] Exit-zero/non-timeout unknown cannot promote readiness, restore completion or checkpoint state.
- [x] Known nonzero probe semantics and full successful source/D1/checkpoint journeys remain correct.
- [x] Error wrapping/cleanup/telemetry preserve uncertainty and the Task-195 settlement distinction.
- [x] Public exec still returns accurate bounded structured outcomes; no silent result repair.
- [x] Consumer regressions, native unknown-result proof and the full deterministic gate pass.

## Stop / report

Report consumer matrix, helper/contract owner, prevented false promotions, completed-path evidence, native result reproduction, checks/docs and remaining limits. Stop before Task 197; do not deploy or mark 194/193 complete.

## Implementation evidence — 2026-10-03

Authoritative path: REST/MCP → `HeadlessIdeService` / snapshot/restore services → existing Project lease + PostgreSQL checkpoint ledger → `WorkspaceManager` / narrow `SandboxIo` → `ProjectSandbox` native supervisor. `native-io.ts` owns one schema-derived internal command result/reply; `processes.ts` owns validation and `requireCommandCompletion`. No public schema, SDK/image version, persistence model, quota, deadline budget or retry layer changed.

State authority remains PostgreSQL for durable source/DB pairing and the existing coordinator for runtime serialization. Guest output is untrusted observation, never completion or ownership authority. Every internal command wrapper below validates completion before interpreting status/output. Unknown errors retain the existing conservative Task-195 fence; they do not establish remote settlement. Task 197 still owns stale-caller admission. Cleanup retains evidence when an unknown command may use it, uses the original deadline, and preserves primary errors in cause chains if cleanup itself becomes uncertain. Already-ready rows remain ready.

### Consumer matrix

| Consumer | Authoritative condition after known completion | Unknown mapping / blocked later effect | Regression |
| --- | --- | --- | --- |
| `WorkspaceManager.prepare`: package/module probes | `test` 0 = present, 1 = absent; other exits fail | `workspace.outcome_unknown`; no install/alternate initialization, prepared marker or dev launch | `workspace.test.ts`: package/modules unknown |
| Dependency install | Exit zero; output need not be parsed | Same; no dependency/prepared promotion or dev launch | `workspace.test.ts`: install unknown + existing completed install |
| Local D1 config/fingerprint | Probe 1 = no config; fingerprint exit zero + complete validated output | Same; no migration, absence inference or prepared promotion | `workspace.test.ts`: config/fingerprint unknown; `local-d1.test.ts` healthy/config rejection |
| Local D1 migration | Exit zero after known completion | Same; no prepared marker or preview start | `workspace.test.ts`: migration unknown + completed stop/migrate/marker/start |
| DB reset/import | Exit zero after known completion | Same; reset stops before import; unknown import is not restored and staged SQL stays available | `development-db-import.test.ts`; PostgreSQL checkpoint/restore integration |
| Snapshot context/portability/export | Known zero; complete portability JSON | Same; no usable artifact/read stream, checkpoint staging/publication or preview resume | `development-db-snapshots.test.ts`; PostgreSQL checkpoint integration |
| SQL inspection/staging | Known zero + complete validated size/hash | Same; no verified artifact; preserve intermediate SQL | `development-db-snapshots.test.ts`: inspection and staged integrity |
| Snapshot cleanup | Known zero within original deadline | Propagate own uncertainty; preserve primary cause and previously-ready DB identity | Snapshot consumer cleanup test + PostgreSQL snapshot integration |
| Git hydration | Explicit completed, no timeout, zero exit; complete observations | Existing canonical unknown mapping; no checkout promotion | `git.test.ts`: clone comparison; existing low-speed failure |
| Git HEAD/hydrated remote observation | Known zero, complete canonical SHA; exact local/remote match | Same; no null/absence inference or restore-source selection | `git.test.ts`: HEAD and hydrated remote unknown |
| Git checkpoint preparation/publication | Known branch/status/add/commit/fetch/ref/ancestry; complete output; ancestry 1 retains divergence semantics | Same; no unverified push/finalization; unknown push is only reconciled through existing fresh known observations | `git.test.ts`: branch/status/fetch/ref/ancestry/verify; existing lost-push and divergence tests; PostgreSQL staged-pair regression |
| Directory listing | Known exit 2 = validation failure; zero + complete valid JSON = listing | Same; no empty listing or validation inference from unknown | `files.test.ts`: timeout/unknown including exit 2 |
| Dev/semantic HTTP readiness | Known zero + complete HTTP code | Same; no readiness from unknown 200; startup cleanup retains cause/uncertainty | `processes-bounds.test.ts`, `code-intelligence.test.ts` |
| `CloudflareWorkspaceRuntime.exec` / `HeadlessIdeService.exec` | Public structured result stays bounded/truthful | Return explicit unknown and report telemetry unknown; retain lease | Command-boundary and IDE exec/telemetry/ownership tests |

The exhaustive `runCommand` search also covers wrapper calls inside Git and snapshot cleanup. Code intelligence has no independent command parser; it shares workspace preparation and the checked port probe. Native file/source/role operations have distinct contracts, outside this command-result assertion. No assertions infer liveness from public retry advice. The native escaped-descendant test now requires the exact exit-zero, non-timeout unknown shape and explicitly kills its owned escaped process.

### Research and documentation

Checked installed `@cloudflare/sandbox` 1.0.0 metadata/types, generated native `Container.exec`/`ExecProcess` types, the pinned supervisor result production/pipe handling, current [Sandbox reference](https://developers.cloudflare.com/sandbox/reference/) and [command docs](https://developers.cloudflare.com/sandbox/commands/), and the [official release listing](https://github.com/cloudflare/sandbox-sdk/releases). Preview process docs now redirect to current docs; the release listing did not expose a matching 1.0 changelog. Installed native types and repository supervisor behavior are pinned implementation evidence; the owned Docker regression establishes observed result shape. No upstream guarantee of group/pipe settlement is inferred from child exit. No historical Test1 cause is claimed.

Docs impact: updated `docs/architecture.md` and `docs/testing.md` for completion authority, unknown-work evidence retention, cleanup and checkpoint/preview behavior. Configuration, public contracts and deployed provider behavior remain unchanged. No deployment, namespace retirement, shared database reset or Task-197 implementation.

### Verification

- Focused Sandbox + IDE tests: **258 passed** across 25 files.
- Full default `corepack pnpm check`: **passed**, including 943 tests, type generation/typechecks, dashboard build, live starter D1, conventions, architecture, lint, docs, configuration scan and Sandbox parity.
- `corepack pnpm eval:ax`: **13/13 passed**, no unsafe retries.
- Current native image rebuilt with the documented command: image config `sha256:e18dedefc8bfe4caa295397524a5bfbee41acdd4d3dfefba408055de9cd7a82a`; base Sandbox/shim 1.0.0 unchanged. Tested working tree based on `80638d76a6fae82f7499af0f7727e78fcab8dd2b`; no new commit created.
- First complete native run: **19 passed / 2 failed**. Exit-zero unknown regression passed. D1 quiescence and Vite HMR teardown failed at `ProjectSandbox.stopRole` with `Native supervision failed`; neither assertion nor timeout was weakened. Isolated complete starter/D1 export/import/restart journey then **passed**. Final aggregate rerun recorded below.

- Final focused PostgreSQL checkpoint/restore + snapshot rerun: **26/26 passed**. New proof confirms cleanup uncertainty leaves an already-ready snapshot at the same durable identity.
- Final complete `corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox`: **21/21 passed** across 5 files (186.12 seconds), including exact exit-zero/non-timeout unknown, complete starter/D1 export/import/restart, HMR, and owned cleanup. The earlier aggregate stop failures remain recorded; one green rerun is not Task 200's parallel-reliability proof. Their root cause was not established here.
- Final `corepack pnpm docs:check`, `corepack pnpm lint` and `git diff --check`: **passed** (lint retains existing warnings).

Task 196 is complete. Task 197 is the next executable task. Tasks 194 and 193 remain open; no cloud cutover or provider retirement was performed. Native proof is local Docker/workerd evidence, not deployed Cloudflare behavior. The rebuilt image contains unchanged supervisor code; result-consumer fixes live in the Worker. Existing Task-195 workspace changes were preserved.

Final review additionally proved malformed HTTP-probe certainty cannot be downgraded after successful role cleanup: `execution.outcome_unknown` remains wrapped as `workspace.outcome_unknown`. All 16 focused process-boundary tests passed. The full default `corepack pnpm check` was rerun after this correction and the durable-cleanup regression: **passed, 945 tests**. No timing or assertion changes were used to obtain the green gate.
