# Task 207 — MCP Model-Visible Result Portability

**Type:** Parent Plan / Post-Cutover MCP Interoperability Gate — execute children, not this file.
**Status:** Closed by explicit operator acceptance on 2026-10-04 after Tasks 208–209; Task 210 hosted proof waived, not passed.
**Priority:** P1 — immediately after Task 193, before Task 187.
**Working branch:** continue from the branch that completes Task 193.
**Predecessor:** Task 178 remains completed historical discovery/metadata work. Do not reopen it.

## Trigger / observed hosted-client defect

Real Gemini behavior exposed a portability defect after:

~~~text
User: continue working on Test1
→ Gemini called projects.search successfully
→ VibeEasy returned Test1's stable prj_... ID in structuredContent
→ model-visible content only said:
   "Found 1 project(s). See structured Projects for names/IDs."
→ Gemini could not see the ID needed by workspace/code/browser tools
→ Gemini asked the user to manually paste the Project ID
~~~

This is not a Project lookup defect. It is an MCP result-presentation defect.

The same architectural risk exists anywhere VibeEasy returns actionable/continuation data only in `structuredContent` while `content` contains only a count/status sentence.

## Goal

Make every current MCP tool usable by a model even when the host exposes only standard model-facing `content` and does not make `structuredContent` available to the model.

Keep canonical structured output for clients/applications. Add only bounded, safe, action-relevant model-visible details.

Target contract:

~~~text
structuredContent
→ canonical machine-readable typed result

content
→ bounded model-readable result sufficient to:
   understand what happened,
   continue safely,
   supply required opaque values to the next tool,
   inspect useful returned data,
   preserve uncertainty/truncation/error semantics
~~~

## Core portability rule

If tool A returns a value the model may need to supply to tool B or use to decide the next action, that value must be represented in model-visible `content`.

Examples include, when applicable:

~~~text
Project names + project_id
opaque continuation cursors
file paths and returned source text/ranges
directory entries
command stdout/stderr + outcome
log/process observations
code symbols/locations/diagnostics
browser semantic elements/events + event cursor
preview URL when useful to the workflow
operation/checkpoint receipts or authoritative next-action data
~~~

Do **not** dump all structured JSON blindly.

Content must remain:

~~~text
bounded
safe
privacy-preserving
truthful
compact enough for model context
explicit about truncation/unknown outcomes
~~~

## Locked decisions

- Project identity remains stable `project_id`; do not make every workspace/code/browser tool accept names.
- No implicit current Project/global selector state.
- Keep `projects.search → project_id → subsequent tools`.
- Preserve structuredContent and output schemas.
- No Gemini-specific result shape or vendor fork.
- No broad JSON stringify fallback.
- No source/log/private-provider leakage beyond the information the specific tool is already authorized to return.
- No weakening of result/output bounds.
- No invented durability/receipt claims.
- Task 178 completion record remains historical; this gate is the hosted-presentation follow-up Task 178 explicitly anticipated.
- Task 187 approval ergonomics runs only after this result-portability gate, so approval work is tested against a usable model-visible surface.

## Current high-risk examples to audit

At authoring, examples include:

~~~text
projects.list/search
→ content gives count only; names/IDs structured-only

workspace.read
→ content gives path/range summary; returned source text structured-only

workspace.list
→ content gives count; file entries structured-only

workspace.exec
→ content gives outcome; stdout/stderr structured-only

workspace.logs
→ content gives status; log body structured-only

workspace.processes
→ content gives count; process records structured-only

code.outline
→ content gives symbol count; symbols structured-only

code.definition/references
→ content gives location count; paths/positions structured-only

code.diagnostics
→ content gives diagnostic count; actual diagnostics structured-only

browser.inspect
→ content gives event count; semantic elements/events/cursor structured-only

projects.inspect/create/rename/archive/reopen
→ already expose name/ID in text; verify not regress

