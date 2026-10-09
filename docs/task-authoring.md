## Mandatory debugging versus completion verification

Every executable task must distinguish the **inner debugging loop** from **completion verification**. Read [debugging.md](debugging.md): capture first-failure evidence, actual executing revision, last-good/first-bad boundary, falsifiable hypothesis and smallest sufficient test. Run focused/affected checks while correcting; required full/hosted gates certify the final candidate, not each patch. Before costly execution record the question, new evidence, target, scope and cleanup. Repeated uninformative attempts require reassessment, never timeout/coverage shortcuts. Record real passed/failed/unexecuted evidence at completion.

# Coding-agent task authoring

This document owns the durable conventions for writing executable tasks under `tasks/`.

A VibeEasy task is not merely a backlog item. It is an **engineering issue + implementation runbook** for an autonomous coding agent operating in a real repository.

The central rule is:

> **Specify one small outcome, the authoritative implementation boundary, the failure model, and the proof of completion clearly enough that an agent cannot satisfy the task by taking the shortest compiling path.**

At the same time:

> **Keep the executable unit small enough that one agent can implement, validate, review, and stop in one coherent loop. Broader goals belong in a parent plan with multiple executable tasks.**

`tasks/TEMPLATE.md` is the executable-task template and is authoritative together with this document.

## Research basis

Current coding-agent guidance converges on a few useful practices:

- well-scoped issue-like tasks with concrete paths/components outperform vague objectives;
- work that is naturally multiple independently reviewable PRs should be split;
- acceptance criteria and focused verification should be explicit;
- long-horizon autonomous work is possible, but it needs a different operating model than ordinary numbered tasks;
- persistent instructions should stay concise and high-signal rather than forcing agents to ingest unrelated repository context.

Authoritative references checked September 2026:

- https://openai.com/business/guides-and-resources/how-openai-uses-codex/
- https://developers.openai.com/blog/run-long-horizon-tasks-with-codex
- https://docs.github.com/en/copilot/tutorials/cloud-agent/get-the-best-results
- https://docs.github.com/en/copilot/tutorials/cloud-agent/improve-a-project
- https://docs.github.com/en/copilot/concepts/agents/cloud-agent/about-cloud-agent

Re-check current guidance when materially changing this authoring contract.

# 1. Executable task vs parent plan vs acceptance/audit

Use an **executable task** when one agent can produce one coherent reviewable change with one dominant outcome.

Use a **parent plan** when the objective contains multiple independently mergeable outcomes. The parent owns sequencing/shared invariants; its children are executable.

Use an **acceptance/audit task** when one broad final outcome must be validated across the completed product. Acceptance/audit files may span many domains, but they do not authorize broad feature implementation: discovered defects route to small executable tasks.

Never disguise an epic as an executable task by adding more milestones.

Completed tasks retain their completion record; in-flight tasks retain their agreed scope. Unless the user explicitly directs otherwise, new requirements belong in a new task after the active one, not appended acceptance that silently reopens a finished task. Record current branch/predecessor status, preserve concurrent pushes and refresh before committing. A task-template update governs future assignment; it does not automatically expand work already underway.

# 2. Hard task-size contract

A normal executable task should satisfy all of these:

```text
one dominant mergeable engineering outcome
~30–90 minutes focused human-equivalent work in the common case
roughly a few hundred lines of net implementation when practical
1–3 tightly coupled implementation boundaries/modules
1–3 implementation milestones maximum
one primary failure/recovery model
one reviewable PR-sized diff
acceptance criteria all prove the same outcome
```

These are sizing heuristics, not line-count quotas.

## Mandatory split triggers

Split before implementation if any are true:

```text
4+ independently meaningful milestones
one milestone could ship as a valid PR by itself
3+ architectural domains with different invariants
multiple unrelated provider/protocol research tracks
independent portions require different external environments/credentials
acceptance criteria describe several outcomes
reviewer would reasonably request multiple PRs
task clearly exceeds one focused agent session
```

A task with >3 implementation milestones, ~8–10 core implementation touch points across multiple subsystems, or >8 independent behavioral acceptance criteria is a sizing alarm.

