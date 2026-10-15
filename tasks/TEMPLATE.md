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

Delete inapplicable rows. Use the [engineering applicability guide](../docs/task-authoring.md#applicable-engineering-contracts); do not create code/tests merely to fill a row. Separate product invariants from suggested mechanisms.

**Implementation choices delegated to the agent:** {{TASK_ROUTINE_CHOICES_WITHIN_THE_LOCKED_CONTRACT}}

**No open questions:** this task must not leave unresolved questions about required behavior, scope, ownership, failure handling, verification or delivery. Resolve routine choices through current code, applicable docs and focused research without repeatedly asking the user. Record material answers and evidence. An unavailable fact or a new human product/authorization decision makes the task blocked: state the exact question, evidence, recommended resolution and safe next action. Never guess authority, weaken a requirement, or call the task complete with an unanswered question.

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

## Removal and documentation

- Delete obsolete owned code, callers, exports, dependencies, configuration, generated/deployment wiring, exclusive tests and instructions: {{TASK_REMOVAL_INVENTORY_OR_NONE}}
- Preserve shared behaviors and meaningful assertions: {{TASK_RETAINED_OWNERS_AND_ASSERTION_MAPPING}}
- Update authoritative docs in the same change: {{TASK_DOC_PATHS_AND_CONTRACT_CHANGE_OR_NONE_WITH_REASON}}

For a clean replacement, disabled code, aliases/fallback readers or obsolete feature archives do not satisfy removal. Inventory ownership before deleting shared/provider resources. Immutable customer data and completed evidence are not disposable merely because code is retired. Apply an authorized reset only within its stated scope.

## Verification

| Gate | Exact command / target / prerequisites | Required evidence and timing |
| --- | --- | --- |
| Focused behavior | {{TASK_NONEMPTY_SELECTOR_AND_ASSERTIONS}} | During implementation; AC mapping |
| Affected boundaries | {{TASK_PACKAGE_TYPES_ARCHITECTURE_DOC_CHECKS}} | After coupled changes |
| Final deterministic | {{TASK_FINAL_GATE_OR_PREASSIGNED_JUSTIFIED_EXEMPTION}} | Final clean candidate |
| External acceptance | {{TASK_EXACT_REQUIRED_SUITE_OR_PREASSIGNED_OWNER_OR_NOT_APPLICABLE}} | Exact candidate/image/config |

Default final deterministic acceptance for executable code changes is root corepack pnpm check. A narrower gate must be assigned and justified before implementation; the implementer cannot waive a failing/unavailable gate. Verify actual scripts, runner discovery and nonzero selected cases. A proposed test path is not evidence.

Use [debugging.md](../docs/debugging.md): preserve first failure/serving revision, test a falsifiable hypothesis, run the smallest relevant regression, then required final gates. Do not repeat full suites after every edit, raise unexplained timeouts, add blind retries or weaken assertions. Remove owned debug residues and recheck affected behavior.

An unavailable, skipped or failed required check blocks completion. A separate named acceptance task may own specifically listed external proof only when assigned before implementation; never report it as passed here. Do not invent a late deferral or leave who/what/when undefined.

## Completion and delivery

Follow the [completion and Git delivery procedure](../docs/task-authoring.md#completion-and-git-delivery).

1. Prove every AC and gate owned here on the final candidate. Resolve every open question; verify removal/docs and review the complete diff against scope.
2. Update this task's evidence and queue status without changing completed records or another agent's scope. Keep named later acceptance obligations explicit.
3. Refresh the remote target, preserve/reconcile concurrent changes and rerun affected verification after integration changes. Stage only this task's changes.
4. Commit with this task's filename without .md as the exact subject: {{TASK_ID}}-{{TASK_SLUG}}. Include purpose and verification in the body. Push to the established target without asking again when already authorized; never force-push or bypass branch protection.
5. Verify the remote contains the completion commit. Report SHA, branch and remote result, then stop at this task. A local commit is not a confirmed push; a push is not deployment or CI proof.

Required behavior, fixes, tests and cleanup cannot remain TODOs, unverified assumptions or open questions. If a real blocker prevents completion, mark blocked (or awaiting_acceptance for a known outstanding gate), preserve a concise continuation record and report what is actually done. Do not label partial verification complete or invent permission to expand scope.

## Completion record

Keep evidence concise and reproducible, not a transcript. Fill this during execution; do not claim results before they exist.

- Starting state: branch / base revision / predecessor / unrelated changes.
- Implemented: AC → behavior and authoritative owner.
- Decisions: resolved choices, evidence, applicable config/trust/race rules and material deviations.
- Research: exact pin / official source / consequence, or why inapplicable.
- Verification: command / discovered cases / candidate / result; separate named external obligations.
- Removal and docs: deleted owners, retained assertions, updated contracts.
- Open questions: none at completion; otherwise exact blocker and resolution owner.
- Debug residues: removed / intentionally retained with reason / unresolved with safe next action.
- Continuation if blocked: completed ACs, remaining work, first failure, revision, owned running resources and next action.
- Delivery: final report supplies commit SHA, target and verified remote result; no extra commit solely to embed its own SHA.
- Follow-ups: optional independent improvements only; none required for this task's correctness.

