# Task 447 — Keep Background Failure Causes Through Terminal Mapping

**Status:** Queued — 2026-10-13. **Priority:** P0 diagnostics. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **After:** [446](446-actionable-dashboard-exceptions.md). **Next:** [448](448-error-diagnostics-hosted-acceptance.md).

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

- [ ] Both known Workflow admission and phase-runner loss points retain the original errors before terminal mapping. **Proof: 447-A/B.**
- [ ] Selected background observation failures keep their cause and truthful unknown result. **Proof: 447-E.**
- [ ] Primary plus cleanup failures remain distinguishable without masking either. **Proof: 447-C/F.**
- [ ] One correlated owner captures each logical failure with meaningful phase/release identity. **Proof: 447-A/B/G/H.**
- [ ] Retry, terminal deployment, maintenance, lease and source recovery semantics remain unchanged. **Proof: 447-C/D/E/F.**
- [ ] Focused/runtime/durable-state and fresh deterministic proof plus implemented docs pass. **Proof: 447-A–H.**

## Stop / report

Stop at these existing terminal boundaries. No generic catch framework, workflow redesign, historical release retry or provider reset. Report TEMPLATE fields, exact catch inventory/capture owners, durable-state proof, unresolved follow-ups, hosted limits and debug residues.

