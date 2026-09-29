# Task 76 — TypeScript Definition and References

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: expose bounded semantic definition/reference lookup on top of the Task-75 TypeScript runtime.

```text
- protocol/service/MCP for definition + references only
- <=2 milestones
- one semantic completeness/location failure model
- no diagnostics synchronization work
```

## Goal

Add `code.definition` and `code.references` that return truthful bounded Project-workspace-owned semantic locations without source bodies, absolute dependency paths, or provider/LSP internals.

## Why now / dependency

Depends on Task 75. Task 77 adds explicit edit/diagnostic synchronization separately.

## Required context

Read:

```text
tasks/29-typescript-code-intelligence.md
tasks/75-typescript-semantic-runtime-and-outline.md
tasks/TEMPLATE.md engineering-quality gate
docs/project-vocabulary.md
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
current Task-75 semantic runtime/service
packages/contracts code schemas
```

## Current implementation / starting map

Reuse Task-75 runtime/session, exact TypeScript-version selection, project-loading barrier, `/workspace/project` path containment, process recovery, and bounded-result conventions.

Do not add a second language-server client or direct tsserver subprocess just for references.

## Current upstream research — revalidate before implementation

Current TypeScript/language-server behavior relevant to completeness:

```text
- definition/references are semantic tsserver operations, not text search;
- TypeScript project loading is asynchronous;
- current `typescript-language-server` exposes project-loading progress derived from tsserver `projectLoadingStart` / `projectLoadingFinish`;
- maintainers have documented that early reference/workspace queries can return incomplete results while a project is still loading;
- definition/reference locations may legitimately point outside the generated application's workspace (TypeScript libs, `node_modules`, generated declaration sources);
- tsserver/LSP reference operations normally compute a complete result set rather than provider-level cursor pagination.
```

Authoritative references to re-check:

```text
TypeScript `src/server/protocol.ts` for Definition/References responses
current typescript-language-server project-loading/progress behavior
Task-75 chosen adapter's pinned types/source
```

## Locked decisions / invariants

```text
- results are semantic; grep/ripgrep/textual fallback must never be labeled `code.definition` or `code.references`;
- every query uses the exact Task-75 Project workspace generation and readiness barrier;
- input position uses one canonical workspace-relative path + line/column convention from @vibeeasy/contracts;
- returned editable locations are Project-workspace-relative only;
- dependency/lib/outside-workspace locations are filtered/represented as omitted metadata, never exposed as absolute paths or silently rewritten under the workspace;
- zero, one, or multiple definitions are represented truthfully;
- references output is bounded and continuation semantics are truthful;
- public pagination does not falsely imply the underlying tsserver computation is provider-paginated;
- provider computation has a bounded deadline and the workspace/project guardrails from Task 83 may later add stronger project-size limits;
- source bodies/excerpts are not returned by default;
- source-derived symbol names/text remain untrusted result data;
- both tools are READ operations with safe retry only when semantic runtime outcome is definitive.
```

## Implementation decisions still open

```text
- exact 1-based/0-based wire convention, consistent with existing VibeEasy source ranges (provider conversions stay adapter-internal);
- exact response metadata for omitted external locations (`external_omitted` count/boolean or equivalent);
- whether beta needs continuation at all after measuring the bounded result contract; default to one-call bounded results with explicit `truncated` metadata unless real AX evidence requires server-side continuation;
- exact provider request deadline/default/max public result count.
```

## Scope

### Expected to change

```text
protocol semantic schemas
IDE semantic service/runtime adapter methods
MCP tool registration/manifest
focused definition/reference tests
```

### Do not change in this task

```text
semantic runtime process ownership/version selection
code.diagnostics
workspace.edit/write public semantics
multi-language support
source-search fallback
```

## External research questions

Before coding verify in the Task-75 chosen adapter:

```text
1. What exact request proves project loading has finished before references/definition are treated as complete?
2. Does the specific query require the target document to be opened/synchronized, and how can it be opened/closed without leaving a stale synthetic buffer before Task 77?
3. What definition/reference response forms can point outside root (URI, file path, source map) and how are they normalized safely?
4. Does the provider expose cancellation/deadline support for large reference computations?
5. If references are returned only as one complete list, what bounded continuation/cache design avoids returning an unbounded public payload without pretending provider computation itself is paginated?
```

## Engineering proof obligations

Prove:

```text
- first query on a cold semantic runtime waits for actual project readiness and does not return the known incomplete early reference subset;
- a target file is synchronized/opened as required by the provider and does not remain as an untracked stale in-memory version after the request;
- import alias/re-export/barrel paths resolve semantically;
- textual false positives in comments/strings/unrelated identifiers are excluded;
- all returned locations are verified descendants of `/workspace/project` before relativization;
- dependency/lib locations never leak `/workspace/project/node_modules`, TypeScript installation paths, file:// URIs, or host/container paths;
- large reference results are bounded in public output; beta may return an explicit `truncated` result without continuation because tsserver computes the semantic set atomically anyway;
- if continuation is introduced from real need, its token is bound to Project + semantic/workspace generation + query identity and stale/mismatched continuation cannot return a different query/session's data;
- provider timeout/process restart returns a canonical unavailable/retry classification instead of partial references mislabeled as complete.
```

# Implementation playbook

## Milestone 1 — definition normalization

### Deliverable

`code.definition` accepts one canonical source position and returns bounded Project-workspace-owned definition locations plus truthful external-omission metadata when applicable.

### Implementation direction

Convert VibeEasy position → provider position only inside adapter. Wait for project readiness. If provider requires `didOpen`/open, supply current file content and close/reconcile according to Task-75 lifecycle so no stale synthetic buffer remains. Normalize zero/one/multiple locations without arbitrary first-match selection.

