# Task 515 — Remove Project archive and reopen from every public interface

**Task contract:** 2
**Kind:** implementation
**Status:** complete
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

- [x] AC1: REST/MCP discovery and calls expose no archive/reopen feature or archived selectors/fields.
- [x] AC2: Dashboard table, selection, settings and creation consumers work without archived filters/actions or stale private cache values.
- [x] AC3: No retained source, Project row, quota accounting or Live route is changed by removing presentation/transport entrypoints.
- [x] AC4: All public callers and feature-only fixtures/docs are migrated together; private remnants are named for 516.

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

### Execution start — 2026-10-15

Branch `main`, established target `origin/main` (`git@github.com:vibeeasy/platform.git`), base `e0ad7fffa8f564fce766f27a17218eeff708467b`; clean initial worktree. Queue and completed 470 admit 515; 513 remains suspended and 434/448 host deferrals are unchanged. No deployment.

Authoritative path: canonical contracts → REST/MCP adapters → existing ProjectsService; dashboard uses its existing Form/Query/Router and verified-identity cache scope. SQL/private lifecycle behavior is unchanged for 516. Removed interface cannot mutate retained rows, source or Live routes; no provider calls or schema migration are added. Existing schema decoding strips obsolete server fields before caching. Strict list/search inputs reject retired selectors; unrelated schemas keep their current unknown-key handling.

First focused failures: expected old tool count/scopes and removed archival schema imports in fixtures; migrated to 27 retained tools with preserved non-archival assertions. Initial PostgreSQL preflight lacked sandbox Docker socket access; rerun with local Docker access executed 51 cases, failing only the obsolete 29-tool count. No failure was treated as a pass.

### Verification checkpoint

Contracts: 54 cases passed. Official modern/legacy MCP plus REST/PostgreSQL selected suites: 53/53 cases passed across lifecycle, discovery and contract regression. MCP adapter unit: 36/36 passed. Dashboard: 395/395 in 24 files passed after fixture migration. AX: 19/19 scenarios passed, 77 calls, no unsafe retries. Repository typecheck: 13 fresh tasks passed with loopback permissions (initial sandbox attempt denied a Vite listen). Architecture: 316 source files checked; documentation checks passed.

Compiled `@vibeeasy/control-panel build` passed; existing `reviewProjectSurfaces` ran against owned loopback port 4179 with actual asset CSP and Chromium. All 1440/800/375/320/640 widths in light/dark passed search/cursor/loading/error, keyboard/focus, Database pending/unknown/enable and retained Project/deployment behavior. Inspected desktop/mobile collection and mobile Database screenshots: controls wrap, names/dates remain readable, archive filter absent. Synthetic public HTTP fixtures prove presentation only; named hosted acceptance remains with 490/504/525. Browser and loopback server closed.

Final gate question: does the complete deterministic repository graph preserve all retained behavior on the cleaned candidate? Focused checks cannot cover cross-package/root/native integration; run fresh `corepack pnpm check` using local Docker and loopback access, no cloud deployment/reset. Existing test-owned containers/processes use their runner cleanup.

Research: no new provider/protocol mechanism or dependency change. Resolved installed source is Zod 4.6.5 (`v4/classic/schemas.js`: strictObject uses catchall never) and official MCP server 2.0.0 (`dist/mcp-DXXb3Vv3.mjs`: registered-tool lookup precedes input validation; absent names raise InvalidParams). Consequence: delete registrations rather than aliasing; canonical strict discovery schemas reject retired arguments, normal object response decoding removes obsolete fields. Real modern/legacy SDK tests prove the installed behavior. No artificial external provider research or dependency upgrade was needed for this contract removal.

Private handoff to 516: `packages/db/src/schema/projects.ts` archivedAt and partial activity index; ProjectsService archive/reopen, list/search includeArchived/default exclusion, creation recovery, rename, Database and active-authorization guards; deployment intent/observation/builder/publisher/service/activation eligibility; IDE automatic-checkpoint/idle-retirement and Sandbox project-maintenance checks; `project.archived` error registry and their private behavior fixtures. Applied SQL migrations remain historical evidence. Public registrations/exports/scoped callbacks are gone; no compatibility route/tool/flag or deletion substitute remains.

First complete gate: 30 tasks passed; root tests failed on the retired `never create/reopen` AX wording and an unchanged admission CLI launcher test exceeding its existing 5-second timeout. Gate duration 4m12s, root 379 passed/2 failed. Correct the owned AX expectation to retain the no-create rule; diagnose the admission launcher unchanged in isolation before any further broad gate. No timeout/coverage change is authorized or made.

Focused diagnosis after the first broad failure: unchanged admission launcher passed alone in 4.308s, then all admission+AX root cases passed 48/48 with launcher 1.211s. This establishes variable local subprocess latency, not a proven product defect; no timeout, concurrency, coverage or admission implementation change. Corrected the retired AX text assertion and removed remaining archival-only MCP fixture fields/redundant archive-resource success case; overview now uses its single retained Active scenario directly. Fresh focused contracts 54/54, MCP adapter 36/36, overview 20/20 passed. New evidence justifies one fresh complete gate on the cleaned corrected candidate; first failed result remains recorded above.

CI inspection: `.github/workflows/ci.yml` is manual `workflow_dispatch` only by operator direction. Push to the established target does not deploy or prove hosted CI.

### Accepted outcome and delivery

- AC1: canonical archive/reopen exports, registrations, manifest entries, archived_at mapping/model text and public include selectors removed. Real REST absent-route and official modern/legacy unsupported-tool/selector tests pass; rename/read and all 27 retained tool schemas remain covered.
- AC2: dashboard archived filter/URL/search state, cache dimension, badge branching and Database archive disabling/copy removed. Creation consumers use the same updated Query owner. 395 dashboard cases and compiled five-width light/dark keyboard/reflow/loading/error/Database review pass; identity cache isolation remains.
- AC3: no schema migration, retained-row deletion, source/provider resource or Live route change. Real unchanged-row rejection tests plus retained private lifecycle/quota/authorization/deployment suites pass in the complete gate. Private archived-state semantics deliberately remain for 516.
- AC4: public consumers, AX/discovery/root guidance fixtures and future local/cloud acceptance callers migrated; source ZIP and integrity tests retained. Authoritative agent-interface/frontend/design/first-Project docs and 514 removal map updated. Exact private handoff recorded above.

Final `corepack pnpm check`: **32/32 tasks passed, 0 cached, 4m22.138s**, including the complete PostgreSQL, Worker/CLI, root, dashboard, starter, build/type and static gates. Root admission launcher passed unchanged in this fresh complete gate. The first failed broad result remains preserved above; no timeout, trust or coverage exemption. Final docs/task/queue updates are checked again before commit.

Debug residues: removed. Exact owned screenshots and four scratch editing scripts deleted; no added probes/bypasses/skips/timeouts, untracked source files or loopback listener at 4179. Chromium/server and runner-owned local fixtures settled normally; no live cloud fixture was created. Bounded first-failure evidence is retained in this task. Normal ignored build/test outputs belong to their existing runners. No unresolved owned cleanup.

Open questions: none. External hosted/rollout assertions remain preassigned to 489/490/504/525; none claimed here. Stop after 515; 516 is next. Delivery target: `origin/main`, exact subject `515-remove-project-archival-interfaces`; final response supplies commit SHA and remotely verified result.
