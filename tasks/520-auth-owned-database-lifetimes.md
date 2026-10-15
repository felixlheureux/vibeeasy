# Task 520 — Adopt explicit database ownership throughout Auth

**Task contract:** 2
**Kind:** implementation
**Status:** complete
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

- [x] AC1: Successful signup/sign-in/session and admission paths preserve cookies, identity and Workspace convergence using one owned connected scope.
- [x] AC2: Connection/action/close and framework-consumed failures preserve original diagnostics without changing successful redirects or admitting denied users.
- [x] AC3: Every Auth createDb/direct client cleanup site is migrated; clients are absent from module/global state and unused Auth cleanup duplication is removed.
- [x] AC4: OAuth validation, token isolation and revocation behavior remain unchanged.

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

Starting state: clean `main` at `41fd421b61ab5018322ea406a41dc72ea8e3b862`, tracking `origin/main`. Predecessor 519 was complete with its connected PostgreSQL/Drizzle proof. Suspended 513, 434's separate named-host deferral and accepted 470 evidence were untouched.

- AC1/AC3: Auth `withAuthDatabase` now invokes the 519 connected scope; Better Auth/Drizzle is constructed only inside the awaited action. The shared `Database` query type accepts the ordinary `pg.Client` while staged Platform callers still use the old subtype until 521/522. Auth migration and OAuth integration fixtures own explicit connected handles. Search `rg -n 'createDb|createDatabaseClient|RequestScopedClient|\$client\.end' apps/auth --glob '*.ts'` found no remaining Auth caller or direct close.
- AC2: The Auth adapter retains distinct framework-consumed failures until the shared scope settles close, then captures the combined cause once. A completed Response and its cookies/redirect survive close or capture-sink failure. Real PostgreSQL integration covers session origin through direct, HTTP and page paths, quiet denials, committed after-hook failure and action-plus-close evidence; the unit suite covers connection/readiness denial and safe reporting. No query or mutation retry was added.
- AC4: Local Worker OAuth suites retain discovery, resource/scope, token isolation and revocation assertions; real OAuth pages integration and the local Chromium Auth journey passed. Hosted supported-host/Hyperdrive acceptance remains owned by 525, not reported as a pass here.
- Research: retained lockfile Better Auth/Drizzle adapter 1.7.7 and Drizzle 0.45.3; inspected installed Better Auth `auth/base.mjs` and `api/dispatch.mjs` plus the installed adapter and 519's pinned-driver evidence. The handler awaits the action, so client close follows its completed Response. Test-only `pg` 8.23.0 and `@types/pg` 8.23.1 let the real-client close fault remain an owned fixture. No provider, protocol or package upgrade.
- Verification: `corepack pnpm --filter @vibeeasy/auth test:integration` (2 files/36 tests), `test:unit` (4/30), `test:worker` (26 + 1), root `test:auth:browser` (1/2), Auth and db typechecks, architecture and docs checks passed. Fresh root `corepack pnpm check` passed 32/32 tasks, zero cached, including 45 Platform integration files/522 tests, on the code/domain-doc candidate. The first unit attempt used a factory spy that could not intercept the shared scope's lexical factory; the first integration attempt exposed a page-module spy gap. The corrected scope fake and real pg closed-client injection passed focused then full suites. No timeout or assertion was weakened.
- Removal/docs: removed Auth's direct `createDb`/`$client.end` connection and cleanup branches, retaining its diagnostic accumulation and all meaningful 460/461/469/528 assertions. Updated `docs/architecture.md`, `docs/code-architecture.md` and 514's removal map. No public schema, environment, resource naming, starter or deployment contract changed.
- Open questions: none. Debug residues: none; fixture containers and browser processes exited. Delivery SHA and verified `origin/main` result are reported in the final response.
