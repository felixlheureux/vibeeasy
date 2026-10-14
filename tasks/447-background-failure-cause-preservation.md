# Task 447 — Keep Background Failure Causes Through Terminal Mapping

**Status:** Complete locally — 2026-10-13; hosted acceptance remains448. **Priority:** P0 diagnostics. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **After:** [446](446-actionable-dashboard-exceptions.md). **Next:** [448](448-error-diagnostics-hosted-acceptance.md).

## Task-size gate / goal

One outcome: existing Workflow/maintenance terminal boundaries report their original failure before mapping it to a terminal control outcome. Two milestones across existing background invocation owners and their diagnostic handoff. No workflow/retry redesign.

## Engineering-quality gate

**A/B:** deployments/{workflow,workflow-runner,phase-composition}.ts and the current deployment service owner; sandbox/maintenance.ts and actual maintenance service catch owner → existing 442/444 diagnostics. Trace current composition before editing; handlers enrich/rethrow until the owning boundary captures.
**C:** preserve primary failure and secondary settlement/cleanup evidence. Durable deployment/retirement state remains authoritative. A diagnostic error cannot change retry count, NonRetryableError behavior, lease completion or reconciliation.
**D:** retain redacted original cause/phase and operation/Project/deployment/release identity. No workflow payload dump, source/output archive, provider tokens or duplicate capture at every step.
**E/F:** inspect pinned Cloudflare Workflow NonRetryableError and DO invocation lifetime before assuming Error.cause or waitUntil behavior. Use existing SDK/Worker lifetime handling and budgets; no new retention table or timeout.
**G:** actual activity/maintenance fixture → original exception captured and terminal semantics retained; correlation owner → same occurrence identity at caller/provider; diagnostic failure → unchanged durable result. No public input/UI/Form.

## Required context / current evidence

Read AGENTS.md, docs/{README,architecture,code-architecture,configuration,testing,debugging}.md, 441 and TEMPLATE.md. Inspect deployments/{workflow,workflow-runner,phase-composition,service}.ts, sandbox/{maintenance,project-maintenance}.ts and their current runtime/integration tests.

The current Workflow admission catch and phase-runner catch throw fixed deployment_admission_inspection_required / deployment_step_inspection_required NonRetryableError values and discard the caught exceptions. Inspect other terminal observation/maintenance catches in these exact owners; do not mechanically replace harmless cleanup catches or scan-and-rewrite the whole repository.

## Implementation playbook

### Milestone 1 — preserve terminal cause and capture ownership

Capture or retain the original exception with current operation/phase identity before terminal mapping, preserving its causal relationship using the pinned supported mechanism. Ensure original evidence is available even where the platform reconstructs the terminal error. Reuse 442/444 owners and exact release identity; no independent logger implementation.

### Milestone 2 — cover swallowed observation/cleanup evidence

Fix confirmed evidence loss in the selected existing Workflow/maintenance invocation owners. An observation failure can remain unknown, but must explain which observation failed and retain its cause. Cleanup failure cannot hide the primary problem or pretend an effect settled. Capture only at the accountable terminal owner; preserve per-step attempt details without duplicate defect events for one occurrence.

Any unrelated provider/DB/business defect discovered routes to a new focused task. Do not alter completed deployments or retry historical incidents to collect evidence.

## Verification / recovery

Use current focused Workflow/activity/maintenance tests, then the relevant workerd/real PostgreSQL fixture if durable transitions are exercised. Cover original admission failure, original plus cleanup failure, observation failure and diagnostic sink rejection. Assert exact terminal/retry/fence behavior as well as retained message/stack/correlation.

Focused → affected types/architecture/docs → fresh corepack pnpm check. 448 owns one hosted background failure occurrence using a disposable fixture. Preserve source integrity, saved/Live truth and cleanup receipts.


## Confirmed catch inventory and implementation sequence

