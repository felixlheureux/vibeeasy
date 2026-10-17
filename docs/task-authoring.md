# Coding-agent task authoring

This document owns task specification, assignment, verification and delivery. [TEMPLATE.md](../tasks/TEMPLATE.md) is the compact executable form; [AGENTS.md](../AGENTS.md) owns repository-wide engineering constraints. The [queue manifest](../tasks/queue.json) owns execution order and human holds; [the queue table](../tasks/README.md) is generated.

Specify one observable outcome, its authoritative owner, failure model and evidence. Keep task-specific decisions in the task and link to durable rules. Repeating an engineering handbook in every task obscures its contract.

## Task-size and assignment

Use an **implementation task** for one reviewable change, an **acceptance task** for bounded final verification, and an **investigation task** for a concrete question answered with evidence. Parent plans coordinate shared target decisions, child scope and acceptance ownership; they are not executable tasks. Keep execution order and human holds only in [the manifest](../tasks/queue.json); regenerate the table with `python3 scripts/runner_queue.py --write`. Technical dependencies stay in each task, and parent child maps may link them without copying the complete queue.

A normal implementation task has one dominant outcome, 1–3 coupled boundaries, at most three milestones and 1–8 independent behavioral criteria. The usual 30–90 minutes of focused human-equivalent work and a few hundred implementation lines are heuristics, not quotas.

Split before assignment when a milestone could ship independently, architectural domains have different failure models, unrelated provider research/environments are needed, or the diff needs separate reviews. More than roughly 8–10 core implementation files across subsystems is a sizing alarm; supporting tests/docs do not automatically add a domain.

An unsplittable migration requires one atomic invariant, an explanation of why safe intermediate states cannot work, and explicit human acceptance of the larger scope. Never introduce compatibility scaffolding merely to make a clean replacement look smaller.

Preserve completed evidence and already-admitted work. New requirements govern newly authored/newly assigned tasks; do not retrospectively expand an in-flight task or rewrite old acceptance as passed. A user-directed policy change applies within its actual scope.

## Task contract and readiness

New substantial executable tasks use Task contract 2. Use a unique numeric filename, matching Task heading, kind, status, priority, dependencies and Open questions fields. Dependencies are local links to exact numbered task files, or none. Parent/context links belong in the body.

| Status | Meaning |
| --- | --- |
| planned | Product contract resolved; assignment still requires predecessors and queue eligibility |
| in_progress | Admitted work on the defined outcome |
| blocked | A specific fact, decision, access or dependency prevents progress |
| awaiting_acceptance | Implementation exists; a gate owned here remains unpassed |
| complete | All owned criteria/gates passed and no open questions remain |
| suspended | Human-directed pause; no automatic resumption |

Report delivery separately: pending, committed locally, push blocked, or pushed and remotely verified. Implementation completion, Git publication, CI and hosted deployment are different facts. A preassigned later task may own a named integrated assertion; the child does not thereby certify the broader release.

Before assignment define the goal, observable behavior, scope, protected work, dependencies, required proof and delivery target policy. Resolve missing product/security/ownership/recovery decisions before calling the task ready. A blocked draft may retain its exact question; it is not an executable assignment.

At execution start inspect branch, remote/upstream target, base revision, pre-existing changes, predecessor evidence and current owners. Use an established session/queue target; do not silently switch to main. Routine local choices are delegated to the agent, not reasons for repeated confirmation.

## No open questions

**A completed task leaves no open questions within its required outcome.** This includes behavior, ownership, failure/retry semantics, trust, configuration, tests, documentation, cleanup and delivery.

Resolve routine questions through current code, applicable instructions, pinned dependencies, focused official research and tests. Record material answers and evidence. Do not substitute "probably", an unverified correctness assumption, a TODO or an unnamed later task for an answer.

A failing command/check is normally implementation work: diagnose, fix the owned cause and rerun the meaningful proof before reporting a blocker. Already-authorized setup, local verification, task-owned fixes and commit/push do not need renewed permission. A prior blocked record is historical evidence; apply current human direction that resolves it and continue. A caller inventory containing domains already named in the task does not alone establish scope expansion. If a split is necessary, prepare the smallest concrete task/dependency proposal and explain the independent boundary instead of asking the owner to design it.

