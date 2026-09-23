# Coding-agent task authoring

This document owns the durable conventions for writing executable tasks under `tasks/`.

A VibeEasy task is not only a backlog item. It is an **engineering issue + implementation runbook** for an autonomous coding agent operating in a real repository.

The goal is to minimize guessing without turning every task into a duplicated architecture document or an epic that asks one agent to carry too many independent failure modes at once.

The central rule is:

> **Specify the outcome, the boundaries, the intended implementation path, and the proof of completion clearly enough that the agent does not need to invent architecture while executing the task.**

At the same time:

> **Keep the executable unit small enough that one agent can implement, validate, review, and stop in one coherent loop. Broader goals belong in a parent plan with multiple executable tasks.**

And:

> **Do not duplicate stable repository-wide rules into every task. Link only the authoritative docs relevant to that task.**

## Research basis

Current coding-agent guidance converges on the following practices:

- OpenAI recommends structuring Codex prompts like good GitHub issues: include concrete file paths/components/patterns when known and keep tasks well scoped.
- OpenAI states that Codex works best on tasks that would take a teammate roughly **about an hour** or **a few hundred lines of code** to implement.
- GitHub recommends clear, well-scoped tasks with complete acceptance criteria and relevant file guidance.
- GitHub's cloud coding agent has a bounded session and explicitly recommends breaking complex work into smaller focused tasks when it may exceed that session.
- GitHub recommends representing substantial bodies of work as a main issue plus sub-issues that are implemented in separate, reviewable pull requests rather than one broad issue.
- OpenAI's long-horizon examples show that much larger autonomous runs are possible, but they use a different operating model: a frozen specification/runbook, continuous verification, live status/audit state, and milestone steering. That is **not** the default granularity for ordinary VibeEasy numbered tasks.
- Current OpenAI guidance also warns against bloated persistent instructions and forcing agents to read unrelated documentation; context should be task-specific.

Authoritative references checked September 2026:

- https://openai.com/business/guides-and-resources/how-openai-uses-codex/
- https://developers.openai.com/blog/run-long-horizon-tasks-with-codex
- https://docs.github.com/en/copilot/tutorials/cloud-agent/get-the-best-results
- https://docs.github.com/en/copilot/tutorials/cloud-agent/improve-a-project
- https://docs.github.com/en/copilot/concepts/agents/cloud-agent/about-cloud-agent

Re-check current guidance when materially changing this task-authoring contract.

## 1. Executable task vs parent plan

Do not use one numbered executable task as both an epic and an implementation unit.

Use an **executable task** when one agent can reasonably produce one coherent reviewable change with one dominant outcome.

Use a **parent plan / roadmap entry** when the goal contains several independently mergeable outcomes. The parent describes sequencing and shared invariants; each child is its own numbered executable task.

Example:

```text
Too broad executable task:
"Harden runtime correctness"
  - redesign coordinator leases
  - fix checkpoint reconciliation
  - change browser auth topology
  - change DB connection ownership
  - add destructive cloud-test safety

Better:
Parent foundation goal
  → Task A: coordinator lease/recycle correctness
  → Task B: checkpoint remote reconciliation
  → Task C: browser session/control-plane boundary
  → Task D: cloud destructive-target safety
  → Task E: DB lifecycle cleanup
```

The parent plan is not assigned to a coding agent as one implementation job.

## 2. Hard task-size contract

A normal executable VibeEasy task should satisfy **all** of these:

```text
- one dominant mergeable engineering outcome;
- approximately 30–90 minutes of focused human-equivalent implementation/review effort in the common case;
- roughly a few hundred lines of net implementation when practical, not thousands;
- 1–3 tightly coupled implementation boundaries/modules;
- 1–3 implementation milestones maximum;
- one primary failure/recovery model;
- acceptance criteria that all prove the same outcome;
- one reviewable PR-sized diff with a green repository at completion.
```

These are engineering sizing constraints, not line-count quotas. A generated schema or mechanical rename can touch many lines while remaining conceptually small. Conversely, 100 lines spread across auth, distributed coordination, persistence, and provider cleanup can be too large.

### Mandatory split triggers

**Split the work into separate numbered tasks before implementation if any of these is true:**