Follow the [parent evidence contract](441-actionable-error-diagnostics-plan.md#mandatory-handoff-and-completion-evidence). The current concrete starting map is:

| Owner | Current behavior / required decision |
| --- | --- |
| DeploymentWorkflow.run in deployments/workflow.ts, admission callback | catch without binding throws deployment_admission_inspection_required; original cause lost |
| runDeploymentWorkflow in deployments/workflow-runner.ts, phase callback | catch without binding throws deployment_step_inspection_required; original cause also lost |
| workflow.ts database scopes | finally awaits db.$client.end after admission/runPhase; a cleanup rejection may mask the primary failure |
| WorkspaceMaintenance / createAutomaticCheckpointService in sandbox/maintenance.ts | Binding-only composition; trace its current automatic-checkpoint/retirement caller, do not add a public maintenance endpoint |
| ProjectMaintenance.alarm in sandbox/project-maintenance.ts | Already captures cause through requestTelemetry with Project context, then reschedules retained intent in a transaction; preserve this good path and inspect phase/intent correlation and secondary reschedule failure |
| DeploymentService / existing phase composition | Own durable outcomes; a returned failed/reconciling result is not automatically a newly thrown underlying exception |

Inspect these exact catches and their actual invocation lifetimes before milestone 1. Record primary cause, capture owner, available deployment/operation/intent/phase, terminal/retry behavior and cleanup for each. “Audited maintenance” without this inventory does not satisfy the task. No need to rewrite a path already retaining evidence correctly.

1. Preserve original admission **and phase-runner** exceptions before NonRetryableError terminal mapping. Use the pinned supported cause mechanism where available; independently retain original operator evidence before any runtime reconstruction can lose it. Do not invent a cause from only the terminal label.
2. Keep the mapping required for nonretryable/inspect-first semantics. Preserve known contention retry as contention; infrastructure uncertainty is not contention. Never increase admission or step retries to obtain another diagnostic sample.
3. Retain the original failure when db.$client.end also rejects. Cleanup failure on an otherwise successful operation remains a real failed/uncertain observation under the existing contract; it cannot be silently ignored to keep a success result.
4. Preserve ProjectMaintenance.alarm's existing capture/reschedule semantics. Enrich the existing owner with known phase/intent and primary/secondary evidence where missing. If the rescheduling transaction fails after capture, keep its stage and cause distinguishable without erasing the earlier failure or claiming the alarm was persisted.
5. Reuse 442/444 for private projection, classification and Sentry. Name the actual Workflow/DO lifetime mechanism; an HTTP execution-context fake with waitUntil is not proof of a Workflow invocation's behavior. Verify any required origin capture before an RPC hop.
6. Distinguish an attempt/phase occurrence from durable operation identity. Duplicate observation of the same failure should not produce per-layer issues, while a later real failed attempt must not be permanently silenced by an operation-level dedupe marker.

Milestone 1 exits after both known Workflow loss points and cleanup precedence pass. Milestone 2 exits on selected maintenance/observation capture proof with unchanged durable state. Extra independent provider/business fixes become follow-up tasks; this task cannot skip either confirmed Workflow loss because the other was fixed.

## Required case matrix

| ID | Fixture / boundary | Required observed proof |
| --- | --- | --- |
| 447-A | Admission throws a distinctive nested provider/DB exception | Original message/type/cause/stack captured with admission and operation identity before terminal mapping; NonRetryable/inspect-first behavior retained |
| 447-B | A phase callback throws a different distinctive exception | Concrete phase and original cause retained rather than only deployment_step_inspection_required; no replay of an uncertain phase or suffix |
| 447-C | Admission/phase primary failure plus db cleanup rejection; separate cleanup-only failure | Both errors and stages available where both exist; primary not masked; truthful final result and durable state; no claim of successful cleanup |
| 447-D | Known queued contention, stopped/superseded intent, and returned failed/reconciling phase result | Existing retry/terminal control behavior unchanged; no fabricated exception/root cause where only a state is available; new failure not reported at every layer |
| 447-E | Maintenance checkpoint/retirement observation rejects | Existing capture retained/enriched with Project, known intent/phase and original reason; pending intent, dirty/source truth and rescheduling remain unchanged |
| 447-F | Primary maintenance failure then rescheduling/storage rejection | First evidence survives; second failure identifies failed persistence/reschedule; no false checkpoint coverage, retirement or alarm-success claim |
| 447-G | Diagnostic sink/SDK fails within actual background invocation | Product/durable error semantics unchanged; correct lifetime owner used; bounded independent fallback, no recursive reporting or swallowed native outcome |
| 447-H | Same occurrence seen twice, later failed attempt, and concurrently active separate Project | One owning capture per occurrence; later failure remains observable; attempt/Project context isolated; no global permanent dedupe |

## Verified runner map and handoff

The current actual Workflow fixture uses Miniflare/workerd and PostgreSQL in tests/integration/deployment-workflow.integration.test.ts; maintenance runtime proof is tests/runtime/project-maintenance.runtime.test.ts. From repository root:

~~~sh
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/deployment-workflow.integration.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.runtime.config.ts tests/runtime/project-maintenance.runtime.test.ts
~~~

Extend the smallest relevant scenario to observe capture and actual terminal/durable behavior; keep current database/container prerequisites and receipt-owned cleanup. Unit injection can prove primary-versus-secondary precedence, but a stand-in NonRetryableError class alone cannot prove actual runtime retry behavior. Record selected tests/counts and the real runtime reached.

Handoff includes 447-A–H mapping, exact catch dispositions, one admission and one phase before/after example, maintenance primary/secondary evidence, durable state assertions, SDK invocation lifetime and source/caller capture ownership. 448 owns the hosted background occurrence. A generic terminal event without the original captured reason fails this task.

## Acceptance criteria

- [x] Both known Workflow admission and phase-runner loss points retain the original errors before terminal mapping. **[Proof: 447-A/B](#required-case-ledger).**
- [x] Selected background observation failures keep their cause and truthful unknown result. **[Proof: 447-E](#required-case-ledger).**
- [x] Primary plus cleanup failures remain distinguishable without masking either. **[Proof: 447-C/F](#required-case-ledger).**
- [x] One correlated owner captures each logical failure with meaningful phase/release identity. **[Proof: 447-A/B/G/H](#required-case-ledger).**
- [x] Retry, terminal deployment, maintenance, lease and source recovery semantics remain unchanged. **[Proof: 447-C/D/E/F](#required-case-ledger).**
- [x] Focused/runtime/durable-state and fresh deterministic proof plus implemented docs pass. **[Proof: 447-A–H](#required-case-ledger).**

## Stop / report

Stop at these existing terminal boundaries. No generic catch framework, workflow redesign, historical release retry or provider reset. Report TEMPLATE fields, exact catch inventory/capture owners, durable-state proof, unresolved follow-ups, hosted limits and debug residues.



## Implementation and evidence record — 2026-10-13

Starting commit: `8b2ac3ceeda727d2dbaac12c86c89be2d71fffd5`; clean tracked/untracked starting checkout. Tasks442–446 were complete locally, with hosted acceptance still owned by448. Authoritative owners remain `DeploymentWorkflow.run` → `runDeploymentWorkflow` → `DeploymentService.runPhase` and the private `WorkspaceMaintenance` → `ProjectMaintenance.alarm` boundary. Existing `requestTelemetry`, private error projection, native-origin handoff and isolated Sentry owner are reused. The existing `createDatabaseScope` owns cleanup precedence for both background paths; Workflow now reuses it rather than retaining another scope implementation.

### Research and implementation decisions

- Resolved Platform dependencies: `@sentry/cloudflare 11.6.0`, `@cloudflare/vitest-plugin 1.3.6`, `miniflare 5.20261001.0-alpha`, `workerd 1.20261001.1`, `wrangler 4.147.0`, generated types `@cloudflare/workers-types 5.20260921.1`, PostgreSQL fixture `postgres:18-alpine`. No dependency upgrades.
- [Workflow Workers API](https://developers.cloudflare.com/workflows/build/workers-api/#nonretryableerror) and generated `cloudflare:workflows` types expose `(message, name?)`, not ErrorOptions. Assign the standard local `cause` after construction; independently capture before runtime reconstruction. Local observation: instance status replaces the original label with `The execution of the Workflow instance was terminated, as a step threw an NonRetryableError and it was not handled`. Integration proof checks real termination/no replay; workerd callback proof separately checks the original label/cause.
- Generated `WorkflowEntrypoint` types expose its own `ExecutionContext`; the real Workflow fixture exercises `this.ctx.waitUntil` with the existing Sentry SDK flush and rejected outbound fetch. [DO state documentation](https://developers.cloudflare.com/durable-objects/api/state/#waituntil) establishes its lifetime owner; alarm SDK proof uses the actual `DurableObjectState`, with a narrow intercepted outbound fetch. The [Workers best-practices guide](https://developers.cloudflare.com/workers/best-practices/workers-best-practices/) was inspected. No HTTP-context stand-in is claimed as Workflow/DO lifetime proof.
- Selected native-origin projection retains bounded redacted errors, causal/aggregate relationships and source frames before maintenance RPC. Source capture is console-only; the alarm is the one caller Sentry owner. Both use the retained intent as operation identity. Existing projection bounds/redaction and Sentry release/environment owners remain unchanged; no new timeout, retention storage, setting or public DTO.

### Exact catch dispositions

| Catch/scope | Before → implemented disposition | Owner and unchanged outcome |
| --- | --- | --- |
| Workflow admission | Exception discarded → original captured before existing NonRetryable mapping; standard cause retained locally | Workflow telemetry, deployment/operation/release/admission; infrastructure uncertainty is never contention. Missing database retains its existing unavailable label. |
| Workflow phase runner | Exception discarded → original captured before existing step inspection mapping | Same invocation telemetry; no uncertain phase/suffix replay. |
| Workflow DB scopes / canonical database scope | Close could mask primary → primary plus close aggregate, cleanup phase/provider operation retained; close-only still rejects | Canonical `createDatabaseScope`; actual PostgreSQL admission/phase truth is not reverted by diagnostics. |
| `DeploymentService.runPhase` execute/inspect/settlement catches | Underlying reason lost when returning state or retaining a running claim → narrowly pass the real exception and known Project/deployment/phase/attempt to invocation owner | Workflow defers capture until local DB cleanup completes, so capture-once cannot suppress secondary evidence. Returned state alone remains quiet. Service settlement decisions are unchanged. |
| Phase composition | No terminal catch needing replacement | Existing phase capabilities and provider/business semantics retained. |
| Private maintenance binding | Error crossed RPC without originating capture → existing native projection captures original frames with Project/intent/phase before rejection | Console origin only, caller owns Sentry. Validation stays before provider work and capture. |
| Maintenance alarm | Existing original capture preserved/enriched with phase/intent; persistence phase distinguished | Same alarm owner; pending intent and dirty coverage unchanged, explicit durable reschedule retained. |
| Alarm reschedule | Secondary rejection masked original → secondary separately captured with `maintenance.reschedule`, aggregate retains primary; alarm rejects | No false checkpoint/retirement/alarm success. Existing watchdog and Cloudflare retry semantics retained. |
| Deployment public control restart-observation catches | Inspected; outside the selected background invocation capture scope | No public control/retry redesign or historical operation replay. |

### Commands and prerequisites

From repository root, with local Docker/Testcontainers and loopback workerd access:

```sh
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/deployment-workflow.integration.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.runtime.config.ts tests/runtime/project-maintenance.runtime.test.ts tests/runtime/deployment-workflow-errors.runtime.test.ts
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm check:architecture
corepack pnpm docs:check
corepack pnpm test:conventions
corepack pnpm check
```

`WRANGLER_LOG_PATH` was directed into a task-owned temporary log to avoid sandbox-external log writes. The initial sandbox-only integration/runtime preflights selected no tests: Docker socket permission denied and loopback listen EPERM. Approved local execution reached real Docker/PostgreSQL/workerd; these failed preflights are not passes. Early fixture corrections addressed the pinned Miniflare `dev.outboundService` shape, compiled `index.js` frame coordinates, the removed test-pool fetchMock export and native terminal reconstruction; no timeout, retry or coverage weakening. Local test containers/Workflow instances/DO storage are fixture-owned and settled by existing cleanup.

### Required case ledger

| Case / criteria | Changed/existing owner and exact test selector under commands above | Observed evidence and product outcome | Status |
| --- | --- | --- | --- |
| 447-A / 1,4,5 | Workflow integration `captures admission …`; `DeploymentWorkflow.run` | One platform error and real SDK envelope contain TypeError `distinct_admission_failure`, nested Error `distinct_nested_database_reason`, compiled `DeploymentProof.withDatabase` frames, operation/deployment/release/admission. Token canary removed. PostgreSQL stays queued; actual Workflow is errored despite configured retries. | Passed focused |
| 447-B / 1,4,5 | Integration `captures phase …`; runtime `retains the native NonRetryableError label …` | Distinct build exception/cause captured once before native mapping; exact native `deployment_step_inspection_required` retains original cause. DB building claim retained; suffix never executes. | Passed focused |
| 447-C / 3,5 | Integration `captures admission_cleanup …`, `captures phase_cleanup …`, `captures cleanup …`, `captures a settled unknown provider failure plus close rejection …`; canonical DB scope | Primary and close rejection appear in separate causal/aggregate nodes with cleanup stage. Close-only remains real failure after admission committed building; returned unknown provider failure plus close rejection emits one aggregate event/envelope containing both reasons while PostgreSQL remains reconciling. No success-shaped result or cleanup claim. | Passed focused |
| 447-D / 5 | Existing full Workflow fixture tests: safe suffix restart, superseded intent, automatic safe retry, queued contention, public retry/reconciliation and cancellation | All existing PostgreSQL transitions/effect assertions retained. Known contention only retries; stopped/superseded and returned state without exception do not fabricate root causes. | Passed final fresh gate |
| 447-E / 2,4,5 | Maintenance `retains checkpoint observation evidence …`, `captures retirement observation rejection …`; integration `captures phase execution and failed exact observation …` | Original nested observation/retirement reasons and Project/intent/phase retained. Failed exact deployment observation stays reconciling with attempt1/retrySafe=false, no provider replay/suffix. Dirty checkpoint epoch never advances; retirement intent remains. | Passed focused |
| 447-F / 3,5 | Maintenance `keeps maintenance primary and failed reschedule evidence …` | `distinct_primary_maintenance_failure` first capture survives, `distinct_reschedule_storage_failure` has its own reschedule phase and same operation. Actual alarm rejects with both causes; prior watchdog/pending identity remains, dirty epoch0 retained. | Passed workerd |
| 447-G / 4,5 | Workflow capture matrix uses rejected real SDK outbound envelopes; maintenance `settles the real Sentry SDK rejection …`; runtime `a rejecting diagnostic owner …` | Actual Workflow/DO lifetime reaches SDK transport and bounded delivery_failed fallback without changing terminal/durable behavior; native callback capture rejection does not run suffix. | Passed focused/workerd |
| 447-A–H / 6 | Commands above: Platform types, architecture/docs/conventions and fresh `corepack pnpm check` | Final candidate: 32/32 tasks, 0 cached, 3m43.097s; Platform 536 integration / 674 unit / 92 worker / 8 CLI cases. | Passed |
| 447-H / 4,5 | Maintenance concurrent-Project/later-attempt case; Workflow phase execution then inspection case; existing private projection capture-once suites retained in fresh gate | One owning event per real failed occurrence; later attempt has a new error/trace identity with same intent. Separate Projects retain separate correlation; no permanent operation dedupe. | Passed workerd/focused and fresh full projection gate |

### Actual output examples and handoff

Admission previously exposed only the terminal inspection label. The actual intercepted diagnostic now contains `exception.type=TypeError`, `exception.message=distinct_admission_failure token=[REDACTED]`, `exception.cause_message=distinct_nested_database_reason`, `phase=admission`, `operation_id=<fixture deployment UUID>`, canonical deployment selector, release `447-local-candidate`, and the compiled throwing/caller frames. It emits one exception envelope; a 503 delivery remains errored/queued with no phases. Build callback output similarly retains `distinct_build_failure token=[REDACTED]` and nested reason under `phase=build` before `deployment_step_inspection_required`. Both asserted outputs remove the synthetic token canary. Shared/cyclic aggregate edges use the existing explicit partial-evidence markers; serializer/depth/byte bounds remain owned by442/444 tests.

Maintenance actual capture retains `distinct_observation_root` with the same retained intent used by the alarm. Reschedule failure emits a separate `maintenance.reschedule` occurrence while preserving the first exception in the thrown aggregate. Source-entrypoint fixture proves `distinct_maintenance_provider_root` and original frames captured before rejection, with existing `nativeOrigin` receipt. The real native RPC projection regression remains the443/442 owner; this task does not claim hosted source-frame symbolication from a direct binding fixture.

448 must collect a matching disposable hosted background occurrence, source/caller correlation, Cloudflare retrieval and Sentry ingestion/symbolication using the deployed candidate. No deployment, historical release retry, provider reset, public maintenance endpoint, AX contract change or hosted acceptance is claimed here.

### Completion report

Implemented: original background causes, cleanup precedence, selected observation evidence and lifetime-owned capture at existing boundaries.
Engineering evidence: authoritative services and canonical DB scope reused; PostgreSQL/DO state and existing retry/fence/source rules retained; private error projection/redaction and config owners unchanged. No payload logger, per-layer Sentry wrapper, global dedupe, new settings or generic catch framework.
Research: official Workflow/DO/best-practice references and pinned generated types/runtime/SDK inspected; standard local cause assignment plus origin capture chosen because terminal reconstruction is lossy.
Tests: focused 6 Workflow cases, affected pre-final-scope Workflow 15 cases, maintenance/terminal workerd 23 cases, Platform types and architecture/docs/conventions passed; fresh canonical-scope complete gate passed (32/32 tasks, 0 cached, 3m46.313s; Platform 535 integration, 674 unit, 92 worker, 8 CLI cases). Final review added one provider-result-plus-close regression; it passed focused. The resumed final gate passed 32/32 tasks, 0 cached, in 3m43.097s, including Platform 536 integration, 674 unit, 92 worker and 8 CLI cases. The interrupted intervening run is not counted.
Failure/recovery evidence: real PostgreSQL/workerd proves retained queued/building/reconciling truth, no uncertain replay, contention/supersession/cancellation, and dirty/retirement intent plus watchdog preservation under primary/secondary and diagnostic failures.
Provider/cloud/AX evidence: local workerd and real PostgreSQL plus intercepted actual SDK transport; hosted ingestion/source maps belong to448. No public agent contract changed.
Docs impact: updated architecture.md and testing.md to describe implemented capture/cleanup/lifetime ownership and proof boundaries.
Deviations from task: use canonical database scope for both background paths to prevent duplicate cleanup patterns; native standard cause assignment rather than unsupported NonRetryableError ErrorOptions. Pinned runtime status is generic, verified separately from exact pre-serialization mapping.
Follow-ups intentionally not done:448 hosted proof; unrelated public-control observation behavior and historical operations.


Final acceptance run question: the added provider-result-plus-close test must join
all existing assertions in the complete fresh candidate. New evidence is one
intercepted aggregate event and SDK envelope containing both
`controlled_unknown_outcome` and `distinct_cleanup_close_rejection`, with unchanged
PostgreSQL reconciling truth and no suffix/replay. The focused test proves that
branch; it cannot satisfy the task's complete final-candidate acceptance. Target:
local repository/Docker/workerd, same 32-task gate, no hosted mutation. Cleanup:
existing fixture receipts plus the exact task-owned temporary logs. No source
implementation changes occurred after the first full pass.

The final test-candidate gate was interrupted by the user before completion. Its
log is partial, not a pass. On resume, local process inspection found no remaining
repository-task/Turbo/Vitest process; Docker listed only the pre-existing
`vibeeasy-postgres` development container, which was left untouched. A fresh gate
replaces the interrupted attempt; no provider effect or historical operation is
replayed.

Debug-residue audit: no temporary instrumentation, test bypass, source probe,
trace, configuration or scratch file was added to the repository. Final tracked
and untracked changes contain only the implementation, regressions and
documentation. Failure summaries and final gate counts are retained above; exact
task-owned temporary test/Wrangler logs are removed before the final focused
clean-candidate verification. Standard ignored build/type outputs and the
pre-existing development PostgreSQL container are retained. No owned cloud
resources, historical operations or pre-415 private state were touched.

Final clean-candidate verification passed: **16/16 Workflow integration cases**
and **23/23 maintenance/native-terminal workerd cases**, using the exact two
focused commands above after residue cleanup. Post-verification temporary logs
were removed as well. No task-owned debug residue or unresolved cleanup remains.
The pre-existing development PostgreSQL container and normal ignored build/type
outputs remain untouched. Queue advances to448; hosted evidence is not waived.
