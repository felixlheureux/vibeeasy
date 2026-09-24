# Task 29 — TypeScript Code Intelligence — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original Task 29 combined semantic runtime lifecycle, outline, definition, references, diagnostics, synchronization, provider pinning, and real-Sandbox acceptance. Those are separate executable tasks.

## Goal

Add a small TypeScript-only semantic layer that augments Unix tooling with context-efficient symbol/diagnostic operations.

## Locked product invariants

```text
- TypeScript-only beta support;
- semantic runtime belongs to Headless IDE domain;
- provider/LSP details stay behind a narrow runtime port;
- semantic state is warm but disposable/reconstructable;
- shell remains the general-purpose coding/search tool;
- results are workspace-relative, bounded, provider-neutral, and source-derived/untrusted;
- no giant source bodies in semantic results;
- post-edit diagnostics must not silently return a known older source version as fresh;
- no multi-language framework, completion, hover, rename, or AST database in beta.
```

## Executable child tasks

1. [`75-typescript-semantic-runtime-and-outline.md`](75-typescript-semantic-runtime-and-outline.md) — warm semantic runtime + bounded outline.
2. [`76-typescript-definition-and-references.md`](76-typescript-definition-and-references.md) — bounded semantic definition/reference lookup.
3. [`77-typescript-diagnostics-and-edit-synchronization.md`](77-typescript-diagnostics-and-edit-synchronization.md) — diagnostics scopes + post-edit freshness barrier.

## Parent completion condition

Task 29 is complete when Tasks 75–77 are complete and the TypeScript semantic layer is bounded, current-enough, recoverable, and clearly complementary to Unix tools.

Do not implement this parent directly.