```text
1. There are 4 or more independently meaningful implementation milestones.
2. Two milestones could be merged/reviewed independently while leaving the repository valid.
3. The task changes 3 or more architectural domains with different invariants
   (for example auth + coordinator + DB lifecycle).
4. The task contains multiple distinct provider/protocol research questions whose answers drive unrelated code paths.
5. Different portions require materially different credentials/environments or independent real-provider acceptance.
6. Acceptance criteria describe multiple outcomes rather than multiple proofs of one outcome.
7. A reviewer would reasonably ask for the work to be split into multiple PRs.
8. The task is clearly larger than roughly one focused agent session / about 90 minutes of normal human implementation effort.
9. The runbook needs a large chain of "Milestone N" sections primarily to make the size feel manageable.
```

A task document growing beyond roughly **3 implementation milestones**, **8–10 core expected touch points**, or **8 independent behavioral acceptance criteria** is a strong sizing alarm. Do not game these numbers by grouping unrelated files or criteria under broader bullets; use judgment and split by outcome.

### Unsplittable migration exception

Occasionally an architecture migration genuinely cannot be left in a valid intermediate state.

An oversized task may remain one executable task **only when all of the following are true:**

```text
- splitting would create a broken/unsafe intermediate architecture or duplicate the same migration work;
- one atomic invariant spans the entire change;
- the task explains exactly why compatibility shims/feature flags cannot make smaller steps independently mergeable;
- the implementation still has no more than 4 tightly coupled milestones;
- a human explicitly accepts the larger task before execution.
```

Add a short `Why this cannot be safely split` section when using this exception.

If those conditions are not met, split the task. "It is all foundation work" is not a valid exception.

### Existing in-flight tasks

Do not rewrite or resize a task while an agent is actively implementing it. Apply this sizing contract when authoring the **next** task or when deliberately replanning work before implementation begins.

## 3. Task-size preflight before authoring

Before creating a numbered task, answer these questions:

```text
1. Can I state the outcome in one sentence without "and" joining unrelated changes?
2. Could any milestone ship as its own green PR?
3. Would I comfortably ask one human reviewer to review the whole diff as one change?
4. Does one failure/recovery model dominate the task?
5. Does the task stay within 1–3 implementation milestones?
6. If external research changes one decision, does the rest of the task still remain one coherent outcome?
```

If question 2 is `yes`, or questions 1/3/4/5 are `no`, split the work before writing the implementation runbook.

Do not solve oversizing by adding more prose, more milestones, or more acceptance criteria.

## 4. A task must answer seven questions

Before a task is ready for an agent, a reader should be able to answer:

```text
1. What concrete outcome must exist when this task is done?
2. Why is this task being done now / what dependency does it unblock?
3. What current code/docs are authoritative starting points?
4. What implementation path should the agent follow?
5. What is explicitly outside scope or forbidden?
6. How does the agent prove each milestone works?
7. What exact conditions mean stop — the task is complete?
```

If one of these is unclear, the task is likely to invite unnecessary exploration or architectural drift.

## 5. Outcome before implementation detail

Start with a short `Goal` / `Outcome` section describing the state that must become true.

Good:

```text
Make all existing MCP structured tools advertise canonical output schemas and return compact structured results without duplicating full JSON into text.
```

Bad:

```text
Refactor MCP.
```

The outcome is the anchor. Implementation guidance follows it.

If the goal sentence naturally contains several unrelated outcomes, stop and split the task.

## 6. Give the agent a starting map

Every non-trivial task should include a small **Implementation starting point** section listing the current files/modules/patterns that matter.

Example:

```text
Inspect first:
- apps/platform/src/mcp/tool-runner.ts
- apps/platform/src/apps/mcp.ts
- apps/platform/src/ide/mcp.ts
- packages/protocol/src/errors.ts

Reuse:
- canonical error mapping in apps/platform/src/errors.ts
- DeploymentService's narrow provider ports as the preferred boundary pattern
```

Do not attempt to list every file the agent may eventually touch. Give the smallest high-signal map that prevents blind repo exploration.

If the `Expected to change` list grows beyond roughly 8–10 **core implementation files** across multiple subsystems, re-run the task-size split test. Tests/docs generated from the same outcome do not count the same as independent implementation boundaries.