browser.screenshot
→ image content exists; verify metadata/continuation remains sufficient
~~~

Re-read current schemas/registrations before implementation; do not assume this list is complete or still exact after Task 193.

## Execution

1. [208 — Projects and workspace model-visible results](208-mcp-project-workspace-model-results.md)
2. [209 — Code/browser results and full-catalog portability regression](209-mcp-code-browser-model-results.md)
3. [210 — Hosted-client result-presentation acceptance](210-mcp-hosted-result-presentation-acceptance.md)
4. Close this parent, then execute Task 187.

Order:

~~~text
193 → 208 → 209 → 210 → close 207 → 187
~~~

## Result-content design requirements

### Bounded text

Use concise deterministic formatting.

For collection results, prefer compact lines/tables such as:

~~~text
Found 2 Projects:
- Test1 — prj_...
- Quebec Finance Calculator — prj_...
More results available: yes
~~~

Do not stringify the entire object.

When result volume exceeds the model-text budget:

~~~text
preserve structuredContent
emit the maximal useful bounded prefix/slice
state that model-visible text is truncated
include the continuation/narrowing action needed
never imply omitted data is absent
~~~

### Source and observation content

For tools whose purpose is to return text/data to the agent, model-visible `content` must contain that authorized bounded data.

Examples:

~~~text
workspace.read
→ actual returned source slice, path/range/truncation

workspace.exec
→ completion/unknown metadata + bounded stdout/stderr

workspace.logs
→ status + bounded returned log text

code diagnostics
→ bounded path/position/message details

browser.inspect
→ bounded semantic targets/events and returned cursor
~~~

Do not expose extra internal/provider information merely because text is now model-visible.

### Images

Keep image blocks as model-visible content for screenshot tools. Do not base64-dump images into text.

### Unknown/truncated/error behavior

Model text must never turn:

~~~text
unknown → completed
truncated → complete
failed read → missing file
empty due to error → no results
saved-but-runtime-unavailable → unsaved
~~~

Canonical errors remain errors.

## Proof model

Test both views separately:

~~~text
full client
→ structuredContent + content remain coherent

content-only host simulation
→ model receives no structuredContent
→ can still continue the intended workflow
~~~

The content-only simulation is mandatory. It must not secretly inspect structuredContent when deciding the next call.

## Acceptance

- [ ] All currently registered MCP tools are inventoried from real registration/discovery, not a hand-maintained count.
- [ ] Every tool's model-visible content is audited against its output schema and next-tool dependencies.
- [ ] Continuation-critical opaque values are model-visible.
- [ ] Data-returning tools include their useful bounded authorized data in content.
- [ ] Structured output remains canonical and unchanged unless a real schema defect is separately justified.
- [ ] No generic JSON duplication fallback is introduced.
- [ ] Content/text bounds are explicit and tested.
- [ ] Unknown/truncated/error semantics remain truthful.
- [ ] Content-only host simulation can perform coherent multi-tool workflows.
- [ ] Real Gemini can find Test1 by name and continue without asking the user for a Project ID.
- [ ] Task 187 remains next only after this gate closes.

## Stop / report

Report tool-by-tool disposition:

~~~text
tool
structured result
model-visible content
continuation-critical values
bound/truncation behavior
content-only regression
hosted evidence
~~~

Stop after result portability is proven. Do not expand into approval-policy changes owned by Task 187.

## Operator closeout — 2026-10-04

Tasks 208–209 completed the catalog audit, bounded actionable content and content-only regressions. The user explicitly closed Task 210 and requested Task 187 next because hosted Gemini acceptance was unavailable. This parent is closed for sequencing by that instruction; fresh Gemini/second-host behavior remains unverified. See [Task 210](210-mcp-hosted-result-presentation-acceptance.md#operator-closeout--2026-10-04) for exact evidence and waived criteria. No hosted success or deployment is inferred from deterministic tests.
