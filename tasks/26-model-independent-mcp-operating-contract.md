# Task 26 — Model-Independent MCP Operating Contract — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original file combined standards research, server instructions, tool-local wording/results, scope review, protocol acceptance, AX comparison, and docs. Those are separate reviewable outcomes.

## Goal

Make VibeEasy understandable and safely operable from the public modern MCP contract itself without a hidden VibeEasy-owned system prompt or vendor-specific workflow logic.

## Locked product invariants

```text
- VibeEasy's public MCP endpoint follows the final modern 2026-07-28 profile used by the pinned SDK;
- legacy initialize/initialized/session assumptions are not reintroduced into the modern-only platform handler;
- cross-tool instructions are advertised through the current standard discovery mechanism (`server/discover` in the pinned profile);
- server instructions contain only stable cross-tool workflow guidance;
- tool descriptions contain only operation-local guidance;
- schemas/results/errors/effect/retry metadata carry authoritative machine-readable facts;
- auth/workspace/provider/internal values are derived server-side where possible;
- app_id remains explicit after project selection;
- security/correctness does not rely on model compliance with prose;
- untrusted source/browser/log/runtime content is never interpolated into trusted server instructions/control metadata;
- shell remains the general coding tool;
- no vendor-specific instruction fork;
- no local/external LLM execution is required for deterministic acceptance;
- Task 36 durability is taught only after it is actually implemented.
```

## Executable child tasks

1. [`64-mcp-server-operating-instructions.md`](64-mcp-server-operating-instructions.md) — concise modern standard server instructions + context baseline through `server/discover`.
2. [`65-agent-tool-description-and-result-cleanup.md`](65-agent-tool-description-and-result-cleanup.md) — Apps/Workspace tool-local wording/results/effect/retry cleanup against actual service semantics.
3. [`66-mcp-operating-contract-regression.md`](66-mcp-operating-contract-regression.md) — actual modern-handler protocol regression + deterministic AX/context checks.

## Parent completion condition

Task 26 is complete when Tasks 64–66 are green and the deployed modern MCP handler exposes a concise model-neutral operating contract without internal/provider coaching or legacy lifecycle assumptions.

Do not implement this parent directly.