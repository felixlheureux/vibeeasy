# Task 208 — Make Project and Workspace Results Model-Visible

**Priority:** P1 — immediately after Task 193.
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

- [ ] Project search/list text includes stable IDs needed for continuation.
- [ ] Gemini-style content-only flow can resolve Test1 without user-supplied ID.
- [ ] Workspace read/list/exec/log/process data is genuinely model-visible.
- [ ] All outputs remain bounded.
- [ ] StructuredContent remains canonical.
- [ ] Unknown/truncated semantics remain truthful.
- [ ] No name-based mutation or implicit Project state added.
- [ ] Existing authorization/scopes unchanged.
- [ ] Focused tests and full deterministic repository check pass.

Stop after Project/workspace content portability is complete. Code/browser belong to Task 209.
