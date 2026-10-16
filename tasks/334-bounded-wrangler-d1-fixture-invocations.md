# Task 334 — Reduce Bounded Wrangler D1 Fixture Invocations

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [333](333-notes-authenticated-fixture-cost-reduction.md), [324](324-test-performance-baseline-and-proof-inventory.md)
**Open questions:** none

## Goal

Remove redundant Wrangler process launches in an existing retained local D1 fixture where safe batching produces a measured benefit. Preserve its actual CLI observations and isolation. If the current local inventory has no useful retained fixture or useful safe batching, record the evidence and leave the simpler implementation unchanged.

## Scope

Use only retained local D1 fixture owners identified by 324 on the completed-498 baseline. At most one primary fixture file and a small local result parser may change. No product adapter, database model, provider resource, hosted call, shared fixture service or general command runner.

The historical target, `tests/runtime-node/local-d1-export.runtime.test.ts`, and `development-db-snapshots.ts` are in [491](491-remove-development-db-snapshot-capability.md)'s removal inventory. They still exist at the reviewed baseline and their current assertions must keep running until 491 implements removal. Do not spend this optimization on snapshot-only code scheduled for deletion, delete its tests early, or recreate it after removal. Local development D1, migrations, seed support, warm-state persistence and independent production behavior remain protected.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), [docs map](../docs/README.md), [testing](../docs/testing.md), [debugging](../docs/debugging.md), [task authoring](../docs/task-authoring.md), parent [323](323-test-performance-without-coverage-loss-plan.md), 324's current proof inventory and 491's planned removal inventory (not a completed prerequisite).

Trace surviving package-local Wrangler callers and their actual runner configuration, starting with `apps/platform/vitest.worker-cli.config.ts`, retained local D1/migration fixtures and `apps/platform/src/sandbox/local-d1.ts` if still present. Paths are inspection leads, not files to restore. Record branch/base/established remote, predecessor evidence and unrelated work.

## Decisions and invariants

- Select a fixture only if it has a retained product contract and redundant compatible setup/read invocations. Record exact file, runner, assertion map and current launch count before changing it. Do not move into another subsystem merely to manufacture savings.
- The pinned Wrangler CLI and real local D1 remain the proof boundary. Preserve distinct state directories, Project isolation, selected-case independence, actual persisted values and each retained migration/schema assertion.
- Batch only statements whose order, results and failures remain independently observable. Validate every expected result's count, shape and success; never inspect only the first response and silently drop later failures.
- Preserve current child deadlines and output bounds; follow debugging policy for failures. No relaxed timeouts, mocked CLI output presented as integration, new global state, lower coverage or production SQL/adapter rewrite.
- Inspect installed Wrangler's execute/result semantics and [official D1 commands](https://developers.cloudflare.com/d1/wrangler-commands/#execute) only if a retained candidate needs that mechanism. Record pin/source/observation and its consequence. No incidental dependency upgrade.
- A proven no-applicable-improvement result is valid. It needs source/removal evidence and applicable existing checks, not invented measurements or a skipped test called passed. Product feature deletion is never credited as fixture speedup.

Routine helper/test placement is delegated within this boundary. A completed task leaves no open questions; required unknowns remain explicit blockers with an owner and next action.

## Behavior and acceptance

- [ ] AC1: The current applicability record names an independently retained fixture and complete assertion map, or explains why only soon-retired/unsafe/unhelpful candidates exist; no wait for 491 and no premature test deletion.
- [ ] AC2: Any batching reduces measured redundant launches without changing independent results, statement ordering or failure visibility; otherwise the unchanged outcome has concrete evidence.
- [ ] AC3: Every retained CLI/isolation/migration/value assertion remains real and independently selectable; snapshot-only export/import behavior is not resurrected.
- [ ] AC4: Added multi-result parsing rejects missing, malformed or failed results, with original nonzero exits, bounds and exact fixture cleanup preserved.
- [ ] AC5: Applicable focused and final gates pass on the clean candidate; documentation distinguishes historical counts, current measurements and unrun/non-applicable checks.

| Criterion | Scenario / proof owner |
| --- | --- |
| AC1–2 | 324 current inventory plus 491 planned removal boundary; actual selected fixture process counts under comparable conditions, if one exists |
| AC3 | Actual current local CLI fixture selected alone and in its full owning runner |
| AC4 | Existing owned failure seam plus narrow parser negatives only if a parser is added; no heavy duplicate integration matrix |
| AC5 | Exact nonzero selectors/results and owned temporary-root cleanup; unchanged outcome records why implementation-only criteria do not apply |

## Implementation plan

### Milestone 1 — Establish applicability and current proof

Reconcile 324's current inventory with 491's scheduled removals; planned deletion is not completed evidence. Inspect current callers and select at most one useful fixture. If none exists, record exact evidence, check the relevant documentation/links and finish the unchanged outcome without creating a replacement test. For a candidate, run its existing cases unchanged and individually; record baseline launches, supported CLI result semantics, bounded failure behavior and cleanup.

### Milestone 2 — Batch and verify only compatible work

Combine exact retained setup or independent reads where the pinned CLI exposes every required result. Keep independent state roots and complete negative/error checks. Run individual/full fixture proof, compare actual process counts and timings, remove probes, reconcile the assertion ledger and execute the final required gate. If batching is unsafe or unhelpful, retain the original implementation and explain the measured/source evidence.

## Removal and documentation

Remove superseded fixture setup/parser duplication only. Update local fixture guidance if its interface changes. Record current owner, preserved assertions, bounds and comparable measurements here; no new exporter guide, retired-feature archive or product contract. 337 consumes the applicability/removal map.

## Verification

Choose exact focused selectors from 324's current inventory and the actual package runner; confirm nonzero discovery before use. Run each changed case alone and its full owning runner, affected types/architecture/docs checks, then fresh root `corepack pnpm check` using the verified force-fresh path established by 332. No hosted D1/provider proof is required for this fixture-only change.

If applicability review produces only a documented unchanged outcome, link/format/task-contract checks and the recorded current-source evidence are the preassigned gate; do not run deleted selectors or claim runtime proof. Any executable change still requires the full gate above. Required failed/unrun proof is never waived by the implementer.

## Completion and delivery

Follow [task delivery](../docs/task-authoring.md#completion-and-git-delivery). Resolve all owned criteria/questions, preserve unrelated work, refresh the established remote and commit as `334-bounded-wrangler-d1-fixture-invocations`. Push and verify remote inclusion; report the actual changed or unchanged outcome and return to the queue. No cloud deployment or automatic next-task execution is implied.

## Completion record

Pending. The original pre-redesign audit observed three export/import/schema cases with 7, 6 and 2 source-visible launches, and a first-result-only query helper. Those are historical observations, not current retained obligations or measured savings. 491 schedules removal of snapshot-only exporters and tests. This specification resolves that conflict; no implementation, applicability verdict, timing or runtime acceptance is claimed.

During execution record candidate/current owner, applicability decision, AC evidence, pin/result format if used, commands/discovered cases, cleanup, docs, Open questions and Git delivery. Required defects cannot become optional follow-ups.
