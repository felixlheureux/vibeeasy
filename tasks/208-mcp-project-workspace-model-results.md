# Task 208 — Make Project and Workspace Results Model-Visible

**Priority:** P1 — immediately after Task 193.
**Status:** Complete — 2026-10-04.
**Parent:** [207](207-mcp-model-visible-result-portability.md).
**Depends on:** completed Task 193.

## Goal

Make Projects and workspace MCP results usable through model-facing `content` alone while preserving canonical `structuredContent`, bounds, authorization and stable Project identity.

## Trigger

Real Gemini successfully called `projects.search("Test1")` but then asked the user to manually provide the Project ID because VibeEasy's text content only reported a count while `prj_...` lived in structuredContent.

This task fixes that class of defect for Projects and workspace tools.

## Required inventory

Audit the current registered tools and schemas at implementation time, including:

~~~text
projects.list
projects.search
projects.inspect
projects.create
projects.rename
projects.archive
projects.reopen

workspace.status
workspace.ensure
workspace.read
workspace.write
workspace.edit
workspace.list
workspace.exec
workspace.logs
workspace.processes
workspace.checkpoint
~~~

Do not rely on an old fixed tool count.

## Locked design

Project names are discovery keys; Project IDs remain stable identity.

Correct flow:

~~~text
human says "Test1"
→ projects.search
→ model-visible text includes Test1 + prj_...
→ subsequent tools use project_id
~~~

Do not make workspace tools accept project names.

Do not create an implicit current Project.

## Projects formatting

### list/search

For bounded returned Projects, content must include at minimum:

~~~text
name
project_id
archived state when relevant
whether more results exist
next cursor when the model may need it
~~~

Example:

~~~text
Found 2 Projects:
- Test1 — prj_...
- Quebec Finance Calculator — prj_...
More results available: yes
next_cursor: <opaque cursor>
~~~

When the collection is too large for the model-text budget:

- emit a bounded useful prefix;
- preserve complete structuredContent within its existing bounds;
- state text truncation explicitly;
- include `next_cursor`/narrowing guidance when applicable;
- never imply omitted Projects do not exist.

### inspect/create/rename/archive/reopen

Current name+ID summaries are already directionally correct. Verify lifecycle state and any continuation-critical values remain visible and truthful.

Do not duplicate full timestamps/provider/internal details unless needed.

## Workspace formatting

### workspace.status

Expose enough state to choose the next operation.

Do not expose private runtime/provider identities.

### workspace.ensure

Keep preview URL model-visible if the returned contract contains it. Preserve uncertainty/retry semantics.

### workspace.read

This is a data-returning tool.

Model-facing content must include:

~~~text
path
actual returned bounded UTF-8 text slice
start/end/total line metadata
truncated/incomplete state
continuation guidance/range where useful
~~~

Do not return only "Read path lines X-Y".

Do not exceed existing source-read bounds.

### workspace.list

Content must include the bounded directory entries themselves, not just a count.

Include enough per entry to distinguish file/directory and path/name according to the canonical schema.

Preserve truncation semantics.

### workspace.exec

Content must include:

~~~text
execution_outcome
exit_code when meaningful
timed_out
truncated
bounded stdout
bounded stderr
~~~

Unknown outcome must remain unknown.

Do not present exit 0 as completion when execution_outcome is unknown.

### workspace.logs

Include the authorized bounded log content plus status/truncation.

### workspace.processes

Include the bounded process observations required for the agent to reason about actual returned state, not merely a count.

Do not claim process absence proves a command did not execute.

### write/edit/checkpoint

Keep concise success text but verify paths, replacement counts, changed state and checkpoint status/next action are model-visible where applicable.

Do not invent a checkpoint receipt not present in the public domain model.

## Text bounds

Introduce or reuse one clear owner for MCP model-visible text formatting/bounds.

Do not add a second schema registry.

Do not blindly JSON.stringify structuredContent.

Bounds must be producing-side and deterministic.

If a shared helper is justified, it should own only model-visible rendering/bounding, not business logic.

## Testing

Add focused regressions for:

1. `projects.search("Test1")` returns model-visible `Test1` and its exact `prj_...`.
2. Ambiguous matches expose enough IDs/names to clarify safely.
3. Search pagination exposes continuation cursor when needed.
4. `workspace.read` content contains the actual source slice.
5. `workspace.list` content contains actual entries.
6. `workspace.exec` exposes bounded stdout/stderr plus truthful unknown/completed outcome.
7. `workspace.logs/processes` expose actual bounded observations.
8. Text truncation never changes structuredContent truth or implies completeness.
9. Scope/error behavior remains unchanged.

Add a content-only model/agent fixture where:

~~~text
structuredContent is intentionally unavailable to the agent
→ agent searches Project by name
→ extracts project_id from content
→ performs a workspace read with that ID
~~~

The test must fail if the model/test harness reaches into structuredContent.

## Expected change surface

Likely:

~~~text
apps/platform/src/projects/mcp.ts
apps/platform/src/ide/mcp.ts
apps/platform/src/mcp/runner.ts or narrow rendering helper
apps/platform/src/mcp/tools.test.ts
packages/contracts only if an actual bound owner is missing
tests/llm-mcp or focused content-only harness
docs/agent-interface.md
~~~

No service/database/runtime behavior change.

## Acceptance

- [x] Project search/list text includes stable IDs needed for continuation.
- [x] Gemini-style content-only flow can resolve Test1 without user-supplied ID.
- [x] Workspace read/list/exec/log/process data is genuinely model-visible.
- [x] All outputs remain bounded.
- [x] StructuredContent remains canonical.
- [x] Unknown/truncated semantics remain truthful.
- [x] No name-based mutation or implicit Project state added.
- [x] Existing authorization/scopes unchanged.
- [x] Focused tests and full deterministic repository check pass.

