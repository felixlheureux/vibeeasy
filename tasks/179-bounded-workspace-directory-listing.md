# Task 179 — Bounded Workspace Directory Listing

**Priority:** P1 — after [176](176-project-create-automatic-workspace.md)/[177](177-workspace-observation-without-ownership-ids.md), before [178](178-mcp-tool-usability-and-discovery.md)'s final usability proof.
**Branch:** `fix-gemini-mcp-auth`.

## Goal / size gate

`workspace.list` gives an agent a small, usable directory view by default instead of recursively returning the entire installed checkout.

One filesystem-listing contract, with two milestones: bound the authoritative operation and prove public behavior. Follow [TEMPLATE.md](TEMPLATE.md), root AGENTS, [agent interface](../docs/agent-interface.md), [configuration](../docs/configuration.md), [testing](../docs/testing.md) and [external research](../docs/external-dependency-research.md). [Task 114](114-filesystem-and-editing-production-readiness-audit.md) remains the broader filesystem safety audit; this is a narrow identified bounds/usability remediation, not completion of that audit.

## Concrete source finding

At `7d8c4ee01b337def55c0318e83a3cc57b2f99e85`, `apps/platform/src/sandbox/files.ts:listWorkspaceFiles` calls `sandbox.listFiles(fullPath, { recursive: true })` then maps the entire result. `CloudflareWorkspaceRuntime.listFiles` and `HeadlessIdeService.listFiles` forward it without an application entry/byte bound. `WorkspaceListResultSchema` contains only `files`; its MCP registration even marks `bounded: false`.

There is no VibeEasy-level truncation/continuation signal at this boundary. Root listing can include dependency/build/VCS trees because recursive enumeration does not exclude them in the inspected adapter. Actual installed SDK limits and measured large-directory behavior remain to be verified; do not infer provider guarantees from this source.

## Public behavior / locked decisions

- Keep the existing tool name and explicit `project_id`; omitted `path` means the Project root. Default to **immediate directory children**, not an unbounded recursive tree. An agent explores a returned directory with another bounded call.
- Keep file entries simple and return paths relative to the Project root, so a path returned while listing `src` can be passed directly to `workspace.read` without guessing or concatenating roots.
- Include honest completeness metadata (`truncated` at minimum). Never describe a capped listing as complete, a failed read as empty, or a missing path as a successful empty directory.
- Apply entry, UTF-8 output-byte and execution bounds at the producing adapter, not after transferring/materializing a huge SDK result in the Worker. Use existing configuration/contract ownership; choose justified defaults rather than scattering literals or new environment variables.
- Do not silently hide user files to fit the budget. Shallow traversal avoids descending into `.git`, dependencies and builds while still representing directory entries. Omission/filtering, if necessary, must be explicit and documented.
- Preserve existing Project authorization, path confinement, coordination and cold-source preparation. No caller-supplied Sandbox/provider/root path, new index/store, watcher service, recursive search tool or generic filesystem framework.
- This changes the old recursive default: document it and update actual callers/examples. Do not preserve the dangerous old default behind an undocumented compatibility route.

## Owners / scope

| Boundary | Owner / evidence |
| --- | --- |
| Input/output semantics | `packages/contracts/src/workspace.ts`; existing MCP/REST consumers share one list contract |
| Authorized operation | `apps/platform/src/ide/service.ts` and `ide/runtime.ts`; no separate MCP-only list implementation |
| Enumeration/bounds | `apps/platform/src/sandbox/files.ts`, `sandbox/ide-runtime.ts`; producing-side bounds verified against pinned SDK/runtime |
| Public adapters | `ide/mcp.ts`, existing IDE HTTP route; truthful count/truncation and workspace-relative paths |
| Tests/config | Existing files/runtime/IDE/MCP and AX owners; canonical test/config entries only as required |

If safe enumeration needs an independent filesystem capability larger than this boundary, split that prerequisite with concrete research rather than adding a hidden shell/filesystem service. Do not reopen Auth or Task 175.

## Milestone 1 — Choose and implement the smallest supported bounded enumeration

