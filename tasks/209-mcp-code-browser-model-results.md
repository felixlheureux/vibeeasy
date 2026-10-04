# Task 209 — Make Code and Browser Results Model-Visible

**Priority:** P1.
**Status:** Complete — 2026-10-04.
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

- [x] Code tools expose actual bounded symbols/locations/diagnostics in content.
- [x] Browser inspect exposes actual bounded semantic events/elements and continuation cursor if applicable.
- [x] Screenshot still uses image content, not text duplication.
- [x] Full current tool catalog has an explicit result-presentation disposition.
- [x] New-tool regression fails if content is insufficient for its result category.
- [x] Content-only representative Project→workspace→code→browser flow succeeds.
- [x] No private/provider/secret data is newly exposed.
- [x] Text bounds/truncation are tested.
- [x] Full deterministic repository check and AX/local-model interface proof pass.

Stop after full deterministic content portability is proven. Real hosted clients are Task 210.

## Implementation and result-presentation audit

Actual SDK `tools/list` drives the parameterized catalog in `apps/platform/src/mcp/tools.test.ts`. Each discovered registration must have an explicit disposition, matching public schema fields, actionable text assertions and a successful schema-validated call. Discovery and disposition keys must match; no fixed tool count is an invariant. The same check runs with modern and legacy SDK HTTP transports.

All successful tools retain canonical structured content. Each table row below has content-only semantic assertions in the discovered catalog; collection/stream boundary tests also retain independent structured-truth assertions. The shared public `MAX_MCP_MODEL_TEXT_BYTES` cap remains 32 KiB UTF-8. Collection rows are whole and lazily produced until the first omission; scalar values are quoted. Presentation truncation has explicit guidance and does not alter producer truncation or structured truth. Existing source/log/process/list producer limits remain in force.

| Tool | Structured category | Model-facing continuation values | Bounds/truncation and blocks |
| --- | --- | --- | --- |
| `projects.list` | Project page | Names, IDs, archived state, more-results flag, cursor | Bounded whole rows; narrow omitted page before advancing cursor |
| `projects.search` | Project page | Names, IDs, archived state, more-results flag, cursor | Same; ambiguous matches remain data |
| `projects.inspect` | Project identity | Name, ID, archived state | Compact bounded identity text |
| `projects.create` | Project identity | Name, ID, archived state | Compact bounded identity text |
| `projects.rename` | Project identity | Name, ID, archived state | Compact bounded identity text |
| `projects.archive` | Project identity | Name, ID, archived state | Compact bounded identity text |
| `projects.reopen` | Project identity | Name, ID, archived state | Compact bounded identity text |
| `workspace.status` | Status | Actual returned status | Passive observation; fixed status text |
| `workspace.ensure` | Status/preview | Actual status and public preview URL | Bounded text; canonical error guidance unchanged |
| `workspace.read` | Source slice | Actual source, path, returned line range/total, continuation | Producer + UTF-8 presentation truncation; incomplete read cannot justify whole-file replacement |
| `workspace.list` | Directory entries | Paths, file/directory kind and size | Bounded whole rows; narrowing guidance |
| `workspace.exec` | Command outcome/streams | Outcome, meaningful exit code, timeout/truncation, stdout/stderr | Fair stream budget; unknown requires inspection before replay |
| `workspace.logs` | Log observation | Status, truncation, actual stdout/stderr | Passive bounded streams |
| `workspace.processes` | Process observations | State, argv, cwd | Bounded rows; absence cannot prove non-execution |
| `workspace.write` | Mutation | Written path | Compact bounded result |
| `workspace.edit` | Mutation | Path, replacements, changed | Compact bounded result |
| `workspace.checkpoint` | Durability result | Saved-development status | Fixed text; no invented receipt or production claim |
| `code.outline` | Symbols | Source path, name, kind, container, one-based start/end range | Bounded whole rows, producer/presentation truncation, source-read guidance; flat public container hierarchy preserved |
| `code.definition` | Locations | Path, one-based start/end range, external omitted count | Bounded whole rows; query/source narrowing guidance |
| `code.references` | Locations | Path, one-based start/end range, external omitted count | Same |
| `code.diagnostics` | Diagnostics | Path/range, severity, code, actual message, scope, source generation, scanned files | Bounded whole rows; advisory/truncation preserved |
| `browser.open` | Status | Browser ready/open | Fixed text; schema has no public session/preview capability |
| `browser.inspect` | Semantic observation | URL/title, role/name targets, safe event sequence/kind/detail/status, opaque cursor, gap and both truncation flags | Bounded whole rows; events precede the larger element collection. History gaps remain explicit; omitted text requires inspection before cursor advancement |
| `browser.interact` | Mutation | Applied status and resulting public URL | Bounded text; unknown remains a safe canonical error, never applied |
| `browser.screenshot` | Image metadata | Width, height and JPEG type | JPEG image block once; metadata in text/structured content; no image-byte text dump |
| `browser.close` | Status | Closed status | Fixed text |

