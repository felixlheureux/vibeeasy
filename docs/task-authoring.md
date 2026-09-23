# Coding-agent task authoring

This document owns the durable conventions for writing executable tasks under `tasks/`.

A VibeEasy task is not only a backlog item. It is an **engineering issue + implementation runbook** for an autonomous coding agent operating in a real repository.

The goal is to minimize guessing without turning every task into a duplicated architecture document.

The central rule is:

> **Specify the outcome, the boundaries, the intended implementation path, and the proof of completion clearly enough that the agent does not need to invent architecture while executing the task.**

At the same time:

> **Do not duplicate stable repository-wide rules into every task. Link only the authoritative docs relevant to that task.**

## Research basis

Current coding-agent guidance converges on the following practices:

- OpenAI recommends structuring Codex prompts like good GitHub issues: include concrete file paths/components/patterns when known and keep tasks well scoped.
- OpenAI's long-horizon guidance recommends a frozen target/spec, milestone-sized implementation steps, validation after every milestone, and a stop-and-fix rule before continuing.
- GitHub recommends a clear problem statement, complete acceptance criteria, relevant file guidance, and an explicit stopping condition.
- Current OpenAI guidance also warns against bloated persistent instructions and forcing agents to read unrelated documentation; context should be task-specific.

Authoritative references checked September 2026:

- https://openai.com/business/guides-and-resources/how-openai-uses-codex/
- https://developers.openai.com/blog/run-long-horizon-tasks-with-codex
- https://developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra
- https://docs.github.com/en/copilot/tutorials/cloud-agent/get-the-best-results
- https://docs.github.com/en/copilot/tutorials/optimize-ai-usage

Re-check current guidance when materially changing this task-authoring contract.

## 1. A task must answer seven questions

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

## 2. Outcome before implementation detail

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

## 3. Give the agent a starting map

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

Paths are guidance, not permission to overwrite newer correct code. The agent must inspect current contents before editing.

## 4. Separate three kinds of instructions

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

## 5. Include an ordered implementation playbook

For tasks beyond a tiny focused fix, include an explicit ordered sequence.

A good playbook usually looks like:

```text
0. Re-read current code + required upstream research.
1. Add/adjust the authoritative type/schema/seam first.
2. Add focused tests for that seam.
3. Migrate the first existing caller.
4. Migrate the remaining callers without changing behavior.
5. Remove obsolete duplicate path/field/helper.
6. Run focused validation.
7. Update active docs that became stale.
8. Run full required validation.
```

This is much more useful than a flat list of 20 requirements because it tells the agent what order reduces risk.

Do not prescribe line-by-line code when the repository can express the implementation more clearly.

## 6. Use milestones for tasks larger than one focused change

A task that would take a human roughly more than an hour, touch several domains, or require multiple independently verifiable changes should contain milestones.

Each milestone must have:

```text
Deliverable
Files/boundary affected
Validation command/assertion
Stop-and-fix condition
```

Example:

```text
Milestone 1 — canonical schemas
Deliverable: AppResource + CreateAppInput move to packages/protocol and both transports consume them.
Validate: focused protocol + apps unit/integration tests.
Gate: do not continue while REST/MCP validation semantics disagree.
```

If the milestones are only loosely related and can ship independently, create separate numbered tasks instead.

## 7. Stop and fix before continuing

For ordered foundation/refactor tasks, use this rule explicitly:

> **If the current milestone's focused validation fails, fix it before moving to the next milestone.**

Do not let an agent accumulate five unrelated failures and attempt one giant cleanup at the end.

Exceptions are allowed only when a later migration step is inherently required to make an intermediate state compile; state that explicitly in the task.

## 8. State the expected touch points and forbidden boundaries

For architecture-sensitive tasks, include a short table or grouped list:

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

## 9. Point to an existing pattern when one exists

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

## 10. Lock decisions already made; expose decisions still open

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

## 11. Make external research actionable

When a task depends on fast-moving external behavior, do not write only:

```text
Research Cloudflare first.
```

State the questions the research must answer:

```text
Verify:
- exact pinned SDK API for X
- whether Y survives container destruction
- provider failure/timeout semantics
- required permissions
- current limits
```

Then state how each answer affects implementation.

This works with `docs/external-dependency-research.md`; do not duplicate that full workflow in every task.

## 12. Acceptance criteria describe observable completion, not implementation steps

Acceptance criteria should be binary enough to review.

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

## 13. Include the verification ladder

Every task should state the exact verification order appropriate to its scope:

```text
1. focused unit/schema tests
2. focused integration/runtime tests
3. architecture/contract checks if relevant
4. package validation
5. root `corepack pnpm check`
6. explicit cloud/provider/AX suite only when the task requires it
```

Do not tell an agent only to run the largest suite. Focused failures are easier to diagnose.

Never claim provider/cloud success when that suite was unavailable or skipped.

## 14. Define the stopping condition

Agents need an explicit endpoint.

Every task should end with a completion rule equivalent to:

```text
Stop when:
- every acceptance criterion is proven;
- required focused/full validation is green or external unavailable checks are reported accurately;
- obsolete paths introduced by the old implementation are removed where the task requires removal;
- docs impact is handled;
- no unrelated cleanup is left in the diff.
```

Do not encourage “while you're here” refactors.

## 15. Require a concise completion report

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

## 16. Avoid instruction bloat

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

A task should be detailed because the implementation is complex, not because repository-wide rules were pasted repeatedly.

## 17. Task sizing guideline

Prefer tasks that represent one coherent engineering outcome.

A useful default for coding-agent execution is roughly:

```text
one focused product/refactor outcome
few hundred lines of net implementation when practical
1–5 tightly related modules/domains
2–6 ordered milestones for larger foundation work
clear local verification after each milestone
```

This is guidance, not a hard line-count rule.

Split the task when:

```text
multiple unrelated product decisions are bundled together
a milestone can ship independently and has different risks
one part needs unrelated provider credentials/research
the task needs several independent migrations with no shared invariant
acceptance criteria describe multiple independent outcomes
```

Keep one task when splitting would create invalid intermediate architecture or duplicate migration effort.

## 18. Ambiguity / deviation policy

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

## 19. Task template is mandatory for new substantial tasks

Use [`../tasks/TEMPLATE.md`](../tasks/TEMPLATE.md) for new substantial numbered tasks.

Tiny follow-up fixes may omit sections that genuinely do not apply, but every task still needs:

```text
Goal
Relevant context/current state
Scope + non-goals
Implementation direction or playbook
Verification
Acceptance criteria / stopping condition
```

Do not add empty ceremonial sections merely to satisfy the template.
