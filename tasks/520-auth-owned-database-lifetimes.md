# Task 520 — Adopt explicit database ownership throughout Auth

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [519](519-owned-postgres-connection-primitive.md)
**Open questions:** none

## Goal

Every Auth database consumer uses the connected scope from 519 while preserving sessions, OAuth, admission and the completed 460/461/469/528 diagnostic semantics.

## Scope

Own the outcome and named boundaries below; supporting tests, exports and authoritative docs are part of it. Parent [514](514-backend-simplification-plan.md) owns the target design and removal/acceptance map. Respect the exact [queue](README.md); this specification does not execute, deploy or advance another task.

Exclude unrelated feature work, new Project deletion, platform/provider replacement, production-environment changes and another agent's admitted work. Keep one cohesive outcome and at most three milestones; split independently shippable work before assignment if the actual implementation crosses the [sizing gate](../docs/task-authoring.md#task-size-and-assignment). Do not create compatibility scaffolding to avoid that gate.

## Starting map and required context

`apps/auth/src/{database-scope,auth,index,entrypoint,lifecycle,pages,failure-capture}.ts`, actual readiness and OAuth consumers, and real Auth integration/runtime tests. Keep Better Auth and Cloudflare OAuth as their existing distinct owners.

Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [task authoring](../docs/task-authoring.md) and [514](514-backend-simplification-plan.md). These paths were inspected at `1894084b7afe0d99d11530ac0570595b98bcd238`; locate current exports/callers and preserve newer correct work. Proposed helper names are not claims that files already exist.

Record actual branch, established remote target, base revision, predecessor evidence and unrelated changes before editing. Existing 450–470 evidence, suspended 513 and 434's named host deferral retain their exact meaning.

## Decisions and invariants

- Construct Better Auth/Drizzle only from the connected scoped Database; do not retain it beyond its owning invocation or move database clients into cached module state.
- withAuthDatabase becomes a thin adapter for Auth-specific framework-consumed errors and capture context around 519. Preserve cookie/redirect/identity results after a successful action even if close/reporting fails; preserve primary plus secondary causes on failure.
- Do not mechanically combine distinct error occurrences or replace Auth capture-once semantics with a global dedupe cache. Keep no-store, host-only cookies, CSRF, OAuth resource/scope and admission controls unchanged.
- No auth topology, provider version, protocol compatibility, secret distribution or UI redesign. Failed connections create no anonymous success-shaped fallback. Callback/public adapter behavior follows pinned Better Auth 1.7.7 and actual Drizzle consumer tests.

### Research and implementation consequence

Use 519 pinned-driver research and installed Better Auth Drizzle adapter source. No new external behavior; recheck actual callback/lifetime ownership rather than assume a framework response is finished at factory return.

**Implementation choices delegated to the agent:** choose cohesive file/helper names, exact test placement and equivalent supported mechanisms from current code and pinned-source evidence. Keep the locked behavior, authority, bounds and failure model. No speculative framework, second state owner or provider migration.

**No open questions at completion.** Resolve routine implementation choices autonomously with evidence. An unavailable required fact or new human product/authorization decision is an explicit blocker with an owner and safe next action. Never weaken acceptance, guess authority or move required correctness into optional follow-ups.

## Behavior and acceptance

- [ ] AC1: Successful signup/sign-in/session and admission paths preserve cookies, identity and Workspace convergence using one owned connected scope.
- [ ] AC2: Connection/action/close and framework-consumed failures preserve original diagnostics without changing successful redirects or admitting denied users.
- [ ] AC3: Every Auth createDb/direct client cleanup site is migrated; clients are absent from module/global state and unused Auth cleanup duplication is removed.
- [ ] AC4: OAuth validation, token isolation and revocation behavior remain unchanged.

| Criterion | Required scenario / proof boundary |
| --- | --- |
| AC1 | Real Auth PostgreSQL integration plus current Auth HTTP/browser boundaries. |
| AC2 | Existing 460/461/469 fault matrix and [528](528-auth-session-origin-diagnostics.md)'s real DB direct/HTTP/page session origin, quiet denial, sink-failure and action-plus-close cases. Preserve Auth-owned interception before library reduction and request capture-once behavior while replacing connection mechanics. |
| AC3 | Full caller search plus integration/runtime proof. |
| AC4 | Existing worker OAuth fixtures; 525 owns fresh hosted supported-host observation. |

## Implementation plan

### Milestone 1 — Migrate Auth composition

Route current factories/readiness/handlers through 519; keep Auth-specific failure accumulation in a small adapter.

### Milestone 2 — Preserve security and diagnostic behavior

Run real DB and Worker fixtures with connect/close/report faults and retained session/cookie/denial assertions; remove old Auth client-management branches.

After each milestone, run its focused checks, compare the actual diff with the outcome/criteria, and remove scope drift. A failed owned gate is resolved before continuing except for the explicitly specified staged caller migration.

## Removal and documentation

Update Auth ownership sections in docs/architecture.md and docs/code-architecture.md. Delete only superseded connection/cleanup mechanics; retain accountable Auth error capture and all meaningful 460/461/469/528 assertions.

Parent 514's removal map must name old owner → new owner or explicit deletion → retained assertion → proof. Disabled code, aliases, dormant flags and obsolete feature archives do not satisfy complete removal. Shared resources and historical migration/acceptance evidence are not deleted by a lexical search.

## Verification

Starting commands from the repository root, using the documented local PostgreSQL/native/browser prerequisites:

```bash
corepack pnpm --filter @vibeeasy/auth test:integration
corepack pnpm --filter @vibeeasy/auth test:unit
corepack pnpm --filter @vibeeasy/auth test:worker
```

Verify actual script/selector existence and nonzero discovery before relying on a command. Add newly needed tests to the existing owning runner; when a task retires a test file, replace its meaningful assertions in the same runner and record the actual new selector.

Run affected types/architecture/docs checks, then a fresh root `corepack pnpm check` on the final clean candidate. This remains required even when a listed focused command passes. A narrower command is not an implementer-granted exemption.

**External acceptance owner:** 525 owns exact hosted Auth/Hyperdrive session and OAuth regressions; 470 evidence is retained, not relabelled as proof of this refactor.

Use [debugging.md](../docs/debugging.md): preserve first failure/candidate, test a focused hypothesis, remove owned probes, then run final gates. No blanket sleeps/retries, unexplained timeout changes, coverage reductions or expensive repeats without new evidence. Failed/unrun required proof blocks completion; a preassigned later owner is not a pass here.

## Completion and delivery

Follow [the delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Prove every owned AC/gate, resolve all questions, update accurate task/queue evidence and review the complete diff. Refresh/reconcile concurrent work and stage only this task's changes.

Commit with exact subject `520-auth-owned-database-lifetimes`; include purpose and verification in the body. Push to the established branch/remote and verify the remote contains the commit. No repeated confirmation for already-authorized publication, no force push or protection bypass. A push is not deployment or CI proof. Stop after this task unless continued execution was separately authorized.

## Completion record

Fill during execution, not before proof exists: branch/base/predecessors; AC → actual behavior/owner; resolved decisions and pin/source/consequence; commands/discovered cases/candidate/results; deleted owners and preserved assertions; docs; **Open questions: none** at completion; owned cleanup/residues; commit/target/verified remote result. If blocked, state completed ACs, first failure, exact remaining question/gate, resolution owner, owned resources and safe next action. Required defects are not optional follow-ups.
