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

- [x] Root listing defaults to a bounded shallow directory view; nested returned paths work directly with source tools.
- [x] Entry/byte/execution limits are enforced at the producing owner with truthful empty/error/truncation semantics.
- [x] A truncated result gives a workable bounded next step without fake pagination or a new listing-state framework.
- [x] Existing authorization/confinement/preparation behavior and shared REST/MCP contracts remain coherent.
- [x] Focused/full checks, representative size/work evidence and required provider proof or blocking limitations are recorded.

Stop after bounded directory navigation is implemented. No repository search engine, new workspace ID, source-mutation rewrite, recursive bulk export or unrelated filesystem cleanup.


## Completion evidence — 2026-10-02

Implemented through the existing `WorkspaceListInputSchema` / `WorkspaceListResultSchema` → REST/MCP → `HeadlessIdeService.listFiles` → `WorkspaceRuntime.listFiles` → `CloudflareWorkspaceRuntime` → `listWorkspaceFiles` path. PostgreSQL still owns Project authorization and managed source metadata; GitHub remains durable source truth. The existing Project coordination lease covers cold preparation and the entire enumeration. Listing itself is read-only and safe to repeat after a lost response; it never claims snapshot consistency against application background writes. Existing preparation recovery/unknown-outcome rules remain unchanged.

