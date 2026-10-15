# Task 515 — Remove Project archive and reopen from every public interface

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [470](470-remaining-error-visibility-acceptance.md)
**Open questions:** none

## Goal

The dashboard, REST and MCP expose no Project archive/reopen action, archived filter or archived-state field. Remove this product capability without introducing deletion. Task 516 removes the private state and remaining guards immediately afterward; neither intermediate change is a deployable lifecycle cutover.

## Scope

Own the outcome and named boundaries below; supporting tests, exports and authoritative docs are part of it. Parent [514](514-backend-simplification-plan.md) owns the target design and removal/acceptance map. Respect the exact [queue](README.md); this specification does not execute, deploy or advance another task.

Exclude unrelated feature work, new Project deletion, platform/provider replacement, production-environment changes and another agent's admitted work. Keep one cohesive outcome and at most three milestones; split independently shippable work before assignment if the actual implementation crosses the [sizing gate](../docs/task-authoring.md#task-size-and-assignment). Do not create compatibility scaffolding to avoid that gate.

## Starting map and required context

`packages/contracts/src/projects.ts` and `manifest.ts`; `apps/platform/src/projects/{http,mcp,service}.ts` public mapping; `apps/control-panel/src/features/projects/{api,queries}.ts` and `components/{projects-table,project-selection,database-settings}.tsx`; creation API consumers. Inspect current imports and discovery/AX fixtures. Read `apps/control-panel/AGENTS.md` before frontend edits.

Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [task authoring](../docs/task-authoring.md) and [514](514-backend-simplification-plan.md). These paths were inspected at `1894084b7afe0d99d11530ac0570595b98bcd238`; locate current exports/callers and preserve newer correct work. Proposed helper names are not claims that files already exist.

Record actual branch, established remote target, base revision, predecessor evidence and unrelated changes before editing. Existing 450–470 evidence, suspended 513 and 434's named host deferral retain their exact meaning.

## Decisions and invariants

- Remove ArchiveProjectInputSchema/ReopenProjectInputSchema, projects.archive/projects.reopen registration, REST archive/reopen handlers, archived_at public projection, include_archived selectors, UI actions/filter/search state and inaccessible confirmation/mutation code. No hidden button, feature flag, renamed soft-delete action, tombstone response or compatibility alias.
- Old routes use the normal absent-route result; old MCP names are not discovered/callable. Explicit retired selectors are rejected by the owning input validation rather than silently honored. Do not turn otherwise unrelated schemas into a broad stricter API redesign.
- 516 owns private archive methods, archivedAt column, archived guards and final all-Project discovery. Private remnants here are the precisely enumerated next migration step, not a supported second mode; no partial deployment between 515 and 516.
- Preserve rename, selection, source download, database capability activation, creation, quota and verified-identity cache isolation. Source ZIP/archive terminology is unrelated to Project archival.
- Existing Projects/source/production data are not deleted. Do not offer a Delete substitute or automatically start, publish, replay or recover any archived Project. Final preserved-row semantics are locked in 516.

### Research and implementation consequence

This is an intentional product-contract removal using current Zod/REST/MCP and Query/Router owners; no new external mechanism. Inspect the installed SDK registrations and typed consumers. Preserve 427 supported-host behavior and all completed diagnostics.

**Implementation choices delegated to the agent:** choose cohesive file/helper names, exact test placement and equivalent supported mechanisms from current code and pinned-source evidence. Keep the locked behavior, authority, bounds and failure model. No speculative framework, second state owner or provider migration.

**No open questions at completion.** Resolve routine implementation choices autonomously with evidence. An unavailable required fact or new human product/authorization decision is an explicit blocker with an owner and safe next action. Never weaken acceptance, guess authority or move required correctness into optional follow-ups.

## Behavior and acceptance

- [ ] AC1: REST/MCP discovery and calls expose no archive/reopen feature or archived selectors/fields.
- [ ] AC2: Dashboard table, selection, settings and creation consumers work without archived filters/actions or stale private cache values.
- [ ] AC3: No retained source, Project row, quota accounting or Live route is changed by removing presentation/transport entrypoints.
- [ ] AC4: All public callers and feature-only fixtures/docs are migrated together; private remnants are named for 516.

