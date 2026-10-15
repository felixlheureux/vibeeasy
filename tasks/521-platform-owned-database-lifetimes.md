# Task 521 — Adopt explicit database ownership at Platform entrypoints

**Task contract:** 2
**Kind:** implementation
**Status:** complete
**Priority:** P0
**Depends on:** [520](520-auth-owned-database-lifetimes.md)
**Open questions:** none

## Goal

HTTP, MCP, Workflow entrypoints and existing scoped-service composition obtain databases through 519, with one cleanup owner and no database object surviving its scope.

## Scope

Own the outcome and named boundaries below; supporting tests, exports and authoritative docs are part of it. Parent [514](514-backend-simplification-plan.md) owns the target design and removal/acceptance map. Respect the exact [queue](README.md); this specification does not execute, deploy or advance another task.

Exclude unrelated feature work, new Project deletion, platform/provider replacement, production-environment changes and another agent's admitted work. Keep one cohesive outcome and at most three milestones; split independently shippable work before assignment if the actual implementation crosses the [sizing gate](../docs/task-authoring.md#task-size-and-assignment). Do not create compatibility scaffolding to avoid that gate.

## Starting map and required context

`apps/platform/src/{database-scope,http/context,mcp/server,mcp/resource-server}.ts`, `projects/scoped-service.ts`, `deployments/{scoped-service,workflow}.ts`, existing IDE/source composition factories and readiness. Inspect actual constructors after prior tasks.

Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [task authoring](../docs/task-authoring.md) and [514](514-backend-simplification-plan.md). These paths were inspected at `1894084b7afe0d99d11530ac0570595b98bcd238`; locate current exports/callers and preserve newer correct work. Proposed helper names are not claims that files already exist.

Record actual branch, established remote target, base revision, predecessor evidence and unrelated changes before editing. Existing 450–470 evidence, suspended 513 and 434's named host deferral retain their exact meaning.

## Decisions and invariants

- Replace client acquisition/cleanup mechanics with 519 and keep application-service/domain semantics authoritative. HTTP and MCP call the same service directly; do not make MCP proxy REST or introduce a command bus.
- A tool invocation owns its own scope. A streaming MCP response or long-lived session is not a reason to retain one SQL client for all future tool calls. Preserve active invocation settlement across disconnect without extending database lifetime beyond the action that uses it.
- Download/source streams receive authorized plain metadata and an explicit later pin-release action using a fresh scope if needed. Do not retain a Database inside an R2 stream callback after its scope closes.
- Preserve completed 461 primary/cleanup fidelity, 462 stream cancellation and 459 retry/cancel occurrence correlation. Domain error mapping and capture boundaries stay in adapters, not packages/db.
- This task standardizes acquisition at entrypoints; 496/497/476 shorten workspace/source operation phases and 523 shortens deployment-provider phases. Do not claim an existing long phase has been split merely because its factory changed.

### Research and implementation consequence

Use 519 Hyperdrive/pg research and current official MCP SDK transport lifecycle already established by 470. Separate provider-documented request lifetime from observed handler/stream completion; no assumption that a returned Response ends active tools.

**Implementation choices delegated to the agent:** choose cohesive file/helper names, exact test placement and equivalent supported mechanisms from current code and pinned-source evidence. Keep the locked behavior, authority, bounds and failure model. No speculative framework, second state owner or provider migration.

**No open questions at completion.** Resolve routine implementation choices autonomously with evidence. An unavailable required fact or new human product/authorization decision is an explicit blocker with an owner and safe next action. Never weaken acceptance, guess authority or move required correctness into optional follow-ups.

## Behavior and acceptance

- [x] AC1: All Platform public/Workflow entrypoints use the canonical scope and preserve REST/MCP service parity and authorization.
- [x] AC2: MCP disconnect and streamed source cancellation settle only the relevant action/pin, with no closed-client access or replacement of primary errors.
- [x] AC3: Retry/cancel reconciliation and completed mutation outcomes retain 459/461 diagnostic behavior.
- [x] AC4: No transport-owned duplicate connection/cleanup policy remains; each intentionally longer domain phase has a named 496/497/476/523 owner.

| Criterion | Required scenario / proof boundary |
| --- | --- |
| AC1 | Real PostgreSQL HTTP/MCP/Workflow integration and scope instrumentation. |
| AC2 | Real protocol/stream fixtures and cleanup failure injection. |
| AC3 | Existing deployment-controls and DB lifecycle tests. |
| AC4 | Call graph inventory plus updated docs and exact handoff. |

## Implementation plan

### Milestone 1 — Migrate scope composition

Replace Platform acquisition points and thin adapters while preserving constructors and direct domain calls.

### Milestone 2 — Prove request/stream lifetime behavior

Exercise independent MCP calls, disconnects, source read pin cleanup, ready endpoints and Workflow faults; remove duplicate low-level cleanup.

After each milestone, run its focused checks, compare the actual diff with the outcome/criteria, and remove scope drift. A failed owned gate is resolved before continuing except for the explicitly specified staged caller migration.

## Removal and documentation

Update docs/code-architecture.md and docs/agent-interface.md internal lifetime explanations without changing public tool behavior. Remove superseded cleanup helpers; preserve stream settlement and domain-specific reporting adapters.

