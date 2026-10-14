# Task 458 — Explain Candidate Health Failures

**Status:** Planned. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 457. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Make final candidate-health failure explain which observation failed. One read-only probe loop and its current tests. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** Deployment health phase → CloudflareProductionHealth probe loop → exact immutable candidate dispatcher → DeploymentPhaseFailure. Reuse current deadline/backoff, bounded response reader and terminal deployment capture.

**State, trust and configuration:** Health GET is read-only; no probe can publish, migrate, activate or change the old release. Preserve overall/attempt deadlines and cancellation. Customer response bodies are untrusted; retain validation stage/status and selected safe cause, not arbitrary body content.

**Applicable rule → owner → proof:** Bounded observation → cloudflare-health.ts → final error preserves useful final/relevant probe evidence without one Sentry capture per attempt. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Make final candidate-health failure explain which observation failed. Current catch drops every probe exception and eventually reports only candidate_health_unavailable. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`configuration.md`](../docs/configuration.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/deployments/cloudflare-health.ts` — status/type/body/JSON/schema/transport decisions and backoff.
- `apps/platform/src/deployments/cloudflare-health.test.ts` — existing deadline/read-only cases.
- `apps/platform/src/deployments/service.ts` — terminal health phase capture consumer.

**Confirmed gap at the planning baseline:** Transport exceptions, HTTP status, invalid content type/JSON/shape and aborted waits collapse into the same terminal label. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Capture once at the current terminal owner; keep bounded attempt count and useful final/first-distinct evidence locally.
- Do not include customer health body or full request URL, and do not raise the health deadline.
- Keep deliberate cancellation distinct from health rejection and from overall deadline exhaustion.

**Expected to change:** cloudflare-health.ts and its unit tests. **May change:** existing narrow phase diagnostic fields only. **Do not change:** readiness API changes, health response contract relaxation, per-attempt Sentry events or extra health retries. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Verify current App health contract and WfP dispatcher/fetch cancellation behavior. HTTP 200 alone does not satisfy the owned JSON contract; response body collection must remain bounded. Provider cancellation does not authorize mutation, though these exact health GETs are already read-only. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Retain bounded probe failure reasons

1. Track the failing validation/transport phase and available HTTP status without retaining raw body.
2. Keep a bounded meaningful cause for transport/parse failure plus attempt/elapsed context using existing semantic owners.
3. On final failure, attach that evidence to existing DeploymentPhaseFailure; explicit cancellation/deadline remains identifiable.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Prove final evidence and quiet success

1. Exercise each validation stage and transport failure through the real health adapter.
2. Verify late body/dispatch cleanup cannot replace the primary reason, and all timers/readers settle.
3. Assert a later successful probe returns success without a false terminal defect; failed loops produce one accountable terminal event.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 458-A | Wrong status/type or invalid JSON/health shape | Final failure names the actual validation stage and safe status; no body leaked. |
| 458-B | Dispatcher/fetch rejects | Original bounded transport cause retained with phase. |
| 458-C | Body exceeds bound or fails during read | Collection terminates at existing bound; useful partial/read cause survives. |
| 458-D | Attempt timeout, overall deadline and caller cancellation | Each has truthful cause/phase; timers settled and existing deadlines retained. |
| 458-E | Transient failure then success; repeated failure | Success stays successful; final failure captured once with bounded attempt evidence. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/deployments/cloudflare-health.test.ts
```

Controlled clock/transport cases are sufficient for loop decisions. Use the existing deployment integration owner only if its phase handoff changes; no blanket additional cloud loop. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470's deployment fixture retains one final candidate health cause and confirms the old live release continues serving. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/beta-defect-runbook.md` for health-stage interpretation; architecture only if the diagnostic contract changes. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [ ] Final health error distinguishes transport, response validation, timeout and cancellation where actually known.
- [ ] Selected cause/status/phase survives to the existing deployment capture.
- [ ] Loop evidence is bounded and does not create per-attempt terminal events.
- [ ] Read-only behavior, current deadline, cleanup and old-release safety remain unchanged.
- [ ] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.