| Criterion | Required scenario / proof boundary |
| --- | --- |
| AC1 | Contracts plus real REST/official MCP integration; retired-route/name rejection and retained rename/read success. |
| AC2 | Existing control-panel behavior tests and compiled desktop/mobile review; keyboard/focus and loading/error states retained. |
| AC3 | Real service/integration assertions and diff review; 516 owns data-model semantics. |
| AC4 | Consumer inventory plus nonempty contract/AX checks; no claim that the full archival removal is complete here. |

## Implementation plan

### Milestone 1 — Remove canonical transport contracts

Edit shared schemas and public mapping, then existing REST/MCP registrations and discovery expectations. Inventory every generated/handwritten consumer before changing UI.

### Milestone 2 — Migrate the dashboard and prove retained behavior

Remove feature code in existing feature owners. Validate empty/list/search/selection/rename and capability interaction at desktop/mobile; repair references and record the exact private handoff to 516.

After each milestone, run its focused checks, compare the actual diff with the outcome/criteria, and remove scope drift. A failed owned gate is resolved before continuing except for the explicitly specified staged caller migration.

## Removal and documentation

Delete archival-only UI components/hooks/copy, public schema exports, route/tool registrations and instructions. Update docs/agent-interface.md and docs/control-panel-frontend.md to the implemented surface; keep an explicit pending 516 note until state removal. Preserve source-download archive code.

Parent 514's removal map must name old owner → new owner or explicit deletion → retained assertion → proof. Disabled code, aliases, dormant flags and obsolete feature archives do not satisfy complete removal. Shared resources and historical migration/acceptance evidence are not deleted by a lexical search.

## Verification

Starting commands from the repository root, using the documented local PostgreSQL/native/browser prerequisites:

```bash
corepack pnpm --filter @vibeeasy/contracts test
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/projects-lifecycle.integration.test.ts tests/integration/projects-discovery.integration.test.ts tests/integration/mcp-contract-regression.integration.test.ts
corepack pnpm --filter @vibeeasy/control-panel test
corepack pnpm eval:ax
```

Verify actual script/selector existence and nonzero discovery before relying on a command. Add newly needed tests to the existing owning runner; when a task retires a test file, replace its meaningful assertions in the same runner and record the actual new selector.

Run affected types/architecture/docs checks, then a fresh root `corepack pnpm check` on the final clean candidate. This remains required even when a listed focused command passes. A narrower command is not an implementer-granted exemption.

**External acceptance owner:** 490/504 verify retained development/release paths after the coherent 489 cutover; 525 owns final authenticated dashboard and retired-contract absence on its exact candidate.

Use [debugging.md](../docs/debugging.md): preserve first failure/candidate, test a focused hypothesis, remove owned probes, then run final gates. No blanket sleeps/retries, unexplained timeout changes, coverage reductions or expensive repeats without new evidence. Failed/unrun required proof blocks completion; a preassigned later owner is not a pass here.

## Completion and delivery

Follow [the delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Prove every owned AC/gate, resolve all questions, update accurate task/queue evidence and review the complete diff. Refresh/reconcile concurrent work and stage only this task's changes.

Commit with exact subject `515-remove-project-archival-interfaces`; include purpose and verification in the body. Push to the established branch/remote and verify the remote contains the commit. No repeated confirmation for already-authorized publication, no force push or protection bypass. A push is not deployment or CI proof. Stop after this task unless continued execution was separately authorized.

## Completion record

Fill during execution, not before proof exists: branch/base/predecessors; AC → actual behavior/owner; resolved decisions and pin/source/consequence; commands/discovered cases/candidate/results; deleted owners and preserved assertions; docs; **Open questions: none** at completion; owned cleanup/residues; commit/target/verified remote result. If blocked, state completed ACs, first failure, exact remaining question/gate, resolution owner, owned resources and safe next action. Required defects are not optional follow-ups.
