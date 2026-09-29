# Task 75 — TypeScript Code-Intelligence Runtime and Outline

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: establish the IDE-owned provider-neutral code-intelligence runtime boundary with one TypeScript implementation and expose bounded `code.outline` as the first semantic capability.

```text
- IDE code-intelligence runtime port + pinned TypeScript semantic process + outline tool
- <=3 milestones
- one runtime/project-readiness failure model
- no references/diagnostics implementation
```

## Goal

Make one warm, disposable TypeScript implementation available behind a provider-neutral IDE code-intelligence runtime port per live Project workspace and expose bounded workspace-relative symbol outlines without source bodies or provider/LSP internals.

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
→ narrow IDE-owned `CodeIntelligenceRuntime`-style port with provider-neutral VibeEasy types
→ single TypeScript implementation in the Sandbox adapter
→ pinned `typescript-language-server` process using the Project-local TypeScript semantic engine
→ tool installed/pinned in the Sandbox image or immutable runtime toolchain

`WorkspaceRuntime` remains the physical development-workspace/files/process capability. Do not add TypeScript/LSP methods to it and do not make the code-intelligence port a raw generic `request(method, params)` escape hatch.
```

Do not run a language server inside the control-plane Worker and do not call LSP/tsserver directly from MCP handlers.

## Current upstream research — revalidate before implementation

Current TypeScript ecosystem behavior relevant to VibeEasy:

```text
- `tsserver` remains TypeScript's canonical editor/IDE semantic server;
- `typescript-language-server` is an LSP adapter over tsserver, not an independent semantic engine;
- current pinned adapter choice for this task is `typescript-language-server` **6.0.1**; its package requires Node >=22.22.2 and the current Sandbox image is Node 24.21.0;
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

Use pinned `typescript-language-server` 6.0.1 as the adapter over the Project-local TypeScript/tsserver engine. Keep LSP/tsserver details adapter-internal. If revalidation shows 6.0.1 is no longer usable with the pinned VibeEasy runtime, preserve the product invariants and document the narrow version/mechanism deviation rather than switching architecture casually.

## Locked decisions / invariants

```text
- beta support covers the TypeScript language-service family (`.ts`, `.tsx`, `.js`, `.jsx`, plus relevant `tsconfig.json` / `jsconfig.json` project files);
- public `code.*` contracts are provider/language-neutral and infer support from the target path/workspace; do not add a caller-supplied `language` field;
- code-intelligence runtime belongs to the Headless IDE domain but is a separate narrow capability from `WorkspaceRuntime`;
- there is one TypeScript implementation only; do not add a generic language registry/plugin/factory framework;
- MCP/REST/application services never expose LSP/tsserver/provider protocol objects;
- use pinned `typescript-language-server` 6.0.1 over TypeScript's standard semantic engine (`tsserver`);
- the adapter must explicitly select the Project-local TypeScript/tsserver installation when supported and verify the selected source/version; an unrelated bundled/global fallback is not accepted as equivalent semantics;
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
- exact packaging/baking mechanism for pinned `typescript-language-server` 6.0.1 in the Sandbox image/toolchain;
- exact Project-workspace TypeScript selection path and canonical unsupported/unavailable outcome when workspace TypeScript cannot be used;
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
1. Does pinned `typescript-language-server` 6.0.1 remain compatible with the actual Node 24.21.0 Sandbox image and chosen Project-local TypeScript versions?
2. How is the generated-application-local TypeScript/tsserver path selected explicitly, and how is bundled/global fallback or unsupported workspace TypeScript detected?
3. What project-loading/progress signal proves the relevant configured project is ready before complete results are claimed?
4. Does LSP `textDocument/documentSymbol` give the stable outline needed for one file without opening every workspace file manually?
5. How is server shutdown/restart detected and correlated to the current physical Project workspace generation?
```

Record the chosen tool/version/mechanism in the task completion evidence.

## Engineering proof obligations

Prove:

```text
- semantic process runs inside the Project's Sandbox/runtime boundary, not the platform Worker;
- `WorkspaceRuntime` remains free of TypeScript/LSP-specific methods; semantic behavior goes through the separate IDE-owned code-intelligence port;
- public schemas/results contain VibeEasy concepts such as source position/range, symbol, location, diagnostic, readiness/truncation metadata — not LSP request/response types;
- exact semantic adapter version is pinned and the TypeScript engine is deliberately selected from the workspace;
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

One IDE-owned provider-neutral code-intelligence runtime port starts/reuses the pinned TypeScript semantic process in `/workspace/project`, selects the intended Project-local TypeScript version, observes project readiness, and recovers after process/workspace-generation loss.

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
- introduce an alternate Project source root or duplicate source-root constant instead of the canonical `/workspace/project` / `PROJECT_DIR`.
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

- [x] warm disposable TypeScript semantic runtime exists behind an IDE-owned port;
- [x] semantic tool/version selection is deterministic and cannot silently use an unrelated global TypeScript;
- [x] project readiness is event/protocol-driven rather than sleep-driven;
- [x] `code.outline` returns bounded semantic symbols without source bodies/provider internals;
- [x] all source paths are rooted under `/workspace/project` and public paths are workspace-relative;
- [x] runtime recovers after process/physical-workspace loss;
- [x] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when the semantic runtime and outline are stable; do not add references/diagnostics.

# Non-goals

```text
- No multi-language framework, language registry, plugin loader, adapter factory, or generic raw LSP request API.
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

## Completion evidence (2026-09-29)

Implemented: Separate IDE `CodeIntelligenceRuntime`, pinned Sandbox bridge, and REST/MCP `code.outline` with canonical bounded symbols.

Engineering evidence:
- Semantic engine/adapter + pinned version: Docker image installs `typescript-language-server` 6.0.1 on Node 24.21.0; server runs inside the Project Sandbox.
- TypeScript version-selection proof: bridge resolves the Project-local `tsserver.js`, passes it explicitly, and accepts only the matching `$/typescriptVersion` source/version. Local image reported TypeScript 5.9.3 from the canonical starter.
- Project-readiness/restart proof: bridge waits for the language server's project-loading progress; adapter checks generation and health before reuse and restarts an absent/unhealthy process. Unit tests cover warm reuse and physical-generation loss.

Research: Revalidated upstream 6.0.1 release/Node floor, explicit `tsserver.path`, `$/typescriptVersion`, and project-loading progress against official TypeScript language-server sources and the pinned Cloudflare Sandbox preview process API.

Tests: `corepack pnpm check` passed. Built the actual Sandbox image and queried its bridge against the canonical starter; repeated outline returned symbols, a 300-symbol file truncated at 200, and an outside-workspace symlink returned HTTP 400. Real Cloudflare Sandbox smoke was not run because `.env.cloud` is absent.

Failure/recovery evidence: Unit adapter tests cover process reuse, replacement, invalid provider path, and bounded response capture; local image smoke covers version selection, first-query readiness, truncation, and symlink rejection.

Provider/cloud/AX evidence: Local Docker image smoke passed; deterministic AX/MCP contract regression passed in `corepack pnpm check`. Real cloud acceptance remains unrun without cloud configuration.

Docs impact: Updated active architecture, agent-interface, code-architecture, configuration, and local-development docs.

Deviations from task: The preview Sandbox SDK has no process stdin, so a minimal HTTP bridge inside the Sandbox owns the stdio language-server session.

Follow-ups intentionally not done: definitions/references and diagnostics remain Tasks 76–77.

Task 145 supersedes the original progress-only readiness and full-lease wording above: all semantic reads now use a project-info generation barrier and short leases around provider work.
