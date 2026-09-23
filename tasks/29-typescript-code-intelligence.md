# Task 29 — TypeScript Code Intelligence for the Headless IDE

**Priority: P0 — context-efficient agent coding capability**

## Goal

Add a small TypeScript semantic-intelligence surface that helps arbitrary coding agents answer questions the shell cannot answer reliably without consuming large amounts of context.

The beta surface should be intentionally small:

```text
code.outline
code.definition
code.references
code.diagnostics
```

Do not replace Unix tooling. The shell remains the default for text search, file discovery, Git, builds, tests, and general scripting.

## Product principle

> Use Unix for manipulation and broad search. Use semantic tools where they dramatically reduce context or ambiguity.

Examples:

```text
rg / sed / fd / git      → text/files/history
code.definition          → actual symbol implementation
code.references          → semantic usages
code.diagnostics         → compiler/LSP diagnostics
code.outline             → file structure without reading the whole file
```

Follow the bounded-result, provider-leak, consequence/retry, and untrusted-content rules in `docs/agent-interface.md` and `docs/code-architecture.md`.

## 1. IDE-domain ownership

Code intelligence belongs to the Headless IDE domain.

Add a narrow semantic runtime interface owned by the IDE domain. The initial provider/runtime implementation may run a language-server process inside the same development Sandbox, but MCP/REST must not know LSP protocol/provider details.

Do not create a separate network service just because LSP is conceptually distinct.

Task 40's provider-leak and import-boundary rules apply: language-server/process/provider details normalize inside the IDE application domain before public adapters see results.

## 2. TypeScript-only beta support

Support the canonical TypeScript app standard first.

Use the repository's actual TypeScript/project configuration. Do not invent a generic multi-language abstraction before a second language is supported.

Prefer a standard language-server implementation (`typescript-language-server`/TypeScript server or equivalent compatible with the pinned environment) rather than custom AST/type analysis.

Any new dependency/tool installed in the Sandbox image must be pinned intentionally and included in image/version compatibility tests.

## 3. Warm language server lifecycle

Avoid spawning a full TypeScript project analysis for every semantic request.

The intended runtime behavior is:

```text
workspace hydrated
→ semantic runtime available on demand
→ language server stays warm while physical workspace lives
→ file edits notify/reconcile language server
→ physical Sandbox destruction naturally discards server state
→ next semantic request rehydrates/restarts safely
```

Do not make the language server a durable source of truth. Git/source files remain authoritative.

The language server must not become the canonical dev-server process or interfere with Vite.

## 4. `code.outline`

Input:

```text
app_id
path
```

Return bounded structural symbols, for example:

```text
kind
name
range/start-end line
container where useful
```

Do not return source bodies by default.

The purpose is to let an agent locate relevant regions before reading them.

Use an explicit bounded result shape with `truncated`/continuation metadata when symbol count exceeds the default.

## 5. `code.definition`

Input should identify a file position/symbol using a precise, stable form.

Return locations only by default:

```text
path
start/end line/column
```

Do not inject the target source content unless explicitly requested through the normal bounded file-read surface.

Handle zero/multiple definitions explicitly without fabricating one answer.

If multiple definitions are returned, bound the set and expose continuation/total metadata where appropriate.

## 6. `code.references`

Return bounded semantic locations with pagination/cursor support.

At minimum:

```text
total or has_more
references[]
next_cursor
truncated
```

Do not include giant source excerpts.

Do not silently fall back to text grep and call it semantic references.

Reuse Task 40's canonical bounded/pagination conventions where semantically appropriate.

## 7. `code.diagnostics`

Support at least:

```text
scope: changed | workspace
severity filter optional
limit
cursor
```

`changed` should be the default/cheap agent-oriented path where feasible:

```text
identify changed relevant TS/TSX files from Git working tree
→ query semantic diagnostics
→ return only relevant diagnostics
```

`workspace` may be more expensive and should be used at milestones.

Return structured diagnostics:

```text
path
line
column
severity
code
message
```

Bound message lengths and result counts at the application/public contract, not merely inside the MCP adapter.

