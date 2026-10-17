# Task 538 — Reuse qualified local validation without weakening complete acceptance

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [537](537-runner-owned-validation-lifecycle.md), [332](332-content-correct-local-validation-cache.md)
**Open questions:** none

## Goal

Use the existing Turbo local cache for a small qualified set of deterministic checks, so unchanged successful checks can contribute to complete local acceptance while affected and resource-sensitive checks still execute. Preserve full graph coverage and an explicit forced-fresh mode; do not replace acceptance with heuristic changed-test selection.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | Existing Turbo cache eligibility/input/output definitions and launcher policy; current runner report projection consumes existing hashes/results |
| Necessary adjacent changes | Existing lane/cache regression fixtures, current local testing/authoring guidance and default managed check invocation |
| Excluded work | Remote cache, new cache database/service, SQL/workerd/native/browser test caching, fixture sharing, blanket build caching, test deletion, CI/cloud changes |
| Environment / publication | Local deterministic checks and Git; no hosted tests or deployment |

This extends 332's one-task pilot. 337 recorded approximately two seconds for that typecheck versus an eight-minute complete gate: removing force alone is not a meaningful solution. Select a small useful cohort with evidence, rather than enabling caching across the repository.

## Starting map and required context

- Read [AGENTS.md](../AGENTS.md), [docs map](../docs/README.md), [queue](README.md), [cadence/closeout](../docs/testing.md#validation-cadence-and-closeout), [authoring](../docs/task-authoring.md), completed 332/337 and 536/537.
- Inspect `turbo.json`, `scripts/repository-tasks.ts`, `tests/test-lanes.test.ts`, relevant package scripts/configs/imports and 537's validation result owner.
- Candidate cohort: existing pure `tsc --noEmit` owners in Config/Contracts/DB/Dispatch/UI, plus Config/Contracts pure test lanes and at most one higher-cost existing Node/jsdom lane identified from current run summaries, only if their actual imports/config/fixture behavior qualify. Stay within these two check families and at most three newly cached test lanes; no general repository-wide caching campaign or broad suite split merely to manufacture hits.
- Record current branch/base/target, installed pins and actual dry graph. Inspect root workspace dependencies and non-import file reads: their real hashes may invalidate more work than expected. No speculative speedup claim.

## Decisions and invariants

| Concern | Locked answer / owner / proof |
| --- | --- |
| Complete acceptance | Default local complete acceptance may reuse only qualified successful nodes; it still traverses the complete required graph and runs every unqualified node. Focused/related selection remains development feedback, never a complete pass. Existing separately assigned native/provider/hosted proof is unchanged. |
| Eligibility | A node must be deterministic from declared inputs, with no unmodeled mutable/external state or unsafe side effects. Imports, source/tests, non-import fixtures, config/lockfile, installed toolchain/platform identity and relevant environment are covered. Pure file naming alone does not qualify a test. |
| Outputs | Restore all required generated artifacts if any; prefer no-output checks for this cohort. Missing output cannot be repaired by a success-shaped log. Failed/canceled/interrupted nodes never supply a successful receipt. |
| Environment/privacy | Keep local-only cache access, existing strict environment policy and no credentials/customer data in cached reports. Hash actual Node/OS/architecture/compiler identity and relevant test-runner/config inputs; do not record raw secrets. |
| Force semantics | Keep `corepack pnpm check --force --summarize` as explicit complete fresh audit, including nested commands. Default `check --summarize` becomes qualified complete acceptance only after this task's proof and docs land. Mandatory specifically fresh/cold native/provider/hosted assertions still run fresh. |
| Policy adoption | Update shared ordinary completion guidance and the managed default plan together. For remaining unassigned local tasks, reconcile generic “force everything” boilerplate to the shared rule; preserve specific fresh requirements, completed/in-flight files and cloud tasks. A failed node cannot be waived or silently reclassified. |
| Limits | No concurrency increase, retries, reduced assertion coverage or different fixtures. Keep the allowlist explicit and small. If a candidate fails qualification or gives no useful benefit, leave it uncached with the concrete reason; do not relax criteria to manufacture gains. |

Research basis: [Turbo caching](https://turborepo.dev/docs/crafting-your-repository/caching) requires deterministic tasks and complete inputs; [configuration](https://turborepo.dev/docs/reference/configuration) defines inputs/outputs/environment; [run](https://turborepo.dev/docs/reference/run) defines force/summaries. Inspect the installed 2.11.7 behavior rather than adopting newer flags. [Vitest related](https://v4.vitest.dev/guide/cli) has dynamic-dependency limitations and is not an acceptance substitute. [Hermetic test principles](https://bazel.build/reference/test-encyclopedia) inform qualification; no build-system migration is proposed.

**Implementation choices delegated to the agent:** which candidates genuinely qualify, exact narrow inputs/outputs and existing test fixture extension. Reuse Turbo's hashing/storage; 537 stores references/status rather than a second cache or dependency resolver. Apply the [design review](../docs/task-authoring.md#design-review-evidence).

**No open questions at completion.** All selected nodes have proven invalidation/restore behavior; rejected candidates remain explicitly uncached.

## Behavior and acceptance

- [ ] AC1: Each newly cacheable node has a concrete input/effect/output inventory and a tested reason it is deterministic; all unqualified/resource-sensitive nodes remain fresh.
- [ ] AC2: Changed assertions, implementation, imported dependencies, non-import inputs, toolchain/config/environment and missing required outputs invalidate or safely restore the corresponding evidence.
- [ ] AC3: Failed/canceled/interrupted runs cannot create success hits; synthetic remote credentials do not cause remote cache contact or leak into artifacts.
- [ ] AC4: Default complete acceptance covers the same required graph, clearly reporting executed versus reused nodes; forced mode executes all required bodies and propagates through nested launchers.
- [ ] AC5: Controlled unrelated completion metadata does not invalidate unrelated qualified nodes; source/fixture/config changes do. Model output cannot bypass this distinction.
- [ ] AC6: Same-work local miss/hit/forced samples show actual benefit for accepted candidates, and all mandatory failure/isolation assertions remain owned. No full-gate speedup is inferred from one tiny cached command.

| Scenario / criterion | Expected result | Proof owner |
| --- | --- | --- |
| Exact repeated pure candidate (AC1/AC6) | Real local hit, correct outputs and measured saved work | Small current candidate cohort |
| Edit each applicable input/dependency/fixture/toolchain dimension (AC2) | Miss or correct output restoration; deliberate defect fails | Existing cache fixture and one real representative per distinct family |
| Failed/canceled child, hostile ambient remote settings (AC3) | No successful result and zero remote cache requests | Existing owned loopback/process fixtures |
| Complete graph versus selected feedback; nested force (AC4) | All required nodes present; accurate reused/fresh labels; force reaches children | Lane graph and runner reporting fixtures |
| Evidence-only closeout versus source mutation (AC5) | Reuse only the unchanged eligible evidence | Candidate/closeout fixture from 537 |

## Implementation plan

### Milestone 1 — Qualify and measure the small cohort

Inspect actual reads/imports/toolchain and Turbo dry hashes; define the smallest useful allowlist and candidate invalidation matrix. Use focused samples, not repeated full repository benchmarks. Retain unsafe/unhelpful candidates unchanged with evidence.

### Milestone 2 — Wire honest complete acceptance and prove invalidation

Extend existing Turbo definitions/fixtures, keep remote access disabled, and update the runner's default complete command/status projection. Prove source/assertion/config invalidation, failed/canceled misses, output restoration if applicable and nested force. Preserve 536's early order and single execution.

### Milestone 3 — Reconcile policy and finish with fresh proof

Update authoritative docs and only eligible remaining local task boilerplate. Run one final forced full gate to prove the complete fresh path; demonstrate real warm reuse on the qualified cohort and complete-graph discovery without another forced full run for metadata. Record actual measured scope and limitations.

## Removal and documentation

Remove obsolete allowlist-only-one and unconditional-force default claims where this task replaces them; retain specifically fresh obligations and prior evidence as history. Do not add disabled legacy cache modes. Update [testing](../docs/testing.md), [local development](../docs/local-development.md), [task authoring](../docs/task-authoring.md), [template](TEMPLATE.md) and [runner](../docs/vibeeasy-task-runner.md) with exact implemented policy. Tests/guards must assert the qualified policy, not the historical single-task string.

## Verification

```runner-validation
{"checks":["lane-test","cohort-typecheck","cohort-typecheck-force","cohort-test","cohort-test-force","runner","complete"]}
```

| Gate | Exact command / prerequisites | Evidence |
| --- | --- | --- |
| Focused graph/cache | `corepack pnpm exec vitest run --config vitest.root.config.ts tests/test-lanes.test.ts`, plus its new retained focused cache fixture if split | Nonzero invalidation, output, remote-contact, force and graph cases |
| Actual typecheck cohort | `corepack pnpm tasks typecheck --filter=@vibeeasy/config --filter=@vibeeasy/contracts --filter=@vibeeasy/db --filter=@vibeeasy/dispatch --filter=@vibeeasy/ui --summarize`, then the same selected cohort with `--force`; installed local dependencies required | Record qualified subset, identical-work miss/hit/forced results and tested input mutations; narrow filters to accepted nodes |
| Actual pure-test cohort | `corepack pnpm tasks test --filter=@vibeeasy/config --filter=@vibeeasy/contracts --summarize`, normal and `--force`; record the exact selector for any third qualified lane before probing it | Measured hits and invalidation; no repeated full graph for cohort benchmarking |
| Managed status | `python3 -B scripts/test-vibeeasy-run.py`, retaining 537's regression cases | Reused/executed/stale distinctions and metadata closeout |
| Final deterministic | `corepack pnpm check --force --summarize` | One complete fresh candidate; actual discovered graph and no dropped assertion |
| Closeout | `corepack pnpm docs:check`; queue `--check`; `git diff --check`; applicable read-only format check | No repeated full gate for evidence-only edits |
| External acceptance | None introduced or moved | No native/provider/cloud cache certification claimed |

## Completion and delivery

Follow [completion and Git delivery](../docs/task-authoring.md#completion-and-git-delivery). Preserve concurrent work; record criteria and actual verification; update queue only after owned acceptance. Commit with exact subject `538-qualified-local-validation-reuse`, push to the established authorized target and verify remote containment. Use the [closeout policy](../docs/testing.md#validation-cadence-and-closeout); required failures remain incomplete. No deployment is authorized. Stop after this task unless continuation is already authorized.

## Completion record

Not started. Fill during execution with concise evidence:

- Starting state: branch / base / target / predecessor / unrelated changes.
- Implemented: AC → behavior, authoritative owner and retained assertion map.
- Design/research: concrete owner/caller/checked-runtime review; installed pins / official mechanism / consequence; resolved choices and deviations.
- Verification: exact commands/selectors / candidate identity / actual exit and case results / fresh versus reused proof.
- Cost: time to first actionable failure, selected/full invocation counts, validation wall time and model turns waiting where measurable; no unsupported percentage.
- Closeout: permitted metadata edits, unchanged validation inputs and exact metadata checks; reason for any additional full run.
- Removal/docs: obsolete paths/rules removed, current owner docs reconciled.
- Open questions: none at completion; otherwise exact blocker/owner/next action.
- Cleanup/delivery: owned resources settled, debug residues accounted for, SHA/target/verified remote result in final report.
- Follow-ups: independent optional improvements only; no required proof deferred.
