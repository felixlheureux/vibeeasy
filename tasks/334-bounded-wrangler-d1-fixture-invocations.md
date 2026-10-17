# Task 334 — Reduce Bounded Wrangler D1 Fixture Invocations

**Task contract:** 2
**Kind:** implementation
**Status:** complete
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

- [x] AC1: The current applicability record names an independently retained fixture and complete assertion map, or explains why only soon-retired/unsafe/unhelpful candidates exist; no wait for 491 and no premature test deletion.
- [x] AC2: Any batching reduces measured redundant launches without changing independent results, statement ordering or failure visibility; otherwise the unchanged outcome has concrete evidence.
- [x] AC3: Every retained CLI/isolation/migration/value assertion remains real and independently selectable; snapshot-only export/import behavior is not resurrected.
- [x] AC4: Added multi-result parsing rejects missing, malformed or failed results, with original nonzero exits, bounds and exact fixture cleanup preserved.
- [x] AC5: Applicable focused and final gates pass on the clean candidate; documentation distinguishes historical counts, current measurements and unrun/non-applicable checks.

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

**Starting state.** Clean `main` at `03e02760`, equal to `origin/main`; no staged, unstaged or untracked work. Completed 333 and 324 evidence was read, along with 491's planned removal inventory. No owned Wrangler/Vitest process or disposable D1 fixture was running. The established delivery target is `origin/main`.

**Applicability and preserved assertions (AC1–AC3).** The 324 inventory's 15 *observed then* Wrangler launches (seven/six/two) belong to `apps/platform/tests/runtime-node/local-d1-export.runtime.test.ts`. Current source still has the same three selectable cases: explicit Project A/B state and marker isolation through export/import; SQL round trip with text, NULL, safe integer boundaries, index, trigger and audit rows; FTS virtual-table detection. Its first-result-only `query` parser is limited to this snapshot export/import fixture. Task 491 explicitly removes that feature and this test file later; 334 cannot spend an optimization on it or delete it early. Those 15 are historical 324 observations and current source-visible counts, **not** a fresh measured count or a speedup claim.

The independently retained `tests/app-live-d1.ts` has exactly two source-visible Wrangler launches. The first applies committed migrations before the real signup, Notes API write and `env.DB` read. The second follows a Vite stop and creation of `0002_runtime_coherence.sql`; a fresh Vite process must then see both the retained row and new table. Combining the launches would remove the before/after migration and restart observation. Its disposable source/D1 root and `finally` cleanup remain intact. `apps/platform/src/sandbox/local-d1.test.ts` uses a fake command result to check one migration invocation and its failure/unknown-outcome bounds; it is not a real CLI batching target. Native `development-db.runtime.test.ts` calls Wrangler directly only inside the snapshot restoration journeys scheduled for 491 removal; its retained auth-role journey has no direct D1 execute. App Worker tests exercise real local D1 through workerd, not redundant Wrangler CLI launches. No independently retained fixture has compatible redundant setup/read invocations under 334's boundary. No fixture or product file changed, so all existing selections and assertions remain as they were. The fresh full gate in 333 on this starting commit passed the Vite/D1 restart journey; 324's selected CLI fixture ran on its recorded earlier candidate. Neither is claimed as a new run here.

**Decision and checks (AC2, AC4–AC5).** Preserve the simpler implementation unchanged. No batching or parser was added, so multi-result parser negatives, before/after timing and process-count measurements are inapplicable. Existing CLI nonzero exits, deadlines, output bounds, state isolation and cleanup were not altered. The installed Platform Wrangler pin is `4.147.0`; CLI result-semantics research was unnecessary because no retained fixture uses a new mechanism. The preassigned unchanged-outcome gate is task/link/format and queue validation plus current-source review; executable focused/full selectors were not rerun and are not reported as passed by this task. No cloud/provider/host proof, deployment or shared resource operation was performed. Docs impact: none outside this task and generated queue view, because no test interface, runtime behavior or domain contract changed. Debug residues: none. **Open questions: none.**

**Validation on this documentation-only candidate.** `corepack pnpm docs:check` passed (15 active docs, 484 task docs), including task contract and links; `python3 scripts/runner_queue.py --check`, `python3 -m json.tool tasks/queue.json` and `git diff --check` passed. The first sandboxed `docs:check` could not spawn its Python child (`EPERM`); the unchanged check passed with local VM subprocess access. A targeted Biome command selected zero files because the queue manifest is excluded, so it is **not** counted as a pass; the queue generator/validator and JSON parser cover that file. No temporary probe or owned process was left running.