If evidence is unavailable or new human product/authorization direction is needed, preserve safe work and mark blocked. State the exact question, findings, recommended resolution, decision owner and next action. Do independent authorized work first. Never guess permission, discard data, weaken security/tests or expand the task merely to eliminate a question.

A required external check that cannot run remains awaiting_acceptance; its uncertainty is a known blocker, not a pass. A user-directed waiver retains its scope/authority and is recorded as waived, never passed. An agent cannot grant its own waiver.

Optional independent ideas can become follow-ups. Required behavior, unresolved defects or missing proof cannot move into a follow-up merely to close this task.

## Behavioral specification and evidence

Put the goal before procedural instructions. Describe the current gap and observable state after completion. Separate locked product/architecture invariants, current implementation direction, delegated local choices and illustrative examples. An example is not an exact API unless explicitly locked.

Use stable AC1, AC2, etc. for 1–8 task-specific criteria. Map each to a scenario, expected result and proof boundary before coding: relevant inputs/preconditions, values/errors, effects and next allowed action. One meaningful test may prove several criteria.

For example, an execution task can require that a request stops waiting while its command stays inspectable, a confirmed nonzero exit releases mutation ownership, cancellation cannot signal a successor, and a lost start response does not duplicate launch. "Improve recovery" does not specify these outcomes.

For asynchronous work distinguish request lifetime, operation outcome, local activity and durable state. Include applicable duplicates/races, committed-but-response-lost and restart cases. For UI specify loading/empty/error/unknown states, interactions, stale scoped results and desktop/mobile review.

Preserve newer correct code when task mechanics are stale. Verify the invariant, implement the remaining gap and record the deviation. Supported upstream mechanisms can change; hard product invariant conflicts need resolution, not silent redesign.

## Dependency and reuse choice

