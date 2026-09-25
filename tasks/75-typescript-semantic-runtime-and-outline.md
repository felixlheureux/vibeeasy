# Task 75 — TypeScript Semantic Runtime and Outline

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: establish the IDE-owned TypeScript semantic runtime and expose bounded `code.outline` as the first semantic capability.

```text
- IDE semantic runtime port + pinned TypeScript semantic process + outline tool
- <=3 milestones
- one runtime/project-readiness failure model
- no references/diagnostics implementation
```

## Goal

Make one warm, disposable TypeScript semantic runtime available per live Project workspace and expose bounded workspace-relative symbol outlines without source bodies or provider/LSP internals.

## Why now / dependency

Depends on the stable Headless IDE/runtime architecture. Tasks 76–77 build definition/references/diagnostics on this runtime.

## Required context

Read:

```text
tasks/29-typescript-code-intelligence.md
tasks/TEMPLATE.md engineering-quality gate
docs/project-vocabulary.md
docs/agent-interface.md
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/ide/**
apps/platform/src/sandbox/** process/runtime ownership
apps/platform/src/sandbox/processes.ts (`PROJECT_DIR = /workspace/project`)
Docker/Sandbox image tooling + sandbox version lockstep check
canonical starter package.json/tsconfig
```

## Current implementation / starting map

There is no semantic runtime yet. Reuse current architecture:

```text
HeadlessIdeService/application semantics
→ narrow IDE-owned semantic runtime port
→ Project Sandbox provider adapter/process
→ tool installed/pinned in the Sandbox image or immutable runtime toolchain
```

Do not run a language server inside the control-plane Worker and do not call LSP/tsserver directly from MCP handlers.

## Current upstream research — revalidate before implementation

Current TypeScript ecosystem behavior relevant to VibeEasy:

```text
- `tsserver` remains TypeScript's canonical editor/IDE semantic server;
- `typescript-language-server` is an LSP adapter over tsserver, not an independent semantic engine;
- current `typescript-language-server` v6 requires Node >=22.22.2 (VibeEasy image/runtime must be checked, not assumed);
- language-server configuration can explicitly select `tsserver.path` and reports the chosen TypeScript version/source through `$/typescriptVersion`;
- silent fallback to an unrelated global TypeScript version is a known current failure mode and must not define VibeEasy semantics;
- project loading is asynchronous; the server exposes progress derived from TypeScript project-loading events rather than requiring arbitrary sleeps;
- semantic queries can be incomplete while the project is still loading.
```

Authoritative references to re-check:

```text
https://github.com/microsoft/TypeScript/blob/main/src/server/protocol.ts
https://github.com/typescript-language-server/typescript-language-server/releases
https://github.com/typescript-language-server/typescript-language-server/blob/master/docs/configuration.md
https://github.com/typescript-language-server/typescript-language-server/blob/master/README.md
pinned package/source/types chosen for implementation
```

The implementing agent must decide **direct tsserver protocol vs typescript-language-server LSP adapter** from current code/requirements, not memory. Prefer the smallest standard layer that gives reliable project readiness + outline/definition/references/diagnostics for Tasks 75–77 without creating a custom language-server framework.

## Locked decisions / invariants

```text
- TypeScript-only beta support;
- semantic runtime belongs to Headless IDE domain;
- MCP/REST/application services never expose LSP/tsserver/provider protocol objects;
- use TypeScript's standard semantic engine (`tsserver`), directly or through one pinned standard LSP adapter;
- no runtime `npx ...@latest` / global unpinned tool install;
- one semantic process/session is reused while the physical Project workspace generation lives;
- semantic process/version identity is bound to the current Project workspace generation and rebuilt after physical Sandbox replacement;
- prefer the Project workspace's own TypeScript version when supported so semantics match the generated application's compiler/toolchain;
- do not silently fall back to an unrelated global TypeScript when the workspace TypeScript cannot be loaded; return a diagnosable canonical unavailable/unsupported outcome instead unless an explicit pinned fallback policy is documented;
- wait for a real project-ready/loading signal before claiming complete semantic results; no fixed startup sleeps;
- semantic state is disposable/reconstructable and never source of truth;
- all filesystem paths are canonicalized under `/workspace/project` and normalized to workspace-relative public paths;
- source-derived symbol names remain untrusted result data;
- shell remains the default for broad text/file/Git operations;
- language-server logs are off/terse by default and never exposed publicly; verbose tracing is diagnostic-only and bounded/redacted.
```

## Implementation decisions still open

```text
- direct tsserver protocol vs pinned `typescript-language-server` adapter after research;
- exact pinned semantic-tool version and how it is baked into the Sandbox image/toolchain;
- exact Project-workspace TypeScript selection and explicit fallback/unsupported policy;
- exact process/session ownership inside WorkspaceRuntime/Sandbox adapter;
- exact project-ready barrier/events used;
- exact outline symbol kinds/ranges and result bounds.
```

## Scope

### Expected to change

```text
IDE semantic runtime port/service
Sandbox semantic provider adapter/process lifecycle
protocol schemas/tool registration for code.outline
Sandbox image/tool pinning if required
sandbox package/image version checks only if needed by toolchain build
focused semantic runtime/outline tests
```

### Do not change in this task

```text
code.references
code.diagnostics
semantic rename/hover/completion
multi-language abstractions
workspace.edit semantics
```

## External research questions

Before coding answer:

