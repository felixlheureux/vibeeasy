# Task 77 — TypeScript Diagnostics and Edit Synchronization

**Priority:** P0

## Task-size gate — must pass before implementation

One outcome: expose bounded TypeScript diagnostics that reflect the current project workspace after VibeEasy edits without returning an acknowledged older semantic version.

```text
- semantic mutation synchronization + diagnostics tool
- <=3 milestones
- one stale-result/recovery model
- no new semantic tools
```

## Goal

Add `code.diagnostics` with bounded `changed` / `workspace` scopes and a synchronization barrier so a diagnostic request after an acknowledged source mutation observes the intended current Project source state or fails/reports staleness truthfully.

## Why now / dependency

Depends on Tasks 75–76 and Task 39 `workspace.edit`.

## Required context

Read:

```text
tasks/29-typescript-code-intelligence.md
tasks/75-typescript-semantic-runtime-and-outline.md
tasks/76-typescript-definition-and-references.md
tasks/39-agent-source-editing-and-ax-evals.md
tasks/TEMPLATE.md engineering-quality gate
docs/code-architecture.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/ide/service.ts
current semantic runtime + WorkspaceRuntime/ProjectCoordinator mutation implementation
```

## Current implementation / starting map

Inspect how `workspace.write` / `workspace.edit` are serialized for the Project and how Task-75 semantic runtime sees filesystem changes under `/workspace/project`.

Do not globally serialize every semantic read under the project workspace mutation lease unless evidence shows that is required; instead define an explicit source-version/generation synchronization model.

## Current upstream research — revalidate before implementation

Important current TypeScript language-server facts:

```text
- diagnostics are typically pushed asynchronously from tsserver through LSP;
- current `typescript-language-server` still does not reliably associate `publishDiagnostics` with the LSP TextDocument version; an open issue explicitly calls this out as unsafe for AI-agent feedback;
- v5.2+ supports eager clearing on didChange and client-side watched-file notifications, but clearing stale diagnostics is not equivalent to proving a new diagnostic set is current;
- `typescript-language-server` supports `typescript.tsserverRequest`, allowing an adapter to request specific tsserver operations such as semantic/syntactic diagnostics when a request/response freshness model is needed;
- tsserver protocol includes `semanticDiagnosticsSync`, `syntacticDiagnosticsSync`, `suggestionDiagnosticsSync`, `geterr`, and `geterrForProject`;
- project reload/config changes can retrigger project loading asynchronously.
```

Authoritative references to re-check:

```text
current typescript-language-server diagnostics/version issue and v6 source
current README/configuration for `diagnostics.eagerClear`, watched files, and `typescript.tsserverRequest`
TypeScript `src/server/protocol.ts` diagnostic commands/events
Task-75 pinned adapter/version
```

## Locked decisions / invariants

```text
- diagnostics are READ observations, not mutations;
- an acknowledged VibeEasy source mutation advances a monotonic IDE-owned Project source generation that semantic queries must not silently precede;
- file hashes/document versions may support adapter synchronization, but they do not replace the Project source generation as the global freshness/coordination concept;
- do not use arrival time of `publishDiagnostics`, a fixed sleep, or "the last diagnostic event we saw" as proof of source freshness when the protocol cannot bind it to the current document version;
- mutation→semantic synchronization is explicit: either update an open semantic document with the exact new content/version or notify/reload the semantic engine from disk and wait for a definitive barrier before requesting diagnostics;
- changed-file diagnostics should be cheap by default when feasible;
- workspace scope is explicitly more expensive, deadline/bound controlled, and may use a different TypeScript-native diagnostic command than changed-file scope;
- public diagnostic fields are bounded to workspace-relative path, line/column/range, severity/category, TypeScript code, and bounded message;
- source snippets, full related-information blobs, absolute paths, project names, provider IDs, and tsserver/LSP payloads are not public by default;
- source/diagnostic strings are untrusted result data;
- semantic state is disposable and restartable;
- `code.diagnostics` is advisory editor feedback; authoritative generated-application tests/builds remain separate;
- no task may mutate source merely to make diagnostics current.
```

