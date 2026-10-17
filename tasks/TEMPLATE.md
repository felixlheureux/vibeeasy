# Task {{TASK_ID}} — {{TASK_OUTCOME}}

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** {{TASK_PRIORITY}}
**Depends on:** {{TASK_DEPENDENCY_LINKS_OR_NONE}}
**Open questions:** none

## Goal

{{TASK_ONE_OBSERVABLE_OUTCOME}}

Explain the current gap, why this task is next and its required predecessor evidence. Parent plans are indexes; this file owns one executable outcome.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | {{TASK_OWNED_MODULES_AND_CONSUMERS}} |
| Necessary adjacent changes | {{TASK_COUPLED_EXPORTS_TESTS_DOCS}} |
| Excluded work | {{TASK_NON_GOALS_AND_PROTECTED_WORK}} |
| Environment / publication | {{TASK_AUTHORIZED_TARGET_AND_ROLLOUT_OWNER}} |

Keep one reviewable outcome, normally 1–3 coupled boundaries and at most three milestones. Apply the [sizing rules](../docs/task-authoring.md#task-size-and-assignment) before assignment; do not resize another agent's in-flight task. Required fixes within this outcome belong here. Unrelated improvements become separate tasks; unmet acceptance cannot be moved out merely to finish.

## Starting map and required context

- Current authoritative entry → service → state/provider owner: {{TASK_PATHS_AND_EXPORTS}}
- Existing pattern to reuse: {{TASK_CURRENT_PATTERN}}
- Built-ins and already-declared dependencies inspected: {{TASK_EXISTING_CAPABILITY_PATHS_PINS_AND_SUPPORTED_APIS_OR_NOT_APPLICABLE}}
- Relevant authoritative docs and why: {{TASK_RELEVANT_LINKS}}
- Completed/in-flight work to preserve: {{TASK_PROTECTED_TASKS}}

Read [AGENTS.md](../AGENTS.md), the [documentation map](../docs/README.md), the [queue](README.md) and these task-relevant owners. Inspect current code; preserve newer correct behavior and implement only the remaining gap.

At start, record actual branch, remote target, base revision, predecessor status and pre-existing changes. Confirm a short implementation plan against the criteria below. Do not invent branch/deployment authorization or overwrite unrelated work.

## Decisions and invariants

State task-specific answers, not a copied repository-wide checklist:

| Concern, if applicable | Locked answer / exact owner / proof |
| --- | --- |
| State and lifecycle | {{TASK_AUTHORITY_STATES_TRANSITIONS}} |
| Concurrency and retry | {{TASK_ATOMIC_POINT_DUPLICATE_LOST_RESPONSE_RECOVERY}} |
| Trust and bounds | {{TASK_AUTHORIZATION_UNTRUSTED_DATA_LIMITS_CLEANUP}} |
| Contracts / UI / configuration | {{TASK_APPLICABLE_RULE_OWNER_PROOF}} |
| External mechanism | {{TASK_PIN_OFFICIAL_SOURCE_CONSEQUENCE_OR_NOT_APPLICABLE}} |
| Dependency / reuse decision | {{TASK_REUSE_ADOPT_OR_CUSTOM_COMPATIBILITY_REASON_REMOVAL_AND_PROOF_OR_NOT_APPLICABLE}} |
| Runtime / checked source | {{TASK_EXECUTION_ENTRY_COMPILER_PROGRAM_AND_APPLICABLE_SOURCE_POLICY_OR_NOT_APPLICABLE}} |

Delete inapplicable rows. Use the [engineering applicability guide](../docs/task-authoring.md#applicable-engineering-contracts); do not create code/tests merely to fill a row. Separate product invariants from suggested mechanisms.

Before introducing or copying a manual standard mechanism, apply the [dependency and reuse decision](../docs/external-dependency-research.md#dependency-and-reuse-decision). Check built-ins and existing declared package/image dependencies first. Record the supported API selected, or the concrete incompatibility requiring custom code, with runtime/wire/bounds/failure compatibility and what is removed. Dependency presence or TypeScript types alone do not prove suitability. Keep small domain helpers proportional; this is not an additional approval step.

**Implementation choices delegated to the agent:** {{TASK_ROUTINE_CHOICES_WITHIN_THE_LOCKED_CONTRACT}}

**No open questions at completion.** Apply the [no-open-question contract](../docs/task-authoring.md#no-open-questions): resolve routine choices with evidence; record a real blocker, its owner and next action rather than guessing or weakening requirements.

## Behavior and acceptance

Replace the examples with 1–8 observable criteria. Give each a stable AC identifier and define its verification before implementation. Several criteria may share one meaningful test.

- [ ] AC1: {{TASK_OBSERVABLE_HAPPY_PATH}}
- [ ] AC2: {{TASK_OBSERVABLE_FAILURE_OR_RECOVERY}}
- [ ] AC3: {{TASK_OBSERVABLE_TRUST_RACE_OR_REMOVAL_REQUIREMENT}}

| Scenario / criterion | Expected observable result | Proof owner / test boundary |
| --- | --- | --- |
| {{TASK_INPUT_OR_PRECONDITION_AND_AC}} | {{TASK_OUTPUT_STATE_SIDE_EFFECT_AND_NEXT_ACTION}} | {{TASK_TEST_OR_NAMED_ACCEPTANCE_OWNER}} |

For asynchronous work, distinguish request waiting, operation outcome, local activity and durable results. Specify what stays inspectable after disconnect, what allows another operation, and what cannot be replayed. For UI, describe real states/interactions and desktop/mobile review. Include only relevant cases.

## Implementation plan

### Milestone 1 — {{TASK_FIRST_COHERENT_DELIVERABLE}}

Change {{TASK_EXISTING_OWNER}} to establish {{TASK_INVARIANT}}; migrate actual consumers and validate with {{TASK_FOCUSED_CHECK}}. Record evidence against AC identifiers.

### Milestone 2 — {{TASK_SECOND_COUPLED_DELIVERABLE_OR_DELETE_SECTION}}

{{TASK_IMPLEMENTATION_AND_FOCUSED_CHECK}}

Use at most three milestones. Fix a failing focused gate before moving on, except for a migration sequence specified before implementation. After each milestone, compare the diff and remaining work with the goal/criteria; remove scope drift. Adapt stale mechanics while preserving the authorized outcome and hard invariants.

Before the final gate, review the actual diff and affected callers using [design-review evidence](../docs/task-authoring.md#design-review-evidence). Record concrete ownership, validation/failure and removal conclusions. For simplification, explain what becomes simpler; renaming files or passing types alone is insufficient. Resolve coupled defects within this outcome without adding a new approval step.

## Removal and documentation

- Delete obsolete owned code, callers, exports, dependencies, configuration, generated/deployment wiring, exclusive tests and instructions: {{TASK_REMOVAL_INVENTORY_OR_NONE}}
- Preserve shared behaviors and meaningful assertions: {{TASK_RETAINED_OWNERS_AND_ASSERTION_MAPPING}}
- Update authoritative docs in the same change: {{TASK_DOC_PATHS_AND_CONTRACT_CHANGE_OR_NONE_WITH_REASON}}

For a clean replacement, disabled code, aliases/fallback readers or obsolete feature archives do not satisfy removal. Inventory ownership before deleting shared/provider resources. Immutable customer data and completed evidence are not disposable merely because code is retired. Apply an authorized reset only within its stated scope.

## Verification

For a runner-managed task, declare required local gates before implementation with
the stable IDs documented in [the runner](../docs/vibeeasy-task-runner.md#runner-owned-local-validation).
The declaration is part of the task's executable contract; include every additional
local native/runner gate. A new check ID must have a fixed command registration,
nonzero result counting and a runner lifecycle regression for repair, execution and
receipt acceptance. Unsupported required checks stay pending and return to same-task
repair until that owner is added and tested. Documentation-only tasks may use `docs-only` when their
kind and actual changes are documentation only.

```runner-validation
{"checks":["complete"]}
```

| Gate | Exact command / target / prerequisites | Required evidence and timing |
| --- | --- | --- |
| Focused behavior | {{TASK_NONEMPTY_SELECTOR_AND_ASSERTIONS}} | During implementation; AC mapping |
| Affected boundaries | {{TASK_PACKAGE_TYPES_ARCHITECTURE_DOC_CHECKS}} | After coupled changes |
| Final deterministic | {{TASK_FINAL_GATE_OR_PREASSIGNED_JUSTIFIED_EXEMPTION}} | Stable validation inputs after formatting, fixes and cleanup |
| Metadata closeout | docs:check, queue --check, diff/affected formatting checks under the shared policy | After evidence/status/queue edits; retain valid code proof |
| External acceptance | {{TASK_EXACT_REQUIRED_SUITE_OR_PREASSIGNED_OWNER_OR_NOT_APPLICABLE}} | Exact candidate/image/config |

Default final deterministic acceptance for executable code changes follows [testing's current complete-gate policy](../docs/testing.md#validation-cadence-and-closeout), currently root `corepack pnpm check --summarize`. A narrower gate must be assigned and justified before implementation; the implementer cannot waive a failing/unavailable gate. Verify actual scripts, runner discovery and nonzero selected cases. A proposed test path is not evidence.

Finish formatter/autofix/generated-source writes before the final gate. Keep its validation inputs stable while it runs. After success, record completion evidence and queue state, then run applicable metadata checks. Do not rerun the full gate for a no-op formatter or verified evidence-only closeout; actual source/config/fixture changes follow the shared invalidation policy.

Use [debugging.md](../docs/debugging.md): preserve first failure/serving revision, test a falsifiable hypothesis, run the smallest relevant regression, then required final gates. Do not repeat full suites after every edit, raise unexplained timeouts, add blind retries or weaken assertions. Remove owned debug residues and recheck affected behavior.

An unavailable, skipped or failed required check blocks completion. A separate named acceptance task may own specifically listed external proof only when assigned before implementation; never report it as passed here. Do not invent a late deferral or leave who/what/when undefined.

## Completion and delivery

Follow the [completion and Git delivery procedure](../docs/task-authoring.md#completion-and-git-delivery), including evidence/queue updates, concurrent-work preservation and remote verification.

Commit with this task's filename without `.md` as the exact subject: `{{TASK_ID}}-{{TASK_SLUG}}`. Include purpose and verification in the body, push to the established target when authorized, and verify the remote contains the commit. Report SHA/target/result and stop at this task unless continuation is already authorized. Required behavior, proof, cleanup and questions must be resolved; otherwise retain an honest blocked/awaiting-acceptance continuation record.

## Completion record

Keep evidence concise and reproducible, not a transcript. Fill this during execution; do not claim results before they exist.

- Starting state: branch / base revision / predecessor / unrelated changes.
- Implemented: AC → behavior and authoritative owner.
- Decisions: resolved choices, evidence, applicable config/trust/race rules and material deviations.
- Design review: actual caller/owner and runtime/compiler map; changed validation, failure and cleanup branches; removed duplication; concrete proof and resolved deviations.
- Research: exact pin / official source / consequence, or why inapplicable.
- Dependency/reuse: built-ins and installed APIs checked; selected mechanism or concrete custom-code exception; actual duplicate mechanics/types removed; compatibility proof.
- Verification: command / discovered cases / candidate / result; separate named external obligations.
- Closeout: validation inputs unchanged or exact invalidation reason; metadata checks; reason for any additional full run.
- Removal and docs: deleted owners, retained assertions, updated contracts.
- Open questions: none at completion; otherwise exact blocker and resolution owner.
- Debug residues: removed / intentionally retained with reason / unresolved with safe next action.
- Continuation if blocked: completed ACs, remaining work, first failure, revision, owned running resources and next action.
- Delivery: final report supplies commit SHA, target and verified remote result; no extra commit solely to embed its own SHA.
- Follow-ups: optional independent improvements only; none required for this task's correctness.


