# Task 30 — Closed-Beta Quotas and Guardrails — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original Task 30 mixed policy/config, project creation races, browser-session limits, deployment concurrency, workspace execution bounds, browser/code result bounds, provider timeout policy, and development DB snapshot limits. Those are separate execution units.

## Goal

Bound closed-beta cost and runaway-agent risk with conservative typed limits enforced by the domain that owns each expensive operation.

## Locked product invariants

```text
- beta limits are safety guardrails, not billing/entitlements;
- tunable limits have one typed/validated source of truth;
- provider-cost limits are enforced before provider side effects where practical;
- race-sensitive limits use durable transactional state;
- output/time truncation is explicit, never silent;
- workspace exec timeout preserves unknown-outcome semantics;
- browser/code outputs remain bounded at the application/public contract;
- Task-36 snapshot size/export/import/transfer limits use the same central policy;
- Task-106 snapshot retention cleanup enforces configured retained-count/age policy without deleting the only known-good checkpoint state;
- expected guardrail denials are not noisy platform defects;
- no generic rate-plan/feature-flag framework.
```

## Executable child tasks

1. [`78-beta-quota-policy-foundation.md`](78-beta-quota-policy-foundation.md) — central typed beta-limit policy.
2. [`79-project-creation-quota.md`](79-project-creation-quota.md) — race-safe project cap before GitHub provisioning.
3. [`80-browser-session-quota.md`](80-browser-session-quota.md) — active Browser Run session cap after Task 71 exists.
4. [`81-deployment-concurrency-quota.md`](81-deployment-concurrency-quota.md) — queued/executing deployment cap after durable deployment orchestration exists.
5. [`82-workspace-execution-and-output-bounds.md`](82-workspace-execution-and-output-bounds.md) — command/log duration/output limits with truthful unknown outcomes.
6. [`83-browser-code-result-bounds.md`](83-browser-code-result-bounds.md) — central bounds across implemented browser/code observation surfaces.

Snapshot **size/time/transfer** bounds from this parent are enforced by Tasks 85–87 using Task 78's policy. Snapshot **retained-count/age** policy is executed by Task 106 during maintenance rather than duplicated into a generic quota task.

## Parent completion condition

Task 30 is complete when Tasks 78–83 are complete, Tasks 85–87 enforce snapshot size/time/transfer bounds, and Task 106 enforces configured snapshot retention without violating recoverability.

Do not implement this parent directly.