### Validate before continuing

Fixtures cover local symbol, import alias, re-export/barrel, merged declarations, built-in/dependency-only definition, zero definition, and outside-root malicious path.

**Gate:** no absolute/external path leakage before references work.

## Milestone 2 — bounded references

### Deliverable

`code.references` returns semantic Project-workspace-owned references with explicit bound/truncation/continuation semantics.

### Implementation direction

Use the provider's semantic References operation only. Set a bounded request deadline/cancellation. Normalize/filter as locations are processed. If the provider returns the whole set atomically, make the public result bounded and describe provider-computation cost honestly; do not claim DB-style pagination at the semantic engine. Prefer `{ locations, truncated, external_omitted }` for beta. Add cached continuation only if concrete AX/product evidence shows the configured bound is insufficient.

### Validate before continuing

Fixtures include many references, comments/string false positives, external declaration references, cold-start readiness, timeout/process-loss, cursor mismatch, and repeated page traversal where applicable.

# Prohibited shortcuts specific to this task

```text
- ripgrep/regex fallback under semantic tool names;
- arbitrary `sleep` before first reference request;
- returning the first definition when multiple exist;
- `path.replace("/workspace/project/", "")` without real root-containment validation;
- reintroducing `/workspace/project` as an alias/root;
- exposing node_modules/lib/file:// paths because "they are useful";
- collecting a huge provider response and returning all of it;
- speculative server-side pagination/cache machinery solely for symmetry; if a continuation cursor is later added, it cannot be a plain mutable array offset without Project/query/generation binding;
- treating provider timeout/partial response as a complete empty result.
```

# Failure / recovery cases to implement

```text
project still loading
zero/multiple definitions
outside-workspace provider location
provider dependency-only location
large reference set
reference request timeout/cancel
stale semantic process/generation
stale/mismatched continuation
```

# Tests

```text
cold project readiness before result
import/alias/re-export definition
multiple-definition truthfulness
semantic references exclude textual false positives
external locations omitted without absolute-path leak
bounded result/continuation behavior
Project/query/generation cursor binding
workspace-relative paths
READ annotations/retry semantics
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check
```

# Documentation impact

Update agent-interface/architecture docs for semantic-location/external-omission/continuation semantics if durable public behavior changes.

# Acceptance criteria

- [x] definition returns truthful bounded semantic Project-workspace locations;
- [x] first/cold semantic queries wait for real project readiness;
- [x] references are semantic, publicly bounded, and have truthful continuation/truncation semantics;
- [x] `/workspace/project` containment is enforced before public relativization;
- [x] external/dependency locations never leak absolute/provider paths;
- [x] no source bodies/provider IDs/URIs leak;
- [x] tools reuse Task-75 runtime and READ metadata;
- [x] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when definition/references are stable; do not add diagnostics or rename/completion.

# Non-goals

```text
- No diagnostics.
- No semantic rename.
- No grep fallback presented as semantic data.
- No dependency-source editing/navigation product yet.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- cold-project completeness barrier:
- path/external-location containment:
- reference bound/continuation model:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```

## Completion evidence (2026-09-29)

Implemented: REST/MCP `code.definition` and `code.references` reuse the Task-75 leased semantic process. Locations use one-based positions, a 200-item public cap, `truncated`, and `external_omitted`; no cursor is exposed because the language server computes one full result.

Engineering evidence:
- Cold-project completeness barrier: each query opens the current target source, waits for the existing TypeScript project-loading progress barrier, issues a semantic LSP request with the configured deadline, and closes the document. The local pinned-image smoke passed on the first request.
- Path/external-location containment: each returned file URI is decoded and canonicalized with `realpath` before relativization; outside-root and `node_modules` locations are omitted. The Worker independently validates normalized workspace-relative paths and rejects escaped provider data.
- Reference bound/continuation model: the bridge normalizes at most 200 public locations from a bounded provider frame and reports `truncated` when more in-root locations exist. No continuation is advertised.

Research: Checked TypeScript `src/server/protocol.ts`, the LSP specification, and the TypeScript language-server maintainer's project-loading discussion against the pinned 6.0.1 bridge. Definition/references are semantic requests; project-loading progress can recur, and LSP location results include external file URIs. The current bridge uses `useSyntaxServer: never` and closes each synthetic document after the request.

Tests: `corepack pnpm check` passed, including 256 Platform unit tests, 20 runtime tests, 98 Platform integration tests, architecture/AX checks, lint, docs, config scan, and Sandbox version parity. Focused normalization tests cover multiple Location/LocationLink results, external and symlink omission, malformed ranges, and truncation. Local pinned-image smoke returned a definition and five references for a starter symbol, and omitted a dependency-only definition.

Failure/recovery evidence: semantic request timeout terminates the language-server process and returns canonical workspace unavailability; adapter tests reject escaped provider locations. The existing Task-75 runtime tests cover process replacement and physical-generation recovery.

Provider/cloud/AX evidence: rebuilt and queried the local Sandbox image with TypeScript 5.9.3 from the starter; MCP contract/AX integration passed. Real Cloudflare Sandbox acceptance was not run because cloud fixture configuration is unavailable.

Docs impact: updated `docs/agent-interface.md`, `docs/architecture.md`, and `docs/configuration.md` for location, omission, truncation, and deadline semantics.

Deviations from task: no continuation cursor was added, per the task's one-call beta default.

Follow-ups intentionally not done: diagnostics and edit synchronization remain Task 77; stronger project-size limits remain Task 83.

Task 145 supersedes the original leased-progress-barrier wording above: definition and references now synchronize the Project generation through a project-info response and use short service generation fences.
