# Task 330 — Independently Selectable Project Integration Tests

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [329](329-workflow-recovery-proof-consolidation.md), [324](324-test-performance-baseline-and-proof-inventory.md)
**Open questions:** none

## Goal

At `e636888`, `projects.integration.test.ts` creates its shared user/workspace/membership in its first test. Later `-t` selections fail because that test is skipped. `projects-discovery.integration.test.ts` seeds identities in `beforeAll`, but its public-summary test depends on Projects inserted by an earlier test. Fix these hidden prerequisites so focused runs are useful and truthful.

## Scope

Follow [queue.json](queue.json) and named prerequisites. Apply [323's current-baseline applicability and local execution cadence](323-test-performance-without-coverage-loss-plan.md#current-baseline-applicability--mandatory-for-every-child); this task changes only local validation.

### Scope and implementation choices

Expected: local hooks and per-case fixture preparation in the two files. A small shared helper within the existing integration support folder is allowed only when it removes actual repeated ownership code and remains specific; do not introduce a fixture registry/framework.

Do not change `ProjectsService`, auth/IDE adapters, migration history, global Testcontainers lifecycle, public errors, quotas, timeouts, retries or file parallelism. New relation-level DDL isolation is not required merely for ordinary unique-row fixtures.

### Stop condition / non-goals

Stop when these two suites can be selected reliably. No repository-wide fixture rewrite, global truncation, shared runtime/DB service, reduced concurrency coverage, product repair or hidden test serialization.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), the [docs map](../docs/README.md), [queue](README.md), [authoring rules](../docs/task-authoring.md) and current owners below. Record branch/base/remote, predecessor evidence and unrelated edits; preserve newer correct behavior.

### Admission and predecessor evidence

**Recorded admission:** Queued
**Priority context:** P0
**Parent:** [323](323-test-performance-without-coverage-loss-plan.md)
**Dependency context:** [324](324-test-performance-baseline-and-proof-inventory.md)
**Continuation:** Return to [queue.json](queue.json) after delivery; child/context pointers do not admit another task or hosted work.

### Required context and starting map

Read parent 323 and current PostgreSQL fixture/testing guidance.

Expected changes:

```text
apps/platform/tests/integration/projects.integration.test.ts
apps/platform/tests/integration/projects-discovery.integration.test.ts
```

Inspect:

```text
apps/platform/tests/integration/support/integration-setup.ts
apps/platform/tests/integration/project-admission.integration.test.ts
apps/platform/tests/integration/projects-naming.integration.test.ts
apps/platform/src/projects/service.ts
apps/platform/vitest.integration.config.ts
```

Global setup already creates one PostgreSQL Testcontainer per invocation and migrates it. Do not introduce one container per test or a persistent shared test database. Separate databases used by existing DDL/trigger-race suites serve relation-lock isolation and must not be removed as apparent duplication.

## Decisions and invariants

**No open questions at completion.** Resolve routine choices autonomously with evidence. Unavailable facts, new product/authorization decisions or failed required gates remain explicit blockers with an owner and next action. Never weaken acceptance or move required work to optional follow-ups.

