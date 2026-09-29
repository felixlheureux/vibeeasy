# Task 145 — Code-Intelligence Generation Synchronization Hardening

**Priority:** P0 — Phase G completion gate

## Task-size gate — must pass before implementation

One outcome: make every existing semantic read observe a proven current Project source generation through one shared synchronization barrier, without holding the Project mutation lease across the full semantic computation.

```text
- existing code.outline / code.definition / code.references / code.diagnostics only
- Headless IDE source-generation coordination + Sandbox semantic bridge
- <=3 milestones
- one stale-generation/reload-readiness failure model
- no new semantic tools or language framework
```

## Goal

Ensure all Phase-G semantic tools either compute from the requested current Project source generation or fail explicitly, while using the configured runtime policy and avoiding unnecessary long-held Project mutation leases.

## Why now / dependency

Tasks 75–77 are implemented, but review found three correctness/integration gaps before Parent 29 can be considered complete:

```text
1. source-generation synchronization currently applies only to code.diagnostics;
2. reloadProjects can race project-loading progress, allowing synchronizedSourceGeneration to advance before reload readiness is proven;
3. semantic reads are currently held under ProjectCoordinator for the whole query, which hides concurrent-generation races and unnecessarily blocks workspace mutation;
4. CloudflareCodeIntelligenceRuntime constructs default WorkspaceManager/runtime timing instead of consuming the resolved RuntimeConfig used by the owning environment.
```

Task 83 remains a later result-bounds integration task and must not absorb these runtime/freshness fixes.

## Required context

Read:

```text
tasks/29-typescript-code-intelligence.md
tasks/75-typescript-semantic-runtime-and-outline.md
tasks/76-typescript-definition-and-references.md
tasks/77-typescript-diagnostics-and-edit-synchronization.md
tasks/TEMPLATE.md engineering-quality gate
docs/code-architecture.md
docs/agent-interface.md
docs/configuration.md
docs/testing.md
docs/external-dependency-research.md
apps/platform/src/ide/code-intelligence.ts
apps/platform/src/ide/service.ts
apps/platform/src/ide/coordinator-client.ts
apps/platform/src/sandbox/code-intelligence.ts
apps/platform/src/sandbox/coordinator.ts
apps/platform/semantic/outline-server.mjs
apps/platform/src/http/api.ts
apps/platform/src/mcp/server.ts
packages/config/src/policy.ts
```

## Current implementation / starting map

Current semantic architecture is fundamentally correct and should be preserved:

```text
HeadlessIdeService
  → CodeIntelligenceRuntime
    → CloudflareCodeIntelligenceRuntime
      → one warm Sandbox sidecar
        → pinned typescript-language-server 6.0.1
          → Project-local TypeScript/tsserver
```

Do **not** merge semantic methods back into `WorkspaceRuntime`, expose LSP/tsserver publicly, or introduce a language registry.

Current source generation lives in `ProjectCoordinator` and advances before source-mutating `workspace.write`, `workspace.edit`, and `workspace.exec` paths. Diagnostics currently reads that generation and the sidecar tracks `synchronizedSourceGeneration`.

Current gap:

```text
outline / definition / references
→ do not receive source generation
→ opening only the target file does not prove imports/config/other files are current

diagnostics reload
→ sends reloadProjects
→ may observe projectLoading=false before projectLoadingStart arrives
→ can mark generation synchronized too early

service semantic reads
→ currently hold ProjectCoordinator lease during full provider computation
→ concurrent edits cannot proceed, masking the race instead of proving freshness

runtime construction
→ semantic adapter uses DEFAULT_RUNTIME_CONFIG / new WorkspaceManager()
→ environment-resolved RuntimeConfig overrides are bypassed
```

## Locked decisions / invariants

```text
- one monotonic IDE-owned Project source generation remains the global semantic freshness token;
- every semantic operation (outline, definition, references, diagnostics) is generation-aware;
- target-file didOpen alone is not a project-wide synchronization proof;
- semantic synchronized generation advances only after a definitive reload/project-readiness barrier for that requested generation;
- no fixed sleeps, event-arrival timing guesses, or "reload request returned" assumption may prove readiness;
- ProjectCoordinator is used for brief generation observation/validation, not as a mutex held around the entire semantic provider computation;
- a semantic result is returned only if the Project source generation is still the requested generation after the computation;
- if source changes during computation, return canonical unavailable/stale semantics; do not relabel the result current;
- current CodeIntelligenceRuntime/provider-neutral public contracts remain; no raw LSP/tsserver request API;
- WorkspaceRuntime remains free of semantic-specific methods;
- pinned typescript-language-server 6.0.1 + Project-local TypeScript policy remains unchanged unless current upstream verification proves a narrow compatibility fix is required;
- semantic runtime consumes the same resolved RuntimeConfig ownership as the rest of the Project runtime;
- public result shapes and code.* tool names remain unchanged unless a correctness error requires an additive safe field;
- no completion/hover/rename or multi-language framework.
```