Paths are guidance, not permission to overwrite newer correct code. The agent must inspect current contents before editing.

## 7. Separate three kinds of instructions

Tasks should distinguish:

### Invariants

Product/architecture truths that must remain true regardless of mechanism.

Example:

```text
Provider IDs never become ordinary public resource fields.
```

### Implementation direction

The intended code path for this repository right now.

Example:

```text
Normalize provider results in HeadlessIdeService before REST/MCP adapters receive them.
```

### Illustrative shapes

Examples that clarify intent but are not exact APIs unless marked as locked.

Example:

```ts
// conceptual only
interface PreviewUrlIssuer {
  issue(appId: AppInternalId): Promise<string>;
}
```

Use words such as `locked`, `preferred`, `conceptually`, or `example` deliberately so the agent can tell which details are decisions versus illustrations.

## 8. Include an ordered implementation playbook

For tasks beyond a tiny focused fix, include an explicit ordered sequence.

A good playbook usually looks like:

```text
0. Re-read current code + required upstream research.
1. Add/adjust the authoritative type/schema/seam first.
2. Add focused tests for that seam.
3. Migrate the existing caller(s) owned by this outcome.
4. Remove the obsolete duplicate path/field/helper.
5. Run focused validation.
6. Update active docs that became stale.
7. Run full required validation.
```

This is much more useful than a flat list of 20 requirements because it tells the agent what order reduces risk.

Do not prescribe line-by-line code when the repository can express the implementation more clearly.

## 9. Milestones are not permission to create an epic

Use milestones only when one coherent outcome needs a few ordered implementation stages.

**Normal maximum: 3 implementation milestones.**

Each milestone must have:

```text
Deliverable
Files/boundary affected
Validation command/assertion
Stop-and-fix condition
```

Each milestone should be small enough to complete and validate in one implementation loop.

If Milestone 1, 2, and 3 could each be independently merged, they are not milestones — they are separate tasks.

Do not create Milestone 4, 5, 6, ... simply because the overall foundation goal is important. Convert the broader goal into a parent plan and child numbered tasks.

## 10. Stop and fix before continuing

For ordered foundation/refactor tasks, use this rule explicitly:

> **If the current milestone's focused validation fails, fix it before moving to the next milestone.**

Do not let an agent accumulate unrelated failures and attempt one giant cleanup at the end.

Exceptions are allowed only when a later migration step is inherently required to make an intermediate state compile; state that explicitly in the task.

## 11. State the expected touch points and forbidden boundaries

For architecture-sensitive tasks, include a short grouped list:

```text
Expected to change
- packages/protocol/src/...
- apps/platform/src/mcp/...

May change if required
- apps/platform/src/apps/http.ts

Do not change in this task
- database schema
- deployment behavior
- public authentication model
```

This is more effective than relying on `Non-goals` alone because it tells the agent where the implementation belongs.

Do not make this list so rigid that a necessary small adjacent edit becomes impossible.

If the task needs broad edits across unrelated boundaries, split it instead of listing the whole repository.

## 12. Point to an existing pattern when one exists

Coding agents perform better when they can imitate a known-good repository pattern.

Prefer instructions such as:

```text
Use DeploymentService's narrow `ProductionSource` / `DeploymentBuilder` / `ProductionPublisher` ports as the structural model; do not invent a generic provider framework.
```

or:

```text
Follow the canonical error registry pattern in packages/protocol rather than defining a second transport-local taxonomy.
```

An existing concrete example is often more valuable than several paragraphs of abstract guidance.

## 13. Lock decisions already made; expose decisions still open

Do not make an implementation agent re-litigate settled product decisions.

Use a section such as:

```text
Locked decisions
- one public /mcp endpoint
- workspace ID remains internal for personal beta
- no agent-generated idempotency UUID

Implementation decisions still open
- exact helper function name
- whether two tiny schemas share one file
```

If research/upstream reality invalidates a locked **mechanism**, preserve the underlying invariant, use the current supported upstream mechanism, update the task/docs, and report the discrepancy.

Do not silently overturn a locked product invariant because another implementation seems easier.

## 14. Make external research actionable

When a task depends on fast-moving external behavior, do not write only:

