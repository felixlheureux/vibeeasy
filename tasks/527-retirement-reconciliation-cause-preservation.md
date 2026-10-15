# Task 527 — Preserve Retirement Failure Through Receipt Inspection

**Task contract:** 2
**Kind:** implementation
**Status:** planned
**Priority:** P0
**Depends on:** [452](452-checkpoint-recovery-cause-preservation.md)
**Open questions:** none

## Goal

Preserve the failed native retirement call and a subsequent failed receipt inspection in one useful diagnostic graph. This is a required correction discovered by [470](470-remaining-error-visibility-acceptance.md), not permission to redesign retirement.

## Scope

Change `CloudflareWorkspaceComputeControl.retire` in `apps/platform/src/sandbox/runtime.ts` and its existing `runtime.test.ts` owner. Update the operator explanation in `docs/beta-defect-runbook.md` if necessary. No native receiver, lease, destruction, autosave, provider retry or database change. Local implementation ships with the final development candidate accepted by 470; production is excluded.

## Starting map and required context

Read [AGENTS.md](../AGENTS.md), [the documentation map](../docs/README.md), [debugging](../docs/debugging.md), [code architecture](../docs/code-architecture.md), [testing](../docs/testing.md), [449](449-remaining-error-visibility-plan.md) and 470's failed audit. Follow `retire` through the initial receipt inspection, one `perform(token, "retireIdleCompute", [intentId])`, then read-only reconciliation. Reuse adjacent reconciliation cause-preservation patterns in `apps/platform/src/sandbox/ide-runtime.ts` and existing private error projection. Preserve completed 452's native-receiver proof.

### Ownership and later redesign

[452](452-checkpoint-recovery-cause-preservation.md)'s 452-G ledger proves the native receiver `ProjectSandbox.retireIdleCompute`, including destruction/inspection/receipt persistence. This task closes the separate **caller** catch in `CloudflareWorkspaceComputeControl.retire`; its regression must exercise that actual control. [451](451-lease-settlement-cause-preservation.md) owns lease/effect settlement and [454](454-maintenance-failure-scheduling.md) owns retry scheduling; neither is reopened here.

[487](487-source-flush-before-idle-retirement.md) carries the retained dual-failure/no-replay invariant into the replacement lifecycle owner; [517](517-shared-backend-diagnostic-primitives.md) preserves its projection and [525](525-backend-simplification-acceptance.md) accepts the final backend. These handoffs do not require retaining obsolete runtime code. 470 is the acceptance consumer, not a prerequisite of this fix.

## Decisions and invariants

An RPC failure can follow physical completion. A receipt can establish the existing retirement outcome; an unavailable receipt establishes no new state. Never replay `perform`, destroy compute, clear a fence, or report retirement success merely because inspection failed. Keep the native failure primary and label the independent inspection failure. Preserve original error identities internally and use existing targeted redaction at diagnostic boundaries. Do not add capture at every hop or expose token/intent/provider identities publicly. Routine aggregate representation and focused case organization are delegated to the implementer.

## Behavior and acceptance

- [ ] AC1: Failed native call plus failed receipt inspection preserves both useful causes, their roles and phase through the existing private diagnostic projection.
- [ ] AC2: Failed call plus confirmed receipt returns that exact outcome; failed call plus absent receipt retains the original error.
- [ ] AC3: Initial inspection failure prevents native admission; every post-call failure uses exactly one native call and read-only inspection, without destruction or retry.
- [ ] AC4: Positive cause assertions and negative secret-canary assertions pass with the existing neighboring runtime cases.

| Scenario | Proof owner |
| --- | --- |
| Native reply lost; second inspection rejects | `src/sandbox/runtime.test.ts`, actual `CloudflareWorkspaceComputeControl` and private error projection |
| Existing, absent and confirmed receipts; first inspection rejects | Same owner; exact inspection/perform counts and unchanged outcome |

## Implementation plan

### Milestone 1 — Preserve both failures at the caller reconciliation boundary

Add the failing dual-error case to the existing runtime suite. Correct only the post-call inspection seam, then prove confirmed/absent/failed inspection behavior, positive retained messages, redaction and one-call admission. Compare the diff against the invariants before final checks.

## Removal and documentation

Remove the masking catch behavior without a compatibility branch. Retain existing receipt and admission tests. Update the runbook only for the implemented interpretation; 470 owns matched hosted evidence. No configuration or provider contract changes are expected.

## Verification

| Gate | Command / owner |
| --- | --- |
| Focused | `corepack pnpm --filter @vibeeasy/platform exec vitest run --config vitest.config.ts src/sandbox/runtime.test.ts` |
| Affected | `corepack pnpm check:architecture` and `corepack pnpm docs:check` |
| Final deterministic | Fresh `corepack pnpm check` on the clean candidate |
| Hosted | 470-A/B: retrieve matching native/caller evidence and prove retained retirement state on its final deployed candidate |

No skipped or zero-selected check passes. No provider call is needed to reproduce JavaScript catch precedence.

## Completion and delivery

Follow [task delivery](../docs/task-authoring.md#completion-and-git-delivery). Preserve concurrent work, use the established target, commit as `527-retirement-reconciliation-cause-preservation`, push and verify remote inclusion. Remove this active queue row only after owned criteria pass; return to the queue without claiming 470 accepted.

## Completion record

Planned from 470's 2026-10-15 audit of `74e94991723dfe57070553e43a2d30e344aa5d2c`. A Node24/tsx probe instantiated the actual control with a narrow owned stub: first inspection returned null, `perform` threw `470 native retirement response lost`, second inspection threw `470 retirement receipt inspection unavailable`. Observed final error was exactly the secondary error, with no primary cause; two inspections and one perform. No actual compute/provider resources or files were mutated. Implementation and all gates above remain unrun for this task.
