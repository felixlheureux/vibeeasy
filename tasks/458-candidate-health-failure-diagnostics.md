# Task 458 — Explain Candidate Health Failures

**Status:** Complete locally (2026-10-14); matching hosted health/old-Live evidence remains with 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 457. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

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

- [x] Final health error distinguishes transport, response validation, timeout and cancellation where actually known.
- [x] Selected cause/status/phase survives to the existing deployment capture.
- [x] Loop evidence is bounded and does not create per-attempt terminal events.
- [x] Read-only behavior, current deadline, cleanup and old-release safety remain unchanged.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Pre-implementation record — 2026-10-14

Authoritative path: existing productionHealthPhase → CloudflareCandidateHealth →
exact candidate dispatch GET → DeploymentPhaseFailure → existing DeploymentService
terminal capture. Reuse the current strict App contract, absolute/attempt timers,
backoff and canonical bounded error projection. No probe mutates business/provider
state or selects another candidate; old activation/serving truth is untouched.
Keep only first-distinct/final bounded probe evidence and attempt/elapsed counts,
never health body, headers or full request URL. Collection stays at 1 KiB.
Late unresolved dispatch cleanup is explicitly unobserved within its attempt
budget, not a reason to delay/retry a mutation. Timely cleanup failures retain
primary/secondary roles. No per-attempt terminal capture.

