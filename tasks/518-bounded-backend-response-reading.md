# Task 518 — Consolidate bounded backend response reading

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P1
**Depends on:** [517](517-shared-backend-diagnostic-primitives.md)
**Open questions:** none

## Goal

Small buffered backend responses use one bounded read/decode primitive, with each adapter retaining its own schema, status mapping, retry policy and privacy boundary.

## Scope

Own the outcome and named boundaries below; supporting tests, exports and authoritative docs are part of it. Parent [514](514-backend-simplification-plan.md) owns the target design and removal/acceptance map. Respect the exact [queue](README.md); this specification does not execute, deploy or advance another task.

Exclude unrelated feature work, new Project deletion, platform/provider replacement, production-environment changes and another agent's admitted work. Keep one cohesive outcome and at most three milestones; split independently shippable work before assignment if the actual implementation crosses the [sizing gate](../docs/task-authoring.md#task-size-and-assignment). Do not create compatibility scaffolding to avoid that gate.

## Starting map and required context

`apps/platform/src/http/{session-verifier,session-facade}.ts`, `deployments/cloudflare-response.ts`, `sandbox/code-intelligence.ts`, `apps/control-panel/src/worker.ts` credential/profile/problem readers. Source downloads and native output remain streams with their own lifetime owners.

Read [AGENTS.md](../AGENTS.md), [documentation map](../docs/README.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [task authoring](../docs/task-authoring.md) and [514](514-backend-simplification-plan.md). These paths were inspected at `1894084b7afe0d99d11530ac0570595b98bcd238`; locate current exports/callers and preserve newer correct work. Proposed helper names are not claims that files already exist.

Record actual branch, established remote target, base revision, predecessor evidence and unrelated changes before editing. Existing 450–470 evidence, suspended 513 and 434's named host deferral retain their exact meaning.

## Decisions and invariants

- Use one small runtime-portable byte reader with explicit maxBytes and cancellation ownership, followed by UTF-8/JSON decoding at the appropriate boundary. Count bytes while reading; Content-Length is an early rejection hint, not proof. Reject oversize before whole-body allocation.
- Keep response schemas, HTTP status meaning, secret/cookie/header allowlists, retry class and primary error selection in each domain. No universal HTTP client, automatic mutation retry, provider adapter base class or schema registry.
- Handle null body, malformed text/JSON, abort before/during read and cancel/release failures. Await/settle owned cleanup and preserve primary plus secondary evidence; never cancel an unrelated shared stream.
- Preserve 464 validated canonical safe errors and correlation forwarding. BFF stays an explicit route/method/header allowlist with same-origin/CSRF/host-only-cookie controls; internal consolidation must not create an arbitrary URL proxy.
- Large source ZIP and command logs remain streamed/bounded at their expensive owner. Do not route them through a buffered JSON helper. Retain independent tests at each different trust boundary.
- Exact helper placement follows existing dependency directions; prefer one narrowly named stream module over new per-domain copies or a generic backend utility package.

### Research and implementation consequence

Reviewed [WHATWG Streams](https://streams.spec.whatwg.org/) reader/cancellation model. Read the installed runtime types; distinguish cancel from releasing a reader lock and account for cleanup rejection. No retry guarantees are supplied by a stream helper.

**Implementation choices delegated to the agent:** choose cohesive file/helper names, exact test placement and equivalent supported mechanisms from current code and pinned-source evidence. Keep the locked behavior, authority, bounds and failure model. No speculative framework, second state owner or provider migration.

**No open questions at completion.** Resolve routine implementation choices autonomously with evidence. An unavailable required fact or new human product/authorization decision is an explicit blocker with an owner and safe next action. Never weaken acceptance, guess authority or move required correctness into optional follow-ups.

## Behavior and acceptance

- [ ] AC1: Missing/lying Content-Length, oversize streams and split UTF-8 input enforce the actual byte ceiling before full allocation.
- [ ] AC2: Abort/read/decode/cleanup failures retain primary evidence and release only the owned stream.
- [ ] AC3: Auth/session, BFF, semantic and provider adapters retain distinct schemas, status/retry semantics and safe correlation.
- [ ] AC4: Source downloads stay streaming and BFF security/cookie protections are unchanged; duplicated reading loops are removed only where equivalent.

| Criterion | Required scenario / proof boundary |
| --- | --- |
| AC1 | Pure reader stream fixtures with observed read/cancel counts and multibyte boundary assertions. |
| AC2 | Reader faults plus domain adapter regressions. |
| AC3 | Existing integration/unit tests at each migrated boundary; no generated self-comparison. |
| AC4 | Existing streaming cancellation and browser BFF tests plus dependency review. |

## Implementation plan

### Milestone 1 — Implement a bounded primitive and migrate equivalent readers

Inventory exact limits/cleanup semantics, implement the narrow API and migrate the named small-response readers. Keep divergent policy visible at adapters.

### Milestone 2 — Prove security, streaming and failure preservation

Exercise each real adapter, retained canonical-error forwarding, no-store/cookie/origin checks and source stream cancellation; delete redundant loops.

After each milestone, run its focused checks, compare the actual diff with the outcome/criteria, and remove scope drift. A failed owned gate is resolved before continuing except for the explicitly specified staged caller migration.

## Removal and documentation

Remove duplicate buffered-reading mechanics and dead helpers. Update docs/code-architecture.md, docs/agent-interface.md only where public failure interpretation changes, and docs/control-panel-frontend.md for BFF ownership.

Parent 514's removal map must name old owner → new owner or explicit deletion → retained assertion → proof. Disabled code, aliases, dormant flags and obsolete feature archives do not satisfy complete removal. Shared resources and historical migration/acceptance evidence are not deleted by a lexical search.

## Verification

Starting commands from the repository root, using the documented local PostgreSQL/native/browser prerequisites:

```bash
corepack pnpm --filter @vibeeasy/platform test:unit src/http/session-verifier.test.ts src/http/session-facade.test.ts src/deployments/cloudflare-d1.test.ts src/sandbox/code-intelligence.test.ts
corepack pnpm --filter @vibeeasy/control-panel test src/worker.test.ts
corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/source-archive.integration.test.ts
```

Verify actual script/selector existence and nonzero discovery before relying on a command. Add newly needed tests to the existing owning runner; when a task retires a test file, replace its meaningful assertions in the same runner and record the actual new selector.

Run affected types/architecture/docs checks, then a fresh root `corepack pnpm check` on the final clean candidate. This remains required even when a listed focused command passes. A narrower command is not an implementer-granted exemption.

**External acceptance owner:** 525 owns fresh hosted BFF/auth/provider error and source-stream checks on the final candidate.

Use [debugging.md](../docs/debugging.md): preserve first failure/candidate, test a focused hypothesis, remove owned probes, then run final gates. No blanket sleeps/retries, unexplained timeout changes, coverage reductions or expensive repeats without new evidence. Failed/unrun required proof blocks completion; a preassigned later owner is not a pass here.

## Completion and delivery

Follow [the delivery procedure](../docs/task-authoring.md#completion-and-git-delivery). Prove every owned AC/gate, resolve all questions, update accurate task/queue evidence and review the complete diff. Refresh/reconcile concurrent work and stage only this task's changes.

Commit with exact subject `518-bounded-backend-response-reading`; include purpose and verification in the body. Push to the established branch/remote and verify the remote contains the commit. No repeated confirmation for already-authorized publication, no force push or protection bypass. A push is not deployment or CI proof. Stop after this task unless continued execution was separately authorized.

## Completion record

Fill during execution, not before proof exists: branch/base/predecessors; AC → actual behavior/owner; resolved decisions and pin/source/consequence; commands/discovered cases/candidate/results; deleted owners and preserved assertions; docs; **Open questions: none** at completion; owned cleanup/residues; commit/target/verified remote result. If blocked, state completed ACs, first failure, exact remaining question/gate, resolution owner, owned resources and safe next action. Required defects are not optional follow-ups.