## Implementation decisions still open

```text
- exact small coordinator API for generation read/recheck without holding the full Project lease;
- exact sidecar helper name/state machine for ensureSynchronized(sourceGeneration);
- exact TypeScript-language-server/tsserver sequence that provides a definitive reload/project-ready barrier for the pinned adapter;
- whether reload synchronization uses project-loading progress tied to an observed reload cycle, a request/response tsserver command with stronger semantics, or a combination proven against pinned source;
- exact dependency-injection shape for RuntimeConfig/WorkspaceManager in CloudflareCodeIntelligenceRuntime;
- whether image tooling should gain a lockfile in this task only if required for deterministic semantic-tool installation proof.
```

## External research questions

Before coding, verify against pinned `typescript-language-server` 6.0.1 and TypeScript protocol/source:

```text
1. After `reloadProjects`, what exact observable sequence proves the project graph is ready for a subsequent semantic query?
2. Can the reload request/command itself provide request/response completion semantics, or must VibeEasy bind an explicit project-loading begin/end cycle to the requested generation?
3. Which existing LSP/tsserver request can serve as a post-reload barrier without depending on unversioned diagnostics events?
4. Does opening the target document after the reload barrier preserve current project semantics for outline/definition/references?
5. Does any pinned server behavior require restarting the semantic process when TypeScript/package/config identity changes rather than reloading?
```

Record the exact official source/spec/changelog inspected and the implementation consequence.

## Engineering proof obligations

Prove:

```text
- edit imported dependency A.ts → immediate definition/reference query from B.ts observes the new generation or fails stale/unavailable, never silently returns the known old semantic result;
- tsconfig/package/project-structure edit → immediate outline/definition/references/diagnostics waits for the reload readiness barrier before claiming current results;
- all four semantic operations carry the same requested Project source generation into the runtime;
- synchronizedSourceGeneration is updated only after synchronization/readiness is actually established;
- source changes during an in-flight semantic query cause the final generation recheck to reject that result;
- a semantic read does not hold the Project mutation lease for its full provider runtime;
- concurrent workspace.edit can advance generation while a semantic provider call is in flight, and the stale result is rejected deterministically;
- semantic process restart reconstructs from current disk and re-establishes synchronization before returning a current result;
- resolved RuntimeConfig values, including semantic readiness timeout, reach the semantic runtime and WorkspaceManager instead of silently using defaults;
- no public provider/LSP IDs, URIs, absolute paths, source bodies, or new language selector leak;
- existing bounds remain enforced before transport serialization.
```

# Implementation playbook

## Milestone 1 — shared generation-aware semantic synchronization

### Deliverable

`CodeIntelligenceRuntime` receives the requested source generation for outline, definition, references, and diagnostics, and the Sandbox sidecar has one shared synchronization path that proves semantic state is current for that generation before any provider query executes.

### Implementation direction

Refactor the existing diagnostic-only generation/reload logic into one semantic synchronization primitive. Do not duplicate four synchronization paths.

The primitive must conceptually provide:

```text
ensureSynchronized(requestedGeneration)
  → reject generation older than known synchronized state
  → if equal, reuse healthy synchronized state
  → if newer:
      invalidate/reload from current disk
      observe a definitive project-ready barrier
      only then set synchronized generation
```

Do not assign `synchronizedSourceGeneration` merely because `reloadProjects` was sent or because `projectLoading` happens to be false at one instant.

### Validate before continuing

Focused sidecar/runtime tests prove:

```text
cross-file edit → definition current
cross-file edit → references current
config edit → outline/current semantics
reload event starts after reload command response → query still waits
stale requested generation rejected
process restart re-synchronizes
```

**Gate:** do not change lease duration semantics until provider synchronization is independently correct.

## Milestone 2 — short generation fencing instead of long-held mutation lease

### Deliverable

Semantic application calls obtain one requested generation without holding the Project mutation lease across the full semantic provider operation, then verify the generation is unchanged before returning.

