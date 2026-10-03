# Task 194 — Close Sandbox 1.0 review blockers before cutover

**Status:** Closed by operator acceptance in Task 206; see final closeout and recorded exceptions.

**Type:** Parent Plan / Review Remediation Gate — execute the children below.
**Priority:** P0 — mandatory before Task 193; Tasks 195–199 complete; Task 200 and the combined parent acceptance remain before cutover.
**Parent:** [188](188-sandbox-sdk-1-migration-plan.md).
**Reviewed baseline:** `migrate-sandbox-1` at `ad5feaa697ac265b9d361d2e572040549035097e`, 2026-10-03.

## Goal and task-size decision

Close all five correctness findings from the Sandbox 1.0 review before native development cutover. Lease settlement, command-result interpretation, stale-caller fencing, managed-role restart and native cancellation have independently testable outcomes, so they are separate executable tasks under this single blocking gate. Follow `tasks/TEMPLATE.md` and `docs/task-authoring.md`; do not implement this parent as one unbounded cleanup PR.

Execution order on the same coordinated migration branch:

1. [195 — Separate lease settlement from public retry guidance](195-sandbox-lease-settlement-certainty.md).
2. [196 — Reject unknown command outcomes in orchestration](196-sandbox-command-outcome-propagation.md).
3. [197 — Fence stale Project mutation continuations](197-sandbox-stale-caller-fencing.md).
4. [198 — Recover exited and failed managed roles](198-sandbox-managed-role-restart.md).
5. [199 — Stop native process cancellation after exit](199-sandbox-native-cancellation-lifetime.md).
6. Run [200 — Restore parallel test reliability after Sandbox 1.0 migration](200-sandbox-migration-parallel-test-reliability.md) after the five children pass; finish its reliability evidence before closing this gate.
7. Return to [193 — Development cutover and recovery acceptance](193-sandbox-1-cutover-recovery-acceptance.md) only after both 194 and 200 pass.

Task 193 is not the place to discover or waive these known defects. Its deployment, namespace deletion and resource-retirement actions must not run while this gate is open. Tasks 141 and 189–192 retain their historical completion records; do not reopen them or overwrite their checked evidence. Task 184 remains independent.

## Review findings and mandatory proof

| Finding | Current failure path at the reviewed baseline | Owner and required regression |
| --- | --- | --- |
| F1 — Ordinary edit conflict causes destructive recovery | `withProjectLease` uses `error.definition.retry === "inspect_first"` to retain ownership. Edit-context errors are raised before the source write, but their retained lease expires into `needsRecycle` and `destroyCompute`. | 195: stale/ambiguous/no-op edits preserve unsaved source and compute generation, release settled ownership and allow the next read without waiting for recycle. True pending remote work remains fenced. |
| F2 — Unknown execution accepted as success | A supervisor result may have exit 0, no timeout and `execution_outcome: "unknown"`. Several preparation/D1/snapshot consumers check only exit/timeout. | 196: audit every internal `runCommand` consumer; unknown cannot authorize installation/migration success, empty-state inference, prepared-marker promotion, DB-restore completion or checkpoint finalization. |
| F3 — Old orchestration can resume after losing its lease | Heartbeat false/rejection is ignored; the runtime mutation boundary does not enforce the caller's lease/epoch. Recycling a container cannot cancel a paused platform Worker. | 197: pause A after initial authorization, expire/revoke A, activate B, then resume A. Old commands/writes/startup and checkpoint publication/finalization must be rejected or already-admitted effects safely settled before B is admitted. |
| F4 — Exited role is returned instead of restarted | Supervisor `start` returns an existing exited record; semantic startup uses a new command generation and throws before its cleanup block. | 198: next request restarts a definitely exited dev/semantic role; failed-launch residue recovers without duplicate live roles, PID-reuse confusion or deleting uncertain ownership. |
| F5 — Deadline sends a native signal after exit | `supervisedJson` keeps the exec signal connected until exit AND pipe draining finish. Outer timeout may abort an already-exited process. | 199: exit resolves while output is still pending; outer timeout must bound/stop draining without aborting or killing the exited native process. Live-process termination remains bounded. |

This file records reviewed code paths and required regressions. Implementing agents must reproduce each case in committed tests; previous conversational probe descriptions are not checked-in test evidence or proof of deployed Cloudflare behavior.

## Shared engineering invariants

Read current branch contents before editing. Preserve newer correct work and implement only remaining gaps. Keep one native runtime and the existing application-service/ProjectCoordinator/provider boundaries. No SDK downgrade, speculative upgrade, parallel provider framework, new approval layer or timeout inflation.

Public retry guidance, execution outcome, and whether remote work may still mutate are different facts. Do not fix F1 by always releasing failed operations, F2 by turning unknown into completed, or F3 by trusting a one-time preflight check. A lost response is not rollback; an abort is not remote settlement.

Use explicit private certainty/fencing data at the existing owner when necessary, never provider/lease tokens supplied by public clients or read from generated app content. Source, process records and supervisor output are untrusted. Keep generation/lease authority outside the guest, and validate all provider observations before using them as control data.

Ordinary edit conflicts must never trigger compute destruction. Preserve coordination against truly unresolved work, preferably with revocation and bounded termination/observation rather than deleting a working tree. Do not add automatic destroy as generic error recovery. If an existing lease-recovery shutdown remains, document its exact admission/settlement proof and data consequence; never describe it as absent or trigger it solely from `inspect_first`.

Retain absolute deadlines, output/file quotas, non-waking passive observation, Git credential isolation, preview capabilities and source/D1 checkpoint pairing. Necessary internal changes are allowed under the user's development-stage clean-break authorization. No compatibility scaffolding, unrelated DB reset, deployment or Test1 reset is part of these fixes.

## Applicable owner → proof map

- Recovery/coordination: `ide/coordinator-client.ts`, `sandbox/coordinator*.ts`, `project-sandbox.ts` → service-level conflict proof plus native/durable stale-caller races; no second lock service.
- Command certainty: `native-io.ts`, `processes.ts`, existing `VibeEasyError` contract → exhaustive internal consumer audit and injected unknown results; public exec remains truthful.
- Native lifetime: `native-process.ts`, image supervisor/file-pin helpers → actual process/pipe/role tests, not mocks of the old SDK.
- Configuration: existing `RuntimeConfig`/`QuotaPolicy` → no duplicate operational limits or fresh deadline budgets.
- Testing: existing unit, PostgreSQL integration and explicit native Docker/workerd tiers → narrow regressions then aggregate checks. No UI redesign, new model runtime or cloud test framework.

## Integrated closeout before 193

After all children, run the actual current scripts from the repository root:

```bash
corepack pnpm --filter @vibeeasy/platform types:check
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm check
corepack pnpm eval:ax
corepack pnpm sandbox:check
git diff --check
```

Build the current custom linux/amd64 image and run the explicit native suite using the supported image/Docker setup in `docs/local-development.md` and `apps/platform/vitest.sandbox-native.config.ts`. Reuse the documented runner; do not silently substitute unit fakes or a stale image. Run affected Auth/dashboard browser journeys if internal contract changes reach those consumers. Missing Docker/image/browser prerequisites are blocked evidence, not passes.

Require a combined same-owned-Project native regression: unsaved file → edit conflict → immediate read with no recycle; genuine unknown command → no false ready/checkpoint success; revoked A cannot mutate B; exited semantic role → next request restarts → subsequent source/command read works; late stream drain never signals an exited native process. Fault injection stays local/owned and is not claimed as reproduction of Test1's exact provider storage reset.

Update active architecture/testing docs to the implemented certainty, fencing and process-lifetime model. Record an explicit erratum in this task's completion evidence: the reviewed Task-192 report's broad statement that no automatic error-triggered destroy exists was not true at `ad5feaa`; F1's retained-lease/expiry path did reach `lease_recovery`. Preserve Task 192 as a historical report rather than silently rewriting it. Describe the final implemented behavior accurately.

Before handing off, attach a compact matrix: finding → changed owner → regression → exact tested SHA/image → remaining provider limitation. Full-check success before these tests is not evidence that these cases were covered.

## Acceptance criteria

- [ ] Tasks 195–199 complete with their targeted regressions and no weakened existing assertions.
- [ ] F1–F5 are each represented in checked-in tests and the final evidence matrix.
- [ ] Conflict handling cannot lose unsaved source; unknown execution never becomes false success; stale callers cannot affect replacement ownership.
- [ ] Managed roles restart safely and native cancellation stops at process exit while overall output remains bounded.
- [ ] Full deterministic checks and the rebuilt-image native suite pass at the final remediation SHA.
- [ ] Active docs and the Task-192 erratum state actual destruction/lease semantics; no historical cause claim is invented.
- [ ] Task 193 is explicitly unblocked only after this gate; its provider/cutover obligations remain intact.

## Stop / completion report

Report all five dispositions, exact code/test locations, native versus deterministic proof, ownership/unknown-outcome semantics, image/SHA, commands/results, docs, and remaining provider limitations. Stop at readiness for Task 193. Creating or completing these code fixes is not authorization to deploy, delete the old namespace or claim Test1's historical root cause solved.

Task 197 completion: durable receiver admission, heartbeat-loss cancellation, persistent ownership/effect identities and exact owned recovery are implemented. Full default check (956 tests), AX (13 scenarios), native stale-caller/real-PostgreSQL races and healthy/conflict paths passed. Native aggregate reliability remains Task 200: two final aggregate runs each passed 23/24 with different install/inactivity failures; the unchanged semantic test passed in isolation, and an earlier complete aggregate run passed 24/24. See Task 197 for actual outcomes and fail-closed unresolved-effect limitations. This parent gate remains open.

