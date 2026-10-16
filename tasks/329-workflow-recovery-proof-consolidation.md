# Task 329 — Consolidate Equivalent Workflow Recovery Proofs

**Task contract:** 2
**Kind:** implementation
**Status:** planned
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

- [ ] AC1: both candidate pairs have explicit production-path and assertion-equivalence analysis;
- [ ] AC2: every safe/unknown intermediate, final, attempt, whole-restart and terminal no-op assertion remains;
- [ ] AC3: any distinct direct/public branch retains a real proof at the appropriate boundary;
- [ ] AC4: automatic retry, supersession, contention and both cancellation cases remain distinct;
- [ ] AC5: failure probes demonstrate retained sensitivity to replay/restart/reconciliation defects;
- [ ] AC6: independent/full/control/fresh-gate runs pass, with fixture counts and timings honestly recorded.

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