### Implementation direction

Use the existing ProjectCoordinator as the authoritative generation owner. Add only the narrow capability needed to:

```text
authorize/observe generation N
→ run semantic query for N without holding mutation serialization
→ observe current generation again
→ return only if still N
```

Do not weaken authorization. Project authorization remains in `HeadlessIdeService` before runtime access.

Do not make generation an agent-supplied public field.

A mutation racing the semantic call is allowed to complete; the old semantic result must then be discarded as stale/unavailable.

### Validate before continuing

Deterministic service/runtime test:

```text
semantic query starts at generation N
workspace.edit advances to N+1 before provider result returns
semantic result for N is rejected
edit is not blocked for the full semantic provider duration
```

## Milestone 3 — runtime config integration + regression

### Deliverable

`CloudflareCodeIntelligenceRuntime` consumes the environment-resolved runtime configuration and constructs/reuses workspace preparation with that same policy.

### Implementation direction

Inject the relevant `RuntimeConfig` projection at composition in REST and MCP, rather than reading `DEFAULT_RUNTIME_CONFIG` inside the adapter.

Do not add new environment variables unless a genuinely new runtime knob is required. Existing `semanticReadyTimeoutMs` remains canonical.

If deterministic image dependency installation still has an unpinned transitive graph, address it only if the repository's existing lockfile/image conventions provide a small direct fix; otherwise record a narrow follow-up rather than expanding this task.

### Validate before continuing

Tests prove an overridden semantic timeout/config value reaches both sidecar startup/query timing and any WorkspaceManager created for semantic preparation.

# Prohibited shortcuts specific to this task

```text
- keep the Project mutation lease around every semantic query and call that the freshness proof;
- synchronize only diagnostics while leaving outline/definition/references disk-watcher-dependent;
- set synchronizedSourceGeneration immediately after sending reloadProjects;
- use sleep/delay to wait for tsserver;
- restart the language server on every semantic request instead of proving synchronization;
- pass source_generation through MCP/REST as caller-controlled input;
- add a generic language-server/plugin registry;
- merge semantic methods into WorkspaceRuntime;
- duplicate RuntimeConfig values or read DEFAULT_RUNTIME_CONFIG inside the provider adapter when resolved config exists;
- weaken existing process/path/result bounds to simplify synchronization.
```

# Failure / recovery cases to implement

```text
source generation changes during outline/definition/references/diagnostics
reload command returns before project-loading begins
project reload never reaches ready before deadline
semantic process dies during synchronization
workspace TypeScript changes during synchronization
coordinator generation lookup unavailable
configured semantic deadline expires
```

Correct outcomes:

```text
current generation + successful barrier → return result
generation changed during query → reject stale result / safe retry
reload/process/barrier failure → canonical workspace unavailable
unsupported/mismatched workspace TypeScript → canonical unavailable/unsupported policy from Task 75
```

# Tests

Focused coverage:

```text
generation passed to all four semantic operations
cross-file edit immediately affects definition
cross-file edit immediately affects references
config edit immediately affects semantic query after real barrier
delayed projectLoadingStart race regression
generation changes during in-flight semantic call
semantic read does not monopolize Project mutation lease
process restart + current-generation reconstruction
RuntimeConfig override reaches semantic runtime
existing path/provider/result bounds remain green
```

Run a pinned local image smoke that performs at minimum:

```text
definition before edit
cross-file edit
immediate definition/references after edit
tsconfig edit
immediate semantic query
semantic process restart
repeat query
```

No fixed sleeps may be used as correctness in that smoke.

# Verification ladder

```bash
corepack pnpm --filter @vibeeasy/platform test:unit
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm --filter @vibeeasy/platform test:integration
corepack pnpm check:architecture
corepack pnpm check

# rebuild actual Sandbox image and run focused semantic synchronization smoke
```

A real Cloudflare Sandbox smoke is useful when configured but is not a substitute for deterministic race tests. If unavailable, report it accurately.

# Documentation impact

Update durable docs only where current wording claims semantic reads are fully synchronized or globally serialized. Document the generation-fence model at the product level, not LSP implementation details.

Update Task 29/75–77 completion evidence if the hardening changes or supersedes earlier claims.

# Acceptance criteria

