# Task 39 — Precise Source Editing Primitive (`workspace.edit`)

**Priority:** P0 — agent-first coding quality foundation

## Task-size gate — must pass before implementation

This is one executable coding-agent task with one dominant outcome: add one precise, model-neutral focused source-edit primitive (`workspace.edit`) to VibeEasy.

Expected size:
```text
- 2 tightly coupled boundaries: protocol schemas/errors + Headless IDE service/MCP adapter
- 3 implementation milestones
- one primary failure model: deterministic context conflicts (not found / ambiguous)
- one reviewable PR-sized diff
```

AX evaluation harness is split into a separate task:
- Task 53: Deterministic AX Harness Foundation

## Goal

Add one precise, model-neutral focused source-edit primitive (`workspace.edit`) and its REST equivalent (`PATCH /:appId/workspace/files`) that performs exact optimistic text replacement in existing files without line-number mutation, fuzzy matching, or silent heuristics.

When complete:
```text
- workspace.edit exists through Task 40 typed MCP registration
- REST PATCH /:appId/workspace/files exposes the identical service behavior
- literal string replacement is deterministic (no regex or $ substitution traps)
- entire read-match-write operation executes inside a single ProjectCoordinator lease
- UTF-8 BOM, line endings (CRLF/LF), and no-final-newline formatting are preserved
- stale or ambiguous target text produces safe, typed, actionable conflict errors
- old_text === new_text acts as a no-op after validating context presence
- byte-based file size limit (MAX_FILE_BYTES) is enforced on resulting content
- no full-file content is echoed back in the compact result or error payloads
```

## Why now / dependency

Whole-file `workspace.write` is universal but inefficient and risky for normal localized coding changes. Task 40 established the typed tool registry, ProjectCoordinator serialization, safe error architecture, and public contract manifest.

Task 39 builds directly on Task 40 foundation without requiring speculative candidate benchmarking.

## Research Conclusion

Cross-vendor coding guidance (OpenAI, Anthropic Claude, Google Gemini CLI) converges on exact old-text → new-text replacement:
1. **OpenAI**: Recommends small focused edits; notes Aider-style exact SEARCH/REPLACE and old/new-code formats perform well by avoiding line numbers and providing exact context.
2. **Anthropic Claude**: `str_replace` in `text_editor_20250728` takes `path`, `old_str`, and `new_str`, requiring exact unique matching including whitespace/indentation.
3. **Google Gemini CLI**: `replace_file_content` uses `file_path`, `old_string`, `new_string`, with unique matching by default.

**VibeEasy Decision:**
`workspace.edit` is an exact optimistic text replacement primitive. The model supplies: current text it expects to exist (`old_text`) + replacement text it wants (`new_text`). VibeEasy applies that exact expectation or returns a deterministic conflict. VibeEasy never repairs, normalizes, fuzzily matches, or guesses what the agent intended.

Current official OpenAI, Anthropic, and Gemini editing contracts/guidance provide enough evidence to choose exact expected-text → replacement-text as the initial model-neutral VibeEasy editing primitive. VibeEasy does not currently have a repeatable local or provider-backed LLM execution environment, so live cross-model execution is intentionally not a Task-39 acceptance requirement. Task 39 is verified strictly with deterministic protocol, unit, integration, and runtime tests. Real hosted-client interoperability is proven later in Task 35 under eligible accounts.

## Locked decisions / invariants

1. **Exact literal replacement**: Zero fuzzy matching, zero whitespace/indentation normalization, zero Unicode NFC/NFD transformation, zero regex interpretation.
2. **Safe literal substitution**: Do not use JavaScript `replaceAll(old, new)` or pattern-interpreting replacement because agent code contains `$*` patterns (`$&`, `$'`, `$\``, `${...}`). Use literal manual slicing or safe split/join.
3. **Single ProjectCoordinator lease**: Resolve `authorizedWorkspace()` once, then execute `runtime.readFile()`, decode, match, replace, and `runtime.writeFile()` inside a single `serialized(appId, ...)` closure.
4. **Context conflicts**:
   - `0 matches` → `edit.context_not_found` (HTTP 409, retry: `inspect_first`, next_action: `inspect_source_before_retry`, safe details: `{ path }`).
   - `>1 matches && !replace_all` → `edit.context_ambiguous` (HTTP 409, retry: `inspect_first`, next_action: `inspect_source_before_retry`, safe details: `{ path, match_count }`).
   - `1 match` or (`>1 matches && replace_all`) → apply replacement.
5. **No-op behavior**: If `old_text === new_text`, validate context first (0 matches → `context_not_found`, >1 without replace_all → `context_ambiguous`), then return `{ path, replacements: 0, changed: false }` without writing the file.
6. **Preserve formatting and raw bytes**:
   - Detect and preserve UTF-8 BOM (`0xEF, 0xBB, 0xBF`).
   - Preserve CRLF vs LF line endings without normalization.
   - Preserve missing final newline.