Inspect the pinned Sandbox SDK/types/source and documented `listFiles` options: non-recursive mode, count/byte bounds, streaming/pagination, relative-path meaning, symlinks and error states. Record exactly what the provider guarantees versus what VibeEasy enforces.

Prefer the supported SDK operation if it can bound work/output at the necessary layer. If it cannot, a narrow existing Sandbox execution capability that bounds enumeration before data leaves the container may be appropriate, but must be reviewed against actual runtime support and the repository's provider-first policy. Do not build a second remote filesystem API or casually shell-interpolate caller paths. A post-hoc Worker `.slice()` alone is not the fix.

Implement a shallow, bounded result with explicit overflow. Count/output limits must include long filenames and JSON escaping/UTF-8 overhead as applicable. Stop/cancel production or fail safely at the budget; do not collect arbitrary directory trees first. Define ordering honestly; do not promise a coherent filesystem snapshot while the running application can mutate it.

A truncated directory must offer a useful bounded next action. Prefer narrowing to a known child path; for a very large flat directory, document an existing bounded `workspace.exec` inspection approach or introduce only a supported minimal continuation if required. Do not invent a cursor over an unstable unsnapshotted list, add a persistent pagination store, or claim repeating an identical capped call returns unseen entries. Any cursor introduced must bind Project/path/options and detect relevant invalidation.

Preserve filename fidelity and canonical Project-relative paths, including nested calls, spaces/Unicode and directory entries. Confinement/symlink handling must follow the existing safety owner; do not claim a lexical prefix check proves containment. Failures retain canonical error behavior and useful private diagnostics, not raw absolute provider paths.

**Gate:** bounded enumeration occurs before large transfer/materialization, and a root call no longer recursively traverses installed dependencies or build output.

## Milestone 2 — Prove discovery, completeness and runtime bounds

Reuse current tests/fixtures:

- Root/name-only-path omission, nested `src` listing and an empty existing directory. Every returned file path round-trips into the existing read API unchanged.
- A realistic installed dependency tree: root listing returns immediate entries without walking that tree. Use invocation/iterator evidence, not just a short final array.
- Many immediate children and long/Unicode filenames: entry/byte budgets hold, completeness is truthful, and failure/truncation has a supported next step. Test exact-bound and overflow cases without arbitrary sleeps.
- Missing, inaccessible, escaping and malformed paths do not become a successful empty list; another account cannot enumerate a Project.
- Actual MCP and REST calls consume the shared new result and preserve defaults/optional fields. No provider identifiers, cursors with leaked paths, or duplicate bulk JSON text in MCP.
- Focused real-Sandbox/provider proof for any mechanism a mock cannot establish. Keep destructive/provider runs explicit and fixture-owned; missing access is a blocked proof, not a passing skip.

Measure a small representative before/after root-list response size and elapsed work for an installed starter. This is evidence for the bound/default, not a new benchmark framework or CI latency quota. Preserve source/edit/exec behavior unrelated to listing.

## Verification / docs

Run affected contracts/files/IDE/MCP tests and the existing AX bounded-read/list path, then `corepack pnpm check:architecture`, `corepack pnpm docs:check` and unprefixed `corepack pnpm check`. Record the exact provider command/release when that proof is required. Do not replace real runtime proof with source-string assertions.

Update active agent/API documentation with shallow root behavior, path relativity, limits, truncation and next action. Cross-reference this evidence from Task 114 when its audit runs; do not rewrite its completion status. Task 178 then verifies the final concise tool description and minimal-call experience.

## Acceptance / stop

- [ ] Root listing defaults to a bounded shallow directory view; nested returned paths work directly with source tools.
- [ ] Entry/byte/execution limits are enforced at the producing owner with truthful empty/error/truncation semantics.
- [ ] A truncated result gives a workable bounded next step without fake pagination or a new listing-state framework.
- [ ] Existing authorization/confinement/preparation behavior and shared REST/MCP contracts remain coherent.
- [ ] Focused/full checks, representative size/work evidence and required provider proof or blocking limitations are recorded.

Stop after bounded directory navigation is implemented. No repository search engine, new workspace ID, source-mutation rewrite, recursive bulk export or unrelated filesystem cleanup.