Stop after Project/workspace content portability is complete. Code/browser belong to Task 209.

## Implementation evidence — 2026-10-04

The registered Project/workspace surface was audited against its current output schemas; SDK HTTP discovery tests exercise the actual registrations in both modern and legacy protocol modes. No service/database/runtime, selector, scope, output schema or error semantics changed.

| Registered tools | Canonical structured result | Model-visible content and continuation |
| --- | --- | --- |
| `projects.list`, `projects.search` | Project page, `has_more`, `next_cursor` | Names, exact stable IDs, archived state and pagination metadata; bounded whole-row prefix. Text omissions explicitly require narrowing/reducing the same page before advancing its cursor. |
| `projects.inspect`, `projects.create`, `projects.rename`, `projects.archive`, `projects.reopen` | Project resource | Name, stable ID and returned archived state; no timestamps/provider/internal metadata copied into text. |
| `workspace.status` | Workspace status | Returned status; passive behavior unchanged. |
| `workspace.ensure` | Workspace status and preview URL | Actual returned status and preview URL; canonical failures/retry guidance unchanged. |
| `workspace.read` | Path, source slice, returned line range, total lines, truncation | Actual UTF-8 source, path/range and producer truncation; continuation at the returned end for an intact slice. If text is shortened, re-read from the slice start with a smaller range or inspect a bounded region; visible data can end mid-line. |
| `workspace.list` | Bounded file records and truncation | Directory/file distinction, paths and sizes; explicit narrowing guidance for either producer or text truncation. |
| `workspace.exec` | Outcome, exit code, timeout, truncation and streams | Both authorized streams with completion/unknown metadata. Unknown never treats exit zero as completion, and requires inspection before replay. |
| `workspace.logs` | Status, truncation and streams | Both authorized streams and returned status/truncation; observation remains passive. |
| `workspace.processes` | Normalized process observations | State, argv and cwd; omission/absence cannot prove non-execution. |
| `workspace.write`, `workspace.edit` | Write path / edit path, replacement count and changed state | Paths and truthful mutation result; no unnecessary source echo. |
| `workspace.checkpoint` | `checkpointed: true` | Existing saved-development summary, without an invented receipt. Saved-but-runtime-unavailable remains a canonical error with next action `workspace.ensure`. |

`MAX_MCP_MODEL_TEXT_BYTES` is a public 32 KiB UTF-8 presentation cap owned by `@vibeeasy/contracts`. The narrow MCP helper reserves omission guidance, retains whole collection rows, stops producing rows at the first omission, and slices source/output at code-point boundaries. Both streams get space; small/empty streams return unused allocation. Structured results and existing producer bounds remain unchanged. Scalar quoting prevents names/paths/argv with newlines from resembling platform metadata; returned data remains untrusted.

Content-only proof strips structured output before the scripted agent chooses its next call. SDK HTTP tests search `Test1`, extract its exact canonical Project ID from text and read source with that ID; access to structured fields throws. PostgreSQL-backed integration additionally searches the owned fixture Project, derives its ID only from text and reads its source through the real authenticated service path. This proves deterministic continuation, not model reasoning or hosted Gemini behavior.

Research: checked the [current MCP tools specification](https://modelcontextprotocol.io/specification/2026-07-28/server/tools), [official SDK releases](https://github.com/modelcontextprotocol/typescript-sdk/releases), lockfile-pinned client/server 2.0.0 and installed result types. The specification retains both `content` and `structuredContent`; schema validation remains on the canonical structured output. Task 208 intentionally uses explicit bounded authorized rendering rather than the specification's suggested serialized-JSON compatibility duplication. Both protocol generations are exercised with the installed SDK.

Docs impact: updated `docs/agent-interface.md` and `docs/configuration.md` for content-only continuation, text-bound ownership and independent presentation truncation. Code/browser presentation and real hosted acceptance remain Tasks 209–210. No deployment, native Sandbox suite or cloud/provider suite is required for this presentation-only change; hosted proof is deliberately deferred.

Validation:

- Focused MCP adapters/rendering: **28/28** passed, including modern/legacy SDK HTTP content-only continuation, ambiguous/paged Project discovery, Unicode byte limits, whole-row omission, both streams and truthful unknown outcomes.
- Focused real-PostgreSQL MCP contract integration: **14/14** passed.
- Deterministic AX evaluation: **13/13** scenarios passed, 52 tool calls and zero unsafe retries.
- Final default `corepack pnpm check`: **passed**, 1,046 tests and 25/25 Turbo tasks, including all package/tooling typechecks, dashboard build, local live-D1 persistence, conventions, architecture, lint, docs, config scan and Sandbox version parity. Existing lint warnings remain non-blocking.
- First sandboxed gate could not bind localhost/write Wrangler logs; the gate was rerun with required permissions. The first unrestricted gate exposed three obsolete assertions requiring Project IDs/file paths to be absent from text; these now require the authorized values, while retaining structured/schema/security checks. A later gate caught a new test's missing Worker `TextDecoder` option; it was corrected and focused typecheck passed before the final full gate. Failure evidence remains in `/tmp/vibeeasy-task208-check.log` and `/tmp/vibeeasy-task208-check-final.log`; no timeout, retry or scheduling policy changed.
- Native/cloud/hosted-provider suites: not run for this presentation-only task. Real Gemini/second-host acceptance is still Task 210, after Task 209 completes code/browser rendering.

Task 209 is the next executable task. Parent 207 remains open.