- [x] all four existing code.* semantic reads synchronize against the requested Project source generation;
- [x] reload/project readiness cannot race `synchronizedSourceGeneration`;
- [x] stale in-flight semantic results are rejected after a concurrent source mutation;
- [x] semantic provider work no longer relies on holding the Project mutation lease for its full duration;
- [x] resolved RuntimeConfig is used by the semantic runtime;
- [x] existing provider-neutral contracts, path containment, bounds, and pinned tool/version policy remain intact;
- [x] focused race/regression tests, pinned-image smoke, and `corepack pnpm check` are green.

# Stop condition

Stop when the existing Phase-G semantic surface is generation-correct and config-consistent.

Do not add new semantic capabilities, Task-83 quota/bounds redesign, completion/hover/rename, multi-language framework work, or unrelated IDE cleanup.

# Non-goals

```text
- No new code.* tools.
- No public source-generation field.
- No semantic result pagination redesign.
- No browser result-bound work.
- No completion/hover/rename.
- No language plugin/registry framework.
```

# Completion report

Report exactly:

```text
Implemented:
Engineering evidence:
- shared semantic synchronization barrier:
- delayed reload/readiness race proof:
- short generation fence/concurrent edit proof:
- RuntimeConfig propagation:
Research:
Tests:
Failure/recovery evidence:
Provider/cloud/AX evidence:
Docs impact:
Deviations from task:
Follow-ups intentionally not done:
```

## Completion evidence (2026-09-29)

Implemented: All four semantic reads carry the IDE-owned source generation. One sidecar synchronizer reloads disk-backed projects and waits for a `projectInfo` response after opening the target file. The service captures and rechecks generation under short Project leases around provider work. REST and MCP inject the resolved runtime policy into the semantic adapter and its WorkspaceManager.

Engineering evidence:
- Shared semantic synchronization barrier: `synchronization.mjs` advances only after the project-info response, rejects older generations, and is used by outline, definition, references, and diagnostics.
- Delayed reload/readiness race proof: the synchronizer test holds project-info pending after reload completes and verifies generation remains unsynchronized until the response. A failed barrier also leaves generation unchanged.
- Short generation fence/concurrent edit proof: the service regression holds an in-flight diagnostic provider call while `workspace.edit` completes, then rejects the old result. All four operations pass the current generation in the service test.
- RuntimeConfig propagation: adapter test verifies the override reaches the bridge argv, port wait, and WorkspaceManager; REST/MCP pass their resolved config.

Research: Inspected [TypeScript 5.9.3 project service reload](https://raw.githubusercontent.com/microsoft/TypeScript/v5.9.3/src/server/editorServices.ts) and [tsserver command handling](https://raw.githubusercontent.com/microsoft/TypeScript/v5.9.3/src/server/session.ts): `reloadProjects` rebuilds open-file projects synchronously but has no response body; `projectInfo` updates a dirty project and returns a response. Inspected [typescript-language-server 6.0.1 release notes](https://github.com/typescript-language-server/typescript-language-server/blob/master/CHANGELOG.md) and its [tsserver-request command source](https://raw.githubusercontent.com/typescript-language-server/typescript-language-server/master/src/commands/tsserverRequests.ts) for the pinned command path. Implementation uses the subsequent project-info response, not progress-event timing.

Tests: Platform unit 266/266, runtime 21/21, integration 98/98; `corepack pnpm check:architecture` and full `corepack pnpm check` passed.

Failure/recovery evidence: A pending or failed project-info barrier cannot mark a generation synchronized. Older requests return unavailable. A concurrent mutation during provider work advances the coordinator generation and causes the final fence to reject the result. Sidecar process loss maps to workspace unavailability and a new physical process reconstructs from current disk.

Provider/cloud/AX evidence: Rebuilt the pinned Sandbox image and queried its bridge against the canonical starter. An immediate imported-file edit moved definition and reference locations to the new line; a `tsconfig.json` edit was followed immediately by outline; an older generation returned HTTP 503 after synchronization; a restarted bridge returned the current definition. Rebuilt the final image with the extracted synchronizer and repeated the current-generation definition query. No real Cloudflare Sandbox deployment was run. Repository AX tests passed within `pnpm check`.

Docs impact: Updated architecture, agent-interface, code-architecture, and configuration docs for short generation fencing and the project-info barrier.

Deviations from task: The bridge uses a project-info request/response barrier instead of binding readiness to progress notifications, since the pinned TypeScript reload and project-info handlers provide stronger sequencing.

Follow-ups intentionally not done: Task 83 result bounds and Task 146 deployed cloud acceptance remain separate.