Do not claim the LSP result replaces the application's authoritative full checks; agents may still run `pnpm typecheck`, tests, or builds.

## 8. File synchronization and races

Semantic operations must observe a coherent workspace state.

Because IDE mutations are serialized through the app coordinator, decide how semantic reads interact with that lease model. They may be observational if the runtime can safely snapshot/read current files, but do not allow LSP update races to return misleading stale diagnostics immediately after a write.

Prefer a bounded synchronization barrier/version acknowledgement rather than globally serializing every semantic read if unnecessary.

Document stale-result semantics if perfect immediacy is not possible.

## 9. MCP surface

Expose the four tools with descriptions optimized for agent efficiency.

Examples of guidance:

```text
code.outline: use before reading a large TS/TSX file
code.definition: use when semantic symbol resolution matters
code.references: use instead of broad text search for real symbol usages
code.diagnostics: use changed scope after edits; full workspace at milestones
```

Use existing workspace read authorization. Do not invent separate auth state in the language server.

Declare Task 40 tool effect/retry metadata structurally. All four operations are observation/read operations and should advertise annotations consistently with that fact.

## 10. Output/security/trust bounds

Semantic tools operate on untrusted customer code.

Bound:

```text
number of symbols
references
diagnostics
message lengths
request time
```

Never expose absolute provider/container filesystem paths; normalize to workspace-relative paths.

Do not send customer source/diagnostics to platform Sentry as arbitrary context.

Treat symbol names, comments, diagnostic messages, source-derived strings, and language-server text as untrusted result data. They must never be concatenated into VibeEasy tool descriptions/server instructions or alter authorization/tool availability/security policy.

## 11. Tests

Focused deterministic fixtures should prove:

- outline returns correct symbol ranges without source bodies;
- outline is bounded and reports truncation/continuation intentionally;
- definition distinguishes imported/aliased symbols correctly;
- references excludes unrelated textual matches;
- references paginate/bound output;
- diagnostics normalize TypeScript errors correctly;
- diagnostics result counts/messages are bounded at the application/public contract;
- changed-file diagnostics exclude unrelated existing errors according to the defined contract;
- path traversal/outside-workspace locations are rejected/normalized;
- semantic runtime recovers after simulated process loss/restart;
- writes followed by diagnostics do not return an acknowledged older file version;
- source-derived imperative strings remain result data only and cannot affect tool/control metadata;
- MCP tools enforce app authorization and truthful READ effect annotations.

Runtime/provider acceptance in a real Sandbox should prove the actual language server can start against the canonical starter and survive normal edits.

## Documentation impact

Update `docs/architecture.md` for code-intelligence ownership/lifecycle and the "augment Linux, do not replace Linux" agent contract.

Update `docs/agent-interface.md` only if implementation changes a durable bounded/trust/tool-design principle.

Update `docs/code-architecture.md` only if implementation changes provider/result-boundary enforcement.

Update `docs/local-development.md` and Docker/image documentation if the Sandbox image gains language-server tooling.

Update `docs/app-standard.md` only if the customer application's required dependencies/layout change; ideally they should not.

## Verification

Run focused semantic/runtime tests, then:

```bash
corepack pnpm --filter @vibeeasy/platform typecheck
corepack pnpm --filter @vibeeasy/platform test:runtime
corepack pnpm check
```

Run a configured real-Sandbox semantic smoke against the starter before completion.

## Acceptance criteria

- TypeScript outline/definition/references/diagnostics work through MCP;
- results are semantic, bounded at the application/public contract, workspace-relative, and context-efficient;
- source-derived semantic/diagnostic content remains untrusted data rather than control metadata;
- a warm server/process is reused within a physical workspace lifecycle;
- language-server state is disposable and reconstructable;
- shell remains the recommended general-purpose coding surface;
- no multi-language framework is introduced;
- customer repo remains free of VibeEasy IDE tooling.

## Non-goals

- No semantic rename for the first beta unless it falls out essentially for free and is separately justified.
- No hover/completion product.
- No code generation/autocomplete model.
- No Python/Rust/Go language servers.
- No AST/search database.
- No replacement for `workspace.exec` or Unix tools.
