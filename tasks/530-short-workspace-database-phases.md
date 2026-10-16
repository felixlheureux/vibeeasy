# Task 530 — Close workspace SQL scopes before runtime and provider waits

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [495](495-native-command-inspection-and-cancellation.md), [522](522-retire-custom-postgres-client.md)
**Open questions:** none

## Goal

Separate workspace SQL authorization and durable intent/settlement from native, Durable Object, R2 and other provider waits. An admitted operation must retain no connected SQL client while it waits, and stale membership or generation must not publish a durable result.

This is the bounded prerequisite approved by the operator on 2026-10-16 after the 496 caller inventory. [519–522](522-retire-custom-postgres-client.md) own connection construction and closure; this task shortens the operation phases that use those connections. It does not replace workspace admission.

## Scope

| Boundary | Task-specific contract |
| --- | --- |
| Expected changes | `HeadlessIdeService`, `AdmittedIdeOperations`, checkpoint/source/snapshot capabilities, automatic checkpoint and idle retirement, and their Platform composition and tests, only as needed to close SQL scopes around runtime/provider work. |
| Necessary adjacent changes | Small server-created phase inputs and fresh SQL settlement methods in the owning domains; affected active architecture/code architecture documentation and explicit caller tests. |
| Excluded work | Keep `ProjectCoordinator`, its current lease/effect authority and active binding until 496 replaces all consumers together. Do not add a forwarding facade, another admission authority, new DB client primitive, source-autosave architecture, provider reset or deployment. |
| Environment / publication | Local candidate only; 489 owns coherent development rollout, 490/504 own named hosted acceptance. No cloud mutation under this task. |

The existing checkpoint reconciliation and deployment-intent receipts remain authoritative. No phase may treat closing a client, a lost response, or a timeout as proof that native/provider work stopped.

## Starting map and required context