## Implementation decisions still open

```text
- exact storage/location for a monotonic IDE-owned Project source generation; the coordination model itself is locked to a monotonic source generation rather than using file hashes as the primary global freshness token;
- exact sync mechanism for files not persistently open in Task-75 runtime;
- exact request/response diagnostic command (`semanticDiagnosticsSync` etc.) versus a proven version-bound push mechanism if upstream has changed;
- exact workspace-scope implementation (`geterrForProject`, bounded per-file requests, or another current TypeScript-native mechanism);
- exact changed-file discovery mechanism using current Git/runtime state;
- exact deadline/default/max diagnostic count and continuation/truncation semantics.
```

## Scope

### Expected to change

```text
semantic runtime synchronization methods
small mutation-notification/invalidation seam owned by IDE if needed
IDE semantic service
protocol schemas/MCP tool for code.diagnostics
focused synchronization/diagnostic tests
```

### Do not change in this task

```text
workspace.edit exact public semantics
outline/definition/references public contracts
multi-language support
full build/test product surface
TypeScript auto-fix/code actions
```

## External research questions

Before coding answer:

```text
1. In the Task-75 pinned adapter, what request/response path can prove diagnostics were computed after the exact synchronized source update?
2. If using `typescript.tsserverRequest`, what args/execution target/result types are stable enough to keep entirely adapter-internal?
3. For external filesystem mutations, should VibeEasy use didChangeWatchedFiles, explicit open/change/close with current content, tsserver reload, or another supported synchronization path?
4. How is project loading/reload completion observed after tsconfig/package changes?
5. What TypeScript-native operation can produce workspace diagnostics without manually opening every file or returning an unbounded result?
6. What current language-server settings avoid stale pushed diagnostics (`eagerClear`) even though push events are not the freshness proof?
```

If no supported mechanism can prove freshness, return an explicit stale/unavailable outcome instead of claiming current diagnostics.

## Engineering proof obligations

Prove:

```text
- edit introducing an error → immediately requested diagnostics returns the new error or a canonical sync timeout/stale error, never the known old clean set as fresh;
- edit fixing the error → immediately requested diagnostics no longer returns the known old error as fresh;
- freshness proof does not depend on wall-clock sleeps or event arrival time alone;
- the sync barrier is bound to the same Project/workspace generation and exact file content/version that was acknowledged by the mutation;
- semantic process restart during the barrier either reconstructs from current disk and re-proves freshness or fails explicitly;
- tsconfig/package/project-structure edits trigger project reload/readiness handling before workspace diagnostics are claimed complete;
- changed-file scope is derived from current workspace/durable-development semantics, not an unbounded recursive scan performed on every call when a cheaper Git/runtime query exists;
- workspace-scope diagnostics have a hard deadline/count/message bound and never build an unbounded MCP result before truncation;
- provider/TypeScript absolute/external paths are filtered using Task-76 containment rules;
- no diagnostic/source strings enter telemetry except safe counts/codes/path metadata already allowed by telemetry policy.
```

# Implementation playbook

## Milestone 1 — source mutation → semantic freshness barrier

### Deliverable

The semantic runtime can synchronize a known current Project source generation and prove it has reached a state suitable for a fresh diagnostic request.

### Implementation direction

Use a narrow code-intelligence invalidation/synchronization capability owned by the IDE domain rather than coupling `workspace.edit` directly to a provider/LSP implementation. A successful VibeEasy source mutation advances the Project source generation. For open documents, maintain monotonic provider document versions and exact content changes. For disk-observed files, use supported watched-file/reload semantics plus project-ready barrier. If Task-75 intentionally closes documents after queries, preserve that model rather than inventing two competing sync paths.

### Validate before continuing

Deterministic tests perform edit→diagnostics and fix→diagnostics with no sleeps, plus semantic-process restart mid-sync.