Apply the [engineering rules](../docs/task-authoring.md#applicable-engineering-contracts); routine helper/file/test choices are delegated within this contract.

### Bounded assignment

One outcome: every test in the two identified Project suites obtains its own required prerequisites without another `it` executing first. Two test files, at most three milestones, existing fixture patterns only. Do not redesign global PostgreSQL provisioning or all repository fixtures.

### Engineering-quality gate

**A/B — Authority:** real `ProjectsService` with real PostgreSQL remains the execution path. Reuse the files' existing user/workspace/member and scoped cleanup patterns; move fixture creation to an explicit owner, not a different business test.

**C — State/concurrency:** common immutable prerequisites may be established in `beforeAll`; mutable Project rows required by a scenario should be created by that scenario or its scoped fixture. Each scenario's assertions must be independent of rows created by another test. Preserve simultaneous operations *within* concurrency tests. Do not force all suites serial or hide dependencies with test-order configuration.

**D — Trust:** fixture users/Projects belong to the test, with unique IDs/emails/slugs. Foreign-user cases retain genuinely distinct identities. Cleanup deletes only recorded owned rows in valid FK order; no global `TRUNCATE`, shared database reset or broad user deletion.

**E — Tooling:** verify pinned Vitest `-t` selection and supported shuffle/seed behavior. Test selection is not an implementation guarantee unless individual commands actually pass. No runner upgrade or custom ordering engine.

**F — Constants:** preserve existing maxProjectsPerWorkspace=100 where the general lifecycle fixture intentionally needs it; actual quota tests remain separate. Do not raise quotas to hide fixture leakage or change service defaults. Use distinct names/scopes rather than timing sleeps to obtain stable ordering.

**G — Proof:** explicit fixture owner → selected case succeeds from fresh setup; real service/DB → unchanged schema/security/replay/race assertions; row isolation → unrelated fixture inserts cannot alter expected pages; cleanup → owned IDs gone and handles closed. Public contracts and UI remain unchanged.

### Exact cases and assertions to preserve

Use 324's current local inventory and 515/516's removal ledger. Archive/reopen and archived-filter cases are retired product behavior, not preservation requirements. Keep ordinary Project name uniqueness, discoverability, quotas, authorization and isolation in their current owners; never reintroduce an archived fixture or field.

In `projects.integration.test.ts`, preserve the first journey's service create/get/list and idempotency conflict/membership checks, plus its IDE composition proof: selected immutable App descriptor, database/Accounts capability, authorization before Sandbox contact and no extra Sandbox call for foreign access. Moving identity setup does not authorize dropping those first-test assertions.

Later cases must work independently, including:

```text
reclaims expired idempotency keys and creates a new project
honors explicit App, Basic, Website, Game selectors without aliasing
converges concurrent creation requests using the same idempotency key
creates a project naturally with only name (no workspace_id, no idempotency_key)
converges concurrent creation with the same name without idempotency keys
recovers identical project on repeat/lost-response intent without creating a duplicate Project
recovers a retained PostgreSQL intent without repository provisioning
preserves current same-name/slug uniqueness for ordinary retained Projects
```

Map any additional current cases too. Preserve exact one-row/idempotency/template checks; do not replace genuine concurrent `Promise.all` with sequential calls.

In `projects-discovery.integration.test.ts`, the test `public summaries omit workspace, provider, and internal identities` must create or explicitly receive a known Project. Its nonempty result and no-leak assertions cannot be bypassed with an empty loop. Keep public-ID/type/timestamp checks and absence of internal/provider identities.

Review the remainder of that file for fixture coupling: equal-timestamp keyset pagination, search escape characters, query/workspace-bound cursors, current discovery filters, activity ordering and user isolation must seed enough state locally and use scopes/queries that unrelated test rows cannot contaminate. Avoid changing search semantics just to isolate the tests.

## Behavior and acceptance

- [ ] AC1: all tests in both affected files have explicit prerequisites and no prior-`it` dependency;
- [ ] AC2: every retained service/IDE/discovery assertion and in-test race remains; archived-state-only removals are explicitly mapped to 515/516, without recreating that feature;
- [ ] AC3: the summary no-leak case always inspects known nonempty data;
- [ ] AC4: page/search/order cases are stable under unrelated fixture data and reordered execution;
- [ ] AC5: selected, full and supported shuffled runs pass with no owned row/connection leak;
- [ ] AC6: fresh full gate passes without production, quota or scheduling changes.

Map each AC to the required scenario/ledger and exact test or observation below. Record candidate/result before checking it; compilation alone does not prove behavior.

### Failure/recovery cases

Partial identity setup → cleanup only created IDs. Selected later case → all prerequisites exist without first test. Empty summary data → explicit failure, never vacuous no-leak pass. Search/page contamination → separate fixture scope/explicit query, no weaker expected ordering. Concurrent test calls → original conflict/convergence proof retained. Cleanup FK failure → diagnose exact owner; no cascade/reset added to product schema.

## Implementation plan

### Milestone 1 — Reproduce selected-case failure and inventory dependencies

Run a later case in each file alone, preserving the original failure. List setup/rows read by each test and where they currently originate. Distinguish legitimate shared immutable identity setup from accidental reliance on prior business actions. Record all existing assertions before editing.

### Milestone 2 — Give prerequisites explicit ownership

Move common identity/workspace/membership creation from the first `it` into failure-safe setup or a scoped fixture. Keep the first test's actual business behavior intact. Seed an explicit Project for the summary test. Make pagination/search/activity cases use their own business data and deterministic ordering inputs. Ensure cleanup still handles partial setup and assertion failure, retaining both original error and cleanup failure evidence where necessary.

### Milestone 3 — Prove independent selection

Run every affected title alone in a fresh invocation, then both complete files, then a supported shuffled order with recorded seed(s). Keep in-test races concurrent. Verify no leftover owned rows/handles after success or a deliberately failed assertion. A shuffled pass supplements, not substitutes for, individual selection. Compare focused-run cost and explain that reliability of selection, rather than fewer full-suite tests, is the primary improvement.

## Removal and documentation

### Documentation impact

Update this task with title-by-title independent-run evidence, preserved assertions and owned cleanup. Focused-run examples in testing/developer docs may be corrected after they genuinely work; no claim that partial selection equals full acceptance.

Delete obsolete owned paths and instructions completely; map retained assertions to current owners. Preserve unrelated work and historical evidence. Provider deletion requires this task's exact environment/ownership authority.

## Verification

Run the focused commands below, affected type/architecture/docs checks, then fresh root `corepack pnpm check` for executable code changes. Confirm nonzero discovery. Required failed/unrun gates block completion; preserve only the explicitly preassigned external-acceptance handoff.

### Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/projects.integration.test.ts -t 'reclaims expired idempotency keys'
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/projects-discovery.integration.test.ts -t 'public summaries omit'
corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.integration.config.ts tests/integration/projects.integration.test.ts tests/integration/projects-discovery.integration.test.ts
corepack pnpm check:architecture
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm check --summarize
```

Use the installed Vitest help to verify shuffle flags; record the exact command/seed rather than copying an unverified current-doc option. Final full gate must execute freshly after caching.

Follow [debugging.md](../docs/debugging.md): preserve first failure/revision, investigate with the cheapest meaningful check, remove owned probes and rerun affected proof. No unexplained timeout increases, weakened assertions or expensive repeats without new evidence.

## Completion and delivery

Complete every owned AC/gate, reconcile docs/removal and review scope. Refresh the established remote, preserve concurrent work and revalidate affected changes. Commit only task-owned work with exact subject **`330-independently-selectable-project-integration-tests`**, then push and verify the remote contains that commit. Report SHA/target/result. No force-push or inferred deploy/merge authority. Follow the [delivery procedure](../docs/task-authoring.md#completion-and-git-delivery); stop at the assigned task.

## Completion record

Record branch/base/remote and unrelated work; AC → owner/scenario/result; resolved decisions/research; commands/candidate; removal/docs; cleanup; **Open questions: none** only when resolved. If blocked, record exact question/failure, owner, remaining work and safe next action. Report commit/remote verification in the final response. Existing evidence below remains dated; this format update claims no new test or implementation result.

### Task-specific evidence and stopping boundary