Research: inspected pinned Platform Worker types/config, current App standard
and config values (60 s whole health, 35 s attempt, 1 s retry delay). Official
[dynamic dispatch](https://developers.cloudflare.com/cloudflare-for-platforms/workers-for-platforms/configuration/dynamic-dispatch/)
and [Request](https://developers.cloudflare.com/workers/runtime-apis/request/)
document get(candidate).fetch(Request); preserve local abort supervision rather
than assuming binding signal propagation. HTTP 200 is insufficient without exact
JSON/content-type/body validation. Production phase's existing overall timer
will supply an owned deadline reason (small health.ts diagnostic-only change)
so it is distinguishable from deliberate caller cancellation. No deadline,
contract, endpoint, header, candidate or retry change is admitted.

Experiment: existing health owner with controlled transport/Response/Streams and
fake clocks, asserting actual retained graph and real terminal Telemetry sink;
then the existing production Workflow integration owner if phase handoff changes,
followed by type/docs/static and fresh full gate. Local fixtures only, no cloud
loop; expensive suites run serially with their existing exact teardown.

Focused evidence: original 8/8 retained; expanded owner passed 18/19. The missing
attempt-timeout assertion exposed that first/final dispatch abort messages are
identical even when their phases differ. Preserve first-distinct phase as well
as text; this is a bounded evidence-selection correction, not a clock/retry
change. Real response-validation/transport/cleanup, actual terminal capture and
production overall-timer handoff already passed. Rerun the exact owner, then the
existing real PostgreSQL deployment-activation integration owner for phase
handoff/old-release safety (local routes/provider ports only), serially; fixture
teardown stays exact. No broad gate has been attempted yet.

## Final-candidate validation record

Health owner passes 19/19: actual status/type/JSON/schema/read/limit/transport/
cleanup failures, timeout phases, production timer handoff, bounded graph and
real terminal sink capture once; all original success/deadline/late-response
assertions retained. Existing `deployment-activation.integration.test.ts` passes
16/16 with isolated real PostgreSQL (1.420 s execution), proving exact-B health,
prior A serving and activation/cancellation invariants. TypeScript passes.
Before fresh full acceptance: question is complete repository compatibility of
this exact phase diagnostic change; focused owners cannot prove all callers.
Target `corepack pnpm check`, cache:false/concurrency:1, local-only fixtures and
existing exact cleanup, with no simultaneous costly suite. No temporary probe,
configuration bypass, timeout increase or owned residue was introduced; scratch
gate log will be removed after retaining bounded results. Hosted proof remains
470; no real cloud candidate loop is admitted.

## Case ledger — final local candidate

**H:** `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/deployments/cloudflare-health.test.ts` — 19/19 passed.

**A:** `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/deployment-activation.integration.test.ts` — 16/16 passed with isolated real PostgreSQL.

| Case | Exact owner/proof within H/A | Retained evidence and unchanged outcome |
| --- | --- | --- |
| 458-A | H `retains actual health %s evidence and safe status without the response body` (status/content_type/json_parse/schema) | Actual HTTP 503 or 200 and owned validation stage survive in the final graph. Malformed JSON retains SyntaxError/source frames with an owned explanation; body canaries absent. Strict readiness unchanged. Passed. |
| 458-B | H `retains nested dispatch causes without leaking the full health URL or credentials` | Distinct connection/TLS causes and ECONNRESET survive with dispatch phase; full health URL and credential canary absent. Same exact candidate GET. Passed. |
| 458-C | H body_limit/body_read variants and original oversized/stalled-body cases | Existing 1 KiB collection bound rejects 1025 bytes before accumulation. Distinct actual stream-reset cause/status and primary plus cleanup evidence survive; cancellation occurs and timers settle. Passed. |
| 458-D | H `distinguishes attempt timeout, owned overall deadline and deliberate caller cancellation`, `hands the production phase's actual overall timer reason to health and settles it`, original stalled-dispatch cases | Attempt-timeout and overall-deadline phases retained even when dispatch messages match. Owned human-stop cause stays cancellation; no invented deadline. Late dispatch cleanup is explicitly unobserved in budget. Original clocks, zero remaining test timers. Passed. |
| 458-E | H `keeps bounded first/final probe evidence and one actual terminal capture for a failed loop`, original transient-success/late-response case; A exact-B/old-A and failed-health cases | Real terminal Telemetry sink emits one platform.error, deduped on repeated capture; first-distinct/final graph stays under 20 nodes in fixture while attempt count matches actual GETs. A later success remains successful and late response is canceled. Failed health preserves old A and denies route admission; no provider mutation. Passed. |

Changed-boundary example: before, repeated HTTP 503 became only
`candidate_health_unavailable`. After, the same adapter's final terminal graph
retains `Candidate health returned HTTP 503` with `phase: health.status`, status
503, actual probe count/elapsed summary and owned overall-deadline provenance.
The captured occurrence includes first-distinct content-type failure when relevant;
no body/header/full request URL is logged. One existing terminal sink capture,
zero per-probe captures. Local emitted graph/capture is proven; matching hosted
health cause and continued old-Live serving remain 470's handoff.

## Completion report — 2026-10-14

Implemented: bounded first-distinct/final probe causes with validation/status,
transport/read/cleanup, attempt timeout, overall deadline and caller cancellation
phases through the existing terminal deployment failure. No per-probe capture.
Acceptance checks map to 458-A–E above.

Engineering evidence:
- authoritative path reused: productionHealthPhase → exact candidate dispatcher → CloudflareCandidateHealth → DeploymentPhaseFailure → existing terminal Telemetry/DeploymentService.
- invariants/atomicity/concurrency model: read-only exact candidate GET; no publish/migrate/activation or old-route mutation. Existing phase eligibility/cancellation and caller-owned deadline remain authoritative.
- config/constant ownership: unchanged 1 KiB protocol bound, 60 s whole-health/35 s attempt/1 s backoff; no extra retry or tuning knob.
- applicable contract/developer rules and proof: actual controlled Response/Streams, fake clocks, real terminal sink and real PostgreSQL activation owner; useful original causes plus negative body/URL/credential assertions.
- shortcuts explicitly avoided: raw health-body logging, relaxed readiness, per-attempt Sentry, timeout increases, provider writes or success-shaped observation failures.

Research: official dispatch/Request sources, pinned types/config and exact App
health contract were checked before coding; local abort supervision is retained
rather than assuming binding cancellation propagation. HTTP 200 alone is not
readiness and health never establishes ownership.

Tests: H 19/19; A 16/16; TypeScript, Biome, architecture and docs pass. Fresh
`corepack pnpm check` passes 32/32 tasks, zero cached, 3m46.844s. CI remains
manual-only; push is not CI evidence.

Failure/recovery evidence: all ledger rows passed. Phase-aware first-distinct
selection retains attempt timeout when the final dispatch-abort message matches.
Caller cancellation remains distinct; primary HTTP/read and secondary cleanup
survive. All test timers settle; late response cancellation is handled without
replacing the primary or falsifying a later successful observation. Existing exact
B readiness, old A serving, cancellation and activation admission remain intact.

Provider/cloud/AX evidence: local controlled dispatcher and PostgreSQL only; no
hosted candidate, publication, routing write or deployment. 470 retrieves the
matching final health occurrence and verifies continued old-Live service.

Docs impact: defect runbook and code architecture now describe health phases,
bounded evidence, known clock provenance and terminal capture ownership; queue
and parent 449 carry local completion.

Deviations from task: health.ts supplies an owned overall-deadline Error reason
so a real production timeout can be distinguished from caller cancellation.
This diagnostic handoff changes no clock or public contract; its actual phase
and existing PostgreSQL activation owner are tested.

Follow-ups intentionally not done: hosted proof/deployment (470), reconciliation
capture changes (459), health response/API redesign and unrelated provider work.

Debug residues: none. No temporary probes, bypasses or debug config; isolated
PostgreSQL fixtures/clients closed through existing teardown and fake timers
fully settled. Task scratch gate log removed after recording bounded evidence.
