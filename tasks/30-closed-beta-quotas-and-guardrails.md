# Task 30 — Closed-Beta Quotas and Guardrails — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original Task 30 mixed policy/config, project creation races, browser-session limits, deployment concurrency, workspace execution bounds, browser/code result bounds, provider timeout policy, and development DB snapshot limits. Those are separate execution units.

## Goal

Bound closed-beta cost and runaway-agent risk with conservative typed product limits enforced by the domain that owns each expensive operation.

## Locked product invariants

```text
- beta limits are product safety guardrails, not billing/entitlements;
- provider/account quotas are external ceilings, not VibeEasy beta defaults; VibeEasy limits should normally sit below them and remain independently tunable;
- tunable limits have one typed/validated source of truth with cross-field validation;
- provider-cost limits are claimed/enforced before provider side effects where practical;
- race-sensitive distributed limits use real durable atomic claims/locks/constraints/serialization, never SELECT COUNT → create under ordinary isolation;
- in-memory counters/mutexes are insufficient for globally distributed provider-resource limits;
- denied quota claim produces no provider side effect;
- retry/recovery paths consume one absolute operation deadline rather than resetting a fresh timeout on every attempt;
- output/result bounds are enforced at/before the expensive collection layer where practical, not only after unbounded data reaches MCP/HTTP;
- byte/line/count bounds are explicit and truncation/continuation is never silent;
- workspace exec timeout preserves unknown-outcome semantics for possible side effects;
- browser provider-expired/stale sessions are reconciled before treating local rows as active quota forever;
- browser/code outputs remain bounded at the application/public contract;
- deployment retry of the same durable intent does not consume a second queue/concurrency slot;
- Task-36 snapshot size/export/import/transfer limits use the same central policy;
- Task-106 snapshot retention cleanup enforces configured retained-count/age policy without deleting the current/only known-good checkpoint state;
- expected guardrail denials are canonical expected outcomes, not noisy platform defects;
- no generic rate-plan/feature-flag/billing framework.
```

## Executable child tasks

1. [`78-beta-quota-policy-foundation.md`](78-beta-quota-policy-foundation.md) — central typed beta-limit policy based on product safety, with provider limits researched only as external ceilings.
2. [`79-project-creation-quota.md`](79-project-creation-quota.md) — atomic/race-safe project cap before GitHub provisioning; no count-then-insert shortcut.
3. [`80-browser-session-quota.md`](80-browser-session-quota.md) — provider-aware active Browser Run session cap after Task 71 exists, reconciling stale/expired sessions.
4. [`81-deployment-concurrency-quota.md`](81-deployment-concurrency-quota.md) — durable queued/executing deployment claim after orchestration exists; same-intent retry is not a new slot.
5. [`82-workspace-execution-and-output-bounds.md`](82-workspace-execution-and-output-bounds.md) — absolute command deadlines + lowest-practical-layer output/log bounds with truthful unknown outcomes.
6. [`83-browser-code-result-bounds.md`](83-browser-code-result-bounds.md) — central application-level bounds across implemented browser/code observation surfaces.

Snapshot **size/time/transfer** bounds from this parent are enforced by Tasks 85–87 using Task 78's policy. Snapshot **retained-count/age** policy is executed by Task 106 during maintenance rather than duplicated into a generic quota task.

## Parent completion condition

Task 30 is complete when Tasks 78–83 are complete, Tasks 85–87 enforce snapshot size/time/transfer bounds, and Task 106 enforces configured snapshot retention without violating recoverability.

Do not implement this parent directly.