Parent 514's removal map must name old owner → new owner or explicit deletion → retained assertion → proof. Disabled code, aliases, dormant flags and obsolete feature archives do not satisfy complete removal. Shared resources and historical migration/acceptance evidence are not deleted by a lexical search.

## Verification

Starting commands from the repository root, using the documented local PostgreSQL/native/browser prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit src/http/db-lifecycle.test.ts src/mcp/resource-server.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/http.integration.test.ts tests/integration/mcp-contract-regression.integration.test.ts tests/integration/source-archive.integration.test.ts tests/integration/deployment-controls.integration.test.ts tests/integration/deployment-workflow.integration.test.ts
```

Verify actual script/selector existence and nonzero discovery before relying on a command. Add newly needed tests to the existing owning runner; when a task retires a test file, replace its meaningful assertions in the same runner and record the actual new selector.

Run affected types/architecture/docs checks, then a fresh root `corepack pnpm check` on the final clean candidate. This remains required even when a listed focused command passes. A narrower command is not an implementer-granted exemption.

**External acceptance owner:** 490/504 cover workspace/source integration after cutover; 525 owns final hosted transport/Hyperdrive/cleanup proof.

Use [debugging.md](../docs/debugging.md): preserve first failure/candidate, test a focused hypothesis, remove owned probes, then run final gates. No blanket sleeps/retries, unexplained timeout changes, coverage reductions or expensive repeats without new evidence. Failed/unrun required proof blocks completion; a preassigned later owner is not a pass here.

## Completion and delivery

Follow [the delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Prove every owned AC/gate, resolve all questions, update accurate task/queue evidence and review the complete diff. Refresh/reconcile concurrent work and stage only this task's changes.

Commit with exact subject `521-platform-owned-database-lifetimes`; include purpose and verification in the body. Push to the established branch/remote and verify the remote contains the commit. No repeated confirmation for already-authorized publication, no force push or protection bypass. A push is not deployment or CI proof. Stop after this task unless continued execution was separately authorized.

## Completion record

Starting state: `main` at `9e56296a`, tracking `origin/main`; no staged, untracked or unpushed commits. The unfinished unstaged Platform scope, tests and documentation diff was this task's admitted work, with no unrelated changes. Predecessor 520 was complete; suspended 513, 434's named host deferral and accepted 470 evidence were preserved. Before delivery, `origin/main` advanced to disjoint runner commit `5c952c90`; `main` fast-forwarded to it without touching this task's files, and docs checks passed again.

- AC1/AC4: Platform `createDatabaseScope` now delegates connection and close to 519's `withConnectedDatabase`. HTTP readiness, principal, dashboard creation/archive and deployment adapters use request-correlated cleanup reporting; MCP uses actor-correlated reporting per tool; Workflow uses operation-correlated reporting. `rg 'createDb\(|createDatabaseScope' apps/platform/src` found no remaining production `createDb` acquisition. `sandbox/maintenance.ts` retains the canonical domain scope. Legacy `createDb` fixtures/tooling remain assigned to 522; long workspace/source and deployment-provider phases remain assigned to 496/497/476 and 523.
- AC2: MCP keeps no client for discovery/framing, opens a new connection per authorized tool, and waits for started tools to settle on SSE EOF, failure or cancel. The HTTP archive closes its authorization/checkpoint SQL scope before R2 open; immutable archive bytes require no later SQL pin-release action. Existing real stream fixtures retain cancellation and late-read failure behavior; connected-scope injection checks close counts and secondary error evidence.
- AC3: Action plus close failure retains primary cause and both errors; a completed action survives close failure with its diagnostic. Workflow phase evidence groups settled provider and close failures into one occurrence without changing durable result/retry mapping. Real PostgreSQL deployment controls and workerd Workflow tests cover retry, unknown effect and cancellation.
- Research: no new provider mechanism or version change. Used 519's pinned pg 8.23.0/Drizzle 0.45.3 research and 470's installed MCP SDK stateless transport lifecycle evidence; reviewed current pinned scope/handler source. Response headers alone do not settle active tools.
- Verification: focused Platform unit selectors passed 2 files/25 tests; real PostgreSQL HTTP/MCP/source archive/deployment controls/Workflow selectors passed 5 files/87 tests; Platform typecheck, architecture and docs checks passed. The first full `corepack pnpm check` found 1 of 523 Platform integration cases expecting the old lazy client's `Failed query` text. The missing database now rejects during explicit connect; the admission fixture was corrected to count only entered actions, and its full focused file passed 21 tests. Fresh final root `corepack pnpm check` passed 32/32 tasks, zero cached, including 45 Platform integration files/523 tests, 59 Platform unit files/718 tests and both Worker suites. No assertion was weakened or timeout raised.
- Removal/docs: removed Platform's duplicate connect/close/aggregate implementation, retained domain-specific diagnostic and stream settlement adapters, and updated `docs/code-architecture.md`, `docs/agent-interface.md` and 514's removal map. Public schemas, environment, resource naming, starter and deployment contracts did not change.
- Open questions: none. Debug residues: removed; no owned long-running processes or temporary configuration remain after verification. 525 retains final hosted Hyperdrive/transport proof; it was not run here. Delivery SHA and verified `origin/main` result are reported in the final response.