```text
1. Which current standard layer (direct tsserver vs language-server v6) gives the smallest reliable implementation for all planned semantic tools?
2. What exact Node/tool versions are supported by the actual Sandbox image?
3. How is the generated-application-local TypeScript version selected explicitly and how is fallback/unsupported state detected?
4. What project-loading/progress signal proves the relevant configured project is ready before complete results are claimed?
5. Which request (`navtree` or LSP documentSymbol) gives a stable outline for one file without opening every workspace file manually?
6. How is process shutdown/restart detected and correlated to the current physical Project workspace generation?
```

Record the chosen tool/version/mechanism in the task completion evidence.

## Engineering proof obligations

Prove:

```text
- semantic process runs inside the Project's Sandbox/runtime boundary, not the platform Worker;
- exact semantic tool and TypeScript versions are deterministic/pinned or deliberately selected from the workspace;
- server reports/uses the expected Project-workspace TypeScript source/version; wrong/global fallback is detected;
- first outline request waits for project readiness using protocol events/progress, not an arbitrary sleep;
- two outline calls reuse one healthy semantic runtime/process;
- killing the semantic process causes one bounded restart/reinitialize path and the query succeeds or returns canonical unavailable state;
- physical Sandbox replacement cannot reuse stale process/session state from the previous Project workspace generation;
- absolute/outside-workspace paths from provider output are rejected, not trimmed into plausible relative paths;
- outline limits are applied during normalization/tree traversal so a pathological file cannot build an unbounded public result;
- symbol text/comments/source bodies are not logged or copied into telemetry.
```

# Implementation playbook

## Milestone 1 — pinned warm semantic runtime boundary

### Deliverable

One IDE-owned semantic runtime port starts/reuses a deterministic TypeScript semantic process in `/workspace/project`, selects the intended TypeScript version, observes project readiness, and recovers after process/workspace-generation loss.

### Implementation direction

Use explicit argv/cwd/env and existing Sandbox process APIs. Do not depend on shell session state. Bake/pin required tooling rather than downloading it per request. Capture only safe version/lifecycle diagnostics.

### Validate before continuing

Runtime tests prove version selection, project-ready wait, warm reuse, process kill/restart, and stale-generation rejection.

**Gate:** do not implement outline while runtime can silently use wrong TypeScript or return before project readiness.

## Milestone 2 — bounded outline normalization

### Deliverable

A pure-ish normalization layer maps provider/tsserver/LSP symbol output to canonical workspace-relative symbol records.

### Implementation direction

Normalize only stable fields such as path/name/kind/container/range. Use a bounded iterative traversal rather than recursively materializing an arbitrary provider tree. Reject out-of-root URIs/paths. Do not return source bodies/doc comments.

### Validate before continuing

Deterministic fixture covers nested declarations, merged declarations, TSX, Unicode names, large generated symbol trees, and malicious-looking symbol text.

## Milestone 3 — public `code.outline`

### Deliverable

Typed protocol/service/MCP tool authorizes the Project, ensures current workspace/semantic runtime, and returns the bounded outline with READ/safe retry semantics.

### Validate before continuing

Actual service/MCP tests prove authorization, provider-neutral output, bounds/truncation, and canonical errors.

# Prohibited shortcuts specific to this task

```text
- run `npx typescript-language-server@latest` inside each workspace;
- rely on whatever global TypeScript happens to be in PATH;
- arbitrary `sleep(1000)` for project indexing;
- spawn a fresh tsserver/language-server for each tool call;
- run TypeScript compiler APIs in the control-plane Worker over fetched source files;
- implement outline using regex/AST parsing and call it semantic code intelligence;
- expose file:// URIs, absolute paths, tsserver project names, process IDs, or provider protocol payloads;
- recursively materialize an unbounded symbol tree before truncation;
- reintroduce `/workspace/project` or `PROJECT_DIR` for Project source.
```

# Failure / recovery cases to implement

```text
semantic tool missing/mismatched
workspace TypeScript unsupported/missing under chosen policy
project load timeout
language server/tsserver start failure
semantic process dies and restarts
physical Project workspace generation changes
outside-workspace/absolute provider path
large/deep symbol tree
malicious-looking symbol/comment text
```

# Tests

```text
exact TypeScript version/source selection
project-loading barrier, no fixed sleeps
warm process reuse
process-loss + workspace-generation recovery
correct nested symbol ranges/kinds
bounded/truncated tree during normalization
workspace-relative paths only
no source body/provider ID leakage
untrusted strings remain result data
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check:architecture
corepack pnpm check

# explicit real Sandbox semantic-runtime smoke against canonical starter when configured
```

# Documentation impact

Update architecture/local-development/Sandbox-image docs for semantic runtime ownership, exact pinned tooling/version-selection policy, and readiness semantics.

# Acceptance criteria

- [ ] warm disposable TypeScript semantic runtime exists behind an IDE-owned port;
- [ ] semantic tool/version selection is deterministic and cannot silently use an unrelated global TypeScript;
- [ ] project readiness is event/protocol-driven rather than sleep-driven;
- [ ] `code.outline` returns bounded semantic symbols without source bodies/provider internals;
- [ ] all source paths are rooted under `/workspace/project` and public paths are workspace-relative;
- [ ] runtime recovers after process/physical-workspace loss;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when the semantic runtime and outline are stable; do not add references/diagnostics.

# Non-goals

```text
- No multi-language framework.
- No references/diagnostics yet.
- No completion/hover/rename.
- No custom TypeScript parser/indexer.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- semantic engine/adapter + pinned version:
- TypeScript version-selection proof:
- project-readiness/restart proof:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