7. **Size constraints**:
   - Bounded string lengths in schema.
   - Enforce `new TextEncoder().encode(resultingFile).byteLength <= MAX_FILE_BYTES` on execution. If exceeded, throw existing `request.validation_failed` with `details.fields = ["new_text"]`.
8. **No source echoing in errors/results**: Compact result `{ path, replacements, changed }`. Zero source in error details or telemetry.

## Implementation Milestones

### Milestone 1 — Canonical Protocol Schemas & Errors
- In `packages/protocol/src/workspace.ts`:
  - `WorkspaceEditInputSchema`: `{ app_id, path, old_text, new_text, replace_all?: boolean }`
  - `WorkspaceEditResultSchema`: `{ path, replacements: number, changed: boolean }`
- In `packages/protocol/src/errors.ts`:
  - Add `inspect_source_before_retry` to `NextActionSchema`.
  - Add `edit.context_not_found` and `edit.context_ambiguous` error definitions.
  - Add typed safe error details: `EditContextNotFoundDetailsSchema`, `EditContextAmbiguousDetailsSchema`.
  - Add to `SafeErrorDetailsSchema` and `ErrorSafeDetailsMap`.
- In `packages/protocol/src/manifest.ts`:
  - Add `workspace.edit` manifest entry (`scope: workspace:write`, `consequence: DEVELOPMENT_WRITE`, `retry: inspect_first`, `bounded: true`, `annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }`).
- Update protocol tests.

### Milestone 2 — Headless IDE Service Implementation
- In `apps/platform/src/ide/service.ts`:
  - Add `editFile(principal, appPublicId, input)`:
    - Authorize workspace once: `const { appId, source } = await this.authorizedWorkspace(...)`.
    - Single serialization closure: `await this.serialized(appId, async () => { ... })`.
    - Read bytes from runtime.
    - Check BOM prefix (`0xEF, 0xBB, 0xBF`), decode remainder with fatal UTF-8.
    - Deterministic literal non-overlapping occurrence counting.
    - Enforce 0 / 1 / >1 match rules and old==new no-op.
    - Slice-based literal replacement.
    - Verify byte length <= `MAX_FILE_BYTES`.
    - Write resulting bytes (re-attaching BOM if originally present) via runtime.
    - Return `{ path, replacements, changed }`.
- In `apps/platform/src/ide/http.ts`:
  - Add `PATCH /:appId/workspace/files` calling `service.editFile`.

### Milestone 3 — Typed MCP Exposure & Comprehensive Verification
- In `apps/platform/src/ide/mcp.ts`:
  - Register `workspace.edit` with `registerVibeEasyTool`.
- Comprehensive test suite:
  1. unique one-line replacement
  2. multiline replacement
  3. deletion via `new_text=""`
  4. `replace_all`
  5. zero-match conflict (`edit.context_not_found`)
  6. multiple-match conflict (`edit.context_ambiguous`)
  7. old==new no-op (`replacements: 0, changed: false`, no write)
  8. literal `$*` patterns (`$&`, `$'`, `$\``, backticks, backslashes, template strings `${foo}`)
  9. Unicode exact-match behavior without normalization
  10. CRLF preservation
  11. BOM preservation
  12. no-final-newline preservation
  13. resulting-file size limit (`request.validation_failed` with `fields: ["new_text"]`)
  14. invalid UTF-8 rejection (`request.validation_failed`)
  15. path validation through existing runtime boundary
  16. concurrency test proving single lease execution
- Verification:
  - `pnpm --filter @vibeeasy/protocol test`
  - `pnpm --filter @vibeeasy/platform test:unit`
  - `pnpm --filter @vibeeasy/platform test:integration`
  - `pnpm check:architecture`
  - `corepack pnpm check`

# Acceptance Criteria

- [x] `WorkspaceEditInputSchema` and `WorkspaceEditResultSchema` exported from `@vibeeasy/protocol`;
- [x] `edit.context_not_found` and `edit.context_ambiguous` defined with typed safe details and `inspect_source_before_retry`;
- [x] `workspace.edit` registered in public contract manifest with `idempotentHint: false` and `destructiveHint: true`;
- [x] `editFile` executes inside one ProjectCoordinator lease across read-match-write;
- [x] matching is literal and non-overlapping with zero fuzzy/heuristic repair;
- [x] replacement does not interpret `$` substitution patterns;
- [x] UTF-8 BOM, CRLF, and no-final-newline are preserved;
- [x] old==new returns `changed: false` after validating context presence;
- [x] byte size limit `MAX_FILE_BYTES` enforced on resulting file;
- [x] REST `PATCH /:appId/workspace/files` and MCP `workspace.edit` share the same service logic;
- [x] all 16 required test cases pass;
- [x] `corepack pnpm check` is green.

# Completion report

Report:
```text
Implemented:
- workspace.edit schema, safe errors, service semantics, MCP registration, and REST route
Tests:
- 16 required test cases pass
- manifest and architecture checks pass
Docs impact:
- docs/agent-interface.md and docs/architecture.md updated
Follow-ups intentionally not done:
- Task 53 (Deterministic AX harness foundation)
```