The provider-first investigation found no supported producing-side count/byte/pagination/stream option in the pinned `@cloudflare/sandbox` **0.13.0-next.751.1** `ListFilesOptions` (`recursive`, `includeHidden` only). Pinned SDK source dispatches a complete `listFiles` result through the waking runtime runner; no VibeEasy entry/byte cap exists there. Current [Cloudflare Files docs](https://developers.cloudflare.com/sandbox/sdk/api/files/), [official releases](https://github.com/cloudflare/sandbox-sdk/releases), and [Node 24 filesystem documentation](https://nodejs.org/docs/latest-v24.x/api/fs.html) were checked. Upstream pages have moved to the current SDK generation, so installed preview signatures and the repository's matching container image remain the implementation authority; no SDK migration was attempted.

A small Linux Node producer in `sandbox/directory-list-script.ts` runs through the already-authoritative argv `runCommand` capability. It opens directory components with `O_DIRECTORY | O_NOFOLLOW`, pins each component through `/proc/self/fd`, enumerates only immediate children with `opendirSync` buffer size one, and stops at one lookahead or byte overflow. Hidden/dependency/build entries are represented without descending. It bounds JSON UTF-8 bytes before stdout publication (including escaping, commas and envelope), then the existing SDK capture cap independently bounds transfer. File metadata errors fail the operation; no unreadable/missing directory is converted to an empty success. Directory symlinks appear as non-directory entries and traversal through them fails. Broad filesystem/source mutation safety remains Task 114's audit.

The public contract owns **200 entries / 32 KiB** as a compact navigation budget; no new environment variables or runtime knobs were introduced. Execution reuses the existing workspace command timeout, remaining operation deadline and cleanup headroom. Responses include required `truncated`; MCP summaries distinguish complete/truncated and suggest narrowing or bounded `workspace.exec`. Filenames, nested Project-relative paths, spaces and Unicode are preserved. Necessary fidelity correction: path resolution and REST file-path decoding no longer trim meaningful filename whitespace. Existing recursive callers in deterministic AX now navigate the `src` child; missing-brief conclusions additionally require a complete root result.

Rule → owner → proof: shared semantic input/output → `packages/contracts/src/workspace.ts` → actual modern/legacy MCP SDK HTTP plus REST integration and output parsing; producing bounds → `sandbox/files.ts` / producer → iterator invocation counts, exact/overflow UTF-8 JSON budgets, Linux and real-Sandbox execution; authorization/coordination → IDE service/runtime → PostgreSQL ownership denial before runtime calls and hydration/lease tests. Frontend form/navigation/presentation rules are excluded because this task changes no UI or browser state owner. No durable listing state, cursor, index, service or recursive compatibility path was added.

Validation:

- Focused files/REST/MCP unit tests: **40 passed**. Producing iterator proof includes root dependencies without traversal, nested paths/spaces/Unicode/JSON escaping, empty/exact-count/overflow, exact-byte/overflow and safe failure mapping.
- Focused real PostgreSQL/hydration/MCP regression: **33 passed**, including shared results over both modern and legacy actual SDK HTTP and REST, root omission/nested paths, truncation summaries without duplicate bulk text, and denied enumeration without provider calls.
- `corepack pnpm eval:ax`: **13/13 scenarios passed**, including nested directory discovery and bounded read. Existing tool-context budget was preserved by shortening the listing description; guard limits were not raised.
- `corepack pnpm check:architecture` and `corepack pnpm docs:check`: passed.
- Final unprefixed `corepack pnpm check`: **passed**, with default workspace/test parallelism unchanged. Typechecks, all deterministic suites, dashboard production build, starter live-D1 proof, test conventions, architecture, lint, docs, configuration scan and Sandbox parity gate passed. Existing lint warnings remain warnings. Final focused tests were rerun after strengthening filename readback and cross-account enumeration assertions.

Explicit Linux proof: `docker run --rm --platform linux/amd64 --entrypoint node -v /tmp/task179-linux:/proof:ro -v /Users/felix/Workspace/vibeeasy/platform:/repo:ro registry.cloudflare.com/672764fb301314616907f08c99358164/api-dev-sandbox:aedb7b38 /proof/proof.cjs` passed on **Node 24.21.0**. The exact exported producer ran against real Linux directories, a 5,000-file dependency fixture, Unicode/escaped names, exact count/byte limits, missing paths, symlink components and permission denial under uid 65534. Temporary fixture directories were removed. This is local Linux image evidence, not a cloud RPC claim.

Representative installed-starter evidence on the same mounted checkout: the former recursive traversal shape (Node filesystem traversal, not a captured SDK response) enumerated **26,080 entries / 3,397,713 JSON bytes / 2,784.8 ms**. The exact shallow producer returned **14 entries / 717 JSON bytes / 325.6 ms**, including its subprocess launch. A wide directory returned **142 entries / 32,688 bytes**, truthfully truncated. These are one-run observations under Docker emulation, not latency guarantees or a benchmark framework.

Focused real-Sandbox proof: `corepack pnpm test:cloud tests/cloud/workspace-list.cloud.test.ts` **passed (1 test, 75.37 seconds test work)** against deployed Auth/Platform release **e24c3583fe4522914e6575c1985dba5e5e6e1ad0**, contract version 1. It used the existing authenticated REST Project/exec/source path, executing the current exact producer through the deployed Sandbox argv process capability. It proved cold source preparation, shallow installed starter navigation, direct nested path readback, empty and wide directories, bounded stdout with truthful truncation, and missing/symlink failure. Test-owned account, Workspace, repository and Sandbox were cleaned by the existing fixture. **No deployment occurred**; this proves the provider mechanism, while the new public `workspace.list` contract is proved locally and awaits ordinary Platform rollout.

Failure/recovery evidence: sandbox-denied Docker/keyring/log access was rerun with tool approval. Initial checks identified stale bounded-tool expectations and a hydration fake expecting the removed SDK call; these were updated without weakening invariants. A cloud attempt failed before Sandbox because the shared OAuth fixture expects superseded Auth UI heading text. Auth was left unchanged; this provider-only suite uses existing REST session authentication instead, while local modern/legacy MCP proof remains real. A subsequent in-flight fixture edit caused an undefined fixture symbol; that was corrected before the successful run. The first cloud attempt's account was explicitly cleaned by exact run name; later attempts registered owned account/Workspace cleanup before authentication. Full-check failures from these intermediate fixture/type/format changes were corrected; none are passing evidence.

Docs impact: updated `docs/architecture.md`, `docs/agent-interface.md`, `docs/configuration.md` and `docs/testing.md` for shallow semantics, Project-relative fidelity, producing bounds, honest truncation/next action, configuration ownership and proof tiers. Task 114 remains unfinished and should consume this narrower evidence during its audit. Task 178 still owns final tool-discovery/minimal-call usability; no unrelated task was implemented. CI and deployed endpoint rollout acceptance were not run.

Execution location: the user workspace was on `main`; the task’s historical branch hint was not used to switch away from the newer landed code. Changes remain in the working tree; no commit, merge or deployment was performed.
