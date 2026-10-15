# Task 529 — Prove bounded workspace Durable Object requests before cutover

**Task contract:** 2
**Kind:** acceptance
**Status:** planned
**Priority:** P0
**Depends on:** [503](503-retired-workspace-coordination-removal.md)
**Open questions:** none

## Goal

Accept the integrated workspace request budgets before development reset/cutover, with reproducible call counts and unchanged reliability. Execute immediately after 503 and before 492. Tasks 495/496/498/499 and 477/486/487/502 own implementation; this task connects their proofs and prevents reduced request counts from hiding longer active duration, skipped saves or lost failure evidence.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | Existing Worker/native acceptance fixtures and their request-count assertions; concise evidence in this task. |
| Necessary adjacent changes | Config-invalid/non-default cases and scoped browser traces only where predecessor evidence cannot prove the integrated boundary; docs reflecting actual accepted policy. |
| Excluded work | Another coordinator/queue/scheduler, generic metrics/billing platform, transport migration, runtime redesign, production resources or unrelated performance suites. |
| Environment / publication | Local deterministic/native acceptance only here. 492 owns scoped resource reset, 489 coherent deployment, 504 the exact hosted request evidence below. No cloud action is authorized by authoring this task. |

Route a discovered implementation defect to its smallest owning task and keep this acceptance blocked until corrected. Do not silently absorb a cross-domain rewrite or move required proof to an optional follow-up.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), [docs map](../docs/README.md), [task authoring](../docs/task-authoring.md), [template](TEMPLATE.md), [queue](README.md), [configuration policy](../docs/configuration.md#planned-workspace-request-budgets), [testing](../docs/testing.md), [debugging](../docs/debugging.md), and parents [493](493-agent-workspace-reliability-plan.md)/[471](471-background-source-autosave-plan.md).

- Input → IDE service → ProjectSandbox owner: `apps/platform/src/ide/service.ts`, `sandbox/project-sandbox.ts`, public workspace contracts and shared REST/MCP registry. Read the real replacement paths after 503.
- Reuse predecessor DO/native tests, bounded fault ports and dashboard query fixtures. No mock service result can establish the number of real DO stub calls.
- Audit baseline `94ff215f076cda585c55a970535fe157335b81ca`: `ide/lease-admission.ts` polls acquire with a 500 ms configured delay and 60-second admission budget; `ide/coordinator-client.ts` heartbeats every 30 seconds during a lease; `ide/service.ts` separately marks maintenance activity. These are code observations, not deployed request volumes. Existing maintenance already has bounded failure backoff.
- Source audit pins: Sandbox 1.0.0, Wrangler 4.147.0, Miniflare 5.20261001.0-alpha, compatibility date 2026-09-21, including `durable_object_io_tasks_prevent_eviction`. Re-read actual lockfile/image/config at execution; record changes rather than restoring stale pins.
- Preserve 454 anti-storm behavior, 526 execution ownership, 527/528 original-cause diagnostics, 490 source guarantees and all suspended/host-specific acceptance boundaries.

Record branch, remote target, base, predecessor status and unrelated work at start. No completed task or in-flight scope is reopened by this plan.

## Decisions and invariants

| Concern | Locked answer / owner / proof |
| --- | --- |
| Accounting | Count actual DO entry calls by class, method and bounded scenario phase. Record HTTP/RPC/alarm deliveries separately from Worker service RPC, native I/O, internal method calls and storage writes. Account for SDK traffic and provider alarm redelivery explicitly. |
| Budget | Use the fixed behavioral ceilings in configuration policy and predecessor evidence; positive call ceilings for other paths must be written and justified from their necessary transitions before the regression assertions are finalized. Never auto-update expectations from observed counts or hide an unclassified call. |
| Reliability | Keep authorization, generation checks, pending-source protection, unknown-outcome inspection and cause preservation. No cached authorization/admission truth, dropped failures or disabled save to satisfy cost tests. |
| Config | Exercise numeric defaults plus non-default validated timing/count limits, relationships and consumer propagation. No environment variable per knob; request-count test ceilings are not runtime quotas. |
| Trust | Reuse bounded existing diagnostic/test evidence. No source, argv, output, credentials, provider payloads or Project/path-as-metric-label logging; no new telemetry service or per-request durable counter writes. |
| External behavior | Official [pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [alarms](https://developers.cloudflare.com/durable-objects/api/alarms/), [metrics](https://developers.cloudflare.com/durable-objects/observability/metrics-and-analytics/) and [lifecycle](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/) were checked for the design. Direct stub calls count separately; duration and storage are distinct; alarm delivery can repeat. Revalidate against current pins, distinguish guarantees from observations, and measure held duration as well as calls. |

**Implementation choices delegated to the agent:** minimal fixture placement, count interception at the actual owned call boundary, controlled-clock/barrier design and report layout. Prefer extending an existing fixture over a second harness. A new `tests/runtime/workspace-request-budget.runtime.test.ts` is permissible only for otherwise uncovered integrated assertions.

**No open questions:** resolve all required behavior, accounting, configuration, proof and delivery questions. Unknown provider facts or unavailable required checks are explicit blockers with evidence, owner and safe next action; never infer a pass or waive a bound. Hosted proof is preassigned to 504, not claimed here.

## Behavior and acceptance

- [ ] AC1: A current causal call inventory covers read/edit, status, exec start/wait/inspect, contention, autosave/retry and idle retirement. Baseline code deductions and measured current counts are clearly distinguished; every counted/excluded call has a reason.
- [ ] AC2: Busy submissions attempt admission once; workspace status uses at most one application-initiated sandbox observation RPC; no retired coordinator/maintenance or client lease-heartbeat traffic remains.
- [ ] AC3: Execution waits, observer capacity, cursor output and adaptive client refresh respect the canonical defaults and injected non-default limits without hidden DO polling, leaked waiters or mutation replay.
- [ ] AC4: Coalescing, transient backoff, duplicate alarms, busy retirement and cold settlement obey finite policy and preserve latest saved source plus original failure. No recurring application work remains on a settled cold/clean Project.
- [ ] AC5: Request counts, wait duration, native/SDK work and no-op scans are reported separately. Config validation/propagation and non-waking observation are proven without weakening source, auth, cancellation or diagnostics.
- [ ] AC6: Focused and final deterministic gates pass on the clean candidate; the ledger names exact later hosted assertions owned by 504 and the 492/489 prerequisite is updated truthfully.

| Scenario / criterion | Expected observable result | Proof owner / boundary |
| --- | --- | --- |
| AC1–2: edit/status and ten busy submissions during a held command | Ten admission decisions, zero background acquire retries/heartbeats; each ordinary status request has at most one sandbox observation call; no second command launch. | 496/498 real service → DO fixture; counted SDK/native work remains visible. |
| AC3: exceed waiting-inspection cap; cancel one observer; lose a response | Excess caller returns bounded evidence immediately; capacity releases; command continues once and remains inspectable by cursor; no DB scope held during wait. | 495/499 native and REST/MCP evidence, 519–522 connection ownership assertions. |
| AC3: two UI consumers, unchanged pending state, progress, hidden/settled/error view | Shared scoped query; configured delay growth/reset, one permitted transient retry, no timer after stop, no stale scope result. | 486 actual query/component proof; 502 guidance cases. |
| AC4: burst edits and one slow save; repeated transient/terminal failure | One coalesced logical save attempt at a time; bounded retry budget survives restart/activity; last good source/cause retained; no duplicate publication. | 477/487 real DO scheduler with controlled delivery; native/R2 correctness remains with owning tasks. |
| AC4–5: busy retirement then cold settlement; advance beyond all prior deadlines | No fixed-cadence busy loop; transition/deadline-driven progress; zero additional application RPCs/alarms after settlement. Distinguish the final already-delivered alarm and finite SDK work. | 477/487/503 integrated alarm/native fixture. |

## Implementation plan

### Milestone 1 — Reconcile the request ledger and config owners

Read actual predecessor code/evidence, enumerate each causal DO hop, then assign finite expectations for each scenario before writing assertions. Reuse existing policy fields and tests. Preserve the dated old-code baseline without resurrecting deleted code or deploying it for comparison.

### Milestone 2 — Prove the integrated request bounds

Run/extend the existing Worker/native and query fixtures using controllable barriers/time. Include one busy command, finite failure sequence and cold settlement; no broad load campaign or arbitrary sleeps. Record call counts and wait duration alongside retained reliability assertions. Fix owned test gaps; route product defects to their owner and keep this task incomplete until fixed.

### Milestone 3 — Accept the local candidate and hosted handoff

Run affected and final gates, remove probes/fixtures and review scope. Give 504 exact candidate/config, scenario/count ledger, namespace mapping and hosted assertions. 492 cannot begin until this local gate passes; 529 does not depend on its own future hosted result.

## Removal and documentation

Remove test-only counters/probes from runtime publication unless an existing protected diagnostic seam already owns the useful bounded observation. Delete duplicate test setup only with assertion mapping. Preserve error/cancellation/source proofs and required SDK behavior.

Update implemented sections of [configuration.md](../docs/configuration.md), relevant [testing.md](../docs/testing.md) runner guidance if changed, and this task's concise evidence. Update the queue and parent 493 without presenting hosted proof as passed. No legacy architecture archive or new observability platform.

## Verification

| Gate | Exact command / target / prerequisites | Required evidence and timing |
| --- | --- | --- |
| Config | `corepack pnpm --filter @vibeeasy/config test` | Defaults, invalid relationships and injected bounds; after predecessor integration. |
| DO request accounting | From `apps/platform`: `corepack pnpm exec vitest run --config vitest.runtime.config.ts tests/runtime/workspace-request-budget.runtime.test.ts` if the new fixture is required; otherwise select the exact retained predecessor fixture files before implementation. | Nonzero discovery and actual service → DO call counts; no mock-as-provider claim. |
| Native waiting/settlement | `corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:foundation tests/runtime/native/command-lifecycle.runtime.test.ts` with the pinned built image and Docker. | 495's discovered actual fixture, abort/cap/restart behavior. If renamed, record the exact mapped selector before execution. |
| Client observation | Reuse 486/502's exact discovered query/AX selectors on this candidate. | Counts, visibility, scope cancellation and guidance; no redundant browser suite where existing proof suffices. |
| Final deterministic | Fresh root `corepack pnpm check` | Final clean candidate; failed/unrun required checks block completion. |
| Hosted | Preassigned to 504-Q after 492 reset, 489 rollout and 490 source acceptance. | One bounded real development journey, namespace/request and duration observations with candidate/config and settled cleanup. Local counters are not invoice evidence. |

Confirm actual scripts/nonzero selectors before running; preserve assertions if paths change. No timeout inflation, blind replay or late proof deferral. Follow [debugging.md](../docs/debugging.md) for focused failures and residue cleanup.

## Completion and delivery

Follow [completion and Git delivery](../docs/task-authoring.md#completion-and-git-delivery). Prove all locally owned ACs/gates and resolve every question; record the explicit 504-Q obligation. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only owned work with exact subject **`529-workspace-request-budget-acceptance`**, push without force to the established target, verify remote containment and report SHA/branch/result. Stop at this task; no deployment inferred.

## Completion record

Fill during execution, never predeclare proof:

- Start: branch/base/remote, predecessor status and unrelated edits.
- AC ledger: scenario, exact candidate/image/config, class/method counts, duration, SDK/native work, preserved reliability proof and result.
- Config/research: final names/defaults/units/validation/override policy, exact pins and official guarantee versus observation.
- Removal/docs: cleaned probes/owned resources, retained assertions and updated contracts.
- Open questions: none only when resolved; otherwise exact blocker, owner and safe continuation.
- Hosted handoff: 504-Q remains explicitly required until that task proves it.
- Delivery: final report supplies SHA/target/verified result; no commit solely to embed its own SHA.