```text
Research Cloudflare first.
```

State the few questions the research must answer:

```text
Verify:
- exact pinned SDK API for X
- provider failure/timeout semantics relevant to this outcome
- required permission/limit relevant to this outcome
```

If the task needs unrelated research into several providers/protocols, that is usually a split signal.

Then state how each answer affects implementation.

This works with `docs/external-dependency-research.md`; do not duplicate that full workflow in every task.

## 15. Acceptance criteria describe observable completion, not implementation steps

Acceptance criteria should be binary enough to review and should all prove the same dominant outcome.

Good:

```text
- ordinary MCP `apps.create` has no required `workspace_id` field;
- duplicate retry after a lost create response does not create a second GitHub repository;
- `corepack pnpm check` is green.
```

Bad:

```text
- refactor apps service;
- improve retries;
- clean up schemas.
```

Implementation steps explain **how to get there**. Acceptance criteria define **what done means**.

If you need a long checklist of independent behaviors, split the task rather than using the acceptance section as an epic backlog.

## 16. Include the verification ladder

Every task should state the exact verification order appropriate to its scope:

```text
1. focused unit/schema tests
2. focused integration/runtime tests
3. architecture/contract checks if relevant
4. affected package validation
5. root `corepack pnpm check`
6. explicit cloud/provider/AX suite only when the task requires it
```

Do not tell an agent only to run the largest suite. Focused failures are easier to diagnose.

Never claim provider/cloud success when that suite was unavailable or skipped.

A task requiring several unrelated external suites is a sizing warning; prefer separate tasks unless one atomic outcome genuinely requires all of them.

## 17. Define the stopping condition

Agents need an explicit endpoint.

Every task should end with a completion rule equivalent to:

```text
Stop when:
- every acceptance criterion for this one outcome is proven;
- required focused/full validation is green or external unavailable checks are reported accurately;
- obsolete paths introduced by the old implementation are removed where the task requires removal;
- docs impact is handled;
- no unrelated cleanup is left in the diff.
```

Do not encourage “while you're here” refactors.

## 18. Require a concise completion report

The task should tell the agent to report:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```

This makes it possible to review whether the agent actually executed the contract rather than merely producing compiling code.

Follow-ups are expected: discovering adjacent worthwhile work is **not** a reason to absorb it into the current task.

## 19. Avoid instruction bloat

More instructions are not automatically better.

Do not copy these into every task:

```text
entire AGENTS.md
entire architecture.md
entire testing.md
all repository commands
all coding style rules
```

Instead use `Required context` links and include only task-specific implementation guidance.

Delete obsolete instructions when the code/task no longer needs them.

A task should be detailed because its single outcome has subtle constraints, not because several tasks were combined into one document.

Task-document length itself is a smell: if the task is becoming a mini design document or dozens of kilobytes of independent requirements, stop and split the executable work. Keep durable architecture rationale in the authoritative docs and sequencing in the parent plan.

## 20. Ambiguity / deviation policy

The agent must inspect current code before following paths or examples literally.

If current code already implements the requested invariant correctly:

```text
do not replace it merely to match wording;
verify it, fill the actual gaps, and report the difference.
```

If current upstream behavior contradicts a mechanism in the task:

```text
preserve the product invariant
→ use the current supported mechanism
→ update tests/docs/task evidence
→ report the discrepancy
```

If implementation would require a new broad framework/service/abstraction not anticipated by the task:

```text
do not invent it silently;
prefer the smallest repository-consistent implementation that satisfies the invariant.
```

If satisfying the task reveals a second independently mergeable outcome:

```text
finish the current outcome
→ record the second outcome as a follow-up task
→ do not silently expand the current task
```

## 21. Task template is mandatory for new substantial tasks

Use [`../tasks/TEMPLATE.md`](../tasks/TEMPLATE.md) for new substantial numbered executable tasks.

Tiny follow-up fixes may omit sections that genuinely do not apply, but every task still needs:

```text
Goal
Relevant context/current state
Scope + non-goals
Implementation direction or playbook
Verification
Acceptance criteria / stopping condition
```

Before assigning a newly authored task, apply the task-size gate in the template. If it fails, split the task first.

Do not add empty ceremonial sections merely to satisfy the template.
