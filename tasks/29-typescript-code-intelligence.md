# Task 29 — TypeScript Code Intelligence — Parent Plan

**Priority:** P0

> **Parent plan — do not assign directly.**
>
> The original Task 29 combined semantic runtime lifecycle, outline, definition, references, diagnostics, synchronization, provider pinning, and real-Sandbox acceptance. Those are separate executable tasks.

## Goal

Add a small provider-neutral code-intelligence surface with a single TypeScript implementation that augments Unix tooling with context-efficient symbol/diagnostic operations while being explicit about project-load readiness and post-edit freshness.

## Locked product invariants

```text
- beta support is implemented only for the TypeScript language-service family (`.ts`, `.tsx`, `.js`, `.jsx`, plus relevant `tsconfig.json` / `jsconfig.json` project files);
- public `code.*` contracts are language/provider-neutral and do not require a caller-supplied language selector;
- code-intelligence runtime belongs to the Headless IDE domain and is a separate narrow capability from the physical `WorkspaceRuntime`;
- there is one TypeScript implementation in beta; do not add a language registry/plugin/factory framework;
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
- no multi-language framework, language registry, completion, hover, rename, or AST database in beta.
```

## Executable child tasks

1. [`75-typescript-semantic-runtime-and-outline.md`](75-typescript-semantic-runtime-and-outline.md) — IDE-owned provider-neutral code-intelligence runtime boundary + one pinned TypeScript implementation + project-load readiness + bounded outline.
2. [`76-typescript-definition-and-references.md`](76-typescript-definition-and-references.md) — bounded semantic definition/reference lookup after project readiness, with explicit external-location policy.
3. [`77-typescript-diagnostics-and-edit-synchronization.md`](77-typescript-diagnostics-and-edit-synchronization.md) — diagnostics scopes + explicit post-edit synchronization/freshness mechanism that does not assume unversioned push diagnostics are current.
4. [`145-code-intelligence-generation-synchronization-hardening.md`](145-code-intelligence-generation-synchronization-hardening.md) — Phase-G completion hardening: generation synchronization for all semantic reads, race-free reload readiness, short generation fencing, and resolved runtime-config propagation.
5. [`83-browser-code-result-bounds.md`](83-browser-code-result-bounds.md) — central Browser/code result bounds.
6. [`150-typescript-project-load-readiness-barrier.md`](150-typescript-project-load-readiness-barrier.md) — real-cloud follow-up: prove project-load completion with a race-safe readiness barrier before semantic generation advances.
7. [`151-dev-server-readiness-failure-evidence.md`](151-dev-server-readiness-failure-evidence.md) — real-cloud prerequisite: preserve/classify generated-app readiness failures instead of collapsing them to opaque internal errors.
8. [`153-git-workspace-hydration-timeout-and-recovery.md`](153-git-workspace-hydration-timeout-and-recovery.md) — real-cloud prerequisite: exact Git command diagnostics, enclosing deadline integration, interrupted-clone recovery, and repeated cold hydration proof.
9. [`146-code-intelligence-cloud-acceptance.md`](146-code-intelligence-cloud-acceptance.md) — focused deployed-path acceptance for synchronization, truncation/bounds, and Browser gap semantics.

## Parent completion condition

Task 29 is complete when Tasks 75–77, Task 145, Task 83, Tasks 150–151, Task 153, and Task 146 are complete and the TypeScript semantic layer is bounded, project-ready before completeness claims, generation-synchronized for every semantic read, post-edit fresh or explicitly stale, recoverable, and proven through the deployed cloud path.

Do not implement this parent directly.