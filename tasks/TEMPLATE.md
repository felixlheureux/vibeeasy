# Task NN — <Concrete outcome>

**Priority:** <P0/P1/...>

## Task-size gate — must pass before implementation

This file is an **executable coding-agent task**, not an epic.

Before assigning it, verify:

```text
[ ] one dominant mergeable engineering outcome
[ ] approximately 30–90 minutes of focused human-equivalent work in the common case
[ ] roughly a few hundred lines of net implementation when practical
[ ] 1–3 tightly coupled implementation boundaries/modules
[ ] no more than 3 implementation milestones
[ ] one primary failure/recovery model
[ ] one reviewable PR-sized diff
[ ] acceptance criteria all prove this same outcome
```

**Mandatory split:** create separate numbered tasks instead if any of these is true:

```text
- 4+ independently meaningful implementation milestones;
- a milestone could ship independently as a valid green PR;
- 3+ architectural domains have different invariants;
- multiple unrelated provider/protocol research tracks drive separate code paths;
- independent portions require different external environments/credentials;
- acceptance criteria describe several distinct outcomes;
- the work would reasonably be reviewed as multiple PRs;
- the task is clearly larger than one focused agent session / roughly 90 minutes of normal human implementation effort.
```

Do not make an oversized task acceptable by adding more milestones or prose. Use a parent plan/queue entry for the broader objective and small numbered tasks for execution.

See `docs/task-authoring.md` for the authoritative sizing rules and the narrow unsplittable-migration exception.

Do not resize an already in-flight task; apply this gate before the next task begins. Record predecessor status and place new requirements in a new follow-up unless the user explicitly directs otherwise. Do not reopen completed tasks, change their checked acceptance, or absorb work into another agent's active task. Re-read the branch before committing and preserve concurrent changes.

---

# Engineering-quality gate — mandatory before coding

The goal is **production-quality engineering through the current repository architecture**, not the shortest implementation that makes the task superficially green.

Before editing code, the implementing agent must establish all applicable facts below.

## A. Current authoritative path

Identify the current path that owns the behavior:

```text
public schema / input
→ REST/MCP adapter
→ application service/domain
→ narrow provider/runtime port
→ provider implementation
→ durable state, if any
```

Record the exact current files/types/functions that form this path.

If the task can be implemented by changing an existing authoritative path, do that. Do **not** create a second behavior path because it is faster locally.

## B. Known-good repository pattern

Identify at least one existing repository pattern to reuse when one exists, for example:

```text
ProjectsService authorization + narrow RepositoryProvisioner
HeadlessIdeService + WorkspaceRuntime + ProjectCoordinator
DeploymentService + ProductionSource / DeploymentBuilder / ProductionPublisher
registerVibeEasyTool + canonical @vibeeasy/contracts schemas
VibeEasyError + typed safe details + next_action
Telemetry typed event catalog / correlation context
Testcontainers PostgreSQL integration pattern
real-cloud preflight + resource ownership + diagnostic-before-cleanup fixture pattern
```

If the agent chooses a different architecture, it must explain why the existing pattern is technically insufficient for this task.

## C. State, race, and retry model

Before writing the happy path, answer the applicable questions:

```text
What state is authoritative?
What operation is atomic?
What can race with this operation?
What happens when two identical requests arrive concurrently?
What happens when the response is lost after a side effect commits?
What happens when a provider times out with an unknown outcome?
What state allows reconciliation after restart/retry?
Which operations are naturally idempotent, convergent, or inspect-first?
```

Do not use a check-then-act sequence for a concurrent invariant unless the database/provider/runtime supplies a real atomic guard or the task explicitly proves serialization.

## D. Trust and data-boundary model

For any auth, browser, source, logs, provider response, URL, secret, or customer-controlled value, identify:

```text
trusted control data
untrusted returned/customer data
public-safe output
durable internal/provider identity
secret/credential material
```

Do not move data to a higher-trust boundary merely because doing so simplifies implementation.

## E. External guarantees vs observations

When external systems are involved, distinguish:

```text
documented/normative guarantee
pinned SDK/type/source behavior
observed provider behavior
assumption/inference
```

