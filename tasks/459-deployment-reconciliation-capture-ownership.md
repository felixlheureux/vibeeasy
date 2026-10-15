# Task 459 — Capture Deployment Reconciliation Failures for Every Caller

**Status:** Complete locally (2026-10-14); matching hosted public/Workflow evidence remains with 470. **Priority:** P0. **Parent:** [449](449-remaining-error-visibility-plan.md). **After:** 458. **Final acceptance:** [470](470-remaining-error-visibility-acceptance.md), a fresh follow-up to completed 448.

## Task-size and engineering-quality gate

One mergeable outcome: Make reconciliation failures visible for public control calls as well as Workflow execution. One deployment capture-ownership handoff through service composition and reconciliation ports. Two milestones; no adjacent framework/refactor. Before coding, refresh current paths and pass the [template](TEMPLATE.md) sizing gate; split newly discovered independent work before implementation. Completed 442–447 and existing 448 evidence remain unchanged.

**Authoritative path / known-good pattern:** REST/MCP retry/cancel/inspect controls or Workflow → scoped DeploymentService → phase/activation/workflow-control observation. Reuse the existing optional captureFailure callback already wired in Workflow, not another telemetry service.

**State, trust and configuration:** PostgreSQL durable deployment/desired/cancel/activation intent is authoritative. Unknown KV/Workflow outcome remains reconciling; a diagnostic must not trigger another KV put, Workflow restart or phase mutation. DB transactions remain closed during provider calls.

**Applicable rule → owner → proof:** Authoritative application semantics → scoped-service/service captureFailure wiring → public invocation and Workflow retain the same original cause with one accountable capture and unchanged durable state. Other template rows are excluded where this task has no form, visual design, new public input or deployment configuration change.

## Goal and dependency