Task 198 implementation is finished, but its required final native semantic/starter acceptance is pending. Native role admission/restart/failure/identity/cleanup regressions passed; the latest aggregate passed 25/27 and failed TypeScript installation and the first D1 migration before role startup. Those setup failures reproduced in isolated final-image and pre-task-supervisor runs. See Task 198 for image and exact evidence; Task 200 retains the reliability owner. Task 198 stays open, Task 199 is untouched, and this parent gate does not waive the missing end-to-end proof.

## Task-199 integrated evidence and remaining gate

Task 199 completed the native cancellation owner and audited supervisor, Files/shim, file-pin and readiness paths. The rebuilt-image aggregate passed **28/28 native tests** across seven files, including the previously missing Task-198 semantic and starter/D1 acceptance. Task 198 is now complete; its earlier failed runs remain recorded and no causal diagnosis is inferred. Task 199 separately passed **53 focused tests**, the actual-native post-exit drain barrier and live-abort/exit inspection, the full default repository check and **13/13 AX scenarios**. Exact commands/runtime/image and final checks are in [Task 199](199-sandbox-native-cancellation-lifetime.md).

All rows below were exercised at baseline `4d336e3ba8503af10cc00449efe64b0badc64c24` plus the uncommitted Task-199 diff, native rebuilt image `sha256:39ee1b28219841e393064169d08616cdea2dc0abe748bfafbe7b13b1481458b9`. These are separate owned fixtures, not the required single combined same-Project journey.

| Finding | Final owner | Executed regression | Remaining limit |
| --- | --- | --- | --- |
| F1 | IDE lease settlement + native admission | Real PostgreSQL/ProjectCoordinator edit conflicts retain unsaved source and allow immediate reads without recycle. | No new deployed failure/incident claim. |
| F2 | Command completion consumers + checkpoint/restore | Injected unknown completion cannot promote state; native timeout/retained-pipe results stay unknown. | Unknown remote effects remain inspect-first. |
| F3 | ProjectCoordinator epochs + receiver admission | Native stale caller and live-effect barriers, including DO eviction and PostgreSQL publication receipts. | Unresolved effects remain fenced; no real GitHub/R2 race claimed. |
| F4 | Native role supervisor + DO/callers | Exited/failed role replacement, identity preservation, real semantic outline and complete starter/D1 restart. | One aggregate pass does not prove repeated-run reliability. |
| F5 | Native exec seam + bounded pipe/file-pin waits | Controlled exit/stream/deadline/Files races, actual native EOF barrier, live abort and subsequent exit inspection. | EOF stall is explicit consumer fault injection; local workerd is not cloud acceptance. |

**Historical erratum:** Task 192's statement that no automatic error-triggered destroy existed was false at reviewed `ad5feaa`. An edit-context conflict received public `inspect_first` guidance, retained its lease and reached `lease_recovery` destruction after expiry, losing unsaved source. Task 195 separates private settled rejection from public retry guidance; settled missing/ambiguous/no-op edits release ownership and preserve source. Automatic lease-recovery destruction still exists for unresolved already-admitted work, with Task-197 revocation/effect fencing and attributed intent; it is not ordinary edit-conflict recovery and can discard ephemeral uncheckpointed data. Preserve Task 192 as historical evidence rather than silently editing its report.

This gate remains open. Next executable work is Task 200's five-clean-default-run reliability proof. The single combined same-Project F1–F5 journey also remains to be executed before gate closure. Neither the independent aggregate passes nor the historical erratum authorize Task 193 deployment/retirement, Test1 reset or a historical root-cause claim.


## Operator-accepted Task-206 closeout — 2026-10-03

The user directed us to move on during Task 206's repeated acceptance. This gate is closed by explicit operator acceptance with the remaining repetitions waived; this is not a claim that every original acceptance checkbox was proven. [Task 206](206-test-architecture-ci-acceptance.md#implementation-and-operator-accepted-closeout--2026-10-03) records exact configuration, versions, counts, timings, resource samples, failed fixture/launcher experiments and skipped work. Four final-configuration default checks passed (992 tests each), independent package and Worker lanes passed, and the combined same-owned-Project F1–F5 native/PostgreSQL journey passed. GitHub CI remained suspended/manual-only and unexecuted as requested. Task 193 is next; deployment/retirement and shared-resource mutation were not performed.

Task-200 reconciliation: live creation receipts fixed the demonstrated retrospective Docker ownership leak; offline native/explicit egress separation removes public registry availability from deterministic correctness; Turbo outer admission and shared finite Node/workerd budgets replace unbounded nested package scheduling. Actual final task overlap peaked at two, Node workers at four and default workerd at two, versus historical 13 Node workers/six workerd. This is measured resource reduction, not proof that one mechanism caused every historical failure. External TLS/provider variability and Test1's historical cause remain unproven. Final repeated native/overlap, egress, the fifth final default and new matched serial control were stopped/waived, so reliability beyond the recorded samples remains unverified. Existing Task-200 raw failure tables, serial comparison and Task-194 destruction erratum remain intact; Tasks 195–199 are not reopened. The prior automatic retained-lease recovery could destroy ephemeral source; ordinary settled conflicts now release ownership, while unresolved durable command effects remain fail-closed.
