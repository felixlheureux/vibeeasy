# Task 329 — Consolidate Equivalent Workflow Recovery Proofs

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [328](328-mcp-instruction-and-discovery-test-consolidation.md), [324](324-test-performance-baseline-and-proof-inventory.md), [325](325-reuse-immutable-workflow-test-bundles.md)
**Open questions:** none

## Goal

Read parent 323 and current testing rules. Expected change:

```text
apps/platform/tests/integration/deployment-workflow.integration.test.ts
```

Inspect:

```text
apps/platform/tests/integration/support/deployment-workflow-worker.ts
apps/platform/tests/integration/support/production-migration-fixture.ts
apps/platform/src/deployments/service.ts
apps/platform/src/workflows/control.ts
apps/platform/tests/runtime/workflow-control.runtime.test.ts
apps/platform/tests/integration/deployment-controls.integration.test.ts
```

These production files establish the actual call paths and are read-only in this task. Task 325's immutable bundle reuse is already in place; do not combine another fixture architecture change here.

At `e636888`, the file has nine fixture-heavy tests and two direct-control/public-control pairs with overlapping behavior. Nine-to-seven is a possible structural result, **not an acceptance requirement**. Preserve a separate focused direct-path proof if the public journey does not actually cover it.

## Scope

Follow [queue.json](queue.json) and named prerequisites. Apply [323's current-baseline applicability and local execution cadence](323-test-performance-without-coverage-loss-plan.md#current-baseline-applicability--mandatory-for-every-child); this task changes only local validation.

### Stop condition / non-goals

Stop after the two candidates are safely consolidated or explicitly retained. No forced nine-to-seven target, additional broad deduplication, mocked Workflow, timeout/retry change, product refactor or hosted deployment.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued — consolidation is conditional on path and assertion equivalence, not a mandatory test-count target.
**Priority context:** P0
**Parent:** [323](323-test-performance-without-coverage-loss-plan.md)
**Dependency context:** [324](324-test-performance-baseline-and-proof-inventory.md), [325](325-reuse-immutable-workflow-test-bundles.md)
**Continuation:** Return to [queue.json](queue.json) after delivery; child/context pointers do not admit another task or hosted work.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome in the existing deployment-Workflow integration suite: avoid repeating equivalent expensive recovery journeys while preserving every direct/public path and intermediate assertion. At most three milestones; no production Workflow change or replacement with a fake. If the candidate pairs exercise distinct reachable branches that cannot be retained cheaply, keep them and record the reason.

### Engineering-quality gate

**A/B — Authority:** the actual retained Workflow in Miniflare plus PostgreSQL step/deployment state is the proof. `WorkflowControl.restartFrom` and `DeploymentService.retry` are different entry points; trace the latter to determine which direct-control branches it reaches. Existing narrow runtime control tests may cover distinct direct behavior, but names alone are not evidence.

**C — State/races/retry:** retain safe-versus-unknown phase outcomes, prior successful-step reuse, exact reconciliation, whole-instance restart behavior, terminal retry/cancel no-ops, and independent fresh fixtures. Never infer unknown effects from a boolean mock that bypasses the actual service logic already under test.

**D — Trust:** fixture IDs and provider substitutes remain internal. No production/hosted resource, secret or copied user state enters the test. Preserve safe error categories and bounded failure output.

**E — Facts:** use pinned Workflow/Miniflare implementation and existing control semantics. Current upstream restart documentation must be reconciled with the installed API if a change in test composition relies on it. Do not change production retry or Workflow semantics to make consolidation possible.

**F — Constants:** all existing phase/test deadlines, attempts, retry zero and resource limits remain. Do not solve a longer merged test by raising its timeout; use fixture-cost reductions, supported per-stage organization, or keep separate tests.

**G — Rule → proof:** direct/public control reachability → traced production path and retained failing probe; durable reuse → real PostgreSQL attempts and actual Workflow callbacks; no replay → exact effect/call sequence; cleanup → every instance/runtime/SQL fixture released in existing finally blocks.

### Required safe-recovery transfer ledger

Candidate titles:

1. `actual deployment Workflow restarts only a safe failed suffix with PostgreSQL success reuse`
2. `public safe retry selects the failed database step in an actual retained Workflow`

Both start from `setup({ failure: "safe" })`. A consolidated public-control journey must retain all of:

```text
Workflow initially errored
product initially failed
calls before recovery exactly [build, database]
public retry chooses the actual failed database step
Workflow completes; public inspection and durable product report succeeded
calls exactly [build, database, database, migrate, publish, health, activate]
build attempt = 1; database attempt = 2 in real deploymentSteps
whole instance.restart() completes without repeating already successful effects
subsequent public retry and cancel on completed deployment cause no new effects
```

Determine the correct order for whole-instance restart and terminal public no-op assertions so both are observed on a meaningful settled state. Do not merely assert final `calls.length===7`: retain intermediate ordering and durable attempts. If direct `restartFrom` has branches not traversed by the public call, retain or add the smallest real-runtime direct assertion, with its own mapped proof.

### Required unknown-recovery transfer ledger

Candidate titles:

1. `actual Workflow unknown effect blocks its suffix, then reconciles exact identity without replay`
2. `public retry reconciles a known exact database effect before restarting the actual Workflow suffix`

Both use `setup({ failure: "unknown" })`, with the database effect recorded as applied. Preserve:

```text
Workflow initially errored
product initially reconciling, not failed/succeeded
initial calls exactly [build, database]
public retry inspects/reconciles the known exact effect before continuing
no second database mutation
final calls exactly [build, database, migrate, publish, health, activate]
Workflow complete and durable product succeeded
```

Do not replace the no-replay proof with an eventual success assertion. Confirm that a wrong effect identity or an unknown inspection still blocks progress in the retained owning tests; do not manufacture equivalence by allowing any successful inspection.

### Cases explicitly excluded from consolidation

Keep separate:

- superseded intent completes execution without phase effects or product success;
- automatic step retry versus human/public retry;
- admission contention exhaustion and later claim settlement;
- cancellation while admission is waiting;
- cancellation during a live callback and cooperative settlement before the next phase.

Also keep other newly added scenarios not in the two mapped pairs. No production Workflow, phase order, cancellation classification, database constraints or provider-execution behavior changes.

## Behavior and acceptance

- [x] AC1: both candidate pairs have explicit production-path and assertion-equivalence analysis;
- [x] AC2: every safe/unknown intermediate, final, attempt, whole-restart and terminal no-op assertion remains;
- [x] AC3: any distinct direct/public branch retains a real proof at the appropriate boundary;
- [x] AC4: automatic retry, supersession, contention and both cancellation cases remain distinct;
- [x] AC5: failure probes demonstrate retained sensitivity to replay/restart/reconciliation defects;
- [x] AC6: independent/full/control/fresh-gate runs pass, with fixture counts and timings honestly recorded.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure/recovery cases

Assertion transfer misses intermediate state → task incomplete. Public path does not cover direct control behavior → keep a direct proof. New combined test exceeds its old legitimate budget → diagnose setup; do not raise clocks as a shortcut. Failure/cancellation → existing release barriers, Workflow deletion, Miniflare disposal and SQL cleanup still run. A cleanup failure must be reported, not swallowed.

## Implementation plan

### Milestone 1 — Prove equivalence before editing

Run the existing two pairs separately. Trace direct and public call graphs; create old-title/variant → branch/intermediate assertion → retained owner mapping. Inspect existing narrow control tests rather than assuming they cover direct invocation. Record whether each pair is mergeable. A pair not proven equivalent remains intact; this is a valid scope decision, not permission to weaken it.

### Milestone 2 — Consolidate only proven-equivalent journeys

Use the public-control journey as the retained test where it genuinely covers both paths. Move all assertions from the paired direct test, preserve whole-instance restart and state checkpoints, and remove only the duplicate fixture-heavy execution. Keep cleanup and fault setup unchanged. Use a descriptive title reflecting the full retained proof.

If a direct branch remains distinct, preserve its focused runtime case, or keep the original pair when a smaller proof would be artificial. Do not add a mocked direct method test as a substitute for existing real-runtime evidence.

### Milestone 3 — Failure sensitivity and timing

Run each retained merged/direct case alone, the whole file, and relevant control tests. Use bounded temporary fault probes to show that repeating build/database effects, selecting the wrong restart step, losing PostgreSQL success reuse or skipping reconciliation fails the mapped test. Restore probes before commit. Compare actual fixture starts and elapsed times to Task 324/325; distinguish the earlier compilation gain from this consolidation's effect.

## Removal and documentation

### Documentation impact

Append exact old/new title and branch/assertion mapping, deliberately retained pairs, fixture counts, timing samples and cleanup evidence here. No active production docs or completed task records should change.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/deployment-workflow.integration.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/deployment-controls.integration.test.ts
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.runtime.config.ts tests/runtime/workflow-control.runtime.test.ts
corepack pnpm check:architecture
corepack pnpm check --summarize
```

Use installed selection support to run each retained title alone. Fresh execution required after caching. These are local PostgreSQL/Workerd proofs, not hosted Workflow/provider acceptance.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`329-workflow-recovery-proof-consolidation`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary

**Starting state and scope.** Clean `main` at `0f32b977` = `origin/main`; no staged, unstaged or untracked files, local-only commits, or owned tests. Task 328 is the latest completed predecessor; Tasks 324/325 provide the 16-case deployment and 13-case production Workflow baseline and immutable bundle reuse. This task changes only `deployment-workflow.integration.test.ts` plus its own completion/queue evidence. Production Workflow, service, control and fixture support files remain unchanged. Docs impact: only this task record and the generated queue view; no current behavior, public contract, test policy, setup or configuration changes.

**AC1–AC3, transfer map.** `DeploymentService.retry` authorizes the exact Project/deployment, checks Workflow terminal state, inspects any reconciling step through `runPhase`, chooses the first unsafe/unfinished step, persists one restart intent, then calls `WorkflowControl.restartFrom` with `{ name: key, type: "do" }`. The direct case calls the same control method; the installed types and current Cloudflare API default omitted `type` to `do`. The real control runtime suite independently proves direct named restart, prior step cache reuse and missing-step refusal. The table names the old case and its surviving proof; every row still uses fresh PostgreSQL, Miniflare and actual Workflow callbacks.

| Old title / variant | Branch and transferred assertions | Retained owner |
| --- | --- | --- |
| `actual deployment Workflow restarts only a safe failed suffix with PostgreSQL success reuse` / `safe` | Initial errored Workflow, failed product and exact `[build,database]`; selected database suffix, exact seven-call sequence, succeeded product; whole-instance restart with no new effects; durable build attempt 1 and database attempt 2. Direct omitted-type control request is the documented `do` default. | `public safe retry restarts only the failed Workflow suffix and reuses PostgreSQL success`; direct-control behavior remains in `workflow-control.runtime.test.ts` and the retained direct unknown case. |
| `public safe retry selects the failed database step in an actual retained Workflow` / `safe` | Public retry, inspection succeeded, terminal retry/cancel no new effects. Added real-control spy assertion for the one exact database/`do` restart and no inspection before a settled safe retry. | Same merged public safe case, with whole-instance restart **before** terminal public no-ops. |
| `actual Workflow unknown effect blocks its suffix, then reconciles exact identity without replay` / `unknown` | Direct restart leaves the database row reconciling for the **Worker** to inspect. This is a distinct reachable branch: public retry settles it before restarting. Initial errored/reconciling state, exact initial/final effects, successful Worker database inspection and product success remain. | Original direct case retained, with explicit `workerInspections === ["database"]` and no service inspection. |
| `public retry reconciles a known exact database effect before restarting the actual Workflow suffix` / `unknown` | Public `DeploymentService.runPhase` inspects the exact deployment/Project database effect before calling control. Initial errored/reconciling state, exact initial/final effects, no second database mutation and final durable/public success remain. | `public retry reconciles the exact unknown database effect before restarting the Workflow suffix`, with exact identity, service inspection and one database/`do` restart assertions; no Worker inspection on this branch. |

**AC4–AC5, preservation and sensitivity.** Supersession, automatic retry, admission contention, admission-waiting cancellation, live-callback cancellation and all newly added diagnostic/cleanup variants remain separate and unchanged. The control integration suite retains `unknown publish/migrate/activate cannot restart` and exact-inspector guards; the Workflow inspection-fault case retains the real Worker unknown-inspection block. The fixture rejects a wrong deployment ID on every phase request, and the public service inspector asserts the exact deployment and Project context. Temporary bounded probes, now removed, showed: an extra database call fails the safe seven-call sequence; an unknown public inspection throws `deployment.outcome_unknown`; redirecting the service restart to `build` fails the selected-step assertion; corrupting durable success before whole-instance restart fails product-success proof. These probes detected their intended defects with zero green selected cases. No mocked Workflow, timeout, retry, policy or production change was retained.

**Research and local proof.** Pinned Miniflare `5.20261001.0-alpha`, Workerd `1.20261001.1`, Vitest `4.1.11`; [Cloudflare's current Workers API](https://developers.cloudflare.com/workflows/build/workers-api/) documents named restart, earlier cached-step reuse, `do` as the omitted type default, and whole-instance restart. Installed types and observed local runtime agree for the paths used here; hosted behavior is not claimed. Before editing, the two-case safe selector passed 2/2 in 10.00s wall and the two-case unknown selector passed 2/2 in 9.41s. On the final code, individually selected direct unknown, merged safe and public unknown cases passed 1/1 each (Vitest durations 7.66s, 7.35s, 7.24s); the full deployment file passed 15/15 in 22.98s wall (16.07s Vitest tests phase), deployment controls 32/32, direct runtime controls 8/8, Platform typecheck, Biome, architecture and diff checks passed. The exact Task 325 two-file selector passed 28/28 in 24.13s wall (23.36s Vitest; 34.16s overlapping tests phase), versus Task 325's 29/29 in 24.12s wall (23.38s Vitest; 35.21s overlapping tests phase). One deployment fixture execution disappeared: 16 to 15, with production still 13; this count follows one `setup()` call per executed case, not a new instrumented invocation count. One same-VM timing sample shows no defensible wall-time speedup claim. Task 324's earlier 27.74s sample includes the separate compilation gain from Task 325 and is not attributed to this consolidation. Numeric Workerd coverage instrumentation remains unavailable; path/assertion mapping and fault probes carry the preservation proof.

**Final local gate.** Fresh `corepack pnpm check --summarize` passed **32/32 Turbo tasks, zero cached**, in **8m13.387s** on the final executable candidate; summary `.turbo/runs/3KnVjhVq4SztcPvLPVrpLTTjmBk.json`. Platform integration passed **45/45 files, 521/521 cases**, including deployment Workflow **15/15**. The current total reflects Task 328's earlier two-case MCP consolidation and this task's one-case reduction from Task 325's 524-case result. Workerd, root, starter, build, type, architecture, docs, lint and configuration lanes passed. No cloud/provider/host/CI/deployment acceptance is claimed or required here. Evidence-only completion/queue edits after this code gate are covered by the final docs/queue/diff checks; no executable input changed.

**Cleanup, delivery boundary and open questions.** Each retained case keeps its `finally` cleanup: release barrier, Workflow deletion, Miniflare disposal, user and fixture SQL cleanup. Setup failure still aggregates cleanup errors. Temporary fault probes are absent from the candidate; no owned test process, PostgreSQL fixture or Ryuk container remains. The three pre-existing native/proxy containers are preserved. The successful gate's temporary `/tmp` log was removed after recording its summary. No hosted fixture, provider resource, cloud acceptance, CI or deployment ran. Queue entry 329 was removed and the view regenerated. **Open questions: none.** Delivery SHA/remote verification belongs in the final report, not a second evidence-only commit.
