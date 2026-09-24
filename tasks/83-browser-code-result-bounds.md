# Task 83 — Browser and Code Result Bounds

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: enforce the Task-78 configured public result limits across the already-implemented browser-observation and TypeScript semantic surfaces.

```text
- browser inspect/events + code outline/references/diagnostics result limits
- 2 existing read-only domains with the same bounded-result invariant
- <=3 milestones
- no provider/session/runtime redesign
```

## Goal

Make all potentially large Browser and Code observation results explicitly bounded, truncated/cursor-aware, and consistent with the central beta policy.

## Why now / dependency

Depends on Tasks 72, 75–77, and 78. This is intentionally after those tools exist; do not implement speculative bounds before their real result shapes land.

## Required context

Read:

```text
tasks/30-closed-beta-quotas-and-guardrails.md
tasks/72-browser-inspect-and-bounded-events.md
tasks/75-typescript-semantic-runtime-and-outline.md
tasks/76-typescript-definition-and-references.md
tasks/77-typescript-diagnostics-and-edit-synchronization.md
tasks/78-beta-quota-policy-foundation.md
docs/agent-interface.md
```

## Locked decisions / invariants

```text
- limits come from Task-78 policy;
- application/public contract owns bounds, not MCP adapter-only truncation;
- truncation is explicit;
- cursor/continuation is used where result ordering supports it;
- source/DOM/diagnostic content remains untrusted data;
- no provider/internal identifiers appear because of pagination/debugging.
```

## Scope

Expected: browser inspect/event bounds, code outline/reference/diagnostic bounds, focused contract tests. Do not change browser session/interaction or semantic runtime lifecycle.

# Implementation playbook

## Milestone 1 — browser result policy wiring

Apply central event/text/count limits to browser inspect output and prove cursor/truncated semantics remain stable.

**Gate:** noisy-browser fixture stays bounded.

## Milestone 2 — semantic result policy wiring

Apply central symbol/reference/diagnostic count/message limits while preserving continuation metadata and workspace-relative paths.

## Milestone 3 — normalized contract regression

Assert default/max bounds in canonical schemas/tool contract so future adapters cannot silently unbound the surfaces.

# Tests

```text
noisy browser event stream
large outline/reference set
large diagnostics/messages
explicit truncated/next_cursor where applicable
no silent data loss semantics
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check
```

# Acceptance criteria

- [ ] Browser inspect/events obey central bounds;
- [ ] Code outline/references/diagnostics obey central bounds;
- [ ] truncation/continuation is explicit;
- [ ] adapters cannot bypass application-level bounds;
- [ ] `corepack pnpm check` is green.

# Stop condition

Stop when high-volume read-only agent surfaces are bounded; Task-36 snapshot bounds remain owned by Task-36 children.

# Non-goals

```text
- No browser/session quotas.
- No semantic-runtime redesign.
- No development DB snapshot enforcement.
```

# Completion report

Report exactly:

```text
Implemented:
Research:
Tests:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
