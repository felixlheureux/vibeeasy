# Task 29 — TypeScript Code Intelligence — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original Task 29 combined semantic runtime lifecycle, outline, definition, references, diagnostics, synchronization, provider pinning, and real-Sandbox acceptance. Those are separate executable tasks.

## Goal

Add a small TypeScript-only semantic layer that augments Unix tooling with context-efficient symbol/diagnostic operations while being explicit about project-load readiness and post-edit freshness.

## Locked product invariants

```text
- TypeScript-only beta support;
- semantic runtime belongs to Headless IDE domain;
- use a pinned standard TypeScript/tsserver/language-server path rather than custom semantic analysis;
- provider/LSP details stay behind a narrow runtime port;
- semantic state is warm but disposable/reconstructable;
- shell remains the general-purpose coding/search tool;
- results are workspace-relative, bounded, provider-neutral, and source-derived/untrusted;
- no giant source bodies in semantic results;
- first semantic/reference query may not claim completeness before the TypeScript project reports/establishes load readiness; use an actual readiness/progress barrier, not arbitrary sleeps;
- definitions into node_modules/lib/external files follow an explicit public policy and never leak absolute Sandbox/provider paths by accident;
- acknowledged source edits synchronize semantic state through an explicit barrier;
- current language-server `publishDiagnostics` arrival without a trustworthy document version is not by itself proof the diagnostics describe the newest edit;
- post-edit diagnostics must use a request/response or equivalent freshness mechanism tied to synchronized current semantic state, or report staleness/failure truthfully;
- no multi-language framework, completion, hover, rename, or AST database in beta.
```

## Executable child tasks

1. [`75-typescript-semantic-runtime-and-outline.md`](75-typescript-semantic-runtime-and-outline.md) — pinned warm semantic runtime + project-load readiness + bounded outline.
2. [`76-typescript-definition-and-references.md`](76-typescript-definition-and-references.md) — bounded semantic definition/reference lookup after project readiness, with explicit external-location policy.
3. [`77-typescript-diagnostics-and-edit-synchronization.md`](77-typescript-diagnostics-and-edit-synchronization.md) — diagnostics scopes + explicit post-edit synchronization/freshness mechanism that does not assume unversioned push diagnostics are current.

## Parent completion condition

Task 29 is complete when Tasks 75–77 are complete and the TypeScript semantic layer is bounded, project-ready before completeness claims, post-edit fresh or explicitly stale, recoverable, and clearly complementary to Unix tools.

Do not implement this parent directly.