## Unsplittable migration exception

Keep a larger executable migration only when splitting creates a broken/unsafe intermediate state, one atomic invariant genuinely spans the change, compatibility shims cannot make it incremental, and a human explicitly accepts the larger scope.

# 3. Engineering quality is part of task correctness

A task is **not complete because it compiles and its happy-path test passes**.

The implementing agent must prove the applicable production invariant at the real owning boundary.

Every substantial executable task should require an engineering preflight before coding.

## A. Identify the authoritative path

The task should tell the agent to trace the current path, for example:

```text
public schema/input
→ REST/MCP/UI adapter
→ application service/domain
→ durable concurrency/state seam
→ narrow provider/runtime port
→ provider implementation
→ canonical result/error mapping
```

If an existing authoritative path owns the behavior, extend that path. Do not create a parallel implementation merely because it is faster.

Typical VibeEasy patterns to reuse when applicable:

```text
ProjectsService authorization + immutable template/source capability
HeadlessIdeService + WorkspaceRuntime + ProjectCoordinator
DeploymentService + narrow production/provider ports
registerVibeEasyTool + canonical @vibeeasy/contracts schemas
VibeEasyError + typed safe details + next_action
Task-50/51 telemetry + capture-once diagnostics
PostgreSQL/Testcontainers integration patterns
real-cloud fail-closed fixture ownership + diagnostics-before-cleanup
```

If the task intentionally deviates from an existing pattern, require an explanation of why that pattern is insufficient.

## B. Define state/race/retry semantics before the happy path

For tasks involving mutation, persistence, providers, or distributed state, require answers to the applicable questions:

```text
What state is authoritative?
What is atomic?
What can race?
What happens under concurrent identical requests?
What happens if the side effect commits but the response is lost?
What happens if provider outcome is unknown?
What durable state enables restart/reconciliation?
Is retry safe, convergent, inspect-first, or terminal?
```

A check-then-act sequence is not a concurrency invariant unless a DB constraint/lock/claim/lease/provider primitive actually serializes it.

A provider timeout is not automatically a known failure.

## C. Define trust boundaries

For auth, browser content, source, logs, provider responses, URLs, secrets, and customer-controlled values, require explicit classification where relevant:

```text
trusted control data
untrusted customer/result data
public-safe data
durable internal/provider identity
secret/credential material
```

Never elevate untrusted data into authorization, instructions, routing, retry metadata, or telemetry tags for convenience.

## D. Distinguish guarantee from observation

For external systems, tasks must distinguish:

```text
official/normative guarantee
pinned SDK/type/source behavior
observed provider behavior
assumption/inference
```

Do not implement synchronization/correctness based on dashboard state, eventual telemetry, or a method name when a stronger guarantee has not been verified.

## E. Classify configuration and constants before implementation

If a task adds or changes a meaningful timeout, TTL, retry interval, count, byte/size bound, concurrency limit, hostname, provider coordinate, quota, runtime knob, or similar operational value, require the agent to read `docs/configuration.md` and identify the canonical owner before coding.

### Timeout-change precondition

A timeout increase must never be authored as the assumed remediation for a failing test.

