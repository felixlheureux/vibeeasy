# Task 447 — Keep Background Failure Causes Through Terminal Mapping

**Status:** Queued — 2026-10-13. **Priority:** P0 diagnostics. **Parent:** [441](441-actionable-error-diagnostics-plan.md). **After:** [446](446-actionable-dashboard-exceptions.md). **Next:** [448](448-error-diagnostics-hosted-acceptance.md).

## Task-size gate / goal

One outcome: existing Workflow/maintenance terminal boundaries report their original failure before mapping it to a terminal control outcome. Two milestones across existing background invocation owners and their diagnostic handoff. No workflow/retry redesign.

## Engineering-quality gate

**A/B:** deployments/workflow.ts and current deployment activity owner; sandbox/maintenance.ts and actual maintenance service catch owner → existing442/444 diagnostics. Trace current composition before editing; handlers enrich/rethrow until the owning boundary captures.
**C:** preserve primary failure and secondary settlement/cleanup evidence. Durable deployment/retirement state remains authoritative. A diagnostic error cannot change retry count, NonRetryableError behavior, lease completion or reconciliation.
**D:** retain redacted original cause/phase and operation/Project/deployment/release identity. No workflow payload dump, source/output archive, provider tokens or duplicate capture at every step.
**E/F:** inspect pinned Cloudflare Workflow NonRetryableError and DO invocation lifetime before assuming Error.cause or waitUntil behavior. Use existing SDK/Worker lifetime handling and budgets; no new retention table or timeout.
**G:** actual activity/maintenance fixture → original exception captured and terminal semantics retained; correlation owner → same occurrence identity at caller/provider; diagnostic failure → unchanged durable result. No public input/UI/Form.

## Required context / current evidence

Read AGENTS.md, docs/{README,architecture,code-architecture,configuration,testing,debugging}.md,441 and TEMPLATE.md. Inspect deployments/{workflow,activity}.ts where present, current phase runner/capture composition, sandbox/maintenance.ts and related existing tests.

The current Workflow admission catch throws a fixed deployment_admission_inspection_required NonRetryableError and discards the caught exception. Inspect other terminal observation/maintenance catches in these exact owners; do not mechanically replace harmless cleanup catches or scan-and-rewrite the whole repository.

## Implementation playbook

### Milestone 1 — preserve terminal cause and capture ownership

Capture or retain the original exception with current operation/phase identity before terminal mapping, preserving its causal relationship using the pinned supported mechanism. Ensure original evidence is available even where the platform reconstructs the terminal error. Reuse442/444 owners and exact release identity; no independent logger implementation.

### Milestone 2 — cover swallowed observation/cleanup evidence

Fix confirmed evidence loss in the selected existing Workflow/maintenance invocation owners. An observation failure can remain unknown, but must explain which observation failed and retain its cause. Cleanup failure cannot hide the primary problem or pretend an effect settled. Capture only at the accountable terminal owner; preserve per-step attempt details without duplicate defect events for one occurrence.

Any unrelated provider/DB/business defect discovered routes to a new focused task. Do not alter completed deployments or retry historical incidents to collect evidence.

## Verification / recovery

Use current focused Workflow/activity/maintenance tests, then the relevant workerd/real PostgreSQL fixture if durable transitions are exercised. Cover original admission failure, original plus cleanup failure, observation failure and diagnostic sink rejection. Assert exact terminal/retry/fence behavior as well as retained message/stack/correlation.

Focused → affected types/architecture/docs → fresh corepack pnpm check.448 owns one hosted background failure occurrence using a disposable fixture. Preserve source integrity, saved/Live truth and cleanup receipts.

## Acceptance criteria

- [ ] Known Workflow admission loss retains the original error before terminal mapping.
- [ ] Selected background observation failures keep their cause and truthful unknown result.
- [ ] Primary plus cleanup failures remain distinguishable without masking either.
- [ ] One correlated owner captures each logical failure with meaningful phase/release identity.
- [ ] Retry, terminal deployment, maintenance, lease and source recovery semantics remain unchanged.
- [ ] Focused/runtime/durable-state and fresh deterministic proof plus implemented docs pass.

## Stop / report

Stop at these existing terminal boundaries. No generic catch framework, workflow redesign, historical release retry or provider reset. Report TEMPLATE fields, exact catch inventory/capture owners, durable-state proof, unresolved follow-ups, hosted limits and debug residues.