Make reconciliation failures visible for public control calls as well as Workflow execution. A public retry/cancel path can return reconciling normally, so the HTTP/MCP throw handler never learns that its inspection failed. This child supplies local boundary proof; 470 owns actual hosted retrieval. Follow [449's shared evidence contract](449-remaining-error-visibility-plan.md#shared-implementation-and-evidence-contract).

## Required context and current implementation

Read AGENTS.md, docs/project-vocabulary.md, [`README.md`](../docs/README.md), [`debugging.md`](../docs/debugging.md), [`testing.md`](../docs/testing.md), [`external-dependency-research.md`](../docs/external-dependency-research.md), [`architecture.md`](../docs/architecture.md), [`code-architecture.md`](../docs/code-architecture.md), [`agent-interface.md`](../docs/agent-interface.md), and the parent research/inventory. Inspect these exact current starting points:

- `apps/platform/src/deployments/scoped-service.ts` — controlled service construction currently missing captureFailure.
- `apps/platform/src/deployments/service.ts` — runPhase/restart/status and optional callback.
- `apps/platform/src/deployments/activation.ts` — route inspect exception reduced to unknown.
- `apps/platform/src/workflows/control.ts` — termination/status secondary failure.
- `apps/platform/src/deployments/workflow.ts` — existing accountable Workflow composition.

**Confirmed gap at the planning baseline:** Only Workflow composition supplies phase reporting. Public controlled service can discard runPhase/inspection errors in a normal reconciling result; activation and Workflow-control status fallbacks can discard or replace the primary before that callback. Paths are a starting map, not permission to overwrite newer correct code. Reuse an already-correct path with executed evidence if concurrent work closes a named gap.

## Locked decisions and scope

- Keep application service shared between public controls and Workflow; transports supply context, not new business logic.
- A returned reconciling/unknown state must have an accountable protected diagnostic for an actual infrastructure exception.
- No additional KV write, cancel/restart or phase rerun for diagnostics; expected stale/absent observations are not automatically defects.

**Expected to change:** scoped-service.ts, service.ts, activation.ts and workflows/control.ts. **May change:** existing composition call sites to supply the narrow capture owner/reference. **Do not change:** Workflow orchestration redesign, activation semantics, new public operation or broad telemetry abstraction. Local helper names and the smallest coherent file split remain open; product invariants do not.

## External research / pre-implementation record

Verify current Cloudflare Workflow terminate/status failure behavior and KV eventual-consistency guarantees at the exact pinned runtime. A failed status read cannot prove termination, and an old/null route cannot prove a lost write never committed. Current direct-call contexts must retain capture delivery lifetime. Record the installed version/runtime, official source, guarantee versus observation, validity of the task assumption and implementation consequence before coding. The parent's dated research is a starting point, not permission to assume another SDK/runtime is identical. No timeout increase is prescribed; an unexpected timeout follows docs/debugging.md and the template investigation record.

## Implementation playbook

### Milestone 1 — Wire one capture owner for each invocation

1. Enumerate all DeploymentService construction paths and classify Workflow versus public/background invocation ownership.
2. Supply the existing narrow reporting callback/context in controlled public composition; avoid duplicate capture if the same exception later escapes.
3. Retain phase/operation/correlation before runPhase returns reconciling rather than throwing.

**Validate before continuing:** execute the focused owner cases below for the changed seam, inspecting actual retained evidence and unchanged product outcome. A red seam blocks caller migration.

### Milestone 2 — Preserve observation and secondary causes

1. Carry route inspection and Workflow termination/status causes to the accountable owner without changing typed unknown results.
2. Keep the original restart/terminate failure together with failed status reconciliation; distinguish verified terminal state from unavailable inspection.
3. Exercise retry and cancel through actual application/public paths as well as Workflow to prove callback coverage, durable state and one-write/no-replay invariants.

**Gate:** all named failure cases must have evidence before the final gate; no capture-call spy, generic central serializer test or secret-only assertion substitutes for exercising the origin.

## Failure / recovery proof cases

| Case | Inject / observe through actual owner | Required result and evidence |
| --- | --- | --- |
| 459-A | Public retry runPhase fails then inspect fails | Reconciling outcome remains truthful; both causes captured with public invocation correlation. |
| 459-B | Public cancel/terminate reply lost; status fails | Original and observation causes survive; cancellation not claimed complete. |
| 459-C | Activation route inspect throws after uncertain put | Original cause retained, one admitted put maximum, previous production remains. |
| 459-D | Workflow path already captures same phase failure | No duplicate terminal event introduced; source and caller records intentionally correlated. |
| 459-E | Exact successful observation and normal stale/absent state | Existing settlement/unknown semantics unchanged; routine observations quiet. |
| 459-F | Capture sink throws during returned reconciling result | Product state/result unchanged; other configured capture path still attempted. |

## Tests and verification ladder

Existing test owners / exact focused commands, run from repository root after the normal documented local prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/deployment-controls.integration.test.ts tests/integration/deployment-workflow.integration.test.ts
```

Use existing real PostgreSQL and workerd-backed fixture owners with narrow provider fault ports. Prove actual public construction, not a manually constructed service already passed a callback. Extend these owners rather than duplicating a suite. Record nonzero discovery counts and case names; zero-selected/skipped/failed is not passed. While debugging use focused checks, then affected package validation, `corepack pnpm check:architecture` when boundaries change, `corepack pnpm docs:check`, and a fresh `corepack pnpm check` for the final candidate. CI is currently manual-only; do not claim a push ran it.

**Hosted handoff:** 470 exercises one public control reconciliation failure and one Workflow/native phase occurrence, retrieving their correct operation/phase references without a second mutation. Retrieve matching evidence in 470 using existing synthetic fixtures and bounded query windows; do not replay uncertain customer operations to create a log.

## Documentation impact

`docs/code-architecture.md` capture ownership and `docs/beta-defect-runbook.md` reconciliation lookup; agent-interface only if existing safe metadata consumers need alignment. Update only contracts actually changed in the implementation commit; keep planning requirements distinct from deployed guarantees.

## Acceptance criteria

- [x] Every current DeploymentService invocation has a named capture owner for swallowed/returned uncertainty.
- [x] Activation and Workflow-control inspection failures retain actual primary/secondary causes.
- [x] Public control paths produce discoverable diagnostics even when returning a normal reconciling DTO.
- [x] Workflow captures are not duplicated and capture failure cannot alter product state.
- [x] KV write count, restart/cancel admission and exact read-only reconciliation remain unchanged.
- [x] Every case above has the parent ledger's exact boundary/command/output evidence; focused checks and fresh deterministic gate pass, documentation is reconciled, hosted handoff is explicit and debug residues are removed or safely accounted for.

## Stop condition and completion report

Stop when this outcome and its cases are proven. Do not absorb independent defects, perform unowned cleanup, upgrade dependencies, add a monitoring framework or mark unavailable hosted evidence passed. Route additional gaps through 449 before final acceptance.

Use TEMPLATE.md's completion report: Implemented; Engineering evidence (authoritative path, invariants/races, configuration owner, applicable rule/proof, shortcuts avoided); Research (exact source and consequence); Tests; Failure/recovery evidence; Provider/cloud/AX evidence; Docs impact; Deviations; Follow-ups intentionally not done; Debug residues. Attach the case ledger and one bounded synthetic before/after example from the actual changed output boundary.


## Pre-implementation record — 2026-10-14

Authoritative path: scoped public retry/cancel and Workflow share DeploymentService
and phase ports; keep PostgreSQL admission/desired/cancel/activation truth and
single admitted KV put unchanged. Reuse the existing captureFailure callback and
request-family Telemetry cache/lifetime. Public composition collects swallowed
phase evidence until its DB scope settles, then captures once (including secondary
cleanup if it escapes); the transport's later throw capture shares the same error
objects/cache. Pure DB admission/observation callers have their existing transport/
Workflow/checkpoint throw owners, not a second service sink. Route inspection
exceptions must reach runPhase's existing unknown catch; ordinary old/null/stale
reads remain quiet unknown. Workflow terminate/restart plus failed exact status
observation retain both causes; no additional provider call or retry.

Research: inspected pinned Workflow/Workers types and current composition/caller
inventory. Official [Workflow control/status](https://developers.cloudflare.com/workflows/build/trigger-workflows/)
and [KV consistency](https://developers.cloudflare.com/kv/concepts/how-kv-works/)
confirm distinct terminate/status calls and eventually consistent reads. Neither
failed status nor old/null route proves non-execution; retain VibeEasy's stricter
one-write/inspect-first rules. Existing request/MCP telemetry already retains SDK
delivery through its real Worker context; pass that owner, never create a new sink
or request/provider payload. No provider API/version/configuration change.

Experiment: actual REST/MCP/scoped public construction with existing isolated real
PostgreSQL and narrow fault ports; actual terminal sink graph/correlation and
Workflow workerd capture counts. Add source-side Workflow-control cause proof and
activation exact-inspect failure proof to their existing owners as needed. Costly
owners run serially; no cloud writes/Workflows or second unknown effect for logs.
Then affected type/static/docs and a fresh full gate for the final candidate.


## Completion evidence — local candidate

Implemented the existing callback in scoped retry/cancel composition, passing the
REST/MCP request-family telemetry owner. Evidence is captured after database close;
a later throw uses the shared error cache. Activation route errors now reach the
service's existing reconciling catch. Restart/terminate plus failed status reads
retain an AggregateError with the original cause. No new provider call, admission,
KV write, retry, configuration or public schema was added.

Invocation inventory: public production/inspect/history use pure DB services and
existing HTTP/MCP throw owners; controlled retry/cancel use scoped callback plus
transport throw owner sharing identity; Workflow admission retains its explicit
catch owner; Workflow phase invocation retains its existing collected callback and
post-close terminal owner. No other production DeploymentService constructor exists.

Research consequence: current Cloudflare Workflow control/status and KV documents,
pinned types and actual local workerd proof support keeping unavailable observation
unknown. No provider guarantee or hosted delivery is inferred from local sinks.

| Case | Actual owner and executed evidence | State/recovery invariant |
| --- | --- | --- |
| 459-A | controls integration: scoped REST + modern/legacy MCP cancellation and scoped retry with real DB and build inspection rejection; real Telemetry console/defect graph retains distinct inspection and underlying lookup causes plus request/operation/actor/Project/deployment/phase | reconciling; one inspection, no restart/terminate |
| 459-B | controls integration: actual scoped public cancel through WorkflowControl retains distinct terminate reply loss and status unavailable; retry retains restart plus failed status | cancel_requested, durable restart marker; no second restart |
| 459-C | activation integration: lost KV response followed by unavailable/malformed inspect produces actual phase event with cause; previous active pointer retained | one admitted put; exact read later confirms |
| 459-D | actual deployment Workflow integration 16 cases incl phase execution and failed exact observation once each, and secondary DB close aggregation | existing event counts and reconciliation fences unchanged |
| 459-E | activation stale/null cases produce no new event; exact observation succeeds; existing controls success/authorization/restart/cancel cases pass | old Live retained until exact confirmation |
| 459-F | scoped sink_failure case: console throws, real configured defect sink still receives cause; scope_cleanup shares one occurrence with later throw | normal reconciling DTO or original cleanup throw unchanged |

Commands: `corepack pnpm --filter @vibeeasy/platform exec vitest run --config
vitest.integration.config.ts tests/integration/deployment-controls.integration.test.ts
tests/integration/deployment-activation.integration.test.ts` — 48/48 passed
(32 controls, 16 activation). Separate serial Workflow owner command with
`tests/integration/deployment-workflow.integration.test.ts` — 16/16 passed.
Platform `tsc --noEmit`, architecture (311 files) and docs (15 active/466 task docs)
passed. Fresh full gate result recorded below after settlement.

Bounded synthetic before/after: public cancel previously returned reconciling with
no inspection occurrence; now the actual private `platform.error` graph contains
`distinct public build inspection unavailable` → `owned underlying receipt lookup
failure`, phase `build.inspect` and correlated IDs, while the same DTO remains
reconciling. No raw source, body or credentials are added.

Docs: code-architecture records ownership and runbook describes lookup and quiet
stale observations. Deviations: use the existing activation integration owner for
KV evidence in addition to the task's two named owners. Hosted capture/search and
real provider proof intentionally remain Task 470; none was executed here. No
framework, cloud deployment, timeout/concurrency change or debug probe introduced.

Fresh final `corepack pnpm check`: 32/32 successful, 0 cached, 3m53.225s.
All lanes passed, including Platform integration 527 and unit 666, Auth integration
and unit, root 381, runtime and static gates. Removed the exact owned temporary
gate log after recording results; fixture teardown settled local DB/workerd.
No owned cloud resource, bypass, probe or unresolved debug residue remains.
Post-cleanup focused regression and docs check passed before commit. CI remains
manual-only; GitHub push does not imply deployment or hosted acceptance.