If a task may change a timeout because testing is currently failing, require the implementation agent to first follow the investigation policy in [testing.md](testing.md#11-async-behavior-timeout-failures-and-flake-policy) and record:

```text
exact clock that expired
failing phase and elapsed time
narrow unchanged reproduction result
isolation vs normal-scheduling comparison when load is plausible
awaited condition/invariant
pinned dependency/runtime + official documentation/source checked
cause classification
why a timeout change is needed instead of a correctness/fixture/resource fix
```

Allowed cause classifications:

```text
product/runtime correctness defect
test/fixture correctness defect
resource leak or contention
documented provider/runtime behavior
legitimate correct operation exceeding the existing bound
still unknown
```

If the cause is `still unknown`, the task must **not** prescribe a timeout increase.

When a timeout change is ultimately justified, require:

```text
old value
new value
canonical owner
measured/documented evidence
why this is the narrowest relevant clock
proof stuck/failure cases still terminate at their inner bound
```

Do not let task prose say "increase timeout", "give CI more time", "raise budget", or equivalent as the first implementation milestone after an unexplained timeout.

Use this classification:

```text
public wire/API bound
→ @vibeeasy/contracts

security/correctness invariant that operators must not casually tune
→ owning code/contracts + tests

product resource/safety allocation
→ QuotaPolicy in @vibeeasy/config

operational/runtime tuning
→ RuntimeConfig in @vibeeasy/config

environment/provider/secret/deployment coordinate
→ EnvironmentConfig / CONFIG_CONTRACT in @vibeeasy/config

pure local implementation detail
→ named constant in the owning module
```

Tasks should explicitly prevent two opposite shortcuts:

```text
- duplicated semantic magic numbers scattered across modules;
- turning every constant into an environment variable merely because it has a name.
```

One semantic knob has one authoritative owner. If a task discovers an existing owner, migrate/reuse it rather than introducing another default. If a provider hard limit differs from VibeEasy policy, keep those concepts separate and validate their relationship when necessary.

## F. Turn applicable shared-contract/frontend rules into proof

Use the applicability table in [TEMPLATE.md](../tasks/TEMPLATE.md#g-applicable-contractfrontenddeveloper-rules). For each relevant concern, name **rule → existing owner/export/path → observable proof**. Link to the durable rule; omit unrelated rows rather than pasting the whole frontend architecture into every task.

A public-contract change must identify one schema in `@vibeeasy/contracts`, schema-derived types, each actual consumer and independently validated server boundary, transport decoding/serialization and compatibility impact. Distinguish public structure from UI-only fields/state and backend business rules. Shared-source imports do not prove runtime enforcement or synchronized deployed versions. [Code architecture](code-architecture.md#8-canonical-public-schemas-live-in-contracts) owns the detailed rule.

For control-panel work, evaluate coherent shadcn customization and reuse; actual TanStack Form/shared-schema use; Query/Router/Form/React/Zustand ownership; scoped key factories and cancellation/retry; package exports/shared TS/browser-safe config; safe errors/render boundaries and one eventual Sentry seam; truthful accessible/mobile states; and explicit local/cloud startup targets when affected. The [frontend guide](control-panel-frontend.md) and [local-development guide](local-development.md) own these decisions. Shared contracts, required libraries and trust boundaries cannot become optional through vague task wording or a native-form exemption.

UI tasks specify the desired experience, retained design direction, component owners and rendered desktop/mobile review—not a ban on classes or editable component source. Existing variants/composition are preferred; local contextual styling is allowed. Recurring treatments belong in meaningful variants, components or theme tokens without speculative wrappers. Routine design/accessibility improvements need no separate approval; replacement of the preset, brand direction, component library or requested layout does. Link to the current customization guideline when historical tasks contain blanket no-restyling language; preserve their records and in-flight scope rather than rewriting history.

Evidence must match the claim: invalid input/no request and valid/single submission for Form; direct invalid server requests for server validation; real browser/BFF/Platform/Auth/database behavior for backend integration. HTTP fixtures cover failure UX but are not backend proof. Keep test count small through coherent journeys and focused cases, not third-party primitive tests, hook/CSS snapshots or new coverage quotas. Reuse the [testing rules](testing.md#control-panel-tests), exact runners and existing enforcement tools; report actual CI triggers and blocked cloud evidence.

Installing a dependency, importing a schema, or adding a check that merely searches for an import is not adoption. Require working behavior and a narrow regression guard where useful. Automate objective engineering constraints; review visual consistency and representative consumers of shared UI changes. Modified generated components, local styling props and new variants are not violations on their own. Do not build generic enforcement/form/SDK frameworks to satisfy this preflight. Preserve completed/in-flight work and current correct patterns; a missing rule applies through a bounded follow-up, not an unrequested rewrite.

# 4. Prohibited shortcut patterns

Unless the task explicitly proves one safe, do not satisfy a task with:

```text
transport-local business logic bypassing the application service
provider API/SDK calls directly from MCP/REST/UI adapters
duplicated validation/error/retry semantics outside owning protocol/service
SELECT/count/check then INSERT/create as concurrency control without atomic guard
DB transaction held open across provider/network calls
caller-generated opaque idempotency token when platform can own durable intent
catch-all error swallowing that treats all failures as not-found/retryable
blind retry after an unknown side-effect outcome
fixed sleeps where an observable condition can be polled
collect-unbounded-then-truncate behavior
in-memory-only global/provider quotas
mocks presented as proof of real provider/protocol behavior
raw provider objects/IDs/tokens leaking through services to public adapters
raw process.env access outside established typed configuration seams
duplicated hard-coded product/runtime values bypassing canonical config/policy ownership
making public-contract/security/correctness invariants deploy-time configurable merely to remove literals
creating environment variables for values that only need canonical typed defaults
new generic framework/repository/provider abstraction for one task
TODO placeholder for a required correctness criterion
weakening/removing existing tests only to make a new implementation pass
```

When one of these is genuinely correct for a specific boundary, the task must explain why. This does not permit self-approval of an exception to a direct user constraint.

# 5. A task must answer the core questions

Before assignment, a reader should be able to answer:

```text
What concrete outcome must exist?
Why now / what does it unblock?
What current code/docs are authoritative starting points?
What existing repository pattern should be reused?
What is the state/race/retry model?
What trust boundary matters?
What config/constant ownership applies to meaningful operational values?
Which shared-contract/frontend/developer rules apply, and what owner/proof covers them?
Which completed/in-flight tasks and concurrent changes must remain untouched?
What external facts must be revalidated?
What implementation path should the agent follow?
What is explicitly forbidden/out of scope?
What proof obligations demonstrate correctness?
What exact condition means stop?
```

If these are unclear, the task invites guessing.

# 6. Give a current starting map, not a stale prescription

List a small number of current files/modules the agent must inspect first and at least one known-good pattern to reuse when one exists.

Paths are starting points, not permission to overwrite newer correct code.

If current code already implements part of the invariant correctly:

```text
preserve it
verify it
implement only the remaining gap
report the difference from task wording
```

# 7. Separate invariants, direction, and examples

Tasks should distinguish:

```text
Locked invariants
→ product/architecture truths that must remain true

Implementation direction
→ intended current repository path

Illustrative shapes
→ examples, not exact APIs unless explicitly locked
```

If upstream behavior invalidates a mechanism, preserve the invariant and use the current supported mechanism.

For UI, preserve the chosen design system and explicitly requested layout while leaving contextual composition, responsive presentation and appropriate reuse to the implementer. Do not turn every example class, spacing value or generated source line into an immutable acceptance criterion.

# 8. External research must change implementation decisions

Do not write only “research Cloudflare first.”

State the few questions that affect this task:

```text
exact pinned SDK/API for X
provider atomicity/retry/lifecycle guarantee
permission/limit/security behavior
which outcomes are definitive vs unknown/eventually consistent
```

Before coding, require the agent to record:

```text
Dependency/capability
Pinned repo version/runtime
Official source/spec checked
Current supported mechanism
Guarantee/constraint
Task assumption still valid? yes/partially/no
Implementation consequence
```

Blogs/search snippets are insufficient evidence for security, persistence, concurrency, deployment, or provider-lifecycle invariants when official docs/spec/source exist.

Multiple unrelated external research tracks are a split signal.

# 9. Define proof obligations before implementation

Every task should prove the subset relevant to its outcome:

```text
happy path
concurrency / duplicate delivery
lost response / unknown outcome
restart / cold-state recovery
authorization / trust boundary
bounds / resource safety
provider failure classification
cleanup ownership/idempotency
observability/diagnosability
```

Do not invent irrelevant tests. But if a proof is relevant, do not omit it because the happy path is green.

Prefer deterministic failure injection through the narrow VibeEasy-owned port for application recovery semantics:

```text
provider succeeds then local persistence fails
provider timeout after possible commit
same request concurrently
stale state between read and mutation
quota crossed concurrently
```

Use the real provider when provider behavior itself is what must be proven.

# 10. Ordered implementation playbook

For non-trivial tasks, prefer:

```text
0. inspect current code + revalidate external facts + classify meaningful config/constant ownership
1. add/adjust authoritative type/schema/state/config invariant
2. add focused proof for the seam/failure model
3. migrate the owned caller/path
4. remove obsolete parallel path / duplicate semantic constants
5. run focused validation
6. update durable docs
7. run full deterministic gate
8. run explicit real-provider acceptance when required
```

Do not accumulate failures across milestones. Fix the focused gate before continuing unless a documented migration sequence requires a temporarily broken intermediate state.

# 11. Acceptance criteria are observable proofs

Good:

```text
dashboard-only Project creation has no workspace_id input; agents discover existing Projects
lost-response retry does not create a second durable operation
provider IDs are absent from public result
browser screenshot byte limit has one canonical QuotaPolicy owner
invalid input is rejected by the server even when the shared frontend validator is bypassed
Form rejects invalid submission and sends one valid click/Enter request
corepack pnpm check is green
```

Bad:

```text
refactor service
improve retries
clean schemas
move magic numbers
install Form / import shared schema without proving use
```

Acceptance criteria define **what done means**, not the implementation steps.

# 12. Verification ladder

Use the smallest useful proof first:

```text
1. focused unit/schema/domain tests
2. focused integration/runtime tests
3. architecture/contract checks
4. affected package validation
5. root corepack pnpm check
6. explicit cloud/provider/AX suite only when required
```

Skipped/unconfigured external verification is not a pass.

Do not make ordinary `pnpm check` depend on destructive/paid/external SaaS availability.

# 13. Parent audits and release acceptance

Broad validation files such as Tasks 17, 35, 37, and 114 may span many domains because their outcome is validation/research, not one implementation diff.

They must include a failure-routing rule:

```text
capture evidence
→ identify owning boundary
→ create the smallest executable follow-up (reopen a completed task only by explicit user direction)
→ land/verify fix
→ rerun focused audit/acceptance
```

Do not turn a release gate into a product rewrite.

# 14. Stop condition and completion report

Every executable task needs an explicit stop condition. Once its one outcome is proven, stop; do not absorb adjacent cleanup.

Use the template completion report. For engineering-sensitive tasks it should include at least:

```text
Implemented:
Engineering evidence:
- authoritative path reused:
- invariants/atomicity/concurrency model:
- config/constant ownership:
- applicable contract/frontend/developer rules and proof:
- shortcuts explicitly avoided:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```

For external dependencies, “researched current docs” is not sufficient; name the authoritative capability/source and the implementation consequence.

# 15. Avoid instruction bloat

Do not paste entire repository documents into every task.

Use `Required context` links and include only task-specific constraints/research questions/proofs. The template's applicability table is an authoring checklist, not a mandatory full table in every task; retain only the relevant owner/proof entries.

A task should be detailed because its single outcome is subtle, not because several tasks were combined.

# 16. Deviation policy

If current code is better than stale task wording:

```text
preserve current correct design
verify the invariant
narrow the implementation
update task/docs if durable semantics changed
report the deviation
```

If upstream behavior contradicts the proposed mechanism:

```text
preserve product invariant
use current supported mechanism
update tests/docs/task evidence
report discrepancy
```

If correct implementation needs a new broad framework/service not anticipated by the task:

```text
do not invent it silently
re-run task sizing/design
prefer a small follow-up task
```

# 17. Template is mandatory

Use [`../tasks/TEMPLATE.md`](../tasks/TEMPLATE.md) for all new substantial executable tasks.

Tiny fixes may omit sections that genuinely do not apply, but still need:

```text
Goal
Current authoritative context
Scope / non-goals
Implementation direction
Verification
Acceptance / stop condition
```

Before assigning any newly authored task, run the **task-size gate**, **engineering-quality gate** and applicable rule/owner/proof mapping from the template. Include configuration/constant classification and shared-contract/frontend/developer evidence only where relevant. Preserve completed/in-flight task scope and avoid adding implementation solely to populate a checklist.