Never implement a correctness invariant using an observed dashboard/status/telemetry behavior as though it were a documented synchronization guarantee.

## F. Configuration and constant ownership

Before adding or changing a meaningful timeout, size, count, TTL, retry interval, concurrency limit, hostname, provider coordinate, runtime knob, or other operational constant, classify it using [`../docs/configuration.md`](../docs/configuration.md).

**Timeout changes require investigation first.** If this task is being created because a test/runtime/provider operation timed out, follow [the timeout failure policy](../docs/testing.md#11-async-behavior-timeout-failures-and-flake-policy) before proposing any new value.

Record in the task before coding:

```text
Expired clock:
Failing phase + elapsed time:
Unchanged focused reproduction:
Normal-scheduling/load comparison:
Actual awaited invariant:
Pinned dependency/runtime:
Official docs/source checked:
Cause classification:
Why a timeout change is or is not justified:
```

If the cause remains unknown, a timeout increase is **not** an implementation option. Diagnose or split a narrow investigation task instead.

If a timeout change is justified, also record:

```text
Old value:
New value:
Canonical owner:
Measured/documented evidence:
Narrowest affected clock:
Regression proving stuck work still terminates:
```

Record the owner when applicable:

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

Do not leave a meaningful product/runtime value as an unexplained duplicate literal because only one caller currently uses it. Search for an existing semantic owner before introducing a new constant/config field.

Do not make every named constant an environment variable. Deploy-time overrideability requires a real environment/operational need.

## G. Applicable contract/frontend/developer rules

Before assignment, evaluate the rows below. In the actual task, retain only applicable rows as **rule → exact existing owner/export → observable proof**, with a short reason for material exclusions. Link to the owners instead of copying this whole table. This is not permission to add every library/test type to a backend-only task or to resize completed/in-flight work.

| When applicable | Required decision and proof |
| --- | --- |
| Public input/output or shared types | [Contracts](../docs/code-architecture.md#8-canonical-public-schemas-live-in-contracts): one schema per semantic operation in `@vibeeasy/contracts`, schema-derived types, actual client/server consumers and independent server validation. Name transport decoding, parsed-output/serialization and compatibility behavior; no DTO/schema copies or DB/provider-derived public types. |
| Input-submission form | [Form](../docs/control-panel-frontend.md#form-contract): TanStack Form actually owns values/metadata/validation/submission using shared Zod; canonical Field errors. Native auth POST is transport-only. Prove invalid/no request and valid/single click-or-Enter submission, not installation/import presence. No parallel form state; fieldless actions and Router navigation are distinct. |
| UI/preset components | [Customization and reuse](../docs/control-panel-frontend.md#shadcn-and-design-system-ownership): use the selected shadcn design foundation and CLI for acquisition; source remains editable. Prefer existing variants/composition, allow small contextual classes/styles, and give repeated treatments a variant/component/token owner. Review affected desktop/mobile screens and shared consumers. Replacing the preset, brand direction, library or requested layout needs user direction; routine design/accessibility improvements do not. No duplicated substantial style recipes or wrappers solely to hide trivial classes. |
| Browser server/URL/UI state | [Query/navigation](../docs/control-panel-frontend.md#queries-mutations-and-authenticated-cache-lifetime): reuse feature API/query options, centralized typed scoped keys, cancellation, bounded reads/refetch and inspect-first mutations. Query/Router/Form/React/Zustand have separate owners. Prove relevant stale-result/account-switch behavior; no magic keys or timings. |
| Dependencies/types/configuration | [Frontend boundaries](../docs/control-panel-frontend.md#structure-and-package-boundaries) and [configuration](../docs/configuration.md): required versus on-demand packages, public browser-safe exports, shared strict TS with isolated runtimes, one fetch/env/config owner. No deep source imports, Node/backend bundle leakage, incidental upgrades or competing stack. |
| Errors/auth/recovery/telemetry | [Error fidelity](../AGENTS.md#17-errors-and-observability) and [recovery](../docs/control-panel-frontend.md#errors-recovery-and-eventual-sentry): retain original cause/message/phase at the owning boundary, with targeted redaction and usable correlation; prove both diagnostic retention and secret exclusion. Do not wrap solely to rename, swallow observation errors, replace all messages with generic labels, or let cleanup/sink failure mask the primary error. Reuse the existing Sentry/capture owner and preserve HttpOnly auth/private-cache teardown; cancellation is not rollback. Distinguish emitted diagnostics from actual ingestion. |
| Data UI/accessibility | [UI](../docs/control-panel-frontend.md#ui-accessibility-and-preview): truthful loading/empty/search-empty/error/unknown states, inline recovery, keyboard/labels/focus and narrow-screen behavior within the design system. No fake readiness/cards, toast-only failures or persisted preview capability. Verify built assets/CSP when affected. |
| Local/cloud startup or deployment | [Developer workflow](../docs/local-development.md): name command, execution location, data target and prerequisites; explicit profiles, fixed ports, readiness/owned cleanup, no silent fallback/destructive setup/production target. Shared source is not synchronized deployment; identify skew/rollout evidence. |
| Any changed behavior/check | [Testing](../docs/testing.md#control-panel-tests): lowest-cost meaningful proof, exact runner/discovery and actual CI triggers. A few real backend-backed journeys, targeted HTTP fixtures for failures; mocks are not integration proof. No unchanged-primitive tests, giant DOM/CSS snapshots, sleeps or coverage-driven boilerplate. Automate objective constraints with positive/negative examples; styling props, variants and edited generated source are not violations by themselves. No new enforcement framework. |

Routine UI customization under the current frontend guideline is expected, not an exception requiring approval. Do not replace the chosen design direction, required stack or contracts, or weaken accessibility/security to complete a task. Older blanket no-restyling clauses are superseded by the current customization guideline without reopening completed tasks or expanding active scope. If a required behavior already exists, reuse its evidence and implement only the remaining gap.

---

# Prohibited shortcut implementations

Unless the task explicitly proves one is correct, do **not** satisfy a task by using these shortcuts:

```text
- transport-local business logic that bypasses the application service;
- provider SDK/API calls directly from REST/MCP/UI adapters;
- duplicated validation/error/retry semantics outside @vibeeasy/contracts or the owning service;
- SELECT/count/check followed by INSERT/create as a concurrency guard without an atomic constraint/claim/lease;
- DB transactions held open across remote provider/network calls;
- caller-generated opaque idempotency tokens when VibeEasy can derive durable intent itself;
- catch-all error swallowing that treats every failure as "not found" or "retry";
- blind retry of operations with unknown side-effect outcome;
- arbitrary sleeps where an observable condition can be polled;
- full unbounded output collection followed by slicing/truncation after the expensive work already happened;
- in-memory-only limits for horizontally distributed/global provider resources;
- mocks presented as proof of real provider/protocol behavior;
- raw provider objects/IDs/tokens passed through application services to transports;
- direct raw `process.env` access outside established typed configuration seams;
- duplicated hard-coded product/runtime values that bypass an existing QuotaPolicy, RuntimeConfig, EnvironmentConfig, or contract owner;
- making a public-contract/security/correctness invariant deploy-time configurable merely to remove a literal;
- creating a new environment variable for a value that only needs a canonical typed default;
- new generic repository/service/provider/framework abstractions merely to complete one task;
- TODO placeholders for an acceptance criterion that is required for this task to be correct;
- weakening/removing an existing test solely to make a new implementation pass.
```

If the simplest correct implementation genuinely looks like one of these patterns, the task must explain why it is safe in this specific boundary. This exception does not authorize overriding an explicit user constraint.

---

## Debugging loop versus completion verification

**When fixing a failure:** read [docs/debugging.md](../docs/debugging.md), preserve the first error and actual serving revision, identify the first failing boundary and test a falsifiable hypothesis with the smallest sufficient reproduction. Make one coherent correction and run the focused regression plus relevant negative/race cases. Do not rerun full gates after every edit.

**Before expensive runs:** record the question, new evidence, why narrower proof is insufficient, selected target, resource ownership and cleanup. After two expensive repeats without new evidence or three speculative unsuccessful corrections, reassess the method and produce a focused handoff if needed; do not abandon required cleanup or acceptance.

**Completion:** all applicable required fresh deterministic and hosted acceptance must pass for the final candidate. A failed broad gate returns to focused diagnosis. Focused/cached/local proof never substitutes for required real-cloud proof; preserve all assertions, cold repetitions, trust boundaries and timeout/retry policy.

**Debug-residue completion gate:** audit tracked/untracked/ignored diagnostic artifacts, temporary logs/instrumentation, debug-only routes, test overrides, credentials, local processes and receipt-owned cloud resources. Remove or restore them safely, preserve redacted evidence, rerun focused regression after cleanup, and report `Debug residues: removed / intentionally retained (reason) / unresolved (safe next action)`. See [docs/debugging.md](../docs/debugging.md). Do not delete unrelated work or erase the only evidence of an unresolved failure.

## Goal

Describe the concrete state that must be true when this task is complete.

Keep this short, outcome-oriented, and singular.

A good test: the goal should fit in one sentence without using `and` to join unrelated engineering outcomes.

Example:

```text
Make all existing structured MCP tools advertise canonical output schemas and return compact structured results without duplicating full JSON into text.
```

## Why now / dependency

Explain why this task exists now and what it blocks/unblocks.

Do not repeat project history unless it changes implementation decisions. State which prior tasks are completed/in progress and must remain untouched; schedule new acceptance in this task, not retroactively in theirs.

## Required context

Read only the task-relevant authoritative material before editing:

```text
- docs/<relevant>.md
- current implementation paths below
```

If fast-moving external behavior is involved, also follow `docs/external-dependency-research.md`.

If this section needs many unrelated docs merely to understand the task, reconsider whether the task is too broad.

## Current implementation / starting map

Inspect these current files/modules first:

```text
- path/to/file.ts          # why it matters
- path/to/other.ts         # why it matters
```

Known-good repository patterns to reuse:

```text
- path/to/example.ts       # pattern to imitate
```

Current problem/gap:

```text
Describe what is wrong today using concrete current behavior.
```

Paths are starting points, not permission to overwrite newer correct code. Inspect current contents before editing.

If the current code already solves part of the task correctly, preserve it and narrow the implementation to the remaining gap. Do not overwrite a newer correct design with stale task wording.

**Sizing alarm:** if the core `Expected to change` set grows beyond roughly 8–10 implementation files across multiple subsystems, re-run the task-size gate. Tests/docs supporting the same outcome are not equivalent to an independent architectural boundary.

## Locked decisions / invariants

These are already decided and should not be re-litigated during implementation:

```text
- ...
- ...
```

Include the applicable owner/proof map from gate G, not another complete architecture or dependency catalog. If current upstream behavior invalidates a listed mechanism, preserve the underlying product invariant and use the current supported mechanism.

## Implementation decisions still open

These may be chosen by the implementing agent using current code/research:

```text
- exact local helper name
- exact small file split
- contextual UI composition, responsive presentation and appropriate local/shared styling ownership within the chosen design direction
```

Do not put major product/architecture decisions here unless the task is explicitly a research/design task. UI examples guide the intended result; individual classes and generated source lines are not immutable unless a specific design detail is explicitly locked.

## Scope

This task includes:

```text
- ...
- ...
```

### Expected to change

```text
- path/module
- path/module
```

### May change if required

```text
- adjacent path/module
```

### Do not change in this task

```text
- unrelated domain/behavior
- stable public contract not owned by this task
- completed task records and another agent's in-flight scope
```

If scope naturally divides into several independently shippable groups, stop and split the task before implementation.

## External research questions

_Omit if no material external dependency/protocol/provider behavior is involved._

Before coding, inspect the **exact pinned dependency/runtime/configuration** and verify current official upstream answers to the few questions that directly affect this outcome.

Use questions with implementation consequences, for example:

```text
1. What does the current provider/spec guarantee about retry/atomicity/lifecycle for this exact operation?
2. What current API/type is supported by the pinned SDK/runtime?
3. What provider limit/permission/security rule must be enforced locally versus reconciled remotely?
4. Which failure states are definitive versus outcome-unknown/eventually-consistent?
```

For each material external fact, record before coding:

```text
Dependency/capability:
Pinned repo version/runtime:
Official source/spec checked:
Current supported mechanism:
Guarantee/constraint relevant to this task:
Task assumption still valid?: yes / partially / no
Implementation consequence:
```

Do not research broadly without tying findings to a task decision. Several unrelated research tracks are a task-split signal.

**Research quality rule:** a blog/tutorial/search snippet is not sufficient evidence for a security, persistence, concurrency, deployment, or provider-lifecycle invariant when an official spec/doc/source exists.

---

# Engineering proof obligations

Define the applicable proof obligations **before** implementation. Do not add them after the happy path works.

Every task should prove the subset relevant to its outcome:

```text
Happy path
- ordinary intended behavior works through the authoritative public/application path.

Concurrency / duplicate delivery
- simultaneous or repeated requests preserve the invariant.

Lost response / unknown outcome
- committed external side effects do not cause blind duplicate work.

Restart / cold-state recovery
- durable state is sufficient to continue/reconcile when this task owns durable behavior.

Authorization / trust boundary
- caller cannot select or inject internal ownership/provider state.

Bounds / resource safety
- size/time/count limits are enforced before or during expensive work, not merely after collection.

Provider failure
- typed/retryable/terminal/unknown outcomes are distinguished where the provider permits it.

Cleanup
- partial resources are cleaned/reconciled without deleting resources not owned by the operation/test.

Observability
- important failure/outcome can be diagnosed using existing typed telemetry/correlation without dumping secrets/customer source.
```

For applicable gate-G items, also prove actual shared-schema consumers and server rejection, Form submission, coherent UI reuse/rendered review, cache/race handling, build/runtime boundaries or startup targets. Combine related cases with existing journeys; do not create a test per checklist sentence.

If a proof obligation is not relevant, do not invent code/tests for it. If it is relevant and cannot be proven in this task, either split the task or state the explicit external acceptance task that owns the proof.

---

# Implementation playbook

Follow this order unless current code proves a step is already correctly implemented.

## Milestone 1 — <small coherent deliverable>

### Deliverable

Describe what exists after this milestone.

### Implementation direction

```text
1. Add/change the authoritative type/schema/state invariant first.
2. Reuse <existing repository pattern> rather than inventing <bad abstraction>.
3. Add the failure/concurrency proof for the seam before broad caller migration.
4. Migrate the caller(s) owned by this outcome.
5. Remove/disable the obsolete parallel path when safe.
```

### Expected touch points

```text
- path/file.ts
- path/file.test.ts
```

### Validate before continuing

```bash
<focused command>
```

Also assert:

```text
- observable invariant
- relevant non-happy-path invariant
```

**Gate:** if this milestone is red, fix it before starting the next milestone unless the task explicitly documents a temporarily non-compiling migration sequence.

## Milestone 2 — <next tightly coupled deliverable, if needed>

### Deliverable

...

### Implementation direction

...

### Expected touch points

...

### Validate before continuing

```bash
...
```

**Gate:** fix failures before continuing.

## Milestone 3 — <final tightly coupled deliverable, only if needed>

...

<!-- Normal maximum: 3 implementation milestones. If you need Milestone 4+, split into separate numbered tasks. -->

# Cross-cutting implementation rules

Include only rules specific to this task, for example:

```text
- application service owns semantics; transports remain adapters
- no public provider IDs
- provider/network calls happen outside DB transactions
- durable claim/state is written before a non-repeatable external side effect
- no raw process.env outside the typed config loader
- no new generic framework/package
```

Do not paste repository-wide instructions already owned by `AGENTS.md` or active docs.

# Failure / recovery cases to implement

List the important non-happy paths for this one outcome:

```text
- concurrent duplicate request
- provider commits side effect but response is lost
- provider returns terminal validation error
- provider returns retryable/transient error
- local durable-state write fails before/after provider side effect
```

Use only cases applicable to the task. Omit trivial exhaustive error catalogs.

For every case, the task should make clear whether the correct result is:

```text
retry safely
inspect/reconcile first
return a terminal canonical error
continue from durable state
clean owned partial state
leave state explicitly reconcilable
```

If several unrelated failure models are needed, split the task.

# Tests

Add/adjust the smallest tests that prove the behavior at the correct boundary.

Required focused coverage should include the relevant engineering proof obligations, not only one happy-path assertion.

Prefer deterministic failure injection through the narrow VibeEasy-owned port when proving application-service recovery, for example:

```text
provider succeeds then simulated local persistence failure
provider timeout after possible commit
same request issued concurrently
stale state between read and mutation
quota boundary crossed concurrently
```

Use the real dependency only when that dependency's behavior is what the test must prove.

Follow `docs/testing.md` for tier/folder/secrets/network conventions.

Do not mock internal business logic and then claim the business invariant was proven. For UI/backend work, name the real browser→BFF→Platform/Auth/database journey and any narrow external substitution; all-mocked API traffic is fixture evidence only. Shared-schema tests must execute boundary validation, not only assert imports. Reuse meaningful tests; no unchanged primitive tests, huge snapshots or new coverage targets to manufacture evidence. Ensure the runner discovers added TSX tests and state actual CI triggers.

# Verification ladder

Run in this order so failures remain local and diagnosable:

```bash
# 1. focused unit/schema/domain tests
...

# 2. focused integration/runtime tests for real DB/runtime invariants
...

# 3. architecture/contract checks when relevant
corepack pnpm check:architecture

# 4. affected package tier(s)
...

# 5. full deterministic repository gate
corepack pnpm check
```

If the task requires a real cloud/provider/AX suite, list it separately:

```bash
...
```

A skipped/unconfigured external suite is **not** a pass; report it accurately.

Several unrelated external suites are a sizing warning.

# Documentation impact

Update only docs whose durable implemented contract changes:

```text
- docs/...
```

If no active doc changes, completion report must state why. Keep one authoritative owner per rule and links elsewhere; do not rewrite completed/in-flight tasks to absorb new requirements.

# Acceptance criteria

The task is complete only when the small set of statements proving this single outcome are observably true:

- [ ] implementation uses the current authoritative domain/service/provider path rather than a parallel shortcut;
- [ ] relevant concurrency/retry/failure proof obligations are covered;
- [ ] no provider/internal identity or untrusted data crosses a public/trust boundary unintentionally;
- [ ] meaningful new product/runtime values use the canonical configuration/contract/security/local owner instead of unexplained duplicate hard-coded literals;
- [ ] applicable gate-G rules have named owners and observable evidence; routine UI judgment follows the customization guideline while hard architecture/trust boundaries remain intact;
- [ ] focused validation is green;
- [ ] `corepack pnpm check` is green unless explicitly exempted;
- [ ] required provider/cloud/AX evidence passed or is reported accurately as unavailable/failed;
- [ ] docs impact is handled;
- [ ] obsolete path/duplicate implementation owned by this task is removed;
- [ ] no unrelated cleanup or completed/in-flight task expansion is included.

**Sizing alarm:** if you need more than roughly 8 independent behavioral acceptance criteria, reconsider whether this is several tasks disguised as one checklist.

# Stop condition

Stop when the acceptance criteria for this one outcome are proven.

Do **not** continue with opportunistic refactors, adjacent fixes, dependency upgrades, new abstractions, or newly discovered follow-up work.

Do **not** weaken the engineering model to make the task finish faster. If the correct implementation requires a capability the task did not anticipate, report the discrepancy and create/suggest a narrow follow-up rather than silently using a weaker shortcut.

If additional work is valuable but independently mergeable, create/report a follow-up task instead of expanding this one.

# Non-goals

Explicitly exclude plausible but unwanted work:

```text
- No ...
- No ...
```

# Completion report

Report exactly:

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

For tasks with material external dependencies, `Research:` must name the official/spec/source material actually checked and the implementation consequence. "Researched current docs" is not sufficient.

For tasks with durable/provider side effects, `Failure/recovery evidence:` must state which duplicate/race/lost-response/unknown-outcome cases were actually proven and at what test boundary.