- Request path: `apps/platform/src/ide/service.ts` authorizes in one `withDatabase` call, then enters a second `withDatabase` call around the admitted operation. `apps/platform/src/sandbox/ide-service.ts` constructs DB-backed checkpoint, source and snapshot capabilities in that scope.
- Maintenance path: `apps/platform/src/ide/automatic-checkpoint.ts` and `idle-retirement.ts` keep `DatabaseScope` open across checkpoint/retirement runtime work; `apps/platform/src/sandbox/maintenance.ts` composes their capabilities.
- Durable owners: `apps/platform/src/ide/development-checkpoint-service.ts`, `development-checkpoints.ts`, `workspace-source.ts`, `apps/platform/src/sandbox/development-source-backup-service.ts`, `development-db-snapshot-service.ts`, and deployment intent handoff. Inventory actual callers and predicates before editing.
- Reuse `apps/platform/src/database-scope.ts` and the connected client owner completed in [519–522](522-retire-custom-postgres-client.md). Read [493](493-agent-workspace-reliability-plan.md), [514](514-backend-simplification-plan.md), [496](496-single-owner-workspace-admission.md), [497](497-source-only-workspace-preparation.md), [architecture](../docs/architecture.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [debugging](../docs/debugging.md), and the [documentation map](../docs/README.md).

Read [AGENTS.md](../AGENTS.md), the [queue](README.md), and [task authoring](../docs/task-authoring.md). Record branch, base, upstream, predecessor evidence, unrelated changes and live owned processes before implementation. Preserve already-admitted code and evidence.

## Decisions and invariants

| Concern | Locked answer / owner / proof |
| --- | --- |
| SQL lifetime | Authorization and durable intent occur in short connected scopes; close each scope before waiting for coordinator admission, native work, capture, R2 or other provider I/O. Open a fresh scope to inspect/reconcile and settle. Do not retain a `Database`, DB-backed service, lazy callback or transaction across the wait. |
| Authorization and fences | Pass only server-created immutable Project/intent/generation/capability values between phases. Recheck current Project membership for user publication and exact generation/intent predicates at durable mutation. A carried authorization result is not permission for a later write. |
| Unknown effects | Preserve checkpoint/source/snapshot and release-intent reconciliation. An uncertain provider result must be inspected through its existing receipt before retry; no blind replay, stale publication, or success-shaped fallback. Keep source and independently required business state intact. |
| Admission | The existing coordinator remains the sole current admission authority throughout this task. Do not change its lease policy, polling, heartbeat, binding, native settlement or recovery semantics; 496 owns their coordinated replacement and deletion. |
| Trust and diagnostics | Authorize membership before runtime access, bound untrusted source/output at existing owners, and preserve original causes with targeted output redaction. Keep cleanup failure secondary to the primary operation failure. |

**Implementation choices delegated to the agent:** Choose narrow phase DTOs, helper names and test placement after inventory. Avoid a generic repository or service locator. No open questions at completion; record a real blocker with its owner and next action instead of weakening a required gate.

## Behavior and acceptance

- [ ] AC1: Every inventoried workspace operation, checkpoint, automatic maintenance and clean retirement path closes its SQL client before native/DO/provider wait and uses a fresh scope for durable settlement.
- [ ] AC2: A membership change after initial authorization or a physical generation/intent change during the wait prevents stale publication; the result retains useful error and correlation evidence.
- [ ] AC3: Existing checkpoint/source/snapshot/deployment receipt reconciliation handles lost responses without replay or false completion; successful and failed operations preserve their current observable business behavior.
- [ ] AC4: Current coordinator admission remains functional without a second authority or compatibility layer; 496 can later replace all admission consumers in one cutover.
- [ ] AC5: Focused real-PostgreSQL and held provider/native proof, affected checks and fresh root `corepack pnpm check` pass on the final candidate; docs describe implemented SQL lifetime without claiming 496's admission replacement.

| Scenario / criterion | Expected observable result | Proof owner / test boundary |
| --- | --- | --- |
| Hold native or provider response after request authorization (AC1) | Instrumented connected client is closed while response remains held; no transaction or DB-backed capability is retained; later settlement uses another client. | This task: Platform service/maintenance tests with real PostgreSQL connection accounting and controlled runtime response. |
| Revoke membership or replace Project generation/intent during held operation (AC2) | Later durable publication fails its fresh guard, with no stale checkpoint/source/deployment commit. | This task: real PostgreSQL race tests at publication owner plus controlled runtime response. |
| Lose checkpoint/source/snapshot or handoff response after effect (AC3) | Existing receipt is inspected; exact completed outcome may settle, ambiguity remains explicit, no duplicate external effect. | This task: focused checkpoint reconciliation and failure-injection tests. |
| Ordinary edit/checkpoint/retirement and busy admission (AC3–AC4) | Current public outcomes and existing coordinator authority remain; no new admission path or binding. | This task: affected service/runtime regression selectors; 496 owns later coordinator removal. |

## Implementation plan

### Milestone 1 — Extract request operation phases

Inventory `HeadlessIdeService` and `AdmittedIdeOperations` callers. Separate short authorization/intent and settlement scopes from runtime capabilities; run focused held-response and membership-race cases. Keep the current coordinator in place.

### Milestone 2 — Extract checkpoint and maintenance phases

Apply the same boundary to manual/automatic checkpoint, source/snapshot capabilities and clean retirement. Preserve exact receipt inspection and generation/intent guards; run focused real-PostgreSQL and controlled-runtime failure cases.

### Milestone 3 — Validate the prerequisite boundary

Review every changed caller for captured DB-backed objects, re-run affected suites and final deterministic gate, update active SQL-lifetime documentation and record the exact seam consumed by 496/497. Do not implement 496 admission transitions here.

## Removal and documentation

- Remove obsolete long-scope wrappers and captured DB-backed operation capabilities created solely for the old operation lifetime; retain the actual coordinator code and binding until 496.
- Map prior checkpoint, source, authorization and retirement assertions to their new phase owners; keep release intent and unknown-outcome evidence.
- Update [architecture](../docs/architecture.md) and [code architecture](../docs/code-architecture.md) for implemented phase/lifetime changes, plus other active owners actually affected. Do not describe the planned ProjectSandbox admission as current behavior.

## Verification

| Gate | Exact command / target / prerequisites | Required evidence and timing |
| --- | --- | --- |
| Focused behavior | From repo root, `corepack pnpm --filter @vibeeasy/platform test:integration tests/integration/ide-admission.integration.test.ts tests/integration/git-checkpoint.integration.test.ts tests/integration/ide-edit.integration.test.ts` and `corepack pnpm --filter @vibeeasy/platform test:runtime:sandbox:db tests/runtime/native/checkpoint-continuity.runtime.test.ts`; add selectors for the new held-response/stale-guard cases at their actual discovered paths. | Real PostgreSQL fixture and native runtime prerequisites per [testing](../docs/testing.md). Confirm nonzero discovery, client closure while a response is held, stale guard, reconciliation and current admission behavior during implementation. |
| Affected boundaries | `corepack pnpm --filter @vibeeasy/platform typecheck` and `corepack pnpm docs:check`, plus actual affected runtime suite selectors. | After implementation; preserve existing assertions. Confirm scripts before invocation. |
| Final deterministic | `corepack pnpm check` from repo root. | Fresh run on final candidate; all required parts pass. |
| External acceptance | 490 owns source/release integration; 504 owns hosted execution/recovery. | Record as delegated, never as passed by local proof. |

Follow [debugging](../docs/debugging.md): preserve first failure, test a falsifiable hypothesis, avoid blind retries or timeout increases, and remove owned probes before final proof. Required failed/unavailable checks block completion.

## Completion and delivery

Follow [delivery](../docs/task-authoring.md#completion-and-git-delivery). Commit only this task's owned implementation/evidence with exact subject `530-short-workspace-database-phases`, push to established upstream and verify remote inclusion. Mark this task complete and advance the queue only after all owned criteria pass; then 496 may resume. No deployment or provider reset is authorized here.

## Completion record

Record start state, actual caller inventory, AC-to-test results, connection/guard/receipt evidence, exact candidate and commands, docs/removal mapping, residues, open questions and verified delivery. No implementation, tests or external proof are claimed by this specification.
