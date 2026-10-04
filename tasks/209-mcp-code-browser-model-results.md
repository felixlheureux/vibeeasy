# Task 209 — Make Code and Browser Results Model-Visible

**Priority:** P1.
**Parent:** [207](207-mcp-model-visible-result-portability.md).
**Depends on:** [208](208-mcp-project-workspace-model-results.md).

## Goal

Finish the MCP result-portability audit for code and browser tools, then add a full-catalog regression proving every registered tool exposes sufficient bounded model-facing content for its intended next action.

## Required inventory

Audit current discovery at implementation time, including at least:

~~~text
code.outline
code.definition
code.references
code.diagnostics

browser.open
browser.close
browser.inspect
browser.screenshot
browser.interact
~~~

Also re-audit all Project/workspace tools changed by Task 208 so the final matrix covers the complete registered surface.

## Code tools

### code.outline

Model-facing content must include the bounded symbols themselves, not only the symbol count.

Include the useful schema fields required to navigate/read/edit source.

Preserve hierarchy/depth/truncation semantics.

### code.definition / code.references

Content must include returned bounded locations:

~~~text
path
line
character
other public location metadata needed by the next read/edit
~~~

External omitted count and truncation remain explicit.

### code.diagnostics

Content must include actual bounded diagnostics:

~~~text
path
line/character/range as exposed publicly
severity/category if public
message
truncation/scanned-file metadata
~~~

Do not dump provider/compiler internals not present in the public result.

## Browser tools

### browser.open

Expose any public continuation-critical browser/preview information returned by the schema.

Do not expose internal provider session IDs/capabilities that are intentionally private.

### browser.inspect

This is a data-returning tool.

Content must include the actual bounded semantic elements/events the agent needs for the next `browser.interact`.

If the result has an opaque event cursor/continuation token, make it model-visible.

Do not return only "N events observed."

### browser.interact

Keep concise applied/unknown result text according to the actual schema.

If result includes state needed for subsequent inspection, expose it.

Do not manufacture successful completion.

### browser.screenshot

Preserve the image block as the primary model-visible payload.

Keep relevant public metadata in text/structured output.

Never base64-dump image bytes into text.

### browser.close

Concise result is sufficient unless the output contract has a continuation-critical field.

## Full-catalog audit

Create one generated/parameterized inventory from actual server registration/discovery.

For every currently registered MCP tool record:

~~~text
tool name
output schema category
structuredContent present?
model-visible content form
required continuation values
bound/truncation behavior
image/data blocks if applicable
~~~

Do not hardcode "26" as an immutable product invariant.

Tests should fail when a newly registered tool has no explicit model-visible-result disposition.

Avoid giant snapshots; use small semantic assertions/categories.

## Content-only host regression

Build a host simulation that intentionally strips/hides `structuredContent` before the model/decision layer sees a result.

Prove representative workflows:

~~~text
name → projects.search → project_id
→ workspace.read actual source
→ code.outline/diagnostics actual details
→ browser.open
→ browser.inspect semantic target/cursor
→ browser.interact using model-visible target
~~~

The harness may preserve raw structuredContent for independent test assertions, but the agent/decision code must not access it.

## Security/privacy

Audit content expansion carefully.

Do not expose:

~~~text
provider IDs
ownership Workspace internals
OAuth tokens/cookies
signed capabilities
private Git credentials
raw browser secrets
unbounded customer source/logs
internal error causes
~~~

Only data already authorized by the tool's public result may be rendered.

## Bounds

Use existing per-tool result limits wherever possible.

If model-text formatting needs a separate character/byte ceiling, give it one canonical owner and test multibyte UTF-8 behavior.

Do not silently slice after constructing an unbounded string.

## Docs

Update `docs/agent-interface.md` with the durable contract:

~~~text
structuredContent is canonical machine data,
but agents must not require host exposure of it for normal workflow continuity.

Model-facing content carries bounded actionable result details.
~~~

Do not promise every client displays both channels identically.

## Acceptance

- [ ] Code tools expose actual bounded symbols/locations/diagnostics in content.
- [ ] Browser inspect exposes actual bounded semantic events/elements and continuation cursor if applicable.
- [ ] Screenshot still uses image content, not text duplication.
- [ ] Full current tool catalog has an explicit result-presentation disposition.
- [ ] New-tool regression fails if content is insufficient for its result category.
- [ ] Content-only representative Project→workspace→code→browser flow succeeds.
- [ ] No private/provider/secret data is newly exposed.
- [ ] Text bounds/truncation are tested.
- [ ] Full deterministic repository check and AX/local-model interface proof pass.

Stop after full deterministic content portability is proven. Real hosted clients are Task 210.