Newly authored or assigned code tasks identify the [dependency and reuse decision](external-dependency-research.md#dependency-and-reuse-decision) before introducing or copying a manual mechanism. The starting map names the current built-in/repository owner and already-declared package/image dependencies. State the supported API selected, or the concrete mismatch that requires custom code. Add a focused dependency only for demonstrated net simplification; do not require a new library for a small domain helper.

Readiness includes the relevant runtime/wire/validation/bounds/retry/cancellation compatibility and the code or duplicate definitions that will disappear. Material external facts still need pinned-source research and their appropriate proof. Routine pin/helper choices stay delegated; a conflict with a hard invariant is resolved before implementation. Existing-code precedent or 'fewer lines' alone is not a reuse decision. Preserve already-admitted tasks; this rule adds no approval workflow or repository-wide rewrite.

## Applicable engineering contracts

Use relevant rows as rule → current file/export → observable proof. Do not copy the table into every task or add implementation for an irrelevant row.

| Concern | Decision and authoritative guidance |
| --- | --- |
| Architecture | Trace input → adapter → service/domain → state/narrow runtime port → provider. Reuse the actual owner and a known-good pattern; explain necessary deviations. [code-architecture.md](code-architecture.md) and AGENTS.md own the rules. No parallel transport-local business path or generic framework. |
| Dependencies / reuse | Apply the [reuse decision](external-dependency-research.md#dependency-and-reuse-decision) before custom mechanisms: inspect built-ins, existing owners and installed APIs, then record compatibility, choice, concrete custom-code exceptions and removal. No import-only adoption or unchecked provider-type substitution. |
| State / races / retry | Name authority, atomic guard, competitors, duplicates, lost-response evidence and restart/reconciliation. No unguarded check-then-act invariant, network-spanning DB transaction or blind replay of unknown effects. |
| Trust / bounds | Classify trusted control data, untrusted customer/source/output data, public-safe output, internal/provider identity and secrets. Authorize before effects; bound at the expensive owner. Name partial-resource ownership and cleanup. |
| Public contracts | One schema and derived types in @vibeeasy/contracts; name real consumers, independent server validation, decoding/serialization and deliberate compatibility/removal impact. [agent-interface.md](agent-interface.md) owns public behavior. No provider/DB-derived DTO duplicates. |
| Configuration | [configuration.md](configuration.md): wire bounds → contracts; security invariants → owning code; product allocation → QuotaPolicy; timing → RuntimeConfig; coordinates → EnvironmentConfig/CONFIG_CONTRACT; local details → named constants. Reuse semantic owners; no duplicate literals, misplaced raw environment reads or unnecessary env knobs. |
| Forms / state | [control-panel-frontend.md](control-panel-frontend.md) owns TanStack Form/shared Zod/Field submission, Query scoped keys/cancellation, Router URL state and React/Zustand ownership. Prove invalid/no request and valid/single submission; fieldless actions are not forms. |
| UI / design | Preserve shadcn foundation, chosen direction and [design-system.md](design-system.md). Generated source is editable; prefer variants/composition and give recurring treatments an owner. Routine contextual styling/accessibility needs no new approval. No duplicated style systems, import-only adoption claim or trivial wrapper framework. |
| Errors / auth / diagnostics | Retain useful cause/message/phase and correlation at the accountable boundary with targeted secret redaction. Reuse canonical errors, HttpOnly/private-cache boundaries and Sentry/capture ownership. No swallowed observations, cosmetic wrappers, fake empty success or cleanup masking failure. Prove useful evidence retained and secrets excluded. |
| Startup / deployment | [local-development.md](local-development.md) owns command/location/target/prerequisites, profiles, ports, readiness and cleanup. Shared code is not synchronized deployment; identify candidate/image/config and rollout owner. No silent target fallback or unrequested destructive/production action. |
| Tests | [testing.md](testing.md) owns tiers, fixtures, runners and CI. Use the lowest-cost meaningful boundary, real PostgreSQL for DB semantics, narrow owned failure injection, and provider proof for provider guarantees. No mocks labeled integration, unchanged-primitive tests, huge snapshots, coverage boilerplate or empty selectors. |

## External research and timeout failures

Follow [external-dependency-research.md](external-dependency-research.md) for material external behavior. Ask only questions affecting implementation; inspect exact pins/config and current official docs, source/types or changelogs as needed.

Record pin, official source, supported mechanism, guarantee versus observation/assumption and consequence. "Researched current docs" is insufficient. No unrelated research or incidental dependency upgrades.

For unexplained timeouts follow [debugging.md](debugging.md): preserve clock, phase/elapsed time, unchanged focused reproduction, awaited invariant, relevant scheduling comparison, pin/source and cause classification. Unknown cause forbids an increase. Any increase needs old/new values, canonical narrow owner, measured/documented justification and proof stuck work still terminates.

## Execution and scope control

Use at most three milestones: establish the owning invariant, migrate coupled callers, remove obsolete paths and validate. Fix red focused gates before proceeding unless an explicitly documented migration requires a temporarily broken intermediate state.

After each milestone and before delivery compare the diff with the goal and ACs. Every changed area must support a criterion, necessary dependency or required documentation. Starting maps do not excuse missing consumers or authorize unrelated rewrites.

Fix defects introduced by this task and necessary coupled gaps. Independent cleanup, performance campaigns, upgrades and speculative abstractions stay out. If a prerequisite exceeds scope, define the smallest follow-up and keep this task blocked wherever its required outcome depends on it.

Acceptance/audit tasks route discovered defects to small owning implementation tasks, preserve failure evidence and rerun affected acceptance. They do not authorize broad product rewrites.

## Design review evidence

For newly authored or assigned code tasks, identify the actual caller → policy/state owner → external mechanism, and the runtime entry point and compiler/check that covers each changed implementation. Existing code is evidence to inspect, not automatic permission to copy its pattern. Apply the [source/runtime policy](code-architecture.md#checked-javascript-and-typescript-source).

After implementation, review the actual diff and affected callers as a distinct pass before the final gate. Record a concise conclusion with concrete paths and proof, covering applicable risks:

- One owner for each state transition, retry decision and contract; no second manager, duplicated schema, transport-local business path or generic framework introduced for a single caller.
- The dependency/reuse choice matches the actual diff: supported APIs are used, duplicate mechanics/types are removed, and every retained new custom standard mechanism has a concrete compatibility reason. Check package/image pins and callers, not only imports or package presence.
- Runtime validation of untrusted input, explicit bounds/config ownership, and real unknown/failure/cleanup behavior; no unchecked JSON cast, broad suppression, swallowed error or success-shaped fallback added to make checks pass.
- Deleted obsolete implementation and coupled wiring; unchanged security/concurrency boundaries and meaningful failure assertions mapped to their retained owners.

For simplification tasks, name what becomes simpler and what is removed. Do not treat shorter code, fewer files, relocation behind wrappers or TypeScript conversion alone as design evidence. Resolve defects introduced by the change and coupled gaps required for its outcome. Independent findings need a concrete scope/owner and evidence; they do not authorize a general rewrite or let required work escape into follow-ups.

This is an implementer's review step, not an extra human/model approval workflow or a requirement to invent new tests for unchanged mechanisms. Automated checks enforce objective rules; they cannot certify good design. Preserve already-admitted tasks and completed evidence under the adoption rules.

## Complete removal and documentation

A clean replacement deletes obsolete owned code and actual callers/exports, dependencies, config, generated types, deployment wiring, exclusive tests and feature instructions. Flags, disabled code, compatibility facades and obsolete feature archives do not satisfy removal.

Map meaningful old assertions to retained owners or the explicitly retired feature. Preserve shared auth/source/production behavior and unrelated coverage. Provider deletion needs exact ownership and environment authority; deleting declarations/state is not proof of deletion.

Retired platform code is distinct from immutable customer data or completed evidence. Preservation/reset authority must be explicit. Existing Git history need not be duplicated into an archive.

Follow the [documentation ownership contract](README.md#documentation-impact-protocol). Global engineering rules belong in AGENTS.md, current mechanisms in domain docs, shared task procedure here, and task-specific decisions/failures in the task. Link shared rules instead of copying them; never remove concrete acceptance or failure cases merely to shorten a task.

Update authoritative docs for changed implemented behavior in the same change and repair links. Planning is not a rollout claim. Explain why docs are unaffected when applicable; required docs are not future cleanup.

## Verification and completion boundaries

Before implementation define exact commands/selectors, location/environment, prerequisites, expected assertions and whether this task or a named acceptance task owns proof. Confirm runner discovery, including TSX/new paths and nonzero selected cases. Inspect actual CI triggers.

Run focused checks during development, then affected types/architecture/docs checks and the required complete gate. Finish formatting, autofixes, generated-source updates, design review and debug cleanup before final validation. [Testing](testing.md#validation-cadence-and-closeout) owns the current fresh/reuse policy and exact input/closeout rules. Default executable-code acceptance is `corepack pnpm check --summarize`, with only the qualified local allowlist reused. Use `--force` for a specifically fresh audit. Documentation-only tasks may specify link/format checks; any other narrower gate needs explicit pre-assignment justification/authority. No self-exemption after failure.

Specify one final gate obligation, not a full rerun after every milestone or metadata edit. Name focused behavioral checks and any extra native/runner acceptance once. After a successful code gate, verify validation inputs are unchanged, record evidence/status, regenerate the queue and run applicable metadata checks. Do not demand another full gate merely to include its own completion record. A formatter that changes no bytes cannot invalidate evidence; actual post-pass source/config/fixture edits require the affected proof under the central policy. An unknown change is not automatically metadata-only.

Runner-managed tasks declare exact local gate IDs in one `runner-validation` JSON fence as shown in [the task template](../tasks/TEMPLATE.md#verification). The runner resolves IDs to fixed argv; the declaration must include the default `complete` gate and every separately required local runner/native gate. Introducing an ID also requires its fixed command registration in `scripts/runner_validation.py`, nonzero result counting for its output and a runner lifecycle regression showing it runs after repair and cannot be accepted from a missing or stale receipt. A documentation-only task may declare `docs-only` when its kind and changed files qualify. Missing or unsupported required commands remain pending and return to same-task repair; they cannot pass acceptance. Focused development feedback still belongs to the agent; the final local receipt belongs to the runner. Cloud and host acceptance remain with their named owners.

Required provider/cloud/host proof names exact target and candidate/image/config. Failed, skipped, unconfigured or unavailable required checks block completion. Preassigned later acceptance may own integrated proof only with its exact assertion, dependency and execution slot specified in advance. A child can finish its owned outcome without claiming that proof passed; the parent stays incomplete until its own gates pass.

Follow [debugging.md](debugging.md): preserve first failure/revision, test a falsifiable hypothesis with the cheapest sufficient check, then final gates. Before expensive repetition record its new evidence. After two expensive repeats without new evidence or three speculative corrections, reassess; never abandon cleanup or lower acceptance.

Remove owned debug probes, bypasses, temporary artifacts and fixtures; preserve redacted failure evidence and unrelated work. Report residues as removed / intentionally retained with reason / unresolved with next action. Recheck affected proof after cleanup/integration; repeat unrelated expensive suites only for concrete risk.

## Completion and Git delivery

Task assignment authorizes implementation, relevant local verification, routine fixes, task/doc updates and completion commit/push to the established target unless the user says otherwise. Branch protection and explicit deployment/approval boundaries still apply.

1. Resolve every question and prove all owned criteria/gates. Review scope, unfinished branches, stale callers, no-op assertions, cleanup and doc accuracy. Compilation/happy-path success alone is insufficient.
2. Record AC/evidence results and update the queue manifest only when supported. Remove completed entries from its active sequence, preserve holds, then run `python3 scripts/runner_queue.py --write`; `docs:check` rejects drift. Apply the [metadata closeout rule](testing.md#validation-cadence-and-closeout) without repeating valid code acceptance. Preserve completed/in-flight records and preassigned acceptance; do not advance past a blocker without established direction.
3. Refresh the target remote immediately before publishing. Reconcile concurrent changes without losing others' commits/edits; revalidate affected behavior. Never reset unrelated work, force-push or bypass protection.
4. Stage only this task. For numbered tasks the completion commit subject is exactly the filename without .md, e.g. 499-resumable-workspace-exec. The body explains purpose and verification. Prefer one coherent completion commit; never rewrite shared history to force a commit count. Unnumbered direct requests use a concise descriptive subject and need no manufactured numbered task.
5. Push to the established branch/remote without asking again when authorized. Use a required PR path if protected; push permission does not authorize merge/deploy. Inspect rejected or ambiguous publication before retrying.
6. Verify the remote contains the completion commit, allowing newer descendants. Report SHA, target and verified result. If publication is unavailable, distinguish local completion from delivery blocked and preserve exact next action.

Prepare task evidence before its completion commit; report its SHA/remote verification in the final response or PR, rather than another commit solely to embed its own SHA. Do not claim end-to-end delivery before remote verification.

## Continuation and final report

For interrupted/blocked work keep one short task record: completed ACs, remaining work, exact question/failed gate, first failure/evidence, revision, unrelated changes, owned running resources and safe next action. No secrets or bulk logs. Resume against actual code; never replay unknown effects.

Completion records include implemented ACs/owners, decisions/invariant/config/trust/race evidence, research pin/source/consequence, verification/candidate, removal/docs, Open questions: none, residues, optional independent follow-ups and delivery status. Required failures remain prominent.

Stop after the owned outcome is verified and delivered. Start the next numbered task only when the user/session already authorizes continued queue execution.

## Mechanical checks and adoption

corepack pnpm docs:check includes structural checks for numbered documents declaring Task contract 2: required metadata/sections, matching IDs, duplicate IDs involving a versioned task, dependencies, unresolved template placeholders, AC identifiers and completion/open-question consistency. It cannot judge architecture, authorize deployment or certify reported tests/pushes.

New executable tasks must use the versioned template; parent plans use their own index. Existing unversioned tasks/history remain untouched. Adopt on authoring/reassignment, not by bulk rewriting completed/in-flight work. Format checks supplement readiness and evidence review.

## Research basis

Reviewed 2026-10-15 UTC (2026-10-14 America/Toronto):

- [GitHub coding-agent guidance](https://docs.github.com/en/copilot/tutorials/cloud-agent/get-the-best-results): scoped outcomes, concrete acceptance and relevant repository context.
- [OpenAI prompting guidance](https://developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra): contextual instructions, reduced duplication and explicit completion.

These inform practice, not a guarantee of compliance. Repository-specific requirements and objective proof remain authoritative.