No provider/session IDs, signed capabilities, cookies, tokens, compiler internals or internal error causes were added to text. Renderers select authorized public fields explicitly, without a generic JSON fallback. Screenshot bytes remain confined to the image block.

The content-only decision helper discards structured data and throws on access to any field except model-facing text. It searches Test1, derives the exact canonical ID, reads actual source, observes symbol/diagnostic details, opens the browser, derives role/name and cursor from text, interacts with that exact target, and continues inspection with that cursor. This is deterministic interface proof, not inference-model or hosted-client reasoning. SDK output validation remains real; domain/provider fixtures are narrow owned boundaries. Task 208's PostgreSQL discovery/read proof remains intact.

Research: checked the [current MCP tools specification](https://modelcontextprotocol.io/specification/2026-07-28/server/tools), [official SDK releases](https://github.com/modelcontextprotocol/typescript-sdk/releases), lockfile-pinned MCP client/server 2.0.0, current public code/browser schemas and the existing typed image runner. Both content and structured channels remain supported; explicit bounded public rendering preserves schema validation. No Browser Run/provider implementation changed.

Docs impact: updated `docs/agent-interface.md` for the full-catalog content-only contract and `docs/configuration.md` to record the same existing text cap across all MCP tools. Updated `docs/testing.md` and `docs/configuration.md` for the verified local D1 CLI telemetry-isolation correction needed by the deterministic gate. Public schemas, authorization, retries and producer bounds are unchanged.

Validation:

- Focused MCP adapter/rendering tests: **34/34 passed**, including modern/legacy HTTP content-only flow, full discovered catalog, code/browser multibyte bounds, whole rows, cursor/gap flags, quoted scalar data, screenshots and truthful unknown outcomes.
- Deterministic AX: **13/13 passed**, 52 calls, three recovered conflicts and zero unsafe retries.
- Platform `tsc --noEmit`: **passed**.
- Final default `corepack pnpm check`: **passed**, 1,052 tests and **25/25** Turbo tasks, including PostgreSQL, Worker/local-D1 proof, typechecks, dashboard build and all static/architecture/docs/config checks. Evidence: `/tmp/vibeeasy-task209-check-final.log`. The initial sandboxed run failed to bind localhost/write Wrangler logs; subsequent runs used required permissions. Focused development caught an obsolete interaction call-count assertion after the new flow and an undersized browser truncation fixture; the assertion counts both intended interactions and the fixture now uses schema-bounded maximum events/elements. No test timeout, retry or scheduling policy changed.
- Native/cloud/hosted/model-inference suites: not run for this presentation-only change. Hosted acceptance remains Task 210.

### Deterministic gate failure investigation

The first unrestricted gate failed two `local-d1-export.runtime.test.ts` cases at their existing `execFileSync` **30,000 ms** deadline, on the first local execute in each case; this was not the outer **120,000 ms** test deadline. First-failure log: `/tmp/vibeeasy-task209-check-full.log`. Wrangler logs at `22:48:32` and `22:49:02` show SQL succeeded within 317/604 ms respectively, then telemetry remained active before subprocess timeout. The owned fixture teardown removed its temporary root, and post-run process inspection found no live Wrangler/workerd/Vitest descendants. An unchanged isolated reproduction passed all three cases in 43.88 seconds, with the first case taking 36.29 seconds; this is isolated evidence, not a passing aggregate.

Pinned Wrangler **4.136.2** reads `WRANGLER_SEND_METRICS`; the two local-D1 harnesses had set ineffective `CLOUDFLARE_SEND_METRICS`. Installed `currentAgentSkillsInstalledForTelemetry` skips agent-skill inspection only when metrics are disabled, and `trackDispatch` retains pending telemetry promises. The isolated first-command log shows SQL completed at `22:51:05.235`, while telemetry agent-skill inspection continued until `22:51:23.955`, followed by failed telemetry delivery. This identifies post-query telemetry work as the awaited phase; it does not prove a universal runtime or scheduling root cause.

Changed only the telemetry environment key in the local D1 export and starter live-D1 child-process harnesses. SQL, provider fixture fidelity, resource scheduling, cleanup, command bounds and timeouts are unchanged. Corrected isolated D1 proof passed **3/3** in **10.42 seconds**, with cases taking 4.90/4.00/1.39 seconds. The full normal gate then passed all 25 tasks with this explicit isolation correction; the D1 CLI cases also passed under normal scheduling. Evidence: `/tmp/vibeeasy-task209-d1-isolated.log` and `/tmp/vibeeasy-task209-d1-fixed.log`.

Research for this validation correction used the installed Wrangler skill, current [official D1 CLI docs](https://developers.cloudflare.com/d1/wrangler-commands/), [Wrangler environment docs](https://developers.cloudflare.com/workers/wrangler/system-environment-variables/), the [pinned release](https://github.com/cloudflare/workers-sdk/releases/tag/wrangler%404.136.2) and installed implementation. The exact environment switch/telemetry settlement behavior is established by pinned source and local logs.

Task 210 is the next executable task. Parent 207 remains open for real hosted-client acceptance. No deployment or reset performed.
