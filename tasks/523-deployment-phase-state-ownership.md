# Task 523 — Make deployment phase ownership explicit and release database scopes around provider work

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P1
**Depends on:** [518](518-bounded-backend-response-reading.md), [522](522-retire-custom-postgres-client.md)
**Open questions:** none

## Goal

Deployment admission, provider execution and reconciliation have explicit short database phases and one domain-owned eligibility policy, preserving exact-source and irreversible-effect guarantees.

## Scope

Own the outcome and named boundaries below; supporting tests, exports and authoritative docs are part of it. Parent [514](514-backend-simplification-plan.md) owns the target design and removal/acceptance map. Respect the exact [queue](README.md); this specification does not execute, deploy or advance another task.

Exclude unrelated feature work, new Project deletion, platform/provider replacement, production-environment changes and another agent's admitted work. Keep one cohesive outcome and at most three milestones; split independently shippable work before assignment if the actual implementation crosses the [sizing gate](../docs/task-authoring.md#task-size-and-assignment). Do not create compatibility scaffolding to avoid that gate.

## Starting map and required context

`apps/platform/src/deployments/{service,workflow,phase-composition,intent,builder,publication,publisher,activation,observation,scoped-service}.ts`; existing phase-specific ports and real DB/Workflow/provider fixtures. Start from accepted 490/504 source revision envelope and 519 database scopes.

Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [task authoring](../docs/task-authoring.md) and [514](514-backend-simplification-plan.md). These paths were inspected at `1894084b7afe0d99d11530ac0570595b98bcd238`; locate current exports/callers and preserve newer correct work. Proposed helper names are not claims that files already exist.

Record actual branch, established remote target, base revision, predecessor evidence and unrelated changes before editing. Existing 450–470 evidence, suspended 513 and 434's named host deferral retain their exact meaning.

## Decisions and invariants

- Keep DeploymentService and existing phase modules as the application/domain owners. Extract only duplicated pure eligibility/transition decisions into cohesive deployment-local functions; one transaction still decides each admitted intent. No generic saga/operation engine, state-machine library or cross-domain base service.
- Structure an effect as short authorized SQL admission returning a server-constructed immutable plain-value phase input; close that client; call the narrow provider port; open a fresh SQL scope to revalidate attempt/generation/desired/cancel state and settle or reconcile. No DB-backed closure survives scope close.
- Keep authoritative ownership/admission checks fresh. A phase input is evidence of the admitted exact operation, not an indefinitely reusable authorization token. Each external phase preserves its existing cancellation/supersession boundary, immutable candidate identity and inspect-first unknown-outcome contract.
- Reuse the exact saved-revision/provenance envelope from 479/482/483. Customer build remains separate from credentialed SQL migration; source work stays independent of uncertain deployment state.
- Workflow is durable orchestration, SQL is business truth. Preserve explicit no-blind-retry policies, one-way publication/activation admission and independent observation. An unknown DB commit is inspected, not treated as no admission.
- KV serving semantics stay unchanged: stale reads do not prove an admitted write failed and old candidates remain while possibly referenced. Do not add a routing store, second latest pointer or globally atomic-cutover claim.
- If the caller graph exceeds one cohesive phase refactor, split provider-independent extractions before assignment under 514, without a shipping dual mode. Do not waive integrated proof to finish a structural cleanup.

### Research and implementation consequence