**Gate:** do not implement public diagnostics until old-vs-new source can be distinguished reliably.

## Milestone 2 — bounded diagnostic computation/normalization

### Deliverable

Changed/workspace scopes compute TypeScript-native diagnostics from the synchronized runtime and normalize only safe Project-workspace-owned fields.

### Implementation direction

For changed scope, query only files in the supported TypeScript language-service family (`.ts`, `.tsx`, `.js`, `.jsx`, and relevant project config files) according to the chosen contract. For workspace scope, use the semantic engine's project operation with a deadline rather than spawning one request per arbitrary filesystem entry unless research proves that is the correct supported mechanism. Normalize messages recursively but cap total message bytes/diagnostic count.

### Validate before continuing

Fixtures cover syntax + semantic errors, multiple files, dependency/external paths, large error sets, project config changes, timeout, and process restart.

## Milestone 3 — public `code.diagnostics`

### Deliverable

Typed MCP/service tool exposes scope/limit/continuation metadata, READ consequence, and an explicit fresh/stale/unavailable outcome model.

### Implementation direction

Description must say diagnostics are editor/semantic feedback and may not replace authoritative `workspace.exec` build/test. Do not expose a raw "diagnostic version" unless it is a VibeEasy source-generation concept with real semantics.

### Validate before continuing

Actual MCP/result tests prove fresh result, bounded truncation, canonical sync timeout/error, and no provider internals.

# Prohibited shortcuts specific to this task

```text
- wait 500ms/2s and assume diagnostics are current;
- accept the first `publishDiagnostics` event after an edit as proof of current version when it carries no reliable version;
- clear the old diagnostic array and treat empty as a fresh clean result;
- restart the language server on every edit/query just to avoid synchronization design;
- run `tsc` in a new process for every changed-file diagnostic and call that the warm semantic runtime;
- parse human `tsc --pretty` output when structured tsserver diagnostics are available;
- return every diagnostic/relatedInformation/source excerpt then truncate in MCP handler;
- expose absolute dependency paths or raw tsserver/LSP messages.
```

# Failure / recovery cases to implement

```text
semantic process restart during sync
source generation changes again while diagnostics are computing
version/barrier acknowledgement timeout
project reload after tsconfig/package change
very large diagnostic set
outside-workspace/external diagnostic path
changed-file discovery failure
workspace diagnostic deadline/cancellation
```

# Tests

```text
edit then diagnostics sees newly introduced error with no sleep
fix then diagnostics removes old error with no sleep
concurrent second edit prevents first-generation result being labeled current
project config edit triggers reload barrier
changed scope excludes unrelated errors per contract
workspace scope bounded/deadline-aware
message/count limits enforced during normalization
process-loss recovery
READ/retry metadata truthful
```

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check

# configured real Sandbox semantic smoke after actual workspace edits
```

# Documentation impact

Update code-intelligence docs with exact freshness/source-generation, changed/workspace scope, and advisory-vs-build semantics.

# Acceptance criteria

- [ ] diagnostics after acknowledged edits are tied to a proven current Project source generation or fail explicitly as stale/unavailable;
- [ ] freshness does not rely on unversioned push-event timing or arbitrary sleeps;
- [ ] changed/workspace scopes are bounded and truthful;
- [ ] project-structure edits and semantic-process restarts re-establish readiness before complete results;
- [ ] diagnostic paths/messages are normalized, bounded, and safe;
- [ ] tool remains advisory and does not replace authoritative builds/tests;
- [ ] focused tests and `corepack pnpm check` are green.

# Stop condition

Stop when Task-29 semantic intelligence is complete for outline/definition/references/diagnostics; do not add completion/hover/rename.

# Non-goals

```text
- No hover/completion.
- No semantic rename.
- No multi-language support.
- No auto-fix/code-action surface.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- source-generation/freshness mechanism:
- no-sleep stale-result regression proof:
- workspace diagnostic bound/deadline model:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```
