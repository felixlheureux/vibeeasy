# Task 26 — Model-Independent MCP Operating Contract — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original file combined standards research, server instructions, tool-local wording/results, scope review, protocol acceptance, AX comparison, and docs. Those are separate reviewable outcomes.

## Goal

Make VibeEasy understandable and safely operable from the public MCP contract itself without a hidden VibeEasy-owned system prompt or vendor-specific workflow logic.

## Locked product invariants

```text
- use standard MCP server instructions for cross-tool workflow guidance;
- tool descriptions contain only operation-local guidance;
- schemas/results/errors carry authoritative facts;
- auth/workspace/provider/internal values are derived server-side where possible;
- app_id remains explicit after project selection;
- security/correctness does not rely on model compliance;
- shell remains the general coding tool;
- no vendor-specific instruction fork;
- no local/external LLM execution is required for deterministic acceptance;
- Task 36 durability is taught only after it is actually implemented.
```

## Executable child tasks

1. [`64-mcp-server-operating-instructions.md`](64-mcp-server-operating-instructions.md) — concise standard server instructions + context baseline.
2. [`65-agent-tool-description-and-result-cleanup.md`](65-agent-tool-description-and-result-cleanup.md) — Apps/Workspace tool-local wording/results/effect/retry cleanup.
3. [`66-mcp-operating-contract-regression.md`](66-mcp-operating-contract-regression.md) — actual-handler protocol regression + deterministic AX/context checks.

## Parent completion condition

Task 26 is complete when Tasks 64–66 are green and the deployed MCP handler exposes a concise model-neutral operating contract without internal/provider coaching.

Do not implement this parent directly.