Reviewed [Hyperdrive lifetimes](https://developers.cloudflare.com/hyperdrive/concepts/connection-lifecycle/) and [KV consistency](https://developers.cloudflare.com/kv/concepts/how-kv-works/). Use existing pinned Workflow/provider receipts; upstream orchestration is not a substitute for application admission. The scoped connection proposal is a design choice, not a measured exhaustion claim.

**Implementation choices delegated to the agent:** choose cohesive file/helper names, exact test placement and equivalent supported mechanisms from current code and pinned-source evidence. Keep the locked behavior, authority, bounds and failure model. No speculative framework, second state owner or provider migration.

**No open questions at completion.** Resolve routine implementation choices autonomously with evidence. An unavailable required fact or new human product/authorization decision is an explicit blocker with an owner and safe next action. Never weaken acceptance, guess authority or move required correctness into optional follow-ups.

## Behavior and acceptance

- [ ] AC1: No SQL transaction or client scope is held across build/migration/provider waits in the migrated deployment path.
- [ ] AC2: Fresh admission and settlement preserve ownership, attempt/generation, cancellation and supersession under concurrent changes.
- [ ] AC3: Lost provider/SQL replies do not duplicate candidate upload, SQL apply or route write; inspection resumes the same intent.
- [ ] AC4: Build and migration bytes use the pinned revision even after latest source changes or interactive compute disappears.
- [ ] AC5: Pure policy extraction removes repeated decisions while APIs, prior Live serving and diagnostics retain their observed behavior.

| Criterion | Required scenario / proof boundary |
| --- | --- |
| AC1 | Held-provider fixture observes released clients and later fresh scopes while real DB state/locks remain correct. |
| AC2 | Real PostgreSQL race tests and existing Workflow fixtures. |
| AC3 | Existing real-boundary fault tests and named hosted 525 observations. |
| AC4 | Retained 490 provenance cases on this new candidate. |
| AC5 | Independent integration expectations and scope/duplication inventory. |

## Implementation plan

### Milestone 1 — Expose plain phase inputs and cohesive domain policy

Trace current phase entrypoints and locks, extract only repeated pure predicates, and define the admitted plain-value input from existing records.

### Milestone 2 — Release connections around external phases

Migrate domain/Workflow composition to 519 scopes for admission and settlement, retaining narrow provider adapters and attempt fences.

### Milestone 3 — Prove races, unknown outcomes and resource lifetimes

Hold/fault providers between SQL phases, exercise every retained publication/migration/activation guarantee and update the architecture trace.

After each milestone, run its focused checks, compare the actual diff with the outcome/criteria, and remove scope drift. A failed owned gate is resolved before continuing except for the explicitly specified staged caller migration.

## Removal and documentation

Delete repeated transition predicates, provider-length DB closures and obsolete composition wrappers. Update docs/architecture.md, docs/code-architecture.md and deployment sections of docs/testing.md. Preserve original 456–459 evidence and independent failure assertions.

Parent 514's removal map must name old owner → new owner or explicit deletion → retained assertion → proof. Disabled code, aliases, dormant flags and obsolete feature archives do not satisfy complete removal. Shared resources and historical migration/acceptance evidence are not deleted by a lexical search.

## Verification

Starting commands from the repository root, using the documented local PostgreSQL/native/browser prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/deployment-service.integration.test.ts tests/integration/deployment-controls.integration.test.ts tests/integration/deployment-workflow.integration.test.ts tests/integration/deployment-activation.integration.test.ts tests/integration/production-migrations.integration.test.ts
corepack pnpm check:architecture
```

Verify actual script/selector existence and nonzero discovery before relying on a command. Add newly needed tests to the existing owning runner; when a task retires a test file, replace its meaningful assertions in the same runner and record the actual new selector.

Run affected types/architecture/docs checks, then a fresh root `corepack pnpm check` on the final clean candidate. This remains required even when a listed focused command passes. A narrower command is not an implementer-granted exemption.

**External acceptance owner:** 525 owns exact hosted production-release, lost-response/inspection and prior-Live preservation proof; local full gate remains owned here.

Use [debugging.md](../docs/debugging.md): preserve first failure/candidate, test a focused hypothesis, remove owned probes, then run final gates. No blanket sleeps/retries, unexplained timeout changes, coverage reductions or expensive repeats without new evidence. Failed/unrun required proof blocks completion; a preassigned later owner is not a pass here.

## Completion and delivery

Follow [the delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Prove every owned AC/gate, resolve all questions, update accurate task/queue evidence and review the complete diff. Refresh/reconcile concurrent work and stage only this task's changes.

Commit with exact subject `523-deployment-phase-state-ownership`; include purpose and verification in the body. Push to the established branch/remote and verify the remote contains the commit. No repeated confirmation for already-authorized publication, no force push or protection bypass. A push is not deployment or CI proof. Stop after this task unless continued execution was separately authorized.

## Completion record

Fill during execution, not before proof exists: branch/base/predecessors; AC → actual behavior/owner; resolved decisions and pin/source/consequence; commands/discovered cases/candidate/results; deleted owners and preserved assertions; docs; **Open questions: none** at completion; owned cleanup/residues; commit/target/verified remote result. If blocked, state completed ACs, first failure, exact remaining question/gate, resolution owner, owned resources and safe next action. Required defects are not optional follow